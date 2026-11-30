using AdaptiveBackgroundProcessing;
using Dprental.NotificationService.Application.Email.Services;

namespace Dprental.NotificationService.Application.Email.Workers;

public sealed class EmailDeliveryWorker(IEmailDeliveryService deliveryService) : IBackgroundBatchProcessor
{
    private readonly string _workerId = $"worker_{Guid.NewGuid():N}";

    public async Task<BatchResult> ProcessAsync(int batchSize, CancellationToken cancellationToken)
    {
        int claimed = await deliveryService.DeliverPendingJobsAsync(_workerId, cancellationToken);
        return new BatchResult(claimed, claimed > 0);
    }
}
