using System.Collections.Concurrent;
using System.Diagnostics;
using System.Text.Json;
using Dprental.InventoryService.Application.DependencyInjection;
using Dprental.InventoryService.Application.Kafka.Contracts;
using Dprental.InventoryService.Application.Kafka.DependencyInjection;
using Dprental.InventoryService.Application.Kafka.Transport;
using Dprental.InventoryService.Application.Search.DependencyInjection;
using Dprental.InventoryService.Application.Search.Workers;
using Dprental.InventoryService.Domain.Entities;
using Dprental.InventoryService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Npgsql;
using Xunit;

namespace Dprental.InventoryService.Api.Tests.Integration;

public sealed class InventoryWakeupBenchmark(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task CompareWakeupPaths()
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(3));
        var ct = timeout.Token;
        var connection = new NpgsqlConnectionStringBuilder(fixture.ConnectionString);
        var role = "bench_" + Guid.NewGuid().ToString("N");
        var password = Guid.NewGuid().ToString("N");
        var listener = new NpgsqlConnectionStringBuilder(connection.ConnectionString)
        {
            Username = role, Password = password, ApplicationName = role
        };
        await using var admin = new NpgsqlConnection(connection.ConnectionString);
        await admin.OpenAsync(ct);
        await ExecuteAsync("CREATE EXTENSION IF NOT EXISTS pg_stat_statements", ct);
        await ExecuteAsync($"CREATE ROLE {role} LOGIN PASSWORD '{password}'", ct);
        try
        {
            using var first = BuildHost();
            await first.StartAsync(ct);
            await WaitAsync(async () => (await CountListenersAsync(ct)) == 1, ct);
            await Task.Delay(350, ct);
            var idle = await MeasureWindowAsync(TimeSpan.FromSeconds(32), ct);
            var single = await MeasureLatencyAsync(20, ct);
            var burst = await MeasureBurstAsync(ct);
            using var second = BuildHost();
            await second.StartAsync(ct);
            await WaitAsync(async () => (await CountListenersAsync(ct)) == 2, ct);
            var twoReplicaLatency = await MeasureLatencyAsync(20, ct);
            var twoReplicaBurst = await MeasureBurstAsync(ct);
            await second.StopAsync(ct);
            await Task.Delay(350, ct);

            await ExecuteAsync($"ALTER ROLE {role} NOLOGIN", ct);
            await ExecuteAsync($"SELECT pg_terminate_backend(pid,1000) FROM pg_stat_activity WHERE usename = '{role}'", ct);
            var outageJob = (await EnqueueAsync(1, ct))[0];
            long outageStarted = Stopwatch.GetTimestamp();
            var outage = await MeasureWindowAsync(TimeSpan.FromSeconds(36), ct);
            bool processedDuringOutage = acks.ContainsKey(outageJob.KafkaKey);
            await ExecuteAsync($"ALTER ROLE {role} LOGIN", ct);
            await WaitAsync(() => Task.FromResult(acks.ContainsKey(outageJob.KafkaKey)), ct);
            double outageRecoveryMs = Stopwatch.GetElapsedTime(outageStarted, acks[outageJob.KafkaKey]).TotalMilliseconds;
            await first.StopAsync(ct);

            Console.WriteLine("INVENTORY_BENCHMARK " + JsonSerializer.Serialize(new
            {
                idle, single, burst, twoReplicaLatency, twoReplicaBurst, outage,
                processedDuringOutage, outageRecoveryMs
            }));
        }
        finally
        {
            await ExecuteAsync($"SELECT pg_terminate_backend(pid,1000) FROM pg_stat_activity WHERE usename = '{role}'", CancellationToken.None);
            await ExecuteAsync($"DROP ROLE {role}", CancellationToken.None);
        }

        IHost BuildHost()
        {
            var builder = Host.CreateApplicationBuilder();
            builder.Logging.ClearProviders();
            builder.Configuration["Kafka:BootstrapServers"] = Environment.GetEnvironmentVariable("BENCH_KAFKA") ?? "127.0.0.1:29092";
            builder.Configuration["Meilisearch:Url"] = Environment.GetEnvironmentVariable("BENCH_MEILI") ?? "http://localhost:7700";
            builder.Configuration["Meilisearch:ApiKey"] = Environment.GetEnvironmentVariable("BENCH_MEILI_KEY") ?? "dev_meili_master_key_32_chars_long";
            builder.Services.AddInventoryServiceDomainRepositories(connection.ConnectionString);
#if BENCHMARK_LEGACY
            builder.Services.RemoveAll<PostgresQueueNotificationListener>();
            builder.Services.AddSingleton(_ => new PostgresQueueNotificationListener(listener.ConnectionString));
            builder.Services.AddInventoryKafkaInfrastructure(builder.Configuration);
            builder.Services.AddInventoryApplication();
#else
            builder.Services.AddInventoryQueueWakeups(listener.ConnectionString);
            builder.Services.AddInventoryKafkaInfrastructure(builder.Configuration);
            builder.Services.AddInventoryApplication(builder.Configuration);
#endif
            builder.Services.AddInventoryMeilisearch(builder.Configuration);
            builder.Services.AddSingleton<IKafkaProducer>(sp =>
                new ObservedProducer(sp.GetRequiredService<KafkaProducer>(), acks));
            var unrelated = builder.Services.Where(descriptor => descriptor.ServiceType == typeof(IHostedService) &&
                (descriptor.ImplementationType == typeof(KafkaTopicStartupTask) ||
                 descriptor.ImplementationType == typeof(KafkaConsumerWorker) ||
                 descriptor.ImplementationType == typeof(SearchBootstrapHostedService))).ToArray();
            foreach (var registration in unrelated)
            {
                builder.Services.Remove(registration);
            }

            return builder.Build();
        }

        async Task<object> MeasureWindowAsync(TimeSpan duration, CancellationToken token)
        {
            using var process = Process.GetCurrentProcess();
            var initial = await ReadSqlAsync(token);
            var startCpu = process.TotalProcessorTime;
            long start = Stopwatch.GetTimestamp();
            long peakRss = 0;
            long peakSessions = 0;
            long peakActive = 0;
            using var timer = new PeriodicTimer(TimeSpan.FromSeconds(1));
            while (Stopwatch.GetElapsedTime(start) < duration && await timer.WaitForNextTickAsync(token))
            {
                process.Refresh();
                peakRss = Math.Max(peakRss, process.WorkingSet64);
                var (sessions, active) = await SampleSessionsAsync(token);
                peakSessions = Math.Max(peakSessions, sessions);
                peakActive = Math.Max(peakActive, active);
            }

            var final = await ReadSqlAsync(token);
            process.Refresh();
            return new
            {
                seconds = Stopwatch.GetElapsedTime(start).TotalSeconds,
                queueSql = final.Calls - initial.Calls, dbExecutionMs = final.SqlMs - initial.SqlMs,
                cpuMs = (process.TotalProcessorTime - startCpu).TotalMilliseconds,
                peakRssMiB = peakRss / 1048576.0, peakSessions, peakActive
            };
        }

        async Task<object> MeasureLatencyAsync(int count, CancellationToken token)
        {
            var warmup = (await EnqueueAsync(1, token))[0];
            await WaitAsync(() => Task.FromResult(acks.ContainsKey(warmup.KafkaKey)), token);
            var samples = new List<double>();
            for (int i = 0; i < count; i++)
            {
                var row = (await EnqueueAsync(1, token))[0];
                long committed = Stopwatch.GetTimestamp();
                await WaitAsync(() => Task.FromResult(acks.ContainsKey(row.KafkaKey)), token);
                samples.Add(Math.Max(0, Stopwatch.GetElapsedTime(committed, acks[row.KafkaKey]).TotalMilliseconds));
            }

            samples.Sort();
            double At(double p) => samples[(int)Math.Ceiling(p * count) - 1];
            return new { count, p50Ms = At(0.50), p95Ms = At(0.95), p99Ms = At(0.99) };
        }

        async Task<object> MeasureBurstAsync(CancellationToken token)
        {
            const int count = 64;
            long start = Stopwatch.GetTimestamp();
            var rows = await EnqueueAsync(count, token);
            await using var db = CreateDb();
            var ids = rows.Select(row => row.Id).ToArray();
            await WaitAsync(async () => await db.OutboxMessages.CountAsync(
                row => ids.Contains(row.Id) && row.PublishedAt != null, token) == count, token);
            double seconds = Stopwatch.GetElapsedTime(start).TotalSeconds;
            return new { count, seconds, jobsPerSecond = count / seconds };
        }

        async Task<OutboxMessage[]> EnqueueAsync(int count, CancellationToken token)
        {
            await using var db = CreateDb();
            var rows = Enumerable.Range(0, count).Select(_ => OutboxMessage.Create(
                Guid.NewGuid(), "inventory-adaptive-wakeup-benchmark", Guid.NewGuid().ToString("N"), "{}", DateTimeOffset.UtcNow)).ToArray();
            db.OutboxMessages.AddRange(rows);
            await db.SaveChangesAsync(token);
            return rows;
        }

        InventoryServiceDbContext CreateDb() => new(
            new DbContextOptionsBuilder<InventoryServiceDbContext>().UseNpgsql(connection.ConnectionString).Options);

        async Task ExecuteAsync(string sql, CancellationToken token)
        {
            await using var command = new NpgsqlCommand(sql, admin);
            await command.ExecuteNonQueryAsync(token);
        }

        async Task<long> CountListenersAsync(CancellationToken token)
        {
            await using var command = new NpgsqlCommand("SELECT count(*) FROM pg_stat_activity WHERE usename = @role", admin);
            command.Parameters.AddWithValue("role", role);
            return (long)(await command.ExecuteScalarAsync(token))!;
        }

        async Task<(long Sessions, long Active)> SampleSessionsAsync(CancellationToken token)
        {
            await using var command = new NpgsqlCommand("""
                SELECT count(*), count(*) FILTER (WHERE state = 'active')
                FROM pg_stat_activity
                WHERE datname = current_database() AND pid <> pg_backend_pid()
                """, admin);
            await using var reader = await command.ExecuteReaderAsync(token);
            await reader.ReadAsync(token);
            return (reader.GetInt64(0), reader.GetInt64(1));
        }

        async Task<(long Calls, double SqlMs)> ReadSqlAsync(CancellationToken token)
        {
            await using var command = new NpgsqlCommand("""
                SELECT COALESCE(sum(calls), 0)::bigint, COALESCE(sum(total_exec_time), 0)
                FROM pg_stat_statements
                WHERE dbid = (SELECT oid FROM pg_database WHERE datname = current_database())
                  AND query NOT LIKE '%pg_stat_statements%'
                  AND (query ILIKE '%outbox_messages%' OR query ILIKE '%search_projection%'
                      OR query ILIKE '%cache_invalidation%' OR query ILIKE '%pg%advisory%')
                """, admin);
            await using var reader = await command.ExecuteReaderAsync(token);
            await reader.ReadAsync(token);
            return (reader.GetInt64(0), reader.GetDouble(1));
        }
    }

    private readonly ConcurrentDictionary<string, long> acks = new(StringComparer.Ordinal);

    private static async Task WaitAsync(Func<Task<bool>> condition, CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(10));
        while (!await condition())
        {
            await timer.WaitForNextTickAsync(ct);
        }
    }

    private sealed class ObservedProducer(KafkaProducer producer, ConcurrentDictionary<string, long> acks) : IKafkaProducer
    {
        public async Task ProduceRawAsync(string topic, string kafkaKey, string payloadJson,
            IReadOnlyDictionary<string, string>? headers = null, CancellationToken cancellationToken = default)
        {
            await producer.ProduceRawAsync(topic, kafkaKey, payloadJson, headers, cancellationToken);
            if (!acks.TryAdd(kafkaKey, Stopwatch.GetTimestamp()))
            {
                throw new InvalidOperationException("Unexpected duplicate publish during benchmark.");
            }
        }

        public Task ProduceEnvelopeAsync<T>(string topic, MessageEnvelope<T> envelope,
            IReadOnlyDictionary<string, string>? headers = null, CancellationToken cancellationToken = default) =>
            producer.ProduceEnvelopeAsync(topic, envelope, headers, cancellationToken);
    }
}
