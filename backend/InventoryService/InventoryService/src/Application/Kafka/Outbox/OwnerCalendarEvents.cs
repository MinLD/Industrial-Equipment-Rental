using Dprental.InventoryService.Application.Kafka.Contracts;
using Dprental.InventoryService.Application.Kafka.Transport;
using Dprental.InventoryService.Common.Utils;
using Dprental.InventoryService.Domain.Entities;
using Dprental.InventoryService.Domain.IRepositories;

namespace Dprental.InventoryService.Application.Kafka.Outbox;

public sealed record CalendarChange(Guid OwnerUserId, Guid ListingId, Guid[] AssetIds, DateOnly? From, DateOnly? To,
    string ChangeType);

public sealed record ScheduledCalendarChange(Guid AllocationId, DateTimeOffset Deadline, CalendarChange Calendar);

public static class OwnerCalendarEvents
{
    public const string ChangeType = "InventoryCalendarChanged";
    public const string ScheduledType = "InventoryCalendarDeadlineReached";

    public static CalendarChange ForAsset(InventoryAsset asset, string change, DateOnly? from = null, DateOnly? to = null) =>
        new(asset.Listing?.OwnerUserId ?? Guid.Empty, asset.EquipmentListingId, [asset.Id], from, to, change);

    public static void Stage(IInventoryWriteContext context, CalendarChange calendar, DateTimeOffset now)
    {
        if (calendar.OwnerUserId == Guid.Empty) return;
        var envelope = MessageEnvelope.CreateRoot(ChangeType, $"calendar:{calendar.ListingId:D}",
            calendar, version: 1, occurredAt: now);
        context.StageOutbox(OutboxMessage.Create(envelope.MessageId, KafkaTopics.InventoryCalendarEventsV1,
            envelope.KafkaKey, KafkaEnvelopeSerializer.Serialize(envelope), now));
    }

    public static void StageAllocation(IInventoryWriteContext context, InventoryAsset asset, AssetAllocation allocation,
        string change, DateTimeOffset now, Guid? ownerId = null)
    {
        var period = allocation.RentalPeriod;
        var from = period.StartDate;
        DateOnly? to = change is "Returned" or "HandedOver" ? null : period.EndDate;
        var calendar = ForAsset(asset, change, from, to);
        if (ownerId.HasValue) calendar = calendar with { OwnerUserId = ownerId.Value };
        if (change is "HoldCreated" or "Released" or "HandedOver" or "Returned")
            context.StageOutbox(InventoryAssetAvailabilityEvents.CreateAvailabilityChangedOutboxMessage(asset.Id, now));
        Stage(context, calendar, now);
        if (calendar.OwnerUserId == Guid.Empty) return;
        if (change is "HoldCreated" or "HoldExtended" && allocation.HoldExpiresAt is { } expiry)
        {
            StageDeadline(context, allocation.Id, expiry, now, calendar with { ChangeType = "HoldExpired" });
        }
        else if (change == "HandedOver" && period.EndDate < DateOnly.MaxValue)
        {
            var overdueDate = period.EndDate.AddDays(1);
            var due = BusinessDateTime.StartOfDayUtc(overdueDate);
            if (due > now)
                StageDeadline(context, allocation.Id, due, now, calendar with { From = overdueDate, ChangeType = "Overdue" });
        }
    }

    private static void StageDeadline(IInventoryWriteContext context, Guid allocationId, DateTimeOffset deadline,
        DateTimeOffset now, CalendarChange change)
    {
        var envelope = MessageEnvelope.CreateRoot(ScheduledType, $"calendar-deadline:{allocationId:N}:{deadline.UtcTicks}",
            new ScheduledCalendarChange(allocationId, deadline, change), version: 1, occurredAt: deadline);
        context.StageOutbox(OutboxMessage.Create(envelope.MessageId, KafkaTopics.InventoryCalendarEventsV1,
            envelope.KafkaKey, KafkaEnvelopeSerializer.Serialize(envelope), now, notBefore: deadline));
    }
}
