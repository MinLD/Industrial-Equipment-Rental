using Dprental.RentalService.Application.Policies;
using Dprental.RentalService.Common.Enums;
using Dprental.RentalService.Domain.IRepositories;

namespace Dprental.RentalService.Application.Services.Orders;

public sealed record CalendarOrderMetadata(Guid AllocationId, Guid AssetId, Guid SubOrderId, string SubOrderCode,
    Guid RentalItemId, Guid AssignmentId, RentalItemStatus ItemStatus, RentalItemStatus SubOrderStatus);

public sealed class OwnerCalendarOrderLookup(IOwnerCalendarOrders orders)
{
    public async Task<IReadOnlyList<CalendarOrderMetadata>> FindAsync(Guid supplierId, Guid[] allocationIds, CancellationToken ct)
    {
        var rows = await orders.FindAsync(supplierId, allocationIds, ct);
        return rows.Select(row => new CalendarOrderMetadata(row.AllocationId, row.AssetId, row.SubOrderId,
            row.SubOrderCode, row.RentalItemId, row.AssignmentId, row.ItemStatus,
            SubOrderStatusPolicy.Summarize(row.SubOrderItemStatuses))).ToArray();
    }
}
