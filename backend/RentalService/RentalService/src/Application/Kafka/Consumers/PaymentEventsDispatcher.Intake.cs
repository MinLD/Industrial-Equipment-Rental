#pragma warning disable CA1848, CA1873
using System.Text.Json;
using Dprental.RentalService.Application.Kafka.Contracts;
using Dprental.RentalService.Application.Kafka.Events;
using Dprental.RentalService.Common;
using Dprental.RentalService.Common.Utils;
using Dprental.RentalService.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Dprental.RentalService.Application.Kafka.Consumers;

public sealed partial class PaymentEventsDispatcher
{
    public async Task<Result<KafkaIntakeDisposition>> ReceiveMessageAsync(
        string messageJson,
        string? topic = null,
        int? partition = null,
        long? offset = null,
        string? publicationProof = null,
        string? messageKey = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(messageJson))
        {
            var dlqResult = await RouteToDlqAsync(messageJson ?? string.Empty, "EMPTY_MESSAGE", "Message không được rỗng.", topic, partition, offset, null, cancellationToken);
            if (dlqResult.IsFailure)
            {
                return dlqResult.Error;
            }
            return KafkaIntakeDisposition.DlqStored;
        }

        DateTimeOffset utcNow = _timeProvider.GetUtcNow();
        JsonDocument doc;
        try
        {
            doc = JsonDocument.Parse(messageJson);
        }
        catch (JsonException ex)
        {
            _logger.LogWarning("JSON parse failure on payment event record [T:{Topic}, P:{Partition}, O:{Offset}]: {Error}", topic, partition, offset, ex.Message);
            var dlqResult = await RouteToDlqAsync(messageJson, "MALFORMED_JSON", ex.Message, topic, partition, offset, null, cancellationToken);
            if (dlqResult.IsFailure)
            {
                return dlqResult.Error;
            }
            return KafkaIntakeDisposition.DlqStored;
        }

        using (doc)
        {
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "MALFORMED_ROOT", "Root phải là JSON object.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            if (!root.TryGetProperty("messageType", out var msgTypeProp) ||
                msgTypeProp.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(msgTypeProp.GetString()))
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "MISSING_MESSAGE_TYPE", "Thiếu trường messageType hoặc kiểu dữ liệu không phải string.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            string messageType = msgTypeProp.GetString()!;

