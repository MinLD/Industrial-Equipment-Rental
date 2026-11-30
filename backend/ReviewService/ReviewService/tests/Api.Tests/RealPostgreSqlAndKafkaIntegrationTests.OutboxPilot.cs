using System.Data.Common;
using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Threading.Channels;
using AdaptiveBackgroundProcessing;
using Dprental.ReviewService.Application.Kafka.Producers;
using Dprental.ReviewService.Application.Kafka.Workers;
using Dprental.ReviewService.Domain.Entities;
using Dprental.ReviewService.Domain.IRepositories;
using Dprental.ReviewService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using Xunit;

namespace ReviewService.Api.Tests;

public sealed partial class RealPostgreSqlAndKafkaIntegrationTests
{
    [Fact]
    public async Task OutboxPilot_ProcessesOnSignalAndFallback_AndRecoversOnRestart()
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var ct = deadline.Token;
        await using var db = await CreatePilotDatabaseAsync(ct);
        string worker = $"test-{Guid.NewGuid():N}";
        string topic = worker;
        var wakeups = Channel.CreateUnbounded<string>();
        using var meter = ObserveWakeups(worker, wakeups);

        try
        {
            using (var host = BuildPilotHost(db, worker))
            {
                await host.StartAsync(ct);
                Assert.Equal("startup", await wakeups.Reader.ReadAsync(ct));

                var rolledBack = NewMessage(topic);
                await using (var tx = await db.Database.BeginTransactionAsync(ct))
                {
                    await new OutboxRepository(db).AddAsync(rolledBack, ct);
                    await tx.RollbackAsync(ct);
                }

                db.ChangeTracker.Clear();
                Assert.False(await db.OutboxMessages.AnyAsync(message => message.Id == rolledBack.Id, ct));

                var signaled = NewMessage(topic);
                await new OutboxRepository(db).AddAsync(signaled, ct);
                Assert.True(host.Services.GetRequiredService<IWorkerSignal>().TryNotify(worker));
                string cause;
                do
                {
                    cause = await wakeups.Reader.ReadAsync(ct);
                }
                while (cause != "signal");

                await WaitUntilPublishedAsync(db, signaled.Id, ct);

                var unsignaled = NewMessage(topic);
                await new OutboxRepository(db).AddAsync(unsignaled, ct);
                await WaitUntilPublishedAsync(db, unsignaled.Id, ct);
                await host.StopAsync(ct);
            }

            var persistedBeforeRestart = NewMessage(topic);
            await new OutboxRepository(db).AddAsync(persistedBeforeRestart, ct);
            using var restarted = BuildPilotHost(db, worker);
            await restarted.StartAsync(ct);
            await WaitUntilPublishedAsync(db, persistedBeforeRestart.Id, ct);
            await restarted.StopAsync(ct);
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task OutboxPilot_KafkaAcknowledgedBeforeDbFailure_CanReclaimAfterLease()
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(30));
        var ct = deadline.Token;
        var failUpdate = new FailPublishedUpdate();
        await using var db = await CreatePilotDatabaseAsync(ct, failUpdate);
        using var producer = new KafkaProducer(PilotKafkaConfiguration());
        var clock = new PilotClock();

