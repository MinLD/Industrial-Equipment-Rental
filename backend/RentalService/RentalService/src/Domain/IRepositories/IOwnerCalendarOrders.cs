using Dprental.RentalService.Common.Enums;

namespace Dprental.RentalService.Domain.IRepositories;

public sealed record OwnerCalendarOrder(Guid AllocationId, Guid AssetId, Guid SubOrderId, string SubOrderCode,
    Guid RentalItemId, Guid AssignmentId, RentalItemStatus ItemStatus, IReadOnlyList<RentalItemStatus> SubOrderItemStatuses);

public interface IOwnerCalendarOrders
{
    Task<IReadOnlyList<OwnerCalendarOrder>> FindAsync(Guid supplierId, Guid[] allocations, CancellationToken ct);
}