            if (!root.TryGetProperty("messageId", out var msgIdProp) ||
                msgIdProp.ValueKind != JsonValueKind.String ||
                !msgIdProp.TryGetGuid(out var messageId) ||
                messageId == Guid.Empty)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "MISSING_MESSAGE_ID", "Trường messageId bị thiếu hoặc không phải Guid hợp lệ.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            if (!root.TryGetProperty("version", out var versionProp) ||
                versionProp.ValueKind != JsonValueKind.Number ||
                !versionProp.TryGetInt32(out var version) ||
                version != KafkaContractSpec.CurrentEnvelopeVersion)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "UNSUPPORTED_VERSION", "Chỉ hỗ trợ envelope version 1.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            if (!root.TryGetProperty("producer", out var prodProp) ||
                prodProp.ValueKind != JsonValueKind.String)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "INVALID_PRODUCER", "Trường producer bị thiếu hoặc không phải string.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            string producer = prodProp.GetString()!;
            bool isPaymentProducer = string.Equals(producer, KafkaContractSpec.Producers.PaymentService, StringComparison.OrdinalIgnoreCase) ||
                                     string.Equals(producer, "payment-service", StringComparison.OrdinalIgnoreCase);
            bool isInventoryProducer = string.Equals(producer, KafkaContractSpec.Producers.InventoryService, StringComparison.OrdinalIgnoreCase) ||
                                       string.Equals(producer, "inventory-service", StringComparison.OrdinalIgnoreCase);

            if (!isPaymentProducer && !isInventoryProducer)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "INVALID_PRODUCER", $"Producer không hợp lệ: '{producer}'.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            if (!root.TryGetProperty("aggregateId", out var aggProp) ||
                aggProp.ValueKind != JsonValueKind.String ||
                string.IsNullOrWhiteSpace(aggProp.GetString()) ||
                !Guid.TryParse(aggProp.GetString(), out _))
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "INVALID_AGGREGATE_ID", "AggregateId phải là Guid hợp lệ.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            string aggregateId = aggProp.GetString()!;

            if (!root.TryGetProperty("occurredAt", out var occurredAtProp) ||
                occurredAtProp.ValueKind != JsonValueKind.String ||
                !DateTimeOffset.TryParse(occurredAtProp.GetString(), out var occurredAt) || occurredAt == default)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "INVALID_OCCURRED_AT", "OccurredAt must be a valid timestamp.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            if (!root.TryGetProperty("payload", out var payloadProp) || payloadProp.ValueKind != JsonValueKind.Object)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "INVALID_PAYLOAD", "Payload phải là JSON object.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }
            if (!payloadProp.TryGetProperty("rentalOrderId", out var payloadOrderProp) ||
                !payloadOrderProp.TryGetGuid(out var payloadOrderId) ||
                !Guid.TryParse(aggregateId, out Guid aggregateGuid) || aggregateGuid != payloadOrderId)
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "AGGREGATE_PAYLOAD_MISMATCH",
                    "AggregateId must equal payload RentalOrderId.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            string? correlationId = root.TryGetProperty("correlationId", out var corrProp) && corrProp.ValueKind == JsonValueKind.String ? corrProp.GetString() : null;
            Guid? causationId = root.TryGetProperty("causationId", out var causProp) && causProp.ValueKind == JsonValueKind.String && causProp.TryGetGuid(out var causGuid) ? causGuid : null;

            bool isPaymentEvent = string.Equals(messageType, KafkaContractSpec.EventTypes.InvoicePaid, StringComparison.OrdinalIgnoreCase) ||
                                  string.Equals(messageType, KafkaContractSpec.EventTypes.RefundCompleted, StringComparison.OrdinalIgnoreCase) ||
                                  string.Equals(messageType, KafkaContractSpec.EventTypes.RentalSettled, StringComparison.OrdinalIgnoreCase);
            bool isAllocationEvent = string.Equals(messageType, KafkaContractSpec.EventTypes.InventoryAllocationCommandSucceeded, StringComparison.OrdinalIgnoreCase) ||
                                     string.Equals(messageType, KafkaContractSpec.EventTypes.InventoryAllocationCommandRejected, StringComparison.OrdinalIgnoreCase) ||
                                     string.Equals(messageType, KafkaContractSpec.EventTypes.ReturnedUnitsApplied, StringComparison.OrdinalIgnoreCase) ||
                                     string.Equals(messageType, KafkaContractSpec.EventTypes.ReturnedUnitsRejected, StringComparison.OrdinalIgnoreCase);

            if ((isPaymentEvent && (!isPaymentProducer || topic is not null && !string.Equals(topic, _kafkaOptions.PaymentEventsTopic, StringComparison.Ordinal))) ||
                (isAllocationEvent && (!isInventoryProducer || topic is not null && !string.Equals(topic, _kafkaOptions.InventoryAllocationEventsTopic, StringComparison.Ordinal))))
            {
                var dlqRes = await RouteToDlqAsync(messageJson, "PRODUCER_TOPIC_MISMATCH",
                    "MessageType, producer và topic không khớp contract.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            if (!isPaymentEvent && !isAllocationEvent)
            {
                _logger.LogInformation("Ignored unhandled event type: {Type}", messageType);
                return Result.Success(KafkaIntakeDisposition.Ignored);
            }

            if (isPaymentEvent)
            {
                var proofResult = PaymentPublicationProofVerifier.Verify(messageJson, publicationProof, topic, messageKey, _kafkaOptions, utcNow);
                if (proofResult.IsFailure && proofResult.Error.Code != "PAYMENT_PROOF_KEY_UNAVAILABLE")
                {
                    var dlqResult = await RouteToDlqAsync(messageJson, proofResult.Error.Code, proofResult.Error.Message,
                        topic, partition, offset, null, cancellationToken);
                    return dlqResult.IsFailure ? dlqResult.Error : KafkaIntakeDisposition.DlqStored;
                }
            }

            // Chuẩn hóa thứ tự thuộc tính JSON để so nội dung; MessageId trùng nhưng payload khác phải đi DLQ.
            string canonicalNew = CanonicalJson.Normalize(messageJson);
            string fingerprint = ComputeSha256Hex(canonicalNew);

            var existing = await _inboxRepository.GetByMessageIdAsync(messageId, cancellationToken);
            if (existing != null)
            {
                if (string.Equals(existing.MessageType, messageType, StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(existing.Producer, producer, StringComparison.OrdinalIgnoreCase) &&
                    string.Equals(existing.AggregateId, aggregateId, StringComparison.OrdinalIgnoreCase) &&
                    CanonicalJson.AreEquivalent(existing.Payload, messageJson))
                {
                    _logger.LogInformation("Idempotent duplicate Kafka payment event {MessageId} matched existing inbox", messageId);
                    return Result.Success(KafkaIntakeDisposition.Duplicate);
                }

                _logger.LogWarning("Conflicting Kafka payment event for messageId {MessageId}. Routing to DLQ.", messageId);
                var dlqRes = await RouteToDlqAsync(messageJson, "MESSAGE_CONFLICT", "MessageId đã tồn tại với nội dung mâu thuẫn.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }

            var inboxMessage = new RentalInboxMessage(
                Guid.NewGuid(),
                messageId,
                messageType,
                producer,
                aggregateId,
                correlationId,
                causationId,
                messageJson,
                utcNow,
                fingerprint,
                topic,
                partition,
                offset);

            if (isPaymentEvent) inboxMessage.AssignPublicationProof(publicationProof, messageKey ?? aggregateId);

            try
            {
                await _inboxRepository.AddAsync(inboxMessage, cancellationToken);
                await _unitOfWork.SaveChangesAsync(cancellationToken);
                _logger.LogInformation("Persisted inbox message {MessageId} (Type: {Type}, Aggregate: {AggregateId})",
                    messageId, messageType, aggregateId);
                return Result.Success(KafkaIntakeDisposition.InboxStored);
            }
            catch (DbUpdateException ex) when (IsUniqueConstraintViolation(ex))
            {
                _unitOfWork.DiscardChanges();
                var reloaded = await _inboxRepository.GetByMessageIdAsync(messageId, cancellationToken);
                if (reloaded != null &&
                    string.Equals(reloaded.MessageType, messageType, StringComparison.OrdinalIgnoreCase) &&
                    CanonicalJson.AreEquivalent(reloaded.Payload, messageJson))
                {
                    return Result.Success(KafkaIntakeDisposition.Duplicate);
                }

                var dlqRes = await RouteToDlqAsync(messageJson, "MESSAGE_CONFLICT", "Xung đột khóa MessageId trên database.", topic, partition, offset, null, cancellationToken);
                if (dlqRes.IsFailure) return dlqRes.Error;
                return KafkaIntakeDisposition.DlqStored;
            }
            catch (Exception ex)
            {
                _unitOfWork.DiscardChanges();
                _logger.LogError(ex, "Database persistence error while saving Inbox message {MessageId}", messageId);
                return Error.Failure("INBOX_PERSISTENCE_FAILED", ex.Message);
            }
        }
    }

    // Giai đoạn nghiệp vụ do InboxProcessingWorker gọi: kiểm tra lịch retry, lấy khóa và đọc lại Inbox.
    // Handler Staged chuẩn bị thay đổi; dispatcher quyết định commit, rollback, retry hoặc đưa DLQ.
}
