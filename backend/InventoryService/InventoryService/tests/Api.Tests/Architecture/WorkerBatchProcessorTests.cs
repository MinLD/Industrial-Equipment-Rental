using AdaptiveBackgroundProcessing;
using Dprental.InventoryService.Api.Tests.Security;
using Dprental.InventoryService.Application.Caching;
using Dprental.InventoryService.Application.Kafka.Contracts;
using Dprental.InventoryService.Application.Kafka.Outbox;
using Dprental.InventoryService.Application.Options;
using Dprental.InventoryService.Application.Search.Workers;
using Dprental.InventoryService.Domain.Entities;
using Dprental.InventoryService.Domain.IRepositories;
using Meilisearch;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

namespace Dprental.InventoryService.Api.Tests.Architecture;

public sealed class WorkerBatchProcessorTests
{
    private static readonly DateTimeOffset Now = new(2026, 11, 27, 9, 0, 0, TimeSpan.Zero);

    [Fact]
    public async Task OutboxPublisherWorker_ProcessAsync_ReturnsExpectedBatchResult()
    {
        var store = new FakeOutboxStore();
        var services = new ServiceCollection().AddScoped<IOutboxStore>(_ => store).BuildServiceProvider();
        var worker = new OutboxPublisherWorker(
            services.GetRequiredService<IServiceScopeFactory>(),
            new NoOpProducer(),
            timeProvider: new TestTimeProvider(Now));

        // Batch đầy -> báo còn việc sẵn sàng
        store.Claimed = [OutboxMessage.Create(Guid.NewGuid(), "t", "k", "{}", Now, null)];
        var full = await worker.ProcessAsync(1, CancellationToken.None);
        Assert.Equal(new BatchResult(1, true), full);

        // Rảnh, due == null -> chọn mốc cleanup (Now + 1m)
        store.Claimed = [];
        store.NextWakeUp = null;
        var idle = await worker.ProcessAsync(10, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddMinutes(1)), idle);

