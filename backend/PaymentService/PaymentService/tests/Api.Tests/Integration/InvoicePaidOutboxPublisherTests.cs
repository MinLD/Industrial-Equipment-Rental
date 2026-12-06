using Dprental.PaymentService.Api.Tests.TestHelpers;
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Text.Json;
using Dprental.PaymentService.Application.Background;
using Dprental.PaymentService.Application.Kafka;
using Dprental.PaymentService.Application.Options;
using Dprental.PaymentService.Application.Services;
using Dprental.PaymentService.Application.IServices;
using Dprental.PaymentService.Domain.Entities;
using Dprental.PaymentService.Domain.IRepositories;
using Dprental.PaymentService.Domain.Repositories;
using Dprental.PaymentService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Time.Testing;
using Npgsql;
using AdaptiveBackgroundProcessing;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System.Threading.Channels;
using Xunit;

namespace Dprental.PaymentService.Api.Tests.Integration;

public class InvoicePaidOutboxPublisherTests
{
    private static readonly DateTimeOffset FixedNow = new(2026, 10, 15, 10, 0, 0, TimeSpan.Zero);
    private static readonly JsonSerializerOptions JsonOptions = JsonSerializerOptions.Web;

    private static OutboxMessage CreateOutbox(string type, Guid orderId, DateTimeOffset createdAt)
    {
        Guid messageId = Guid.NewGuid();
        Guid eventId = Guid.NewGuid();
        Guid operationId = Guid.NewGuid();
        string payload = JsonSerializer.Serialize(new
        {
            messageId,
            messageType = type,
            version = 1,
            producer = "payment-service",
            aggregateId = orderId.ToString("D"),
            occurredAt = createdAt,
            correlationId = orderId.ToString("D"),
            causationId = (Guid?)null,
            payload = new { rentalOrderId = orderId }
        }, JsonOptions);
        return OutboxMessage.Create(messageId, type, "RentalOrder", orderId.ToString("D"), payload, createdAt, eventId, operationId);
    }

    private sealed class FakeKafkaProducer : IInvoicePaidKafkaProducer
    {
        public ConcurrentQueue<(string Topic, string Key, string Payload)> ProducedMessages { get; } = new();
        public Func<string, string, string, Task>? OnProduce { get; set; }

        public async Task ProduceAsync(string topic, string key, string payload, IReadOnlyDictionary<string, string> headers, CancellationToken cancellationToken)
        {
            if (OnProduce != null)
            {
                await OnProduce(topic, key, payload);
            }
            ProducedMessages.Enqueue((topic, key, payload));
        }
    }

    private static (IServiceProvider Provider, FakeKafkaProducer Producer, FakeTimeProvider TimeProvider) BuildTestServices(
        string connString,
        FakeTimeProvider timeProvider,
        ITransactionIntegrityChecker checker,
        PaymentKafkaOptions? kafkaOptions = null,
        FakeKafkaProducer? producer = null)
    {
        var services = new ServiceCollection();
        services.AddDbContext<PaymentServiceDbContext>(options => options.UseNpgsql(connString));
        services.AddScoped<IOutboxRepository, EfOutboxRepository>();
        services.AddScoped<ITransactionJournalRepository, EfTransactionJournalRepository>();
        services.AddSingleton(checker);

        var fakeProducer = producer ?? new FakeKafkaProducer();
        services.AddSingleton<IInvoicePaidKafkaProducer>(fakeProducer);

        var optionsMonitor = new TestOptionsMonitor<PaymentKafkaOptions>(kafkaOptions ?? new PaymentKafkaOptions
        {
            BootstrapServers = "localhost:29092",
            Topic = "payment.events.v1",
            DeliveryTimeoutSeconds = 10,
            LeaseDurationSeconds = 30,
            PollingIntervalSeconds = 15,
            MaxBackoffSeconds = 60,
            BatchSize = 10,
            Enabled = true
        });
        services.AddSingleton<IOptionsMonitor<PaymentKafkaOptions>>(optionsMonitor);
        services.AddSingleton<TimeProvider>(timeProvider);

        return (services.BuildServiceProvider(), fakeProducer, timeProvider);
    }

