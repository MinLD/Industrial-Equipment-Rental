using AdaptiveBackgroundProcessing;
using Dprental.ReviewService.Application.DependencyInjection;
using Dprental.ReviewService.Application.Kafka.Producers;
using Dprental.ReviewService.Application.Kafka.Workers;
using Dprental.ReviewService.Application.Services;
using Dprental.ReviewService.Common.Enums;
using Dprental.ReviewService.Domain.Entities;
using Dprental.ReviewService.Domain.IRepositories;
using Dprental.ReviewService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Dprental.ReviewService.Api.Tests;

/// <summary>
/// Kiểm thử cho OutboxBatchProcessor: Claim lease, Broker ACK, Backoff và Parked state.
/// </summary>
public sealed class OutboxBatchProcessorTests
{
    private static (ReviewServiceDbContext Context, OutboxBatchProcessor Worker, FakeKafkaProducer Producer, TestTimeProvider TimeProvider) CreateProcessor()
    {
        var dbName = Guid.NewGuid().ToString("N");
        var options = new DbContextOptionsBuilder<ReviewServiceDbContext>()
            .UseInMemoryDatabase(dbName)
            .Options;

        var context = new ReviewServiceDbContext(options);

        var producer = new FakeKafkaProducer();
        var timeProvider = new TestTimeProvider(new DateTimeOffset(2026, 11, 4, 12, 0, 0, TimeSpan.Zero));

        var worker = new OutboxBatchProcessor(
            new OutboxRepository(context),
            producer,
            timeProvider,
            NullLogger<OutboxBatchProcessor>.Instance);

        return (context, worker, producer, timeProvider);
    }

    [Fact]
    public async Task ProcessBatch_ClaimsAndPublishesMessages_MarksProcessed()
    {
        var (context, worker, producer, timeProvider) = CreateProcessor();
        await using var db = context;

        var msg = new OutboxMessage(
            Guid.NewGuid(),
            "review.events.v1",
            "ReviewCreated",
            "key-1",
            "{\"test\":true}",
            timeProvider.GetUtcNow());

        await context.OutboxMessages.AddAsync(msg);
        await context.SaveChangesAsync();

        var result = await worker.ProcessAsync(1, CancellationToken.None);

        Assert.Equal(1, result.ClaimedCount);
        Assert.Single(producer.PublishedMessages);
        Assert.Equal("Published", msg.DeliveryState);
        Assert.NotNull(msg.ProcessedAt);
    }

    [Fact]
    public async Task ProcessBatch_WhenBrokerFails_IncrementsAttemptsAndSchedulesBackoff()
    {
        var (context, worker, producer, timeProvider) = CreateProcessor();
        await using var db = context;
        producer.ShouldSucceed = false;

        var msg = new OutboxMessage(
            Guid.NewGuid(),
            "review.events.v1",
            "ReviewCreated",
            "key-2",
            "{\"test\":true}",
            timeProvider.GetUtcNow());

        await context.OutboxMessages.AddAsync(msg);
        await context.SaveChangesAsync();

        var result = await worker.ProcessAsync(1, CancellationToken.None);

        Assert.Equal(1, result.ClaimedCount);
        Assert.Equal("Pending", msg.DeliveryState);
        Assert.Equal(1, msg.Attempts);
        Assert.NotNull(msg.NextAttemptAt);
        Assert.True(msg.NextAttemptAt > timeProvider.GetUtcNow());

        var idle = await worker.ProcessAsync(1, CancellationToken.None);
        Assert.Equal(0, idle.ClaimedCount);
        Assert.Equal(msg.NextAttemptAt, idle.NextDueAt);
    }

