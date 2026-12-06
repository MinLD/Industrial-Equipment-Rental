#pragma warning disable CA1848, CA1873
using System.Text.Json;
using Dprental.RentalService.Application.DTOs.Payment;
using Dprental.RentalService.Application.Hubs;
using Dprental.RentalService.Application.Kafka.Contracts;
using Dprental.RentalService.Application.Kafka.Events;
using Dprental.RentalService.Common;
using Dprental.RentalService.Domain.Entities;
using Microsoft.Extensions.Logging;

namespace Dprental.RentalService.Application.Kafka.Consumers;

public sealed partial class PaymentEventsDispatcher
{
    private async Task<Result<bool>> ProcessPaymentEventAsync(
        RentalInboxMessage msg, RentalOrder order, DateTimeOffset utcNow, CancellationToken cancellationToken)
    {
        // Kiểm tra lại proof đã lưu trước khi áp dụng tiền/trạng thái, kể cả khi message đã qua intake.
        // Thiếu key tạm thời được retry để chờ đồng bộ luân chuyển khóa; proof không hợp lệ phải đi DLQ.
        if (msg.MessageType is "InvoicePaid" or "RefundCompleted" or "RentalSettled")
        {
            var proofResult = PaymentPublicationProofVerifier.Verify(msg.Payload, msg.PublicationProofJson,
                msg.KafkaTopic, msg.KafkaMessageKey, _kafkaOptions, utcNow);
            if (proofResult.IsSuccess)
            {
                using var envelope = JsonDocument.Parse(msg.Payload);
                var root = envelope.RootElement;
                bool inboxBindingMatches = root.GetProperty("messageId").GetGuid() == msg.MessageId &&
                    string.Equals(root.GetProperty("messageType").GetString(), msg.MessageType, StringComparison.Ordinal) &&
                    string.Equals(root.GetProperty("aggregateId").GetString(), msg.AggregateId, StringComparison.Ordinal) &&
                    (string.Equals(root.GetProperty("producer").GetString(), KafkaContractSpec.Producers.PaymentService, StringComparison.OrdinalIgnoreCase) ||
                     string.Equals(root.GetProperty("producer").GetString(), "payment-service", StringComparison.OrdinalIgnoreCase));
                if (!inboxBindingMatches)
                    proofResult = Error.Validation("PAYMENT_PROOF_INBOX_METADATA_MISMATCH", "Stored inbox metadata differs from signed event envelope.");
            }
            if (proofResult.IsFailure)
            {
                if (proofResult.Error.Code == "PAYMENT_PROOF_KEY_UNAVAILABLE" && msg.RetryCount < 9)
                {
                    msg.MarkFailed(proofResult.Error.Message, utcNow.AddSeconds(Math.Min(60, Math.Pow(2, msg.RetryCount))));
                    _inboxRepository.Update(msg);
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    return proofResult.Error;
                }
                return await DeadLetterInboxAsync(msg.Id, proofResult.Error.Code, proofResult.Error.Message, cancellationToken);
            }
        }

        Error failure;
        if (string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.InvoicePaid, StringComparison.OrdinalIgnoreCase))
        {
            KafkaMessageEnvelope<InvoicePaidPayload>? envelope;
            try
            {
                envelope = JsonSerializer.Deserialize<KafkaMessageEnvelope<InvoicePaidPayload>>(msg.Payload, JsonOptions);
            }
            catch (Exception ex)
            {
                _logger.LogWarning("Failed to deserialize stored InvoicePaid envelope {MessageId}: {Error}", msg.MessageId, ex.Message);
                await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
                try
                {
                    msg.MarkDeadLettered(ex.Message);
                    _inboxRepository.Update(msg);
                    var dlqRes = await RouteToDlqAsync(msg.Payload, "DESERIALIZATION_FAILED", ex.Message, msg.KafkaTopic, msg.KafkaPartition, msg.KafkaOffset, msg.Id, cancellationToken);
                    if (dlqRes.IsFailure)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return dlqRes.Error;
                    }
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return Error.Validation("DESERIALIZATION_FAILED", "Không thể deserialize stored InvoicePaid envelope.");
                }
                catch (Exception tex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return Error.Failure("DLQ_TRANSACTION_FAILED", tex.Message);
                }
            }