    private static TransactionJournalEntry AddConfirmedJournal(PaymentServiceDbContext ctx, OutboxMessage outbox, FinancialWorkflowHarness harness, bool confirmed = true, bool hasOutbox = true)
    {
        var journal = JournalEntryFactory.CreateEntry(
            operationId: outbox.OperationId!.Value,
            streamId: $"STREAM-{outbox.MessageId}",
            streamType: JournalStreamTypes.Invoice,
            version: 1,
            eventId: outbox.EventId!.Value,
            eventType: JournalEventTypes.InvoiceCreated,
            amount: 1_000_000m,
            currency: "VND",
            status: "PAID",
            confirmationSource: JournalConfirmationSources.System,
            actor: "SYSTEM",
            timestampUtc: FixedNow.AddMinutes(-5),
            previousHash: CanonicalJournalHasher.GenesisHash,
            encryptor: new PaymentDataEncryptor(new byte[32]),
            outboxDigest: CanonicalJournalHasher.ComputeOutboxDigest(hasOutbox ? outbox.Payload : null),
            outboxMessageId: hasOutbox ? outbox.MessageId : null);

        if (confirmed) harness.SignJournal(journal, FixedNow.AddMinutes(-4));
        ctx.TransactionJournals.Add(journal);
        return journal;
    }

    private sealed class TestOptionsMonitor<T> : IOptionsMonitor<T> where T : class
    {
        public TestOptionsMonitor(T currentValue) => CurrentValue = currentValue;
        public T CurrentValue { get; set; }
        public T Get(string? name) => CurrentValue;
        public IDisposable? OnChange(Action<T, string?> listener) => null;
    }

    [Fact]
    public async Task Outbox_wakeup_is_sent_on_commit_when_journal_and_outbox_are_ready()
    {
        var (connectionString, databaseName) = await PostgresTestDatabaseHelper.CreateTestDatabaseAsync();
        try
        {
            await using var harness = await FinancialWorkflowHarness.AttachPaymentDatabaseAsync(connectionString);
            await using var db = new PaymentServiceDbContext(PostgresTestDatabaseHelper.CreateOptions(connectionString));
            await db.Database.MigrateAsync();
            await using var listener = new NpgsqlConnection(connectionString);
            await listener.OpenAsync();
            await using var listen = new NpgsqlCommand("LISTEN payment_work_available", listener);
            await listen.ExecuteNonQueryAsync();
            var notifications = new List<string>();
            listener.Notification += (_, notification) => notifications.Add(notification.Payload);

            var withoutOutbox = CreateOutbox("InvoicePaid", Guid.NewGuid(), FixedNow);
            AddConfirmedJournal(db, withoutOutbox, harness, hasOutbox: false);
            await db.SaveChangesAsync();
            Assert.False(await listener.WaitAsync(100));

            var pending = CreateOutbox("InvoicePaid", Guid.NewGuid(), FixedNow);
            db.OutboxMessages.Add(pending);
            var journal = AddConfirmedJournal(db, pending, harness, confirmed: false);
            await db.SaveChangesAsync();
            Assert.False(await listener.WaitAsync(100));

            await using (var transaction = await db.Database.BeginTransactionAsync())
            {
                harness.SignJournal(journal, FixedNow);
                await db.SaveChangesAsync();
                Assert.False(await listener.WaitAsync(100));
                await transaction.RollbackAsync();
            }
            Assert.False(await listener.WaitAsync(100));
            await db.Entry(journal).ReloadAsync();
            harness.SignJournal(journal, FixedNow);
            await db.SaveChangesAsync();
            Assert.True(await listener.WaitAsync(3_000));

            var later = CreateOutbox("InvoicePaid", Guid.NewGuid(), FixedNow);
            AddConfirmedJournal(db, later, harness);
            await db.SaveChangesAsync();
            Assert.True(await listener.WaitAsync(3_000));
            db.OutboxMessages.Add(later);
            await db.SaveChangesAsync();
            Assert.True(await listener.WaitAsync(3_000));
            Assert.Equal(["outbox", "outbox", "outbox"], notifications);
        }
        finally
        {
            await PostgresTestDatabaseHelper.DropTestDatabaseAsync(databaseName);
        }
    }

