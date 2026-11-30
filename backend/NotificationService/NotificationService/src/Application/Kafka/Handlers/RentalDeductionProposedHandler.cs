using Dprental.NotificationService.Application.Kafka.Contracts;
using Dprental.NotificationService.Common;
using Dprental.NotificationService.Domain.Entities;

namespace Dprental.NotificationService.Application.Kafka.Handlers;

/// <summary>Nhà cung cấp gửi đề xuất khấu trừ cọc: báo cho renter vào đồng ý hoặc phản đối trước hạn.</summary>
public sealed class RentalDeductionProposedHandler : IKafkaEventHandler
{
    public string EventType => "RentalDeductionProposed";

    public Result<NotificationEventIntent> ParseIntent(KafkaMessageEnvelope envelope)
    {
        var payload = envelope.Payload;
        var orderId = payload.GetGuidOrDefault("rentalOrderId");
        var itemId = payload.GetGuidOrDefault("rentalItemId");
        var proposalId = payload.GetGuidOrDefault("deductionProposalId");
        var renterId = payload.GetGuidOrDefault("renterId");
        var version = payload.GetInt64OrDefault("orderVersion");
        if (orderId is null || orderId == Guid.Empty || itemId is null || itemId == Guid.Empty ||
            proposalId is null || proposalId == Guid.Empty || renterId is null || renterId == Guid.Empty ||
            version < 1)
            return Result.Failure<NotificationEventIntent>(
                Error.Validation("INVALID_DEDUCTION_PROPOSED_EVENT", "Deduction proposed event is missing required identifiers or version."));

        return Result.Success(new NotificationEventIntent(
            EventType: EventType,
            OrderId: orderId.Value,
            ResourceType: "DeductionProposal",
            ResourceId: proposalId.Value.ToString("D"),
            WatermarkScope: NotificationWatermarkScope.RentalItem,
            WatermarkId: itemId.Value,
            OrderVersion: version,
            IsTerminal: false,
            TerminalState: null,
            RenterId: renterId,
            SupplierId: payload.GetGuidOrDefault("supplierId"),
            ReturnRequestId: null,
            RenderData: new Dictionary<string, object?>
            {
                ["rentalOrderId"] = orderId.Value,
                ["rentalItemId"] = itemId.Value,
                ["depositAmount"] = payload.GetDecimalOrDefault("depositAmount"),
                ["proposedDeductionAmount"] = payload.GetDecimalOrDefault("proposedDeductionAmount"),
                ["renterResponseDeadline"] = payload.GetStringFromAny("renterResponseDeadline"),
                ["deepLinkUrl"] = $"/orders/{orderId.Value}"
            },
            RentalItemId: itemId.Value));
    }
}