            if (envelope == null || envelope.Payload == null)
            {
                await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
                try
                {
                    msg.MarkDeadLettered("Stored InvoicePaid envelope or payload is null.");
                    _inboxRepository.Update(msg);
                    var dlqRes = await RouteToDlqAsync(msg.Payload, "DESERIALIZATION_FAILED", "Stored envelope is null", msg.KafkaTopic, msg.KafkaPartition, msg.KafkaOffset, msg.Id, cancellationToken);
                    if (dlqRes.IsFailure)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return dlqRes.Error;
                    }
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return Error.Validation("DESERIALIZATION_FAILED", "Stored envelope is null.");
                }
                catch (Exception tex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return Error.Failure("DLQ_TRANSACTION_FAILED", tex.Message);
                }
            }
            var applyResult = await ApplyStagedPaymentEventAsync(msg, order,
                () => _paymentWorkflowService.ApplyInvoicePaidStagedAsync(order, envelope, msg, cancellationToken),
                cancellationToken);
            if (applyResult.IsSuccess) return Result.Success(true);
            failure = applyResult.Error;
        }
        else if (string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.RefundCompleted, StringComparison.OrdinalIgnoreCase))
        {
            KafkaMessageEnvelope<RefundCompletedPayload>? envelope;
            try
            {
                envelope = JsonSerializer.Deserialize<KafkaMessageEnvelope<RefundCompletedPayload>>(msg.Payload, JsonOptions);
            }
            catch (Exception ex)
            {
                _logger.LogWarning("Failed to deserialize stored RefundCompleted envelope {MessageId}: {Error}", msg.MessageId, ex.Message);
                await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
                try
                {
                    msg.MarkDeadLettered(ex.Message);
                    _inboxRepository.Update(msg);
                    var dlqRes = await RouteToDlqAsync(msg.Payload, "DESERIALIZATION_FAILED", ex.Message, msg.KafkaTopic, msg.KafkaPartition, msg.KafkaOffset, msg.Id, cancellationToken);
                    if (dlqRes.IsFailure)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return dlqRes.Error;
                    }
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return Error.Validation("DESERIALIZATION_FAILED", "Không thể deserialize stored RefundCompleted envelope.");
                }
                catch (Exception tex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return Error.Failure("DLQ_TRANSACTION_FAILED", tex.Message);
                }
            }

            if (envelope == null || envelope.Payload == null)
            {
                await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
                try
                {
                    msg.MarkDeadLettered("Stored RefundCompleted envelope or payload is null.");
                    _inboxRepository.Update(msg);
                    var dlqRes = await RouteToDlqAsync(msg.Payload, "DESERIALIZATION_FAILED", "Stored envelope is null", msg.KafkaTopic, msg.KafkaPartition, msg.KafkaOffset, msg.Id, cancellationToken);
                    if (dlqRes.IsFailure)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return dlqRes.Error;
                    }
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return Error.Validation("DESERIALIZATION_FAILED", "Stored envelope is null.");
                }
                catch (Exception tex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return Error.Failure("DLQ_TRANSACTION_FAILED", tex.Message);
                }
            }

            var applyResult = await ApplyStagedEventAsync(msg, order,
                () => _refundCompletedConsumer.ApplyRefundCompletedStagedAsync(order, envelope!, msg, cancellationToken), cancellationToken);
            if (applyResult.IsSuccess) return Result.Success(true);
            failure = applyResult.Error;
        }
        else if (string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.RentalSettled, StringComparison.OrdinalIgnoreCase))
        {
            KafkaMessageEnvelope<RentalSettledPayload>? envelope = null;
            try { envelope = JsonSerializer.Deserialize<KafkaMessageEnvelope<RentalSettledPayload>>(msg.Payload, JsonOptions); }
            catch (JsonException) { /* The shared failure path writes a DLQ record. */ }
            if (envelope?.Payload is null)
            {
                failure = Error.Validation("DESERIALIZATION_FAILED", "Invalid RentalSettled event payload.");
            }
            else
            {
                var applyResult = await ApplyStagedEventAsync(msg, order,
                    () => _rentalSettledConsumer.ApplyRentalSettledStagedAsync(order, envelope, msg, cancellationToken), cancellationToken);
                if (applyResult.IsSuccess) return Result.Success(true);
                failure = applyResult.Error;
            }
        }
        else
        {
            msg.MarkProcessed(utcNow);
            _inboxRepository.Update(msg);
            await _unitOfWork.SaveChangesAsync(cancellationToken);
            return Result.Success(true);
        }

        bool isRetryable = failure.Code is "INVOICE_NOT_ATTACHED" or "ORDER_NOT_FOUND" or "INVENTORY_CLOSURE_PENDING";
        if (isRetryable && msg.RetryCount < 9)
        {
            double baseDelay = Math.Min(60, Math.Pow(2, msg.RetryCount));
            int jitterMs = Random.Shared.Next(0, 1000);
            DateTimeOffset nextRetry = utcNow.AddSeconds(baseDelay).AddMilliseconds(jitterMs);

            msg.MarkFailed(failure.Message, nextRetry);
            _inboxRepository.Update(msg);
            await _unitOfWork.SaveChangesAsync(cancellationToken);
            return failure;
        }
        else
        {
            await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
            try
            {
                msg.MarkDeadLettered(failure.Message);
                _inboxRepository.Update(msg);
                var dlqRes = await RouteToDlqAsync(msg.Payload, failure.Code, failure.Message, msg.KafkaTopic, msg.KafkaPartition, msg.KafkaOffset, msg.Id, cancellationToken);
                if (dlqRes.IsFailure)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return dlqRes.Error;
                }
                await _unitOfWork.SaveChangesAsync(cancellationToken);
                await tx.CommitAsync(cancellationToken);
                return failure;
            }
            catch (Exception ex)
            {
                await tx.RollbackAsync(cancellationToken);
                _unitOfWork.DiscardChanges();
                _logger.LogError(ex, "Failed to persist DLQ and DeadLettered status for inbox message {Id}", msg.Id);
                return Error.Failure("DLQ_PERSISTENCE_FAILED", ex.Message);
            }
        }
    }

    private async Task<Result> ApplyStagedPaymentEventAsync(
        RentalInboxMessage message,
        RentalOrder order,
        Func<Task<Result<PaymentApplyResult>>> apply,
        CancellationToken cancellationToken)
    {
        await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            Result<PaymentApplyResult> result = await apply();
            if (result.IsFailure)
            {
                await tx.RollbackAsync(cancellationToken);
                _unitOfWork.DiscardChanges();
                return result.Error;
            }

            DateTimeOffset now = _timeProvider.GetUtcNow();
            message.MarkProcessed(now);
            _inboxRepository.Update(message);
            if (result.Value.Changed)
            {
                await _orderRepository.UpdateAsync(order, cancellationToken);
            }
            await _unitOfWork.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);

            if (_notifier != null && result.Value.Metadata is { } meta)
            {
                if (meta.RenterNotification is { } renterNote)
                {
                    await _notifier.NotifyRenterOrderChangedAsync(order.RenterId, renterNote, cancellationToken);
                }

                foreach (var (supplierId, supplierNote) in meta.SupplierNotifications)
                {
                    await _notifier.NotifySupplierSubOrderChangedAsync(supplierId, supplierNote, cancellationToken);
                }
            }
            return Result.Success();
        }
        catch
        {
            await tx.RollbackAsync(cancellationToken);
            _unitOfWork.DiscardChanges();
            throw;
        }
    }

    private async Task<Result> ApplyStagedEventAsync(
        RentalInboxMessage message,
        RentalOrder order,
        Func<Task<Result<bool>>> apply,
        CancellationToken cancellationToken)
    {
        await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
        try
        {
            Result<bool> result = await apply();
            if (result.IsFailure)
            {
                await tx.RollbackAsync(cancellationToken);
                _unitOfWork.DiscardChanges();
                return result.Error;
            }

            DateTimeOffset now = _timeProvider.GetUtcNow();
            message.MarkProcessed(now);
            _inboxRepository.Update(message);
            if (result.Value)
            {
                await _orderRepository.UpdateAsync(order, cancellationToken);
            }
            await _unitOfWork.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);

            if (result.Value && _notifier != null)
            {
                if (string.Equals(message.MessageType, KafkaContractSpec.EventTypes.RefundCompleted, StringComparison.OrdinalIgnoreCase))
                {
                    await _notifier.NotifyRenterOrderChangedAsync(
                        order.RenterId,
                        new RenterOrderChangedNotification(
                            Guid.NewGuid(),
                            order.Id,
                            order.Version,
                            OrderChangeTypes.RefundChanged,
                            now),
                        cancellationToken);
                }
                else if (string.Equals(message.MessageType, KafkaContractSpec.EventTypes.RentalSettled, StringComparison.OrdinalIgnoreCase))
                {
                    await _notifier.NotifyRenterOrderChangedAsync(
                        order.RenterId,
                        new RenterOrderChangedNotification(
                            Guid.NewGuid(),
                            order.Id,
                            order.Version,
                            OrderChangeTypes.SettlementChanged,
                            now),
                        cancellationToken);

                    try
                    {
                        using var doc = JsonDocument.Parse(message.Payload);
                        if (doc.RootElement.TryGetProperty("payload", out var payloadElem))
                        {
                            Guid rentalItemId = payloadElem.TryGetProperty("rentalItemId", out var riProp) && riProp.TryGetGuid(out var ri) ? ri : Guid.Empty;
                            var item = order.Items.FirstOrDefault(i => i.Id == rentalItemId);
                            if (item != null)
                            {
                                var subOrder = order.SubOrders.FirstOrDefault(s => s.SupplierId == item.SupplierId);
                                if (subOrder != null)
                                {
                                    await _notifier.NotifySupplierSubOrderChangedAsync(
                                        item.SupplierId,
                                        new SupplierSubOrderChangedNotification(
                                            Guid.NewGuid(),
                                            order.Id,
                                            subOrder.Id,
                                            order.Version,
                                            OrderChangeTypes.SettlementChanged,
                                            now),
                                        cancellationToken);
                                }
                            }
                        }
                    }
                    catch
                    {
                        // Không dựng được dữ liệu thông báo; bỏ riêng thông báo này, không thay đổi kết quả nghiệp vụ đã lưu.
                    }
                }
            }
            return Result.Success();
        }
        catch
        {
            await tx.RollbackAsync(cancellationToken);
            _unitOfWork.DiscardChanges();
            throw;
        }
    }
}
