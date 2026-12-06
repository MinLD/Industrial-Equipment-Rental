#pragma warning disable CA1848, CA1873
using Dprental.RentalService.Application.Kafka.Configuration;
using Dprental.RentalService.Application.Kafka.Consumers;
using Dprental.RentalService.Domain.IRepositories;
using Microsoft.Extensions.DependencyInjection;
using AdaptiveBackgroundProcessing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dprental.RentalService.Application.Kafka.Workers;

/// <remarks>
/// Luồng xử lý sau tiếp nhận: lấy tối đa 50 Inbox đến lịch retry → tạo scope riêng cho từng bản tin → gọi dispatcher.
/// Worker này đọc database, không đọc broker và không commit offset Kafka. Dispatcher sở hữu khóa và transaction nghiệp vụ.
/// </remarks>
public sealed class InboxProcessingWorker : IBackgroundBatchProcessor
{
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<InboxProcessingWorker> _logger;
    private readonly KafkaOptions _kafkaOptions;
    public const string WorkerName = "inbox";

    [ActivatorUtilitiesConstructor]
    public InboxProcessingWorker(
        IServiceScopeFactory scopeFactory,
        IOptions<KafkaOptions> options,
        ILogger<InboxProcessingWorker> logger)
    {
        _scopeFactory = scopeFactory ?? throw new ArgumentNullException(nameof(scopeFactory));
        _logger = logger ?? throw new ArgumentNullException(nameof(logger));
        _kafkaOptions = options?.Value ?? new KafkaOptions();
    }

    // Đọc danh sách ứng viên bằng scope ngắn, sau đó mỗi message dùng scope riêng.
    // Dispatcher kiểm tra lại dưới khóa nên danh sách này không phải quyền sở hữu độc quyền bản tin.
    public async Task<BatchResult> ProcessAsync(int batchSize, CancellationToken cancellationToken)
    {
        if (!_kafkaOptions.Enabled)
        {
            return new BatchResult(0, false);
        }

        DateTimeOffset utcNow = DateTimeOffset.UtcNow;
        using var scope = _scopeFactory.CreateScope();
        var inboxRepository = scope.ServiceProvider.GetRequiredService<IInboxRepository>();
        var descriptors = await inboxRepository.GetPendingRetryDescriptorsAsync(utcNow, batchSize, cancellationToken);

        if (descriptors.Count > 0)
        {
            _logger.LogInformation("InboxProcessingWorker processing {Count} pending inbox messages", descriptors.Count);
        }

        int processed = 0;
        foreach (var descriptor in descriptors)
        {
            try
            {
                using var messageScope = _scopeFactory.CreateScope();
                var dispatcher = messageScope.ServiceProvider.GetRequiredService<IPaymentEventsDispatcher>();
                var result = await dispatcher.ProcessInboxMessageAsync(descriptor.Id, cancellationToken);
                if (result.IsSuccess && result.Value)
                {
                    processed++;
                }
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Lỗi xử lý Inbox message {Id}", descriptor.Id);
            }
        }

        bool hasMore = processed > 0 && descriptors.Count == batchSize;
        var nextDue = hasMore ? null : await inboxRepository.GetNextDueAtAsync(utcNow, cancellationToken);
        return new BatchResult(processed, hasMore, nextDue) { CompletedCount = processed };
    }
}
