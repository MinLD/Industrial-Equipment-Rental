using AdaptiveBackgroundProcessing;

using Dprental.InventoryService.Application.Kafka.Transport;
using System.Text.Json;
using Dprental.InventoryService.Application.Caching;
using Dprental.InventoryService.Application.Kafka.Contracts;
using Dprental.InventoryService.Common.Utils;
using Dprental.InventoryService.Domain.Entities;
using Dprental.InventoryService.Domain.IRepositories;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Dprental.InventoryService.Application.Kafka.Outbox;

/// <summary>
/// Background worker quét và xuất bản các thông điệp Transactional Outbox lên Kafka broker.
/// - Chờ PostgreSQL notification, mốc retry/lease gần nhất hoặc quét dự phòng theo Workers:Outbox:FallbackInterval.
/// - Khi listener kết nối lại, adapter đánh thức worker quét backlog ngay.
/// - Claim bản ghi bằng transaction ngắn với FOR UPDATE SKIP LOCKED.
/// - Xuất bản ra Kafka ngoài database transaction.
/// - Cập nhật kết quả kèm lease token (chống worker mất lease ghi đè).
/// - Strict ordering: không bao giờ publish vượt bản ghi pending trước đó cùng partition key.
/// - Ghi PublishedAt sau khi broker acknowledgement.
/// - Exponential backoff từ 1s, cap 60s, jitter 20%; tối đa 10 lần retry.
/// - Giữ lại bản ghi failed khi cạn budget để phục hồi thủ công.
/// </summary>
public sealed class OutboxPublisherWorker : IBackgroundBatchProcessor
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly IKafkaProducer _producer;
    private readonly ILogger<OutboxPublisherWorker>? _logger;
    private readonly TimeProvider _timeProvider;
    private DateTimeOffset _nextCleanupAt = DateTimeOffset.MinValue;
    internal const int DefaultBatchSize = 20;
    // Chỉ dùng cho ProcessBatchAsync trong test; runtime lấy BatchSize từ WorkerOptions.
    internal int BatchSize { get; set; } = DefaultBatchSize;
    public TimeSpan LeaseDuration { get; set; } = TimeSpan.FromSeconds(30);

    public OutboxPublisherWorker(
        IServiceScopeFactory scopeFactory,
        IKafkaProducer producer,
        ILogger<OutboxPublisherWorker>? logger = null,
        TimeProvider? timeProvider = null)
    {
        _scopeFactory = scopeFactory ?? throw new ArgumentNullException(nameof(scopeFactory));
        _producer = producer ?? throw new ArgumentNullException(nameof(producer));
        _logger = logger;
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    internal const string WorkerName = "outbox";

    public async Task<BatchResult> ProcessAsync(int batchSize, CancellationToken cancellationToken)
    {
        var claimed = await ProcessBatchAsync(batchSize, cancellationToken);
        await TryCleanupBehaviorMessagesAsync(cancellationToken);
        if (claimed == batchSize)
        {
            return new BatchResult(claimed, true);
        }

        await using var scope = _scopeFactory.CreateAsyncScope();
        var store = scope.ServiceProvider.GetRequiredService<IOutboxStore>();
        var now = _timeProvider.GetUtcNow();
        var due = await store.GetNextWakeUpTimeAsync(now, cancellationToken);
        if (due <= now) due = now.AddSeconds(1);
        return new BatchResult(claimed, false, due < _nextCleanupAt ? due : _nextCleanupAt);
    }

    /// <summary>
    /// Thực hiện dọn dẹp các behavior messages đã publish quá 7 ngày (tối đa 500 messages/phút).
    /// </summary>
    public async Task<int> TryCleanupBehaviorMessagesAsync(CancellationToken cancellationToken = default)
    {
        var now = _timeProvider.GetUtcNow();
        if (now < _nextCleanupAt) return 0;

        _nextCleanupAt = now.AddMinutes(1);
        try
        {
            await using var scope = _scopeFactory.CreateAsyncScope();
            var store = scope.ServiceProvider.GetRequiredService<IOutboxStore>();
            var cutoff = now.AddDays(-7);
            var deleted = await store.CleanupPublishedBehaviorMessagesAsync(cutoff, 500, cancellationToken);
            if (deleted > 0)
            {
                _logger?.LogInformation("OutboxPublisherWorker đã xóa {Count} behavior messages đã xuất bản quá hạn 7 ngày.", deleted);
            }
            return deleted;
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger?.LogWarning(ex, "Lỗi khi dọn dẹp behavior messages trong Outbox.");
            return 0;
        }
    }

    /// <summary>
    /// Claim một lô thông điệp và publish ra Kafka ngoài transaction.
    /// Trả về số lượng thông điệp đã claim và xử lý.
    /// </summary>
    public Task<int> ProcessBatchAsync(CancellationToken cancellationToken = default) =>
        ProcessBatchAsync(BatchSize, cancellationToken);

    private async Task<int> ProcessBatchAsync(int batchSize, CancellationToken cancellationToken)
    {
        var leaseToken = Guid.NewGuid();
        IReadOnlyList<OutboxMessage> claimedMessages;

        await using (var claimScope = _scopeFactory.CreateAsyncScope())
        {
            var store = claimScope.ServiceProvider.GetRequiredService<IOutboxStore>();
            claimedMessages = await store.ClaimPendingBatchAsync(
                batchSize,
                leaseToken,
                LeaseDuration,
                _timeProvider.GetUtcNow(),
                cancellationToken);
        }

        if (claimedMessages.Count == 0)
        {
            return 0;
        }

        foreach (var message in claimedMessages)
        {
            if (cancellationToken.IsCancellationRequested) break;

            await PublishSingleMessageAsync(message, leaseToken, cancellationToken);
        }

        return claimedMessages.Count;
    }

    private static async Task<bool> IsCalendarDeadlineCurrentAsync(IServiceProvider services,
        OutboxMessage message, CancellationToken cancellationToken)
    {
        using var document = JsonDocument.Parse(message.Payload);
        var scheduled = document.RootElement.GetProperty("payload")
            .Deserialize<ScheduledCalendarChange>(KafkaEnvelopeSerializer.DefaultOptions)!;
        var repository = services.GetRequiredService<IAssetAllocationRepository>();
        var allocation = await repository.GetByIdAsync(scheduled.AllocationId, cancellationToken);
        if (allocation is null) return false;

        return scheduled.Calendar.ChangeType == "HoldExpired"
            ? allocation.Status == Dprental.InventoryService.Common.Enums.AllocationStatus.Held &&
                allocation.HoldExpiresAt == scheduled.Deadline
            : allocation.Status == Dprental.InventoryService.Common.Enums.AllocationStatus.Allocated &&
                allocation.HandedOverAt.HasValue && !allocation.ReturnedAt.HasValue &&
                allocation.RentalPeriod.EndDate < DateOnly.MaxValue &&
                Dprental.InventoryService.Common.Utils.BusinessDateTime.StartOfDayUtc(
                    allocation.RentalPeriod.EndDate.AddDays(1)) == scheduled.Deadline;
    }

    private async Task PublishSingleMessageAsync(
        OutboxMessage message,
        Guid leaseToken,
        CancellationToken cancellationToken)
    {
        await using var updateScope = _scopeFactory.CreateAsyncScope();
        var store = updateScope.ServiceProvider.GetRequiredService<IOutboxStore>();

        try
        {
            // Kiểm tra lease còn hiệu lực trước khi phát ra broker (tránh phát khi lease đã hết hạn do broker chậm)
            if (message.LockLeaseExpiresAt is not null && DateTimeOffset.UtcNow >= message.LockLeaseExpiresAt.Value.AddSeconds(-2))
            {
                _logger?.LogWarning(
                    "Lease của Outbox message {MessageId} đã hoặc sắp hết hạn trước khi xuất bản ({Expiry}). Dừng phát đợt này.",
                    message.Id, message.LockLeaseExpiresAt);
                return;
            }

            if (message.KafkaKey.StartsWith("calendar-deadline:", StringComparison.Ordinal) &&
                !await IsCalendarDeadlineCurrentAsync(updateScope.ServiceProvider, message, cancellationToken))
            {
                await store.MarkAsPublishedAsync(message.Id, leaseToken, _timeProvider.GetUtcNow(), cancellationToken);
                return;
            }

            IReadOnlyDictionary<string, string>? headers = null;
            if (!string.IsNullOrWhiteSpace(message.Headers))
            {
                try
                {
                    headers = JsonSerializer.Deserialize<Dictionary<string, string>>(message.Headers);
                }
                catch
                {
                    // Header parse failure không chặn xuất bản payload chính
                }
            }


            // Publish ngoài transaction lên Kafka broker và chờ ACK
            await _producer.ProduceRawAsync(
                message.Topic,
                message.KafkaKey,
                message.Payload,
                headers,
                cancellationToken);

            // Nếu tiến trình dừng sau ACK và trước khi lưu PublishedAt, broker có thể nhận lại
            // cùng MessageId. Consumer dùng ID đó để chống xử lý trùng.
            var now = DateTimeOffset.UtcNow;
            var success = await store.MarkAsPublishedAsync(message.Id, leaseToken, now, cancellationToken);

            if (!success)
            {
                _logger?.LogWarning(
                    "Outbox message {MessageId} đã publish nhưng mất lease token. Worker khác có thể đã claim lại.",
                    message.Id);
            }
            else
            {
                _logger?.LogDebug(
                    "Đã publish thành công Outbox message {MessageId} lên topic {Topic}.",
                    message.Id,
                    message.Topic);
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            var nextAttemptAt = RetryBackoffCalculator.CalculateNextAttemptAt(DateTimeOffset.UtcNow, message.RetryCount + 1);

            _logger?.LogWarning(
                ex,
                "Lỗi publish Outbox message {MessageId} lên topic {Topic} (Lần thử {Attempt}/10). Lên lịch thử lại lúc {NextAttemptAt}.",
                message.Id,
                message.Topic,
                message.RetryCount + 1,
                nextAttemptAt);

            await store.RecordFailureAsync(
                message.Id,
                leaseToken,
                ex.Message,
                nextAttemptAt,
                null,
                cancellationToken);
        }
    }

}