    [Fact]
    public async Task Publisher_reclaims_after_journal_confirmation_without_waiting_for_retry()
    {
        await using var harness = await FinancialWorkflowHarness.CreateAsync();
        await using var db = new PaymentServiceDbContext(harness.PaymentOptions);
        var eventToConfirm = CreateOutbox("InvoicePaid", Guid.NewGuid(), FixedNow);
        db.OutboxMessages.Add(eventToConfirm);
        var journal = AddConfirmedJournal(db, eventToConfirm, harness, confirmed: false);
        await db.SaveChangesAsync();

        var clock = new FakeTimeProvider(FixedNow);
        var (provider, producer, _) = BuildTestServices(db.Database.GetConnectionString()!, clock, harness.Checker());
        using var disposableProvider = (IDisposable)provider;
        var worker = new InvoicePaidOutboxPublisherWorker(provider.GetRequiredService<IServiceScopeFactory>(),
            provider.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
            NullLogger<InvoicePaidOutboxPublisherWorker>.Instance, clock);

        var first = await worker.ProcessAsync(1, CancellationToken.None);
        Assert.Equal(1, first.ClaimedCount);
        Assert.Equal(0, first.CompletedCount);
        var deferred = await db.OutboxMessages.AsNoTracking().SingleAsync();
        Assert.Equal(OutboxMessage.AwaitingConfirmation, deferred.LastErrorMessage);
        Assert.Equal(FixedNow.AddSeconds(5), deferred.NextRetryAt);
        Assert.Equal(0, (await worker.ProcessAsync(1, CancellationToken.None)).ClaimedCount);

        await using (var transaction = await db.Database.BeginTransactionAsync())
        {
            harness.SignJournal(journal, FixedNow);
            await db.SaveChangesAsync();
            Assert.Equal(0, (await worker.ProcessAsync(1, CancellationToken.None)).ClaimedCount);
            await transaction.RollbackAsync();
        }
        Assert.Equal(0, (await worker.ProcessAsync(1, CancellationToken.None)).ClaimedCount);

        await db.Entry(journal).ReloadAsync();
        harness.SignJournal(journal, FixedNow);
        await harness.RecordJournalAttestationAsync(journal);
        await db.SaveChangesAsync();
        Assert.Equal(1, (await worker.ProcessAsync(1, CancellationToken.None)).CompletedCount);
        Assert.Single(producer.ProducedMessages);
        Assert.Equal(FixedNow, (await db.OutboxMessages.AsNoTracking().SingleAsync()).PublishedAt);
    }

