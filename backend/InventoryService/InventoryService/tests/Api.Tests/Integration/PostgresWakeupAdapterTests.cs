using System.Threading.Channels;
using AdaptiveBackgroundProcessing;
using AdaptiveBackgroundProcessing.PostgreSql;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Npgsql;
using Xunit;

namespace Dprental.InventoryService.Api.Tests.Integration;

public sealed class PostgresWakeupAdapterTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task RoutesCommittedNotificationsToBothHostsAndRescansAfterReconnect()
    {
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(20));
        var ct = timeout.Token;
        var first = new Signals();
        var second = new Signals();
        string application = $"listener-{Guid.NewGuid():N}";
        const string channel = "case Sensitive\"channel";
        using var host1 = CreateHost(application, channel, first);
        using var host2 = CreateHost(application, channel, second);
        await using var admin = new NpgsqlConnection(fixture.ConnectionString);
        await admin.OpenAsync(ct);

        await host1.StartAsync(ct);
        await host2.StartAsync(ct);
        await AssertCatchUpAsync(first, ct);
        await AssertCatchUpAsync(second, ct);
        Assert.Equal(2L, await CountSessionsAsync(admin, application, ct));

        await using (var transaction = await admin.BeginTransactionAsync(ct))
        {
            await NotifyAsync(admin, channel, "publish", ct);
            await transaction.RollbackAsync(ct);
        }

        await NotifyAsync(admin, channel, "unmapped", ct);
        await NotifyAsync(admin, channel, "index", ct);
        Assert.Equal("indexer", await first.Received.Reader.ReadAsync(ct));
        Assert.Equal("indexer", await second.Received.Reader.ReadAsync(ct));

        await using (var transaction = await admin.BeginTransactionAsync(ct))
        {
            await NotifyAsync(admin, channel, "publish", ct);
            await NotifyAsync(admin, channel, "publish", ct);
            await transaction.CommitAsync(ct);
        }

        Assert.Equal("publisher", await first.Received.Reader.ReadAsync(ct));
        Assert.Equal("publisher", await second.Received.Reader.ReadAsync(ct));

        await using var terminate = new NpgsqlCommand(
            "SELECT pg_terminate_backend(pid, 1000) FROM pg_stat_activity WHERE application_name = @name",
            admin);
        terminate.Parameters.AddWithValue("name", application);
        await terminate.ExecuteNonQueryAsync(ct);
        await AssertCatchUpAsync(first, ct);
        await AssertCatchUpAsync(second, ct);
        Assert.Equal(2L, await CountSessionsAsync(admin, application, ct));

        await host1.StopAsync(ct);
        await host2.StopAsync(ct);
        // The client socket closes before PostgreSQL removes its backend session.
        while (await CountSessionsAsync(admin, application, ct) != 0)
        {
            await Task.Delay(10, ct);
        }
        Assert.Equal(0L, await CountSessionsAsync(admin, application, ct));
    }

    [Fact]
    public void RejectsOverlongIdentifier()
    {
        var services = new ServiceCollection();
        Assert.Throws<ArgumentException>(() => services.AddPostgresWakeups(
            fixture.ConnectionString, new PostgresWakeupRoute(new string('x', 64), "", "worker")));
    }

    private IHost CreateHost(string application, string channel, Signals signals)
    {
        var builder = Host.CreateApplicationBuilder();
        builder.Services.AddSingleton<IWorkerSignal>(signals);
        var connection = new NpgsqlConnectionStringBuilder(fixture.ConnectionString) { ApplicationName = application };
        builder.Services.AddPostgresWakeups(connection.ConnectionString,
            new PostgresWakeupRoute(channel, "publish", "publisher"),
            new PostgresWakeupRoute(channel, "index", "indexer"));
        return builder.Build();
    }

    private static async Task AssertCatchUpAsync(Signals signals, CancellationToken ct)
    {
        Assert.Equal("publisher", await signals.Received.Reader.ReadAsync(ct));
        Assert.Equal("indexer", await signals.Received.Reader.ReadAsync(ct));
    }

    private static async Task<long> CountSessionsAsync(NpgsqlConnection connection, string application, CancellationToken ct)
    {
        await using var command = new NpgsqlCommand(
            "SELECT count(*) FROM pg_stat_activity WHERE application_name = @name", connection);
        command.Parameters.AddWithValue("name", application);
        return (long)(await command.ExecuteScalarAsync(ct))!;
    }

    private static async Task NotifyAsync(NpgsqlConnection connection, string channel, string payload, CancellationToken ct)
    {
        await using var command = new NpgsqlCommand("SELECT pg_notify(@channel, @payload)", connection);
        command.Parameters.AddWithValue("channel", channel);
        command.Parameters.AddWithValue("payload", payload);
        await command.ExecuteNonQueryAsync(ct);
    }

    private sealed class Signals : IWorkerSignal
    {
        public Channel<string> Received { get; } = Channel.CreateUnbounded<string>();
        public bool TryNotify(string workerName) => Received.Writer.TryWrite(workerName);
    }
}
