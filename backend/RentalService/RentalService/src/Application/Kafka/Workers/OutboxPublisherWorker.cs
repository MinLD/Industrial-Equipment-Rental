using AdaptiveBackgroundProcessing;
#pragma warning disable CA1848, CA1873
using Confluent.Kafka;
using Dprental.RentalService.Application.Kafka.Configuration;
using Dprental.RentalService.Application.Kafka.Producers;
using Dprental.RentalService.Domain.IRepositories;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dprental.RentalService.Application.Kafka.Workers;

/// <remarks>
/// Luồng gửi: đọc Outbox đã commit → claim từng bản tin bằng lease → gửi qua transport → chờ broker xác nhận Persisted
/// → đánh dấu Published bằng claim token. Lỗi được ghi lại với lịch retry hoặc trạng thái DeadLettered trong Outbox.
/// Broker nhận rồi process dừng trước khi đánh dấu có thể làm gửi lại; phía nhận vẫn cần chống xử lý trùng.
/// </remarks>
public sealed class OutboxPublisherWorker : IBackgroundBatchProcessor
{
    public const string WorkerName = "outbox";

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<OutboxPublisherWorker> _logger;
    private readonly KafkaOptions _options;
    private readonly IKafkaProducerTransport? _transport;

    [ActivatorUtilitiesConstructor]
    public OutboxPublisherWorker(
        IServiceScopeFactory scopeFactory,
        IOptions<KafkaOptions> options,
        ILogger<OutboxPublisherWorker> logger,
        IKafkaProducerTransport? transport = null)
    {
        _scopeFactory = scopeFactory ?? throw new ArgumentNullException(nameof(scopeFactory));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
        _options = options?.Value ?? new KafkaOptions();
        _transport = transport;
    }

