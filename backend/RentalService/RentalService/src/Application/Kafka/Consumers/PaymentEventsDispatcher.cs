using Dprental.RentalService.Application.DTOs.Payment;
using Dprental.RentalService.Application.Hubs;
#pragma warning disable CA1848, CA1873
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Dprental.RentalService.Application.IServices.Integration;
using Dprental.RentalService.Application.IServices.Payments;
using Dprental.RentalService.Application.Kafka.Configuration;
using Dprental.RentalService.Application.Kafka.Contracts;
using Dprental.RentalService.Application.Kafka.Events;
using Dprental.RentalService.Application.Kafka.Producers;
using Dprental.RentalService.Common;
using Dprental.RentalService.Common.Utils;
using Dprental.RentalService.Domain.Entities;
using Dprental.RentalService.Domain.IRepositories;
using Dprental.RentalService.Application.DTOs.Checkout;
using Dprental.RentalService.Application.DTOs.Inventory;
using Dprental.RentalService.Application.IServices.Checkout;
using Dprental.RentalService.Application.Services.Checkout;
using Dprental.RentalService.Common.Enums;
using Microsoft.EntityFrameworkCore;
using Dprental.RentalService.Application.Services.Operations;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Dprental.RentalService.Application.Kafka.Consumers;

/// <remarks>
/// Điểm điều phối nhận sự kiện Payment và Inventory, gồm hai giai đoạn độc lập.
/// ReceiveMessageAsync kiểm tra envelope/topic/producer, proof Payment và trùng lặp, rồi lưu Inbox hoặc bản tin DLQ qua Outbox.
/// ProcessInboxMessageAsync khóa và đọc lại dữ liệu, chọn handler, lưu thay đổi nghiệp vụ cùng Inbox/Outbox.
/// Consumer commit offset sau tiếp nhận an toàn; nghiệp vụ có thể vẫn đang chờ InboxProcessingWorker xử lý hoặc retry.
/// </remarks>
public sealed partial class PaymentEventsDispatcher : IPaymentEventsDispatcher
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly IInboxRepository _inboxRepository;
    private readonly IRentalOrderRepository _orderRepository;
    private readonly IOrderLockManager _lockManager;
    private readonly IPaymentWorkflowService _paymentWorkflowService;
    private readonly IRefundCompletedConsumer _refundCompletedConsumer;
    private readonly IRentalSettledConsumer _rentalSettledConsumer;
    private readonly IKafkaOutboxWriter _outboxWriter;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<PaymentEventsDispatcher> _logger;
    private readonly KafkaOptions _kafkaOptions;
    private readonly IRentalCheckoutOperationRepository? _checkoutOperationRepo;
    private readonly IInventoryAllocationResultHandler _allocationResultHandler;
    private readonly InventoryReturnResultHandler? _inventoryReturnResultHandler;
    private readonly IOrderHubNotifier? _notifier;
    [ActivatorUtilitiesConstructor]
    public PaymentEventsDispatcher(
        IInboxRepository inboxRepository,
        IRentalOrderRepository orderRepository,
        IOrderLockManager lockManager,
        IPaymentWorkflowService paymentWorkflowService,
        IRefundCompletedConsumer refundCompletedConsumer,
        IKafkaOutboxWriter outboxWriter,
        IUnitOfWork unitOfWork,
        IInventoryAllocationResultHandler allocationResultHandler,
        IOptions<KafkaOptions> kafkaOptions,
        IRentalCheckoutOperationRepository? checkoutOperationRepo = null,
        ILogger<PaymentEventsDispatcher>? logger = null,
        TimeProvider? timeProvider = null,
        IRentalSettledConsumer? rentalSettledConsumer = null,
        InventoryReturnResultHandler? inventoryReturnResultHandler = null,
        IOrderHubNotifier? notifier = null)
    {
        _inboxRepository = inboxRepository ?? throw new ArgumentNullException(nameof(inboxRepository));
        _orderRepository = orderRepository ?? throw new ArgumentNullException(nameof(orderRepository));
        _lockManager = lockManager ?? throw new ArgumentNullException(nameof(lockManager));
        _paymentWorkflowService = paymentWorkflowService ?? throw new ArgumentNullException(nameof(paymentWorkflowService));
        _refundCompletedConsumer = refundCompletedConsumer ?? throw new ArgumentNullException(nameof(refundCompletedConsumer));
        _outboxWriter = outboxWriter ?? throw new ArgumentNullException(nameof(outboxWriter));
        _unitOfWork = unitOfWork ?? throw new ArgumentNullException(nameof(unitOfWork));
        _allocationResultHandler = allocationResultHandler ?? throw new ArgumentNullException(nameof(allocationResultHandler));
        _checkoutOperationRepo = checkoutOperationRepo;
        _kafkaOptions = kafkaOptions?.Value ?? new KafkaOptions();
        _logger = logger ?? Microsoft.Extensions.Logging.Abstractions.NullLogger<PaymentEventsDispatcher>.Instance;
        _timeProvider = timeProvider ?? TimeProvider.System;
        _rentalSettledConsumer = rentalSettledConsumer ?? new Dprental.RentalService.Application.Services.Integration.RentalSettledConsumer(
            new RentalEventProducer(outboxWriter, Microsoft.Extensions.Options.Options.Create(_kafkaOptions), _timeProvider), _timeProvider);
        _inventoryReturnResultHandler = inventoryReturnResultHandler;
        _notifier = notifier;
    }

    internal PaymentEventsDispatcher(
        IInboxRepository inboxRepository,
        IRentalOrderRepository orderRepository,
        IOrderLockManager lockManager,
        IPaymentWorkflowService paymentWorkflowService,
        IRefundCompletedConsumer refundCompletedConsumer,
        IKafkaOutboxWriter outboxWriter,
        IUnitOfWork unitOfWork,
        IOptions<KafkaOptions> kafkaOptions,
        ILogger<PaymentEventsDispatcher>? logger = null,
        TimeProvider? timeProvider = null)
        : this(
            inboxRepository,
            orderRepository,
            lockManager,
            paymentWorkflowService,
            refundCompletedConsumer,
            outboxWriter,
            unitOfWork,
            new InventoryAllocationResultHandler(orderRepository, unitOfWork, lockManager, timeProvider),
            kafkaOptions,
            null,
            logger,
            timeProvider)
    {
    }

    internal PaymentEventsDispatcher(
        IInboxRepository inboxRepository,
        IRentalOrderRepository orderRepository,
        IOrderLockManager lockManager,
        IPaymentWorkflowService paymentWorkflowService,
        IRefundCompletedConsumer refundCompletedConsumer,
        IKafkaOutboxWriter outboxWriter,
        IUnitOfWork unitOfWork,
        IRentalCheckoutOperationRepository checkoutOperationRepo,
        IInventoryCommandProducer inventoryCommands,
        ICheckoutOrderWriter orderWriter,
        ICheckoutInvoiceIssuer invoiceIssuer,
        IOptions<KafkaOptions> kafkaOptions,
        ILogger<PaymentEventsDispatcher>? logger = null,
        TimeProvider? timeProvider = null)
        : this(
            inboxRepository,
            orderRepository,
            lockManager,
            paymentWorkflowService,
            refundCompletedConsumer,
            outboxWriter,
            unitOfWork,
            new InventoryAllocationResultHandler(
                orderRepository,
                unitOfWork,
                lockManager,
                timeProvider,
                checkoutOperationRepo,
                inventoryCommands,
                orderWriter),
            kafkaOptions,
            checkoutOperationRepo,
            logger,
            timeProvider)
    {
    }

    internal PaymentEventsDispatcher(
        IInboxRepository inboxRepository,
        IRentalOrderRepository orderRepository,
        IOrderLockManager lockManager,
        IPaymentWorkflowService paymentWorkflowService,
        IRefundCompletedConsumer refundCompletedConsumer,
        IOutboxRepository outboxRepository,
        IUnitOfWork unitOfWork,
        IOptions<KafkaOptions> kafkaOptions,
        ILogger<PaymentEventsDispatcher>? logger = null,
        TimeProvider? timeProvider = null)
        : this(
            inboxRepository,
            orderRepository,
            lockManager,
            paymentWorkflowService,
            refundCompletedConsumer,
            new KafkaOutboxWriter(outboxRepository),
            unitOfWork,
            new InventoryAllocationResultHandler(orderRepository, unitOfWork, lockManager, timeProvider),
            kafkaOptions,
            null,
            logger,
            timeProvider)
    {
    }



    // Inbox đã được lưu trước khi worker xử lý nghiệp vụ trong giao dịch riêng.
    public async Task<Result<bool>> ProcessInboxMessageAsync(
        Guid inboxMessageId,
        CancellationToken cancellationToken = default)
    {
        var descriptor = await _inboxRepository.GetDescriptorByIdAsync(inboxMessageId, cancellationToken);
        if (descriptor == null)
        {
            return Error.NotFound("INBOX_MESSAGE_NOT_FOUND", $"Không tìm thấy Inbox message '{inboxMessageId}'.");
        }

        if (descriptor.Status == RentalInboxMessage.StatusProcessed || descriptor.Status == RentalInboxMessage.StatusDeadLettered)
        {
            return Result.Success(false);
        }

        DateTimeOffset utcNow = _timeProvider.GetUtcNow();
        if (descriptor.NextRetryAt.HasValue && descriptor.NextRetryAt.Value > utcNow)
        {
            return Result.Success(false);
        }

        if (!Guid.TryParse(descriptor.AggregateId, out var orderId))
        {
            var freshMsg = await _inboxRepository.GetByIdForProcessingAsync(inboxMessageId, cancellationToken);
            if (freshMsg != null)
            {
                await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
                try
                {
                    freshMsg.MarkDeadLettered("AggregateId không phải Guid hợp lệ.");
                    _inboxRepository.Update(freshMsg);
                    var dlqRes = await RouteToDlqAsync(freshMsg.Payload, "INVALID_AGGREGATE_ID", "AggregateId không phải Guid.", freshMsg.KafkaTopic, freshMsg.KafkaPartition, freshMsg.KafkaOffset, freshMsg.Id, cancellationToken);
                    if (dlqRes.IsFailure)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return dlqRes.Error;
                    }
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                }
                catch (Exception ex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return Error.Failure("DLQ_TRANSACTION_FAILED", ex.Message);
                }
            }
            return Error.Validation("INVALID_AGGREGATE_ID", "AggregateId không phải Guid.");
        }

        string? identityPayload = await _inboxRepository.GetPayloadByIdAsync(inboxMessageId, cancellationToken);
        if (identityPayload is null) return Error.NotFound("INBOX_MESSAGE_NOT_FOUND", "Inbox message was not found.");
        Guid payloadOrderId = ReadPayloadOrderId(identityPayload);
        if (payloadOrderId == Guid.Empty || payloadOrderId != orderId)
            return await DeadLetterInboxAsync(inboxMessageId, "AGGREGATE_PAYLOAD_MISMATCH",
                "AggregateId must equal payload RentalOrderId.", cancellationToken);

        Guid? renterUserId = null;
        if (descriptor.MessageType.Contains("Allocation", StringComparison.OrdinalIgnoreCase))
        {
            if (_checkoutOperationRepo != null)
            {
                var opDesc = await _checkoutOperationRepo.GetByExpectedOrderIdAsync(orderId, cancellationToken);
                if (opDesc != null) renterUserId = opDesc.RenterUserId;
            }
        }
        else
        {
            renterUserId = await _orderRepository.GetRenterIdByOrderIdAsync(orderId, cancellationToken);
        }

        IAsyncDisposable? renterLock = null;
        if (renterUserId.HasValue)
        {
            try
            {
                renterLock = await _lockManager.AcquireRenterLockAsync(renterUserId.Value, TimeSpan.FromSeconds(5), cancellationToken);
            }
            catch (TimeoutException)
            {
                return Error.Conflict("RENTER_LOCK_TIMEOUT", "Cannot acquire renter lock for inbox processing");
            }
        }

        // Nếu cần cả hai khóa, luôn lấy renter trước order như checkout để giảm nguy cơ deadlock.
        // Descriptor đọc trước khóa không đủ để quyết định; đọc lại bản ghi sau khi đã có khóa.
        await using var renterScope = renterLock;
        await using var orderLock = await _lockManager.AcquireOrderLockAsync(orderId, TimeSpan.FromSeconds(5), cancellationToken);
        var msg = await _inboxRepository.GetByIdForProcessingAsync(inboxMessageId, cancellationToken);
        if (msg == null || msg.Status == RentalInboxMessage.StatusProcessed || msg.Status == RentalInboxMessage.StatusDeadLettered)
        {
            return Result.Success(false);
        }

        if (msg.NextRetryAt.HasValue && msg.NextRetryAt.Value > utcNow)
        {
            return Result.Success(false);
        }

        if (msg.RetryCount >= 10)
        {
            return Result.Success(false);
        }

        bool isAllocationEvent = string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.InventoryAllocationCommandSucceeded, StringComparison.OrdinalIgnoreCase) ||
                                 string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.InventoryAllocationCommandRejected, StringComparison.OrdinalIgnoreCase) ||
                                 string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.ReturnedUnitsApplied, StringComparison.OrdinalIgnoreCase) ||
                                 string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.ReturnedUnitsRejected, StringComparison.OrdinalIgnoreCase);

        var order = await _orderRepository.GetByIdWithDetailsAsync(orderId, cancellationToken);
        if (order == null && !isAllocationEvent)
        {
            if (msg.RetryCount < 9)
            {
                double baseDelay = Math.Min(60, Math.Pow(2, msg.RetryCount));
                int jitterMs = Random.Shared.Next(0, 1000);
                DateTimeOffset nextRetry = utcNow.AddSeconds(baseDelay).AddMilliseconds(jitterMs);

                msg.MarkFailed($"ORDER_NOT_FOUND: Không tìm thấy đơn hàng '{orderId}'.", nextRetry);
                _inboxRepository.Update(msg);
                await _unitOfWork.SaveChangesAsync(cancellationToken);
                return Error.NotFound("ORDER_NOT_FOUND", $"Không tìm thấy đơn hàng '{orderId}'.");
            }
            else
            {
                await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
                try
                {
                    msg.MarkDeadLettered($"Đã hết 10 lần thử lại không tìm thấy đơn hàng '{orderId}'.");
                    _inboxRepository.Update(msg);
                    var dlqRes = await RouteToDlqAsync(msg.Payload, "ORDER_NOT_FOUND_EXHAUSTED", "Đã hết số lần retry tìm đơn hàng.", msg.KafkaTopic, msg.KafkaPartition, msg.KafkaOffset, msg.Id, cancellationToken);
                    if (dlqRes.IsFailure)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return dlqRes.Error;
                    }
                    await _unitOfWork.SaveChangesAsync(cancellationToken);
                    await tx.CommitAsync(cancellationToken);
                    return Error.NotFound("ORDER_NOT_FOUND_EXHAUSTED", $"Đã hết số lần retry tìm đơn hàng '{orderId}'.");
                }
                catch (Exception ex)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return Error.Failure("DLQ_TRANSACTION_FAILED", ex.Message);
                }
            }
        }

        // Kết quả Inventory: thay đổi order/receipt, Inbox Processed và Outbox cùng thành công hoặc cùng rollback.
        if (isAllocationEvent)
        {
            await using var tx = await _unitOfWork.BeginTransactionAsync(cancellationToken);
            try
            {
                Result<AllocationEventApplyResult> allocResult;
                if (msg.MessageType is KafkaContractSpec.EventTypes.ReturnedUnitsApplied or KafkaContractSpec.EventTypes.ReturnedUnitsRejected)
                {
                    if (_inventoryReturnResultHandler is null)
                    {
                        await tx.RollbackAsync(cancellationToken);
                        _unitOfWork.DiscardChanges();
                        return Error.Failure("RETURN_RESULT_HANDLER_NOT_CONFIGURED", "Inventory return result handler is required.");
                    }
                    var res = msg.MessageType == KafkaContractSpec.EventTypes.ReturnedUnitsApplied
                        ? await _inventoryReturnResultHandler.ApplyStagedAsync(msg.Payload, cancellationToken)
                        : await _inventoryReturnResultHandler.RejectStagedAsync(msg.Payload, cancellationToken);
                    allocResult = res.IsFailure ? res.Error : Result.Success(AllocationEventApplyResult.NoChange());
                }
                else
                {
                    allocResult = await _allocationResultHandler.HandleAllocationEventAsync(orderId, msg, order, cancellationToken);
                }
                if (allocResult.IsFailure)
                {
                    await tx.RollbackAsync(cancellationToken);
                    _unitOfWork.DiscardChanges();
                    return await RecordProcessingFailureAsync(inboxMessageId, allocResult.Error, cancellationToken);
                }

                msg.MarkProcessed(utcNow);
                _inboxRepository.Update(msg);
                await _unitOfWork.SaveChangesAsync(cancellationToken);
                await tx.CommitAsync(cancellationToken);
                _logger.LogInformation("Successfully processed allocation inbox message {Id} ({Type}) for Order {OrderId}",
                    msg.Id, msg.MessageType, orderId);
                if (_notifier != null && order != null && allocResult.Value.Metadata is { } allocMeta)
                {
                    try
                    {
                        if (allocMeta.RenterNotification is { } renterNote)
                        {
                            await _notifier.NotifyRenterOrderChangedAsync(order.RenterId, renterNote, cancellationToken);
                        }

                        foreach (var (supplierId, supplierNote) in allocMeta.SupplierNotifications)
                        {
                            await _notifier.NotifySupplierSubOrderChangedAsync(supplierId, supplierNote, cancellationToken);
                        }
                    }
                    catch (Exception nex)
                    {
                        _logger.LogError(nex, "Error dispatching realtime notification for allocation event {MessageId}", msg.Id);
                    }
                }
                if (_notifier != null && order != null && string.Equals(msg.MessageType, KafkaContractSpec.EventTypes.ReturnedUnitsApplied, StringComparison.OrdinalIgnoreCase))
                {
                    try
                    {
                        using var doc = JsonDocument.Parse(msg.Payload);
                        if (doc.RootElement.TryGetProperty("payload", out var payloadElem))
                        {
                            Guid rentalItemId = payloadElem.TryGetProperty("rentalItemId", out var riProp) && riProp.TryGetGuid(out var ri) ? ri : Guid.Empty;
                            var item = order.Items.FirstOrDefault(i => i.Id == rentalItemId);
                            if (item != null)
                            {
                                await _notifier.NotifyRenterOrderChangedAsync(
                                    order.RenterId,
                                    new RenterOrderChangedNotification(
                                        Guid.NewGuid(),
                                        order.Id,
                                        order.Version,
                                        OrderChangeTypes.ReturnRecorded,
                                        utcNow),
                                    cancellationToken);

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
                                            OrderChangeTypes.ReturnRecorded,
                                            utcNow),
                                        cancellationToken);
                                }
                            }
                        }
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "Failed to emit ReturnRecorded notification for message {MessageId}", msg.Id);
                    }
                }
                return Result.Success(true);
            }
            catch
            {
                await tx.RollbackAsync(cancellationToken);
                _unitOfWork.DiscardChanges();
                throw;
            }
        }

        return await ProcessPaymentEventAsync(msg, order!, utcNow, cancellationToken);
    }

    private static Guid ReadPayloadOrderId(string json)
    {
        try
        {
            using var document = JsonDocument.Parse(json);
            return document.RootElement.TryGetProperty("payload", out var payload) &&
                   payload.TryGetProperty("rentalOrderId", out var orderId) && orderId.TryGetGuid(out Guid value)
                ? value : Guid.Empty;
        }
        catch (JsonException) { return Guid.Empty; }
    }

    private async Task<Result<bool>> DeadLetterInboxAsync(Guid inboxMessageId, string code, string reason, CancellationToken ct)
    {
        var message = await _inboxRepository.GetByIdForProcessingAsync(inboxMessageId, ct);
        if (message is null || message.Status is RentalInboxMessage.StatusProcessed or RentalInboxMessage.StatusDeadLettered)
            return Result.Success(false);
        await using var tx = await _unitOfWork.BeginTransactionAsync(ct);
        try
        {
            message.MarkDeadLettered($"{code}: {reason}");
            _inboxRepository.Update(message);
            var dlq = await RouteToDlqAsync(message.Payload, code, reason,
                message.KafkaTopic, message.KafkaPartition, message.KafkaOffset, message.Id, ct);
            if (dlq.IsFailure)
            {
                await tx.RollbackAsync(ct);
                _unitOfWork.DiscardChanges();
                return dlq.Error;
            }
            await _unitOfWork.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Result.Success(true);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            _unitOfWork.DiscardChanges();
            throw;
        }
    }

    private async Task<Result<bool>> RecordProcessingFailureAsync(Guid inboxMessageId, Error error, CancellationToken ct)
    {
        var message = await _inboxRepository.GetByIdForProcessingAsync(inboxMessageId, ct);
        if (message is null || message.Status is RentalInboxMessage.StatusProcessed or RentalInboxMessage.StatusDeadLettered)
            return Result.Success(false);

        await using var tx = await _unitOfWork.BeginTransactionAsync(ct);
        try
        {
            DateTimeOffset now = _timeProvider.GetUtcNow();
            bool permanent = error.Code.Contains("CONFLICT", StringComparison.OrdinalIgnoreCase) ||
                             error.Code.StartsWith("INVALID", StringComparison.OrdinalIgnoreCase) ||
                             error.Code.Contains("MISMATCH", StringComparison.OrdinalIgnoreCase);
            if (message.RetryCount < 9 && !permanent)
            {
                TimeSpan delay = TimeSpan.FromSeconds(Math.Min(60, Math.Pow(2, message.RetryCount)));
                message.MarkFailed($"{error.Code}: {error.Message}", now.Add(delay));
                _inboxRepository.Update(message);
                await _unitOfWork.SaveChangesAsync(ct);
                await tx.CommitAsync(ct);
                return error;
            }

            message.MarkDeadLettered($"{error.Code}: {error.Message}");
            _inboxRepository.Update(message);
            var dlq = await RouteToDlqAsync(message.Payload, error.Code, error.Message,
                message.KafkaTopic, message.KafkaPartition, message.KafkaOffset, message.Id, ct);
            if (dlq.IsFailure)
            {
                await tx.RollbackAsync(ct);
                _unitOfWork.DiscardChanges();
                return dlq.Error;
            }
            await _unitOfWork.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            return Result.Success(true);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            _unitOfWork.DiscardChanges();
            throw;
        }
    }
    private static string ComputeSha256Hex(string input)
    {
        byte[] bytes = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    private static Guid ComputeIntakeDlqId(string rawMessage, string? topic, int? partition, long? offset)
    {
        if (!string.IsNullOrWhiteSpace(topic) && partition.HasValue && offset.HasValue)
        {
            string key = $"intake:dlq:{topic}:{partition.Value}:{offset.Value}";
            return ComputeDeterministicGuid(key);
        }

        string rawHash = ComputeSha256Hex(rawMessage ?? string.Empty);
        return ComputeDeterministicGuid($"raw:dlq:{rawHash}");
    }

    private static Guid ComputeProcessingDlqId(Guid inboxMessageId)
    {
        return ComputeDeterministicGuid($"inbox:dlq:{inboxMessageId:D}");
    }

    private static Guid ComputeDeterministicGuid(string key)
    {
        byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes(key));
        Span<byte> guidBytes = stackalloc byte[16];
        hash.AsSpan(0, 16).CopyTo(guidBytes);
        return new Guid(guidBytes);
    }




    // Ghi bản tin lỗi vào Outbox của topic DLQ với ID ổn định theo nguồn lỗi.
    // Chỉ xác nhận intake sau khi lưu thành công; DLQ chưa gửi ra broker vẫn được publisher tiếp tục từ database.
    private async Task<Result> RouteToDlqAsync(
        string rawMessage,
        string errorCode,
        string errorDetail,
        string? topic,
        int? partition,
        long? offset,
        Guid? inboxMessageId,
        CancellationToken ct)
    {
        IUnitOfWorkTransaction? intakeTransaction = null;
        if (!_unitOfWork.HasActiveTransaction)
            intakeTransaction = await _unitOfWork.BeginTransactionAsync(ct);
        try
        {
            DateTimeOffset utcNow = _timeProvider.GetUtcNow();
            Guid dlqId = inboxMessageId.HasValue
                ? ComputeProcessingDlqId(inboxMessageId.Value)
                : ComputeIntakeDlqId(rawMessage, topic, partition, offset);

            string originalType = "UnknownEvent";
            try
            {
                using var original = JsonDocument.Parse(rawMessage ?? string.Empty);
                if (original.RootElement.ValueKind == JsonValueKind.Object &&
                    original.RootElement.TryGetProperty("messageType", out var typeElement) &&
                    typeElement.ValueKind == JsonValueKind.String)
                    originalType = typeElement.GetString() ?? originalType;
            }
            catch (JsonException) { }
            var dlqPayload = new DeadLetterPayload(originalType, rawMessage ?? string.Empty, $"{errorCode}: {errorDetail}", utcNow);
            var dlqEnvelope = new KafkaMessageEnvelope<DeadLetterPayload>(
                dlqId,
                KafkaContractSpec.EventTypes.DeadLetter,
                KafkaContractSpec.CurrentEnvelopeVersion,
                KafkaContractSpec.Producers.RentalService,
                dlqId.ToString("D"),
                utcNow,
                null,
                null,
                dlqPayload);

            string dlqTopic = topic is not null && string.Equals(topic, _kafkaOptions.InventoryAllocationEventsTopic, StringComparison.Ordinal)
                ? _kafkaOptions.InventoryAllocationEventsDlqTopic
                : _kafkaOptions.PaymentDlqTopic;
            var enqueueResult = await _outboxWriter.EnqueueAsync(dlqTopic, dlqId.ToString("D"), dlqEnvelope, ct);
            if (enqueueResult.IsFailure)
            {
                if (intakeTransaction is not null)
                {
                    await intakeTransaction.RollbackAsync(ct);
                    _unitOfWork.DiscardChanges();
                }
                _logger.LogError("Failed to persist DLQ outbox record {DlqId}: {Error}", dlqId, enqueueResult.Error.Message);
                return enqueueResult.Error;
            }

            if (intakeTransaction is not null)
            {
                await _unitOfWork.SaveChangesAsync(ct);
                await intakeTransaction.CommitAsync(ct);
            }

            _logger.LogWarning("Routed invalid payment event to DLQ ({Topic}) [DlqId: {DlqId}, Replay: {Replay}]: {ErrorCode} - {Detail}",
                dlqTopic, dlqId, enqueueResult.Value.IsReplay, errorCode, errorDetail);
            return Result.Success();
        }
        catch
        {
            if (intakeTransaction is not null)
            {
                await intakeTransaction.RollbackAsync(ct);
                _unitOfWork.DiscardChanges();
            }
            throw;
        }
        finally
        {
            if (intakeTransaction is not null) await intakeTransaction.DisposeAsync();
        }
    }

    private static bool IsUniqueConstraintViolation(DbUpdateException ex)
    {
        return ex.InnerException is Npgsql.PostgresException pgEx && pgEx.SqlState == "23505";
    }
}
