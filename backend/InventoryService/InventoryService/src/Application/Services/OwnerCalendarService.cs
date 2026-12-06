using Dprental.InventoryService.Application.Clients;
using Dprental.InventoryService.Application.Mapping;
using Dprental.InventoryService.Application.Options;
using Microsoft.Extensions.Options;
using Dprental.InventoryService.Application.Security;
using Dprental.InventoryService.Application.Validation;
using Dprental.InventoryService.Common;
using Dprental.InventoryService.Common.Enums;
using Dprental.InventoryService.Common.Utils;
using Dprental.InventoryService.Domain.IRepositories;
using Dprental.InventoryService.Domain.Policies;

namespace Dprental.InventoryService.Application.Services;

public sealed record OwnerCalendarRequest(DateOnly? From, DateOnly? To, DateOnly? SnapshotDate, Guid? ListingId,
    Guid? EquipmentTypeId, OwnerCalendarStatus? Status, string? Q, int Page = 1, int PageSize = 20, Guid? CategoryId = null);

public sealed record OwnerCalendarItem(Guid Id, Guid AssetId, string Type, DateOnly StartDate, DateOnly? EndDate,
    string? Reason = null, string? Note = null, uint? Version = null, DateTimeOffset? UpdatedAt = null,
    DateTimeOffset? HoldExpiresAt = null)
{
    public Guid? AllocationId { get; init; }
    public CalendarOrderMetadata? Order { get; init; }
}

public sealed record OwnerCalendarMachine(OwnerCalendarAsset Asset, IReadOnlyList<OwnerCalendarItem> Entries);

public sealed record OwnerCalendarGroup(OwnerCalendarListing Listing, IReadOnlyList<OwnerCalendarMachine> Assets,
    string? ThumbnailUrl, IReadOnlyList<Guid>? CategoryIds);

public sealed record OwnerUpcomingItem(Guid Id, Guid AssetId, Guid ListingId, string ListingName, string AssetCode,
    DateOnly StartDate, DateOnly EndDate, string Type, CalendarOrderMetadata? Order);

public sealed record OwnerUpcomingResponse(int TotalCount, int Page, int PageSize,
    IReadOnlyList<OwnerUpcomingItem> Items, bool OrderMetadataComplete);

public sealed record OwnerCalendarResponse(DateOnly From, DateOnly To, DateOnly SnapshotDate, int Page,
    int PageSize, int TotalCount, OwnerCalendarCounts Statistics, IReadOnlyList<OwnerCalendarDay> Days,
    IReadOnlyList<OwnerCalendarGroup> Groups, OwnerUpcomingResponse Upcoming, bool OrderMetadataComplete);