        // due <= now -> kẹp thành now + 1s để tránh tight loop
        store.NextWakeUp = Now;
        var clamped = await worker.ProcessAsync(10, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddSeconds(1)), clamped);

        // due sớm hơn cleanup -> trả đúng due
        store.NextWakeUp = Now.AddSeconds(5);
        var scheduled = await worker.ProcessAsync(10, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddSeconds(5)), scheduled);
    }

    [Fact]
    public async Task CacheInvalidationWorker_ProcessAsync_ReturnsExpectedBatchResult()
    {
        var store = new FakeCacheStore();
        var services = new ServiceCollection()
            .AddScoped<ICacheInvalidationStore>(_ => store)
            .BuildServiceProvider();
        using var worker = new CacheInvalidationWorker(
            services.GetRequiredService<IServiceScopeFactory>(),
            NoOpInventoryReadCache.Instance,
            new TestTimeProvider(Now));

        // Batch đầy -> HasMoreReadyWork = true
        store.Claimed = [CacheInvalidationJob.Create(Guid.NewGuid(), ["scope:1"], Now)];
        var full = await worker.ProcessAsync(1, CancellationToken.None);
        Assert.Equal(new BatchResult(1, true), full);

        // Rảnh, due == null -> dùng mốc cleanup (Now + 1h)
        store.Claimed = [];
        store.NextWakeUp = null;
        var idle = await worker.ProcessAsync(10, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddHours(1)), idle);

        // due sớm hơn cleanup -> trả đúng due
        store.NextWakeUp = Now.AddSeconds(7);
        var scheduled = await worker.ProcessAsync(10, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddSeconds(7)), scheduled);
    }

    [Fact]
    public async Task SearchProjectionWorker_ProcessAsync_HandlesBlockedAndDueTimes()
    {
        var store = new FakeSearchStore();
        var services = new ServiceCollection().AddScoped<ISearchProjectionStore>(_ => store).BuildServiceProvider();
        var worker = new SearchProjectionWorker(
            services.GetRequiredService<IServiceScopeFactory>(),
            new MeilisearchClient("http://localhost:7700", "test-key"),
            Options.Create(new MeilisearchOptions()),
            new TestTimeProvider(Now));

        // Không lấy được advisory lock -> blocked và hẹn kiểm tra lại sau 1s
        store.LockAvailable = false;
        var locked = await worker.ProcessAsync(20, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddSeconds(1)), locked);

        // Generation chưa sẵn sàng -> blocked, chờ notification/fallback
        store.LockAvailable = true;
        store.Generation = null;
        var notReady = await worker.ProcessAsync(20, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, null), notReady);

        // Sẵn sàng nhưng hàng đợi rảnh, có job retry sau 7s
        var readyGen = SearchGeneration.CreateInitial("pub", "own_list", "own_asset", Now);
        readyGen.MarkReady(Now);
        store.Generation = readyGen;
        store.NextWakeUp = Now.AddSeconds(7);
        var idle = await worker.ProcessAsync(20, CancellationToken.None);
        Assert.Equal(new BatchResult(0, false, Now.AddSeconds(7)), idle);
    }

    private sealed class NoOpProducer : IKafkaProducer
    {
        public Task ProduceRawAsync(string topic, string kafkaKey, string payloadJson, IReadOnlyDictionary<string, string>? headers = null, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task ProduceEnvelopeAsync<T>(string topic, MessageEnvelope<T> envelope, IReadOnlyDictionary<string, string>? headers = null, CancellationToken cancellationToken = default) => Task.CompletedTask;
    }

    private sealed class FakeOutboxStore : IOutboxStore
    {
        public IReadOnlyList<OutboxMessage> Claimed { get; set; } = [];
        public DateTimeOffset? NextWakeUp { get; set; }

        public void Add(OutboxMessage message) { }
        public Task SaveChangesAsync(CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task<int> CleanupPublishedBehaviorMessagesAsync(DateTimeOffset publishedBefore, int maxBatchSize, CancellationToken cancellationToken = default) => Task.FromResult(0);
        public Task<OutboxMessage?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) => Task.FromResult<OutboxMessage?>(null);
        public Task<IReadOnlyList<OutboxMessage>> ClaimPendingBatchAsync(int batchSize, Guid leaseToken, TimeSpan leaseDuration, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(Claimed);
        public Task<bool> MarkAsPublishedAsync(Guid id, Guid leaseToken, DateTimeOffset publishedAt, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> RecordFailureAsync(Guid id, Guid leaseToken, string errorMessage, DateTimeOffset nextAttemptAt, DateTimeOffset? leaseExpiry = null, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> RequeueAsync(Guid id, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<DateTimeOffset?> GetNextWakeUpTimeAsync(DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(NextWakeUp);
    }

    private sealed class FakeCacheStore : ICacheInvalidationStore
    {
        public IReadOnlyList<CacheInvalidationJob> Claimed { get; set; } = [];
        public DateTimeOffset? NextWakeUp { get; set; }

        public Task<IReadOnlyList<CacheInvalidationJob>> ClaimEligibleJobsAsync(int batchSize, TimeSpan leaseDuration, DateTimeOffset nowUtc, CancellationToken cancellationToken = default) => Task.FromResult(Claimed);
        public Task<bool> CheckpointFanoutAsync(Guid id, Guid leaseToken, Guid lastListingId, DateTimeOffset nextAttemptAtUtc, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> MarkAsCompletedAsync(Guid id, Guid leaseToken, DateTimeOffset completedAtUtc, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> MarkAsFailedAsync(Guid id, Guid leaseToken, int retryCount, DateTimeOffset nextAttemptAtUtc, string? errorMessage, bool isTerminal, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<int> CleanupCompletedJobsAsync(DateTimeOffset olderThanUtc, int batchSize, CancellationToken cancellationToken = default) => Task.FromResult(0);
        public Task<DateTimeOffset?> GetNextWakeUpTimeAsync(DateTimeOffset nowUtc, CancellationToken cancellationToken = default) => Task.FromResult(NextWakeUp);
    }

    private sealed class FakeSearchStore : ISearchProjectionStore
    {
        public bool LockAvailable { get; set; } = true;
        public SearchGeneration? Generation { get; set; }
        public DateTimeOffset? NextWakeUp { get; set; }

        public Task UpsertJobAsync(string entityType, Guid entityId, string action, long desiredRevision, bool needsAssetFanout, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task<IReadOnlyList<SearchProjectionJob>> ClaimPendingBatchAsync(int batchSize, Guid leaseToken, TimeSpan leaseDuration, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult<IReadOnlyList<SearchProjectionJob>>([]);
        public Task<bool> RenewLeaseAsync(Guid jobId, Guid leaseToken, TimeSpan leaseDuration, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> SaveSubmissionAsync(Guid jobId, Guid leaseToken, long revision, IReadOnlyList<int> taskUids, bool uncertain, bool complete, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> ResetSubmissionAsync(Guid jobId, Guid leaseToken, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> SaveFanoutProgressAsync(Guid jobId, Guid leaseToken, long revision, Guid? nextCursor, bool completed, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> MarkCompletedAsync(Guid jobId, Guid leaseToken, long processedRevision, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<bool> MarkFailedAsync(Guid jobId, Guid leaseToken, long processedRevision, string errorMessage, DateTimeOffset nextAttemptAt, DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(true);
        public Task<SearchGeneration?> GetGenerationAsync(CancellationToken cancellationToken = default) => Task.FromResult(Generation);
        public Task SaveGenerationAsync(SearchGeneration generation, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task<SearchBackfillRun?> GetActiveBackfillRunAsync(CancellationToken cancellationToken = default) => Task.FromResult<SearchBackfillRun?>(null);
        public Task SaveBackfillRunAsync(SearchBackfillRun run, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task<IAsyncDisposable?> TryAcquireCoordinationAsync(long key, CancellationToken cancellationToken = default) => Task.FromResult<IAsyncDisposable?>(LockAvailable ? new NoOpDisposable() : null);
        public Task<List<EquipmentListing>> ReadListingsAsync(Guid? cursor, int limit, IReadOnlyList<Guid>? ids = null, CancellationToken cancellationToken = default) => Task.FromResult(new List<EquipmentListing>());
        public Task<List<InventoryAsset>> ReadAssetsAsync(Guid? cursor, int limit, IReadOnlyList<Guid>? ids = null, IReadOnlyList<Guid>? listingIds = null, CancellationToken cancellationToken = default) => Task.FromResult(new List<InventoryAsset>());
        public Task<List<OutboxMessage>> ReadBackfillJournalAsync(Guid runId, string topic, int limit, CancellationToken cancellationToken = default) => Task.FromResult(new List<OutboxMessage>());
        public Task RecordBackfillReceiptsAsync(Guid runId, IReadOnlyList<Guid> messageIds, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task SaveBackfillStateAsync(SearchBackfillRun run, SearchGeneration generation, CancellationToken cancellationToken = default) => Task.CompletedTask;
        public Task<bool> HasUncertainSubmissionsAsync(CancellationToken cancellationToken = default) => Task.FromResult(false);
        public Task<List<int>> ReadPendingTaskIdsAsync(CancellationToken cancellationToken = default) => Task.FromResult(new List<int>());
        public Task<DateTimeOffset?> GetNextWakeUpTimeAsync(DateTimeOffset now, CancellationToken cancellationToken = default) => Task.FromResult(NextWakeUp);

        private sealed class NoOpDisposable : IAsyncDisposable
        {
            public ValueTask DisposeAsync() => ValueTask.CompletedTask;
        }
    }
}