    [Fact]
    public async Task Worker_replays_committed_work_on_startup_and_fallback_without_notifications()
    {
        await using var harness = await FinancialWorkflowHarness.CreateAsync();
        await using var db = new PaymentServiceDbContext(harness.PaymentOptions);
        string connection = db.Database.GetConnectionString()!;
        var accepted = Channel.CreateUnbounded<string>();
        var kafka = new FakeKafkaProducer
        {
            OnProduce = (_, key, _) =>
            {
                accepted.Writer.TryWrite(key);
                return Task.CompletedTask;
            }
        };
        using var deadline = new CancellationTokenSource(TimeSpan.FromSeconds(10));

        async Task<string> CommitReadyEventAsync()
        {
            var orderId = Guid.NewGuid();
            var message = CreateOutbox("InvoicePaid", orderId, FixedNow);
            db.OutboxMessages.Add(message);
            var journal = AddConfirmedJournal(db, message, harness);
            await harness.RecordJournalAttestationAsync(journal);
            await db.SaveChangesAsync(deadline.Token);
            return orderId.ToString("D");
        }

        string beforeStartup = await CommitReadyEventAsync();
        var builder = Host.CreateApplicationBuilder();
        builder.Logging.ClearProviders();
        builder.Services.AddDbContext<PaymentServiceDbContext>(options => options.UseNpgsql(connection));
        builder.Services.AddScoped<IOutboxRepository, EfOutboxRepository>();
        builder.Services.AddScoped<ITransactionJournalRepository, EfTransactionJournalRepository>();
        builder.Services.AddSingleton<ITransactionIntegrityChecker>(harness.Checker());
        builder.Services.AddSingleton<IInvoicePaidKafkaProducer>(kafka);
        builder.Services.AddSingleton<IOptionsMonitor<PaymentKafkaOptions>>(
            new TestOptionsMonitor<PaymentKafkaOptions>(new PaymentKafkaOptions()));
        builder.Services.AddAdaptiveBackgroundProcessing().AddWorker<InvoicePaidOutboxPublisherWorker>(
            InvoicePaidOutboxPublisherWorker.WorkerName, options => options.FallbackInterval = TimeSpan.FromMilliseconds(250));
        using var host = builder.Build();
        await host.StartAsync(deadline.Token);
        try
        {
            Assert.Equal(beforeStartup, await accepted.Reader.ReadAsync(deadline.Token));
            string afterStartup = await CommitReadyEventAsync();
            Assert.Equal(afterStartup, await accepted.Reader.ReadAsync(deadline.Token));
        }
        finally
        {
            await host.StopAsync();
        }
    }