    [Fact]
    public async Task ProcessBatch_WhenAttemptsExceedLimit_TransitionsToParked()
    {
        var (context, worker, producer, timeProvider) = CreateProcessor();
        await using var db = context;
        producer.ShouldThrow = true;

        var msg = new OutboxMessage(
            Guid.NewGuid(),
            "review.events.v1",
            "ReviewCreated",
            "key-3",
            "{\"test\":true}",
            timeProvider.GetUtcNow());

        // Simulate 4 prior failures
        for (int i = 0; i < 4; i++)
        {
            msg.FailAttempt("PREVIOUS_ERROR", timeProvider.GetUtcNow());
        }

        await context.OutboxMessages.AddAsync(msg);
        await context.SaveChangesAsync();

        var result = await worker.ProcessAsync(1, CancellationToken.None);

        Assert.Equal(1, result.ClaimedCount);
        Assert.Equal("Parked", msg.DeliveryState);
        Assert.Equal(5, msg.Attempts);
    }

    [Fact]
    public void AddReviewServiceApplication_BindsWorkerOptions_AndValidatesOnStartup()
    {
        var pollingConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workers:Outbox:AcceptSignals"] = "false",
                ["Workers:Outbox:FallbackInterval"] = "00:00:00.500"
            })
            .Build();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddReviewServiceApplication(pollingConfig);
        using var provider = services.BuildServiceProvider();

        Assert.False(provider.GetRequiredService<IWorkerSignal>().TryNotify(OutboxBatchProcessor.WorkerName));

        var invalidConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workers:Outbox:FallbackInterval"] = "00:00:00"
            })
            .Build();

        Assert.Throws<ArgumentOutOfRangeException>(() =>
            new ServiceCollection().AddReviewServiceApplication(invalidConfig));
    }

    [Fact]
    public async Task ResolveReportAsync_NotifiesOnlyWhenOutboxCreated()
    {
        var now = new DateTimeOffset(2026, 11, 4, 12, 0, 0, TimeSpan.Zero);
        var options = new DbContextOptionsBuilder<ReviewServiceDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N"))
            .Options;
        await using var db = new ReviewServiceDbContext(options);

        var review = Review.Create(
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), ReviewDirection.renter_to_supplier_listing,
            Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid(), 5, "Good", now, now.AddDays(7));
        var dismissedReport = new ReviewReport(Guid.NewGuid(), review.Id, Guid.NewGuid(), "spam", now);
        var hiddenReport = new ReviewReport(Guid.NewGuid(), review.Id, Guid.NewGuid(), "abuse", now);
        db.Reviews.Add(review);
        db.ReviewReports.AddRange(dismissedReport, hiddenReport);
        await db.SaveChangesAsync();

        var notified = new List<string>();
        var signal = new SpyWorkerSignal(notified);
        var service = new ReviewModerationService(
            db,
            new ReviewRepository(db),
            new ReviewReportRepository(db),
            new ReviewAuditRepository(db),
            new OutboxRepository(db),
            new TestTimeProvider(now),
            workerSignal: signal);

        var dismissResult = await service.ResolveReportAsync(dismissedReport.Id, Guid.NewGuid(), "ReviewedDismissed");
        Assert.True(dismissResult.IsSuccess);
        Assert.Empty(notified);

        var hideResult = await service.ResolveReportAsync(hiddenReport.Id, Guid.NewGuid(), "ReviewedHidden");
        Assert.True(hideResult.IsSuccess);
        Assert.Equal([OutboxBatchProcessor.WorkerName], notified);
    }

    private sealed class SpyWorkerSignal(List<string> calls) : IWorkerSignal
    {
        public bool TryNotify(string workerName)
        {
            calls.Add(workerName);
            return true;
        }
    }

    private sealed class FakeKafkaProducer : IKafkaProducer
    {
        public bool ShouldSucceed { get; set; } = true;
        public bool ShouldThrow { get; set; }
        public List<(string Topic, string Key, string Payload)> PublishedMessages { get; } = new();

        public Task<bool> ProduceAsync(string topic, string partitionKey, string payload, CancellationToken cancellationToken = default)
        {
            if (ShouldThrow)
            {
                throw new InvalidOperationException("Simulated broker network connection failure.");
            }

            if (!ShouldSucceed)
            {
                return Task.FromResult(false);
            }

            PublishedMessages.Add((topic, partitionKey, payload));
            return Task.FromResult(true);
        }
    }
}
