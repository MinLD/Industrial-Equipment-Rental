using AdaptiveBackgroundProcessing;
using Dprental.ReviewService.Application.Kafka.Producers;
using Dprental.ReviewService.Domain.IRepositories;
using Microsoft.Extensions.Logging;

namespace Dprental.ReviewService.Application.Kafka.Workers;

public sealed class OutboxBatchProcessor(
    IOutboxRepository outboxRepo,
    IKafkaProducer producer,
    TimeProvider clock,
    ILogger<OutboxBatchProcessor> logger) : IBackgroundBatchProcessor
{
    public const string WorkerName = "review-outbox";
    private static readonly TimeSpan LeaseDuration = TimeSpan.FromSeconds(30);
    private readonly string _claimOwner = Guid.NewGuid().ToString("N");

    public async Task<BatchResult> ProcessAsync(int batchSize, CancellationToken cancellationToken)
    {
        var claimTime = clock.GetUtcNow();
        var messages = await outboxRepo.ClaimBatchAsync(
            _claimOwner, LeaseDuration, batchSize, claimTime, cancellationToken);

        foreach (var message in messages)
        {
            cancellationToken.ThrowIfCancellationRequested();
            var claimToken = message.ClaimToken.GetValueOrDefault();
            string? errorCode = null;
            try
            {
                using var publishTimeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                publishTimeout.CancelAfter(TimeSpan.FromSeconds(10));
                if (!await producer.ProduceAsync(message.Topic, message.PartitionKey, message.Payload, publishTimeout.Token))
                {
                    errorCode = "BROKER_NACK";
                }
            }
            catch (Exception error) when (!cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(error, "Kafka publish failed for outbox message {MessageId}", message.Id);
                errorCode = error.GetType().Name;
            }

            var now = clock.GetUtcNow();
            bool updated;
            if (errorCode is null)
            {
                updated = await outboxRepo.MarkProcessedAsync(message.Id, claimToken, _claimOwner, now, cancellationToken);
            }
            else
            {
                var nextAttempt = now.AddSeconds(Math.Min(60, Math.Pow(2, message.Attempts + 1)));
                updated = await outboxRepo.FailAttemptAsync(
                    message.Id, claimToken, _claimOwner, errorCode, nextAttempt, false, now, cancellationToken);
            }

            if (!updated)
            {
                logger.LogWarning("Lost claim before updating outbox message {MessageId}", message.Id);
            }
        }

        if (messages.Count == batchSize)
        {
            return new BatchResult(messages.Count, HasMoreReadyWork: true);
        }

        // Include rows that became eligible between the claim and deadline queries.
        var nextDueAt = await outboxRepo.GetNextDueAtAsync(claimTime, cancellationToken);
        return new BatchResult(messages.Count, HasMoreReadyWork: false, nextDueAt);
    }
}