        try
        {
            var message = NewMessage($"test-{Guid.NewGuid():N}");
            var repo = new OutboxRepository(db);
            await repo.AddAsync(message, ct);
            var processor = new OutboxBatchProcessor(repo, producer, clock, NullLogger<OutboxBatchProcessor>.Instance);
            failUpdate.Armed = true;

            await Assert.ThrowsAsync<IOException>(() => processor.ProcessAsync(1, ct));
            var afterFailure = await db.OutboxMessages.AsNoTracking().SingleAsync(ct);
            Assert.Equal(0, afterFailure.Attempts);
            Assert.Null(afterFailure.ProcessedAt);
            var expectedDue = clock.GetUtcNow().AddSeconds(30);
            Assert.Equal(expectedDue, await repo.GetNextDueAtAsync(clock.GetUtcNow(), ct));
            Assert.Equal(new BatchResult(0, false, expectedDue), await processor.ProcessAsync(1, ct));

            clock.Now = expectedDue.AddMilliseconds(1);
            db.ChangeTracker.Clear();
            Assert.Equal(1, (await processor.ProcessAsync(1, ct)).ClaimedCount);
            await WaitUntilPublishedAsync(db, message.Id, ct);
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    [Trait("Category", "OutboxBenchmark")]
    public async Task OutboxPilot_IdleSqlAndClaimLatency_CompareFixedPollingAndSignals()
    {
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(60));
        var ct = deadline.Token;
        await using var db = await CreatePilotDatabaseAsync(ct);
        try
        {
            var fixedPolling = await MeasureAsync(acceptSignals: false, TimeSpan.FromMilliseconds(500));
            var signaled = await MeasureAsync(acceptSignals: true, TimeSpan.FromSeconds(10));
            Console.WriteLine(
                $"Fixed polling: {fixedPolling.Scans} idle scans, {fixedPolling.Sql} SQL, " +
                $"claim p50/p95/p99 {fixedPolling.Claim}; ACK p50/p95/p99 {fixedPolling.Ack}; {fixedPolling.Throughput}");
            Console.WriteLine(
                $"Signals: {signaled.Scans} idle scans, {signaled.Sql} SQL, " +
                $"claim p50/p95/p99 {signaled.Claim}; ACK p50/p95/p99 {signaled.Ack}; {signaled.Throughput}");
            Assert.True(signaled.Scans * 10 <= fixedPolling.Scans);
            Assert.True(signaled.Sql < fixedPolling.Sql);
        }
        finally
        {
            await db.Database.EnsureDeletedAsync();
        }

        async Task<(long Scans, long Sql, string Claim, string Ack, string Throughput)> MeasureAsync(bool acceptSignals, TimeSpan fallback)
        {
            string worker = $"test-{Guid.NewGuid():N}";
            var counter = new ObserveClaims();
            using var broker = new ObservedProducer(new KafkaProducer(PilotKafkaConfiguration()));
            Assert.True(await broker.Producer.ProduceAsync(worker, "warmup", "{}", ct));

            using var host = BuildPilotHost(db, worker, acceptSignals, fallback, counter, broker);
            await host.StartAsync(ct);
            await counter.Claims.Reader.ReadAsync(ct);
            await Task.Delay(TimeSpan.FromMilliseconds(100), ct);
            long sqlBefore = Interlocked.Read(ref counter.Sql);
            long scansBefore = Interlocked.Read(ref counter.Scans);
            await Task.Delay(TimeSpan.FromSeconds(11), ct);
            long idleSql = Interlocked.Read(ref counter.Sql) - sqlBefore;
            long idleScans = Interlocked.Read(ref counter.Scans) - scansBefore;

            var signals = host.Services.GetRequiredService<IWorkerSignal>();
            var claims = new List<double>();
            var acknowledgements = new List<double>();
            for (int i = 0; i < 20; i++)
            {
                var message = NewMessage(worker);
                await new OutboxRepository(db).AddAsync(message, ct);
                var committed = Stopwatch.GetTimestamp();
                if (acceptSignals)
                {
                    Assert.True(signals.TryNotify(worker));
                }

                long ack = await broker.Acknowledgements.Reader.ReadAsync(ct);
                long claim;
                do
                {
                    claim = await counter.Claims.Reader.ReadAsync(ct);
                }
                while (claim < committed);
                claims.Add(Stopwatch.GetElapsedTime(committed, claim).TotalMilliseconds);
                acknowledgements.Add(Stopwatch.GetElapsedTime(committed, ack).TotalMilliseconds);
                await WaitUntilPublishedAsync(db, message.Id, ct);
            }

            double single = await MeasureBurstAsync();
            using var replica = BuildPilotHost(db, worker, acceptSignals, fallback, producer: broker);
            await replica.StartAsync(ct);
            var replicaSignals = replica.Services.GetRequiredService<IWorkerSignal>();
            double dual = await MeasureBurstAsync(replicaSignals);
            await replica.StopAsync(ct);
            await host.StopAsync(ct);
            return (idleScans, idleSql, Percentiles(claims), Percentiles(acknowledgements),
                FormattableString.Invariant($"burst throughput {single:F1}/{dual:F1} jobs/s (1/2 workers)"));

            async Task<double> MeasureBurstAsync(IWorkerSignal? second = null)
            {
                const int burstSize = 32;
                var batch = Enumerable.Range(0, burstSize).Select(_ => NewMessage(worker)).ToArray();
                db.OutboxMessages.AddRange(batch);
                await db.SaveChangesAsync(ct);
                long commit = Stopwatch.GetTimestamp();
                signals.TryNotify(worker);
                second?.TryNotify(worker);
                var ids = batch.Select(message => message.Id).ToArray();
                using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(10));
                while (await db.OutboxMessages.CountAsync(
                    message => ids.Contains(message.Id) && message.ProcessedAt != null, ct) != burstSize)
                {
                    await timer.WaitForNextTickAsync(ct);
                }

                var elapsed = Stopwatch.GetElapsedTime(commit);
                for (int i = 0; i < burstSize; i++)
                {
                    await broker.Acknowledgements.Reader.ReadAsync(ct);
                }

                Assert.False(broker.Acknowledgements.Reader.TryRead(out _));
                return burstSize / elapsed.TotalSeconds;
            }
        }

