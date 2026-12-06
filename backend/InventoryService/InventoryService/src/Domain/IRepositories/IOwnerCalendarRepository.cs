using Dprental.InventoryService.Common.Enums;
using Dprental.InventoryService.Domain.Entities;

namespace Dprental.InventoryService.Domain.IRepositories;

public enum OwnerCalendarStatus { Available, Rental, Blocked, Unavailable }

public sealed record OwnerCalendarCriteria(Guid OwnerId, DateOnly From, DateOnly To, DateOnly SnapshotDate,
    Guid? ListingId, Guid? EquipmentTypeId, OwnerCalendarStatus? Status, string? Query, int Skip, int Take,
    DateTimeOffset Now)
{
    public Guid[]? CategoryEquipmentTypeIds { get; init; }
}

public sealed record OwnerCalendarCounts(int Total, int Rental, int Blocked, int Unavailable)
{
    public int Available => Total - Rental - Blocked - Unavailable;
}

public sealed record OwnerCalendarDay(DateOnly Date, OwnerCalendarCounts Counts);

public sealed record OwnerCalendarListing(Guid ListingId, string Name, string Model, Guid EquipmentTypeId,
    Guid? ThumbnailMediaId, EquipmentListingStatus Status, int TotalAssetCount, int MatchedAssetCount,
    int PageAssetCount);

public sealed record OwnerCalendarAsset(Guid AssetId, Guid ListingId, string AssetCode, string? SerialNumber,
    bool AcceptingBookings, string? SuspensionReason);

public sealed record OwnerCalendarSnapshot(OwnerCalendarCounts Statistics, int TotalCount,
    IReadOnlyList<OwnerCalendarDay> Days, IReadOnlyList<OwnerCalendarListing> Listings,
    IReadOnlyList<OwnerCalendarAsset> Assets, IReadOnlyList<CalendarBlock> Blocks,
    IReadOnlyList<AssetAllocation> Allocations);

public sealed record UpcomingCalendarEntry(Guid Id, Guid AssetId, Guid ListingId, string ListingName,
    string AssetCode, DateOnly StartDate, DateOnly EndDate, string Type);

public sealed record UpcomingCalendarPage(int TotalCount, int Page, int PageSize, IReadOnlyList<UpcomingCalendarEntry> Items);

public interface IOwnerCalendarRepository
{
    Task<OwnerCalendarSnapshot> ReadAsync(OwnerCalendarCriteria criteria, CancellationToken cancellationToken);
    Task<UpcomingCalendarPage> UpcomingAsync(Guid ownerId, DateOnly today,
        int page, int pageSize, CancellationToken cancellationToken);
}