public sealed class OwnerCalendarService(IOwnerCalendarRepository repository, TimeProvider clock, OwnerCalendarOrderClient orders,
    ICatalogServiceClient catalog, IOptions<MediaServiceOptions> media)
{
    public async Task<Result<OwnerCalendarResponse>> ReadAsync(OwnerCalendarRequest request,
        IInventoryCallerContext caller, CancellationToken ct)
    {
        var owner = Owner(caller);
        if (owner.IsFailure) return owner.Error;
        var window = AvailabilityDateValidator.ValidateDateWindow(request.From, request.To, out var from, out var to);
        if (window.IsFailure) return window.Error;
        var paging = ValidatePage(request.Page, request.PageSize);
        if (paging.IsFailure) return paging.Error;
        if (request.Status is { } status && !Enum.IsDefined(status))
            return Error.Validation("INVALID_CALENDAR_STATUS", "Trạng thái lọc lịch không hợp lệ.");
        if (request.Q?.Trim().Length > 200)
            return Error.Validation("INVALID_CALENDAR_SEARCH", "Từ khóa tối đa 200 ký tự.");

        Guid[]? categoryTypes = null;
        if (request.CategoryId is { } categoryId)
        {
            var category = await catalog.GetEquipmentTypeIdsByCategoryAsync(categoryId, ct);
            if (category.IsFailure) return category.Error;
            categoryTypes = category.Value.Value.ToArray();
        }

        var now = clock.GetUtcNow();
        var today = BusinessDateTime.ToVietnamDate(now);
        var snapshotDate = request.SnapshotDate ?? today;
        var criteria = new OwnerCalendarCriteria(owner.Value, from, to, snapshotDate, request.ListingId,
            request.EquipmentTypeId, request.Status, string.IsNullOrWhiteSpace(request.Q) ? null : request.Q.Trim(),
            (request.Page - 1) * request.PageSize, request.PageSize, now)
        {
            CategoryEquipmentTypeIds = categoryTypes
        };
        var snapshot = await repository.ReadAsync(criteria, ct);
        var blockItems = snapshot.Blocks.Select(b => new OwnerCalendarItem(b.Id, b.AssetId, "CalendarBlock",
            b.StartDate, b.EndDate, b.Reason.ToString(), b.Notes, b.Version, b.UpdatedAt ?? b.CreatedAt));
        var upcoming = await repository.UpcomingAsync(owner.Value, today, 1, 3, ct);
        var allocationIds = snapshot.Allocations.Select(a => a.Id)
            .Concat(upcoming.Items.Where(item => item.Type == "Allocated").Select(item => item.Id));
        var metadata = await orders.ReadAsync(owner.Value, allocationIds, ct);
        var ordersByUnit = metadata.Orders.ToLookup(order => (order.AllocationId, order.AssetId));
        var allocationItems = snapshot.Allocations.Select(a =>
        {
            var interval = AssetAvailabilityPolicy.GetOccupiedInterval(a, now)!.Value;
            return new OwnerCalendarItem(a.Id, a.AssetId, a.Status == AllocationStatus.Held ? "Held" : "Allocated",
                interval.StartDate, interval.EndDate == DateOnly.MaxValue ? null : interval.EndDate,
                HoldExpiresAt: a.Status == AllocationStatus.Held ? a.HoldExpiresAt : null)
            {
                AllocationId = a.Id,
                Order = ordersByUnit[(a.Id, a.AssetId)].FirstOrDefault()
            };
        });
        var entries = blockItems.Concat(allocationItems).OrderBy(i => i.StartDate).ThenBy(i => i.Id).ToLookup(i => i.AssetId);
        var machines = snapshot.Assets.Select(a => new OwnerCalendarMachine(a, entries[a.AssetId].ToArray()))
            .ToLookup(a => a.Asset.ListingId);
        var categories = new Dictionary<Guid, IReadOnlyList<Guid>?>();
        using var categoryBudget = CancellationTokenSource.CreateLinkedTokenSource(ct);
        categoryBudget.CancelAfter(TimeSpan.FromSeconds(2));
        try
        {
            foreach (var batch in snapshot.Listings.Select(l => l.EquipmentTypeId).Distinct().Chunk(4))
            {
                categoryBudget.Token.ThrowIfCancellationRequested();
                var types = await Task.WhenAll(batch.Select(async id =>
                    (Id: id, Type: await catalog.GetPublishedEquipmentTypeAsync(id, categoryBudget.Token))));
                foreach (var type in types)
                    categories[type.Id] = type.Type.IsSuccess ? type.Type.Value.CategoryIds : null;
            }
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested && categoryBudget.IsCancellationRequested)
        {
            // Category names can be completed by the client using equipmentTypeId.
        }
        var groups = snapshot.Listings.Select(l => new OwnerCalendarGroup(l, machines[l.ListingId].ToArray(),
            MediaContentUrlBuilder.Build(media.Value.PublicGatewayUrl, l.ThumbnailMediaId),
            categories.GetValueOrDefault(l.EquipmentTypeId))).ToArray();
        return new OwnerCalendarResponse(from, to, snapshotDate, request.Page, request.PageSize, snapshot.TotalCount,
            snapshot.Statistics, snapshot.Days, groups, MapUpcoming(upcoming, ordersByUnit, metadata.Complete), metadata.Complete);
    }

    public async Task<Result<OwnerUpcomingResponse>> UpcomingAsync(int page, int pageSize,
        IInventoryCallerContext caller, CancellationToken ct)
    {
        var owner = Owner(caller);
        if (owner.IsFailure) return owner.Error;
        var paging = ValidatePage(page, pageSize);
        if (paging.IsFailure) return paging.Error;
        var now = clock.GetUtcNow();
        var upcoming = await repository.UpcomingAsync(owner.Value, BusinessDateTime.ToVietnamDate(now), page, pageSize, ct);
        var metadata = await orders.ReadAsync(owner.Value, upcoming.Items.Where(a => a.Type == "Allocated").Select(a => a.Id), ct);
        return MapUpcoming(upcoming, metadata.Orders.ToLookup(order => (order.AllocationId, order.AssetId)), metadata.Complete);
    }

    private static OwnerUpcomingResponse MapUpcoming(UpcomingCalendarPage page,
        ILookup<(Guid AllocationId, Guid AssetId), CalendarOrderMetadata> ordersByUnit, bool complete) =>
        new(page.TotalCount, page.Page, page.PageSize,
            page.Items.Select(a => new OwnerUpcomingItem(a.Id, a.AssetId, a.ListingId, a.ListingName, a.AssetCode,
                a.StartDate, a.EndDate, a.Type, ordersByUnit[(a.Id, a.AssetId)].FirstOrDefault())).ToArray(), complete);

    private static Result<Guid> Owner(IInventoryCallerContext caller)
    {
        if (!caller.IsAuthenticated)
            return Error.Unauthorized("UNAUTHORIZED", "Yêu cầu xác thực danh tính.");
        if (!caller.IsHuman || caller.UserId is not { } id || id == Guid.Empty)
            return Error.Forbidden("FORBIDDEN", "Chỉ chủ kho được đọc lịch.");
        return id;
    }

    private static Result ValidatePage(int page, int pageSize) =>
        page < 1 || pageSize is < 1 or > 100 || (long)(page - 1) * pageSize > int.MaxValue
            ? Error.Validation("INVALID_PAGING", "Trang phải từ 1, kích thước trang từ 1 đến 100.")
            : Result.Success();
}