        static string Percentiles(List<double> times)
        {
            times.Sort();
            double At(double p) => times[(int)Math.Ceiling(p * times.Count) - 1];
            return FormattableString.Invariant($"{At(0.50):F1}/{At(0.95):F1}/{At(0.99):F1} ms");
        }
    }

    private sealed class ObserveClaims : DbCommandInterceptor
    {
        public long Sql;
        public long Scans;
        public Channel<long> Claims { get; } = Channel.CreateUnbounded<long>();

        public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result,
            CancellationToken cancellationToken = default)
        {
            Interlocked.Increment(ref Sql);
            if (command.CommandText.Contains("FOR UPDATE SKIP LOCKED", StringComparison.Ordinal))
            {
                Interlocked.Increment(ref Scans);
                Claims.Writer.TryWrite(Stopwatch.GetTimestamp());
            }

            return base.ReaderExecutingAsync(command, eventData, result, cancellationToken);
        }
    }

    private sealed class ObservedProducer(KafkaProducer producer) : IKafkaProducer, IDisposable
    {
        public KafkaProducer Producer { get; } = producer;
        public Channel<long> Acknowledgements { get; } = Channel.CreateUnbounded<long>();

        public async Task<bool> ProduceAsync(string topic, string partitionKey, string payload, CancellationToken ct)
        {
            bool acknowledged = await Producer.ProduceAsync(topic, partitionKey, payload, ct);
            if (acknowledged)
            {
                Acknowledgements.Writer.TryWrite(Stopwatch.GetTimestamp());
            }

            return acknowledged;
        }

        public void Dispose() => Producer.Dispose();
    }

    private static MeterListener ObserveWakeups(string worker, Channel<string> wakeups)
    {
        var meter = new MeterListener
        {
            InstrumentPublished = (instrument, listener) =>
            {
                if (instrument.Meter.Name == "AdaptiveBackgroundProcessing" && instrument.Name == "worker.wakeups")
                {
                    listener.EnableMeasurementEvents(instrument);
                }
            }
        };
        meter.SetMeasurementEventCallback<long>((_, _, tags, _) =>
        {
            if (tags.Length == 2 && Equals(tags[0].Value, worker) && tags[1].Value is string cause)
            {
                wakeups.Writer.TryWrite(cause);
            }
        });
        meter.Start();
        return meter;
    }

    private static async Task<ReviewServiceDbContext> CreatePilotDatabaseAsync(
        CancellationToken ct, DbCommandInterceptor? interceptor = null)
    {
        var connection = new NpgsqlConnectionStringBuilder(PostgresConnectionString)
        {
            Database = $"outbox_pilot_{Guid.NewGuid():N}"
        };
        var options = new DbContextOptionsBuilder<ReviewServiceDbContext>().UseNpgsql(connection.ConnectionString);
        if (interceptor is not null)
        {
            options.AddInterceptors(interceptor);
        }

        var db = new ReviewServiceDbContext(options.Options);
        try
        {
            await db.Database.MigrateAsync(ct);
            return db;
        }
        catch
        {
            await db.DisposeAsync();
            throw;
        }
    }

    private static IHost BuildPilotHost(ReviewServiceDbContext db, string worker, bool acceptSignals = true,
        TimeSpan? fallback = null, DbCommandInterceptor? interceptor = null, IKafkaProducer? producer = null)
    {
        var builder = Host.CreateApplicationBuilder();
        var connectionString = db.Database.GetConnectionString();
        builder.Services.AddDbContext<ReviewServiceDbContext>(options =>
        {
            options.UseNpgsql(connectionString);
            if (interceptor is not null)
            {
                options.AddInterceptors(interceptor);
            }
        });
        builder.Services.AddScoped<IOutboxRepository, OutboxRepository>();
        if (producer is null)
        {
            builder.Services.AddSingleton<IKafkaProducer>(_ => new KafkaProducer(PilotKafkaConfiguration()));
        }
        else
        {
            builder.Services.AddSingleton(producer);
        }
        builder.Services.AddAdaptiveBackgroundProcessing().AddWorker<OutboxBatchProcessor>(worker, options =>
        {
            options.BatchSize = 1;
            options.AcceptSignals = acceptSignals;
            options.FallbackInterval = fallback ?? TimeSpan.FromSeconds(1);
        });
        return builder.Build();
    }

    private static IConfiguration PilotKafkaConfiguration() => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?> { ["Kafka:BootstrapServers"] = KafkaBootstrapServers })
        .Build();

    private static OutboxMessage NewMessage(string topic) =>
        new(Guid.NewGuid(), topic, "ReviewCreated", "review-key", "{}", DateTimeOffset.UtcNow);

    private static async Task WaitUntilPublishedAsync(ReviewServiceDbContext db, Guid id, CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMilliseconds(25));
        while (!await db.OutboxMessages.AnyAsync(message => message.Id == id && message.ProcessedAt != null, ct))
        {
            await timer.WaitForNextTickAsync(ct);
        }
    }

    private sealed class PilotClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());

        public override DateTimeOffset GetUtcNow() => Now;
    }

    private sealed class FailPublishedUpdate : DbCommandInterceptor
    {
        public bool Armed { get; set; }

        public override ValueTask<InterceptionResult<int>> NonQueryExecutingAsync(
            DbCommand command, CommandEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            if (Armed && command.CommandText.Contains("UPDATE outbox_messages", StringComparison.Ordinal) &&
                command.CommandText.Contains("'Published'", StringComparison.Ordinal))
            {
                Armed = false;
                throw new IOException("Test failure while marking the acknowledged record Published.");
            }

            return base.NonQueryExecutingAsync(command, eventData, result, cancellationToken);
        }
    }
}