    /// <summary>
    /// Xử lý tối đa MaxBatchPerRound bản tin mỗi vòng, claim từng bản tin ngay trước khi gửi
    /// để tránh giữ lease của cả batch trong lúc chờ broker.
    /// Khi Kafka tắt, không claim, không tăng retry và không thay đổi backlog Outbox.
    /// </summary>
    public async Task<BatchResult> ProcessAsync(int batchSize, CancellationToken cancellationToken)
    {
        if (!_options.Enabled)
        {
            return new BatchResult(0, false);
        }

        var scanStartedAt = DateTimeOffset.UtcNow;
        int maxMessages = batchSize;
        int claimedCount = 0;
        int publishedCount = 0;
        int failuresRecorded = 0;
        var leaseDuration = TimeSpan.FromSeconds(Math.Max(5, _options.LeaseDurationSeconds));

        for (int i = 0; i < maxMessages; i++)
        {
            if (cancellationToken.IsCancellationRequested)
            {
                break;
            }

            using var scope = _scopeFactory.CreateScope();
            var outboxRepository = scope.ServiceProvider.GetRequiredService<IOutboxRepository>();
            string claimToken = Guid.NewGuid().ToString("N");

            // Claim đúng một bản tin ngay trước khi gửi; claim token bảo vệ quyền cập nhật kết quả.
            var msg = await outboxRepository.ClaimNextPendingAsync(claimToken, leaseDuration, cancellationToken);
            if (msg == null)
            {
                // Không còn bản tin đủ điều kiện để claim trong vòng này.
                break;
            }

            claimedCount++;
            try
            {
                // Kiểm tra lease trước khi gửi; hết hạn thì worker khác có thể đã nhận quyền xử lý.
                DateTimeOffset nowUtc = DateTimeOffset.UtcNow;
                if (msg.LockedUntilUtc == null || msg.LockedUntilUtc <= nowUtc)
                {
                    _logger.LogWarning("Outbox message {MessageId} lease expired before publish could start.", msg.Id);
                    continue;
                }

                if (_transport == null)
                {
                    throw new InvalidOperationException("Kafka producer transport chưa được cấu hình hoặc không kết nối được broker.");
                }

                using var publishCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                publishCts.CancelAfter(TimeSpan.FromSeconds(Math.Max(1, _options.DeliveryTimeoutSeconds)));

                var deliveryResult = await _transport.ProduceAsync(
                    msg.Topic,
                    msg.PartitionKey,
                    msg.Payload,
                    publishCts.Token);

                if (deliveryResult.Status != PersistenceStatus.Persisted)
                {
                    throw new InvalidOperationException($"Kafka broker chưa xác nhận persist message: {deliveryResult.Status}");
                }

                // Chỉ đánh dấu Published sau xác nhận broker và khi claim vẫn còn hợp lệ.
                // Nếu broker đã nhận nhưng không lưu được dấu Published, lần sau có thể gửi lại cùng bản tin.
                bool published = await outboxRepository.MarkPublishedAsync(msg.Id, claimToken, DateTimeOffset.UtcNow, cancellationToken);
                if (published)
                {
                    publishedCount++;
                }
                else
                {
                    _logger.LogWarning("Outbox message {MessageId} lease expired or was reclaimed before completion could be saved.", msg.Id);
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                _logger.LogInformation("Outbox publisher process cancelled during host shutdown.");
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to publish outbox message {MessageId}", msg.Id);

                string targetStatus;
                if (IsPermanentError(ex))
                {
                    targetStatus = "DeadLettered";
                }
                else if (IsTransientError(ex))
                {
                    targetStatus = "Pending";
                }
                else
                {
                    targetStatus = msg.RetryCount + 1 >= 10 ? "DeadLettered" : "Pending";
                }

                int safeExponent = Math.Clamp(msg.RetryCount, 0, 6);
                double baseDelay = Math.Min(60, Math.Pow(2, safeExponent));
                int jitterMs = Random.Shared.Next(0, 1000);
                DateTimeOffset? nextRetry = targetStatus == "DeadLettered"
                    ? null
                    : DateTimeOffset.UtcNow.AddSeconds(baseDelay).AddMilliseconds(jitterMs);

                if (await outboxRepository.RecordFailureAsync(
                    msg.Id,
                    claimToken,
                    ex.Message,
                    DateTimeOffset.UtcNow,
                    nextRetry,
                    targetStatus,
                    cancellationToken))
                {
                    failuresRecorded++;
                }
            }
        }

        bool hasMore = claimedCount == maxMessages && publishedCount + failuresRecorded > 0;
        using var nextDueScope = _scopeFactory.CreateScope();
        var nextDue = hasMore || cancellationToken.IsCancellationRequested ? null
            : await nextDueScope.ServiceProvider.GetRequiredService<IOutboxRepository>()
                .GetNextDueAtAsync(scanStartedAt, cancellationToken);
        return new BatchResult(claimedCount, hasMore, nextDue)
        {
            CompletedCount = publishedCount,
            FailedCount = failuresRecorded
        };
    }

    private static bool IsTransientError(Exception ex)
    {
        return ex is Confluent.Kafka.KafkaException kEx && !kEx.Error.IsFatal && !kEx.Error.IsLocalError ||
               ex is TimeoutException ||
               ex is System.Net.Sockets.SocketException ||
               ex is System.IO.IOException ||
               ex.Message.Contains("broker", StringComparison.OrdinalIgnoreCase) ||
               ex.Message.Contains("timeout", StringComparison.OrdinalIgnoreCase) ||
               ex.Message.Contains("chưa xác nhận persist", StringComparison.OrdinalIgnoreCase) ||
               ex.Message.Contains("chưa được cấu hình", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsPermanentError(Exception ex)
    {
        return ex is System.Text.Json.JsonException ||
               ex is InvalidDataException ||
               ex is FormatException ||
               (ex is Confluent.Kafka.KafkaException kEx && (kEx.Error.Code == Confluent.Kafka.ErrorCode.TopicException || kEx.Error.Code == Confluent.Kafka.ErrorCode.TopicAuthorizationFailed || kEx.Error.Code == Confluent.Kafka.ErrorCode.GroupAuthorizationFailed));
    }
}