    [Fact]
    public async Task Publisher_delivers_rental_settled_after_earlier_invoice_paid_for_same_order()
    {
        var (connectionString, databaseName) = await PostgresTestDatabaseHelper.CreateTestDatabaseAsync();
        await using var harness = await FinancialWorkflowHarness.AttachPaymentDatabaseAsync(connectionString);
        try
        {
            var options = PostgresTestDatabaseHelper.CreateOptions(connectionString);
            var orderId = Guid.NewGuid();
            var now = FixedNow;
            await using (var db = new PaymentServiceDbContext(options))
            {
                await db.Database.MigrateAsync();
                var outbox1 = CreateOutbox("InvoicePaid", orderId, now.AddMinutes(-1));
                var outbox2 = CreateOutbox("RentalSettled", orderId, now);
                db.OutboxMessages.Add(outbox1);
                db.OutboxMessages.Add(outbox2);
                var journal1 = AddConfirmedJournal(db, outbox1, harness);
                var journal2 = AddConfirmedJournal(db, outbox2, harness);
                await db.SaveChangesAsync();
                await harness.RecordJournalAttestationAsync(journal1);
                await harness.RecordJournalAttestationAsync(journal2);
            }

            var clock = new FakeTimeProvider(now);
            var (provider, producer, _) = BuildTestServices(connectionString, clock, harness.Checker());
            using (provider as IDisposable)
            {
                var worker = new InvoicePaidOutboxPublisherWorker(
                    provider.GetRequiredService<IServiceScopeFactory>(),
                    provider.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
                    NullLogger<InvoicePaidOutboxPublisherWorker>.Instance, clock);

                Assert.Equal(2, (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault());
                Assert.Equal(2, producer.ProducedMessages.Count);
                Assert.Contains("InvoicePaid", producer.ProducedMessages.ElementAt(0).Payload, StringComparison.Ordinal);
                Assert.Contains("RentalSettled", producer.ProducedMessages.ElementAt(1).Payload, StringComparison.Ordinal);
                Assert.All(producer.ProducedMessages, produced =>
                    Assert.Equal(orderId.ToString("D"), produced.Key));

                // Re-running produces no duplicates
                Assert.Equal(0, (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault());
                Assert.Equal(2, producer.ProducedMessages.Count);

                await using var verify = new PaymentServiceDbContext(options);
                Assert.Equal(2, await verify.OutboxMessages.CountAsync(x => x.PublishedAt != null));
            }
        }
        finally
        {
            await PostgresTestDatabaseHelper.DropTestDatabaseAsync(databaseName);
        }
    }

    [Fact]
    public async Task ProcessPendingMessages_ClaimsAndPublishesWithOrderKey_AndMarksPublished()
    {
        var (connString, dbName) = await PostgresTestDatabaseHelper.CreateTestDatabaseAsync();
        await using var harness = await FinancialWorkflowHarness.AttachPaymentDatabaseAsync(connString);
        try
        {
            var options = PostgresTestDatabaseHelper.CreateOptions(connString);
            await using (var ctx = new PaymentServiceDbContext(options))
            {
                await ctx.Database.MigrateAsync();
            }

            var timeProvider = new FakeTimeProvider(FixedNow);
            var (sp, fakeProducer, _) = BuildTestServices(connString, timeProvider, harness.Checker());

            Guid orderId = Guid.NewGuid();
            var outbox = CreateOutbox("InvoicePaid", orderId, FixedNow.AddMinutes(-5));

            await using (var ctx = new PaymentServiceDbContext(options))
            {
                ctx.OutboxMessages.Add(outbox);
                var journal = AddConfirmedJournal(ctx, outbox, harness);
                await ctx.SaveChangesAsync();
                await harness.RecordJournalAttestationAsync(journal);
            }

            var worker = new InvoicePaidOutboxPublisherWorker(
                sp.GetRequiredService<IServiceScopeFactory>(),
                sp.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
                NullLogger<InvoicePaidOutboxPublisherWorker>.Instance,
                timeProvider,
                "worker-test-1");

            int published = (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault();
            Assert.Equal(1, published);

            // Verify message published with key = RentalOrderId
            Assert.Single(fakeProducer.ProducedMessages);
            var publishedMsg = fakeProducer.ProducedMessages.First();
            Assert.Equal("payment.events.v1", publishedMsg.Topic);
            Assert.Equal(orderId.ToString("D"), publishedMsg.Key);

            // Verify DB state
            await using (var verifyCtx = new PaymentServiceDbContext(options))
            {
                var row = await verifyCtx.OutboxMessages.SingleAsync(m => m.Id == outbox.Id);
                Assert.NotNull(row.PublishedAt);
                Assert.Null(row.LockedBy);
                Assert.Null(row.LockedUntilUtc);
                Assert.Equal(1, row.RetryCount);
            }
        }
        finally
        {
            await PostgresTestDatabaseHelper.DropTestDatabaseAsync(dbName);
        }
    }

    [Fact]
    public async Task TwoWorkersConcurrent_ClaimDisjointBatchesViaSkipLocked_WithoutConflict()
    {
        var (connString, dbName) = await PostgresTestDatabaseHelper.CreateTestDatabaseAsync();
        await using var harness = await FinancialWorkflowHarness.AttachPaymentDatabaseAsync(connString);
        try
        {
            var options = PostgresTestDatabaseHelper.CreateOptions(connString);
            await using (var ctx = new PaymentServiceDbContext(options))
            {
                await ctx.Database.MigrateAsync();
            }

            var timeProvider = new FakeTimeProvider(FixedNow);
            var (sp, fakeProducer, _) = BuildTestServices(connString, timeProvider, harness.Checker());

            // Seed 4 outbox messages
            for (int i = 0; i < 4; i++)
            {
                Guid orderId = Guid.NewGuid();
                var msg = CreateOutbox("InvoicePaid", orderId, FixedNow.AddMinutes(-10 + i));
                await using var ctx = new PaymentServiceDbContext(options);
                ctx.OutboxMessages.Add(msg);
                var journal = AddConfirmedJournal(ctx, msg, harness);
                await ctx.SaveChangesAsync();
                await harness.RecordJournalAttestationAsync(journal);
            }

            var worker1 = new InvoicePaidOutboxPublisherWorker(
                sp.GetRequiredService<IServiceScopeFactory>(),
                sp.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
                NullLogger<InvoicePaidOutboxPublisherWorker>.Instance,
                timeProvider,
                "worker-concurrent-1");

            var worker2 = new InvoicePaidOutboxPublisherWorker(
                sp.GetRequiredService<IServiceScopeFactory>(),
                sp.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
                NullLogger<InvoicePaidOutboxPublisherWorker>.Instance,
                timeProvider,
                "worker-concurrent-2");

            // Run concurrently
            var task1 = worker1.ProcessAsync(int.MaxValue, CancellationToken.None);
            var task2 = worker2.ProcessAsync(int.MaxValue, CancellationToken.None);

            await Task.WhenAll(task1, task2);

            Assert.Equal(4, fakeProducer.ProducedMessages.Count);

            await using (var verifyCtx = new PaymentServiceDbContext(options))
            {
                var unpub = await verifyCtx.OutboxMessages.Where(m => m.PublishedAt == null).ToListAsync();
                Assert.Empty(unpub);
            }
        }
        finally
        {
            await PostgresTestDatabaseHelper.DropTestDatabaseAsync(dbName);
        }
    }

    [Fact]
    public async Task Publisher_reuses_event_identity_when_ack_cannot_be_marked_before_lease_expires()
    {
        await using var harness = await FinancialWorkflowHarness.CreateAsync();
        var clock = new FakeTimeProvider(FixedNow);
        var row = CreateOutbox("InvoicePaid", Guid.NewGuid(), FixedNow);
        await using (var db = new PaymentServiceDbContext(harness.PaymentOptions))
        {
            db.OutboxMessages.Add(row);
            var journal = AddConfirmedJournal(db, row, harness);
            await db.SaveChangesAsync();
            await harness.RecordJournalAttestationAsync(journal);
        }

        var kafka = new FakeKafkaProducer
        {
            OnProduce = (_, _, _) =>
            {
                clock.Advance(TimeSpan.FromSeconds(31));
                return Task.CompletedTask;
            }
        };
        await using var seed = new PaymentServiceDbContext(harness.PaymentOptions);
        var (provider, _, _) = BuildTestServices(seed.Database.GetConnectionString()!, clock, harness.Checker(), producer: kafka);
        using var disposableProvider = (IDisposable)provider;
        var worker = new InvoicePaidOutboxPublisherWorker(provider.GetRequiredService<IServiceScopeFactory>(),
            provider.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
            NullLogger<InvoicePaidOutboxPublisherWorker>.Instance, clock);
        var first = await worker.ProcessAsync(1, CancellationToken.None);
        Assert.Equal(1, first.ClaimedCount);
        Assert.Equal(0, first.CompletedCount);
        Assert.Null((await seed.OutboxMessages.AsNoTracking().SingleAsync()).PublishedAt);

        kafka.OnProduce = null;
        var second = await worker.ProcessAsync(1, CancellationToken.None);
        Assert.Equal(1, second.CompletedCount);
        var sent = kafka.ProducedMessages.ToArray();
        Assert.Equal(2, sent.Length);
        Assert.Equal(sent[0], sent[1]);
        Assert.NotNull((await seed.OutboxMessages.AsNoTracking().SingleAsync()).PublishedAt);
    }

    [Fact]
    public async Task BrokerFailure_IncrementsRetryAndSetsBackoff_AndExhaustedDoesNotPublishOrDelete()
    {
        var (connString, dbName) = await PostgresTestDatabaseHelper.CreateTestDatabaseAsync();
        await using var harness = await FinancialWorkflowHarness.AttachPaymentDatabaseAsync(connString);
        try
        {
            var options = PostgresTestDatabaseHelper.CreateOptions(connString);
            await using (var ctx = new PaymentServiceDbContext(options))
            {
                await ctx.Database.MigrateAsync();
            }

            var timeProvider = new FakeTimeProvider(FixedNow);
            var fakeProducer = new FakeKafkaProducer
            {
                OnProduce = (_, _, _) => throw new InvalidOperationException("Broker unreachable")
            };

            var (sp, _, _) = BuildTestServices(connString, timeProvider, harness.Checker(), producer: fakeProducer);

            Guid orderId = Guid.NewGuid();
            var outbox = CreateOutbox("InvoicePaid", orderId, FixedNow.AddMinutes(-5));

            await using (var ctx = new PaymentServiceDbContext(options))
            {
                ctx.OutboxMessages.Add(outbox);
                var journal = AddConfirmedJournal(ctx, outbox, harness);
                await ctx.SaveChangesAsync();
                await harness.RecordJournalAttestationAsync(journal);
            }

            var worker = new InvoicePaidOutboxPublisherWorker(
                sp.GetRequiredService<IServiceScopeFactory>(),
                sp.GetRequiredService<IOptionsMonitor<PaymentKafkaOptions>>(),
                NullLogger<InvoicePaidOutboxPublisherWorker>.Instance,
                timeProvider,
                "worker-fail");

            // Attempt 1: fails, sets NextRetryAt
            int count1 = (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault();
            Assert.Equal(0, count1);

            DateTimeOffset nextRetry;
            await using (var verifyCtx = new PaymentServiceDbContext(options))
            {
                var row = await verifyCtx.OutboxMessages.SingleAsync(m => m.Id == outbox.Id);
                Assert.Null(row.PublishedAt);
                Assert.Null(row.LockedBy);
                Assert.Equal(1, row.RetryCount);
                Assert.NotNull(row.NextRetryAt);
                Assert.Contains("Broker unreachable", row.LastErrorMessage);
                nextRetry = row.NextRetryAt.Value;
            }

            // Immediately retrying before NextRetryAt does not process
            int countBeforeRetry = (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault();
            Assert.Equal(0, countBeforeRetry);

            // Advance time past NextRetryAt and simulate 9 more retries up to 10
            for (int attempt = 2; attempt <= 10; attempt++)
            {
                timeProvider.Advance(TimeSpan.FromSeconds(120));
                await worker.ProcessAsync(int.MaxValue, CancellationToken.None);
            }

            // Verify state after 10 attempts: RetryCount == 10, NOT deleted, NOT published, NextRetryAt is still set (continuous resilient retry)
            await using (var verifyCtx = new PaymentServiceDbContext(options))
            {
                var finalRow = await verifyCtx.OutboxMessages.SingleAsync(m => m.Id == outbox.Id);
                Assert.Equal(10, finalRow.RetryCount);
                Assert.Null(finalRow.PublishedAt);
                Assert.Null(finalRow.LockedBy);
                Assert.NotNull(finalRow.NextRetryAt);
                Assert.Null(finalRow.QuarantinedAt);
                Assert.Contains("Broker unreachable", finalRow.LastErrorMessage);
            }

            // Recover broker: next retry publishes without losing message or processing twice
            fakeProducer.OnProduce = null;
            timeProvider.Advance(TimeSpan.FromSeconds(120));
            int countRecovered = (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault();
            Assert.Equal(1, countRecovered);
            Assert.Single(fakeProducer.ProducedMessages);
            await using (var verifyCtx = new PaymentServiceDbContext(options))
            {
                var publishedRow = await verifyCtx.OutboxMessages.SingleAsync(m => m.Id == outbox.Id);
                Assert.NotNull(publishedRow.PublishedAt);
                Assert.Equal(11, publishedRow.RetryCount);
            }

            // Subsequent pass does not re-publish
            int countSubsequent = (await worker.ProcessAsync(int.MaxValue, CancellationToken.None)).CompletedCount.GetValueOrDefault();
            Assert.Equal(0, countSubsequent);
            Assert.Single(fakeProducer.ProducedMessages);
        }
        finally
        {
            await PostgresTestDatabaseHelper.DropTestDatabaseAsync(dbName);
        }
    }
}
