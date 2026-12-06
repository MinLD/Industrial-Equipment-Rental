using System.Data;
using Dprental.InventoryService.Common.Enums;
using Dprental.InventoryService.Domain.IRepositories;
using Dprental.InventoryService.Domain.Policies;
using Microsoft.EntityFrameworkCore;

namespace Dprental.InventoryService.Domain.Repositories;

public sealed class OwnerCalendarRepository(InventoryServiceDbContext db) : IOwnerCalendarRepository
{
    public async Task<OwnerCalendarSnapshot> ReadAsync(OwnerCalendarCriteria criteria, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
        var ownerAssets = db.Assets.AsNoTracking().Where(a => a.Listing.OwnerUserId == criteria.OwnerId);
        var filtered = ownerAssets
            .Where(a => criteria.ListingId == null || a.EquipmentListingId == criteria.ListingId)
            .Where(a => criteria.EquipmentTypeId == null || a.Listing.EquipmentTypeId == criteria.EquipmentTypeId);

        if (criteria.CategoryEquipmentTypeIds is { } categoryTypes)
        {
            filtered = filtered.Where(a => categoryTypes.Contains(a.Listing.EquipmentTypeId));
        }

        if (criteria.Query is { } q)
        {
            var pattern = "%" + q.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_") + "%";
            filtered = filtered.Where(a =>
                EF.Functions.ILike(a.Listing.Name, pattern) || EF.Functions.ILike(a.Listing.Model, pattern) ||
                EF.Functions.ILike(a.AssetCode, pattern) || (a.SerialNumber != null && EF.Functions.ILike(a.SerialNumber, pattern)));
        }

        var intervals = db.AssetAllocations.AsNoTracking().Select(AssetAvailabilityPolicy.ProjectOccupancy(criteria.Now));
        var status = filtered.Select(a => new
        {
            Asset = a,
            Rental = intervals.Any(i => i.AssetId == a.Id && !i.Held &&
                i.Start <= criteria.To && i.End >= criteria.From),
            Blocked = a.CalendarBlocks.Any(b => b.StartDate <= criteria.To && b.EndDate >= criteria.From),
            Unavailable = !a.AcceptingBookings || a.Listing.Status != EquipmentListingStatus.Active ||
                intervals.Any(i => i.AssetId == a.Id && i.Held &&
                    i.Start <= criteria.To && i.End >= criteria.From)
        });
        var matched = (criteria.Status switch
        {
            OwnerCalendarStatus.Available => status.Where(a => !a.Rental && !a.Blocked && !a.Unavailable),
            OwnerCalendarStatus.Rental => status.Where(a => a.Rental),
            OwnerCalendarStatus.Blocked => status.Where(a => a.Blocked),
            OwnerCalendarStatus.Unavailable => status.Where(a => a.Unavailable),
            _ => status
        }).Select(row => row.Asset);

        var page = await matched.OrderBy(a => a.EquipmentListingId).ThenBy(a => a.AssetCode).ThenBy(a => a.Id)
            .Skip(criteria.Skip).Take(criteria.Take)
            .Select(a => new OwnerCalendarAsset(a.Id, a.EquipmentListingId, a.AssetCode, a.SerialNumber,
                a.AcceptingBookings, a.SuspensionReason)).ToListAsync(cancellationToken);
        var pageCounts = page.GroupBy(a => a.ListingId).ToDictionary(g => g.Key, g => g.Count());
        var listingCounts = await matched.GroupBy(a => a.EquipmentListingId)
            .Select(g => new { Id = g.Key, Count = g.Count() }).ToListAsync(cancellationToken);
        var matchedIds = listingCounts.Select(g => g.Id).ToArray();
        var counts = listingCounts.ToDictionary(g => g.Id, g => g.Count);
        var descriptors = await db.EquipmentListings.AsNoTracking().Where(l => matchedIds.Contains(l.Id))
            .OrderBy(l => l.Id).Select(l => new
            {
                l.Id,
                l.Name,
                l.Model,
                l.EquipmentTypeId,
                l.ThumbnailMediaId,
                l.Status,
                Total = l.Assets.Count
            }).ToListAsync(cancellationToken);
        var listings = descriptors.Select(l => new OwnerCalendarListing(l.Id, l.Name, l.Model, l.EquipmentTypeId,
            l.ThumbnailMediaId, l.Status, l.Total, counts[l.Id], pageCounts.GetValueOrDefault(l.Id))).ToArray();

        var dates = db.Database.SqlQuery<DateOnly>(
            $"SELECT day::date AS \"Value\" FROM generate_series({criteria.From}::timestamp, {criteria.To}::timestamp, interval '1 day') AS day");
        var days = await CountDaysAsync(matched, dates, intervals, cancellationToken);
        var snapshotDates = db.Database.SqlQuery<DateOnly>($"SELECT {criteria.SnapshotDate} AS \"Value\"");
        var statistics = (await CountDaysAsync(ownerAssets, snapshotDates, intervals, cancellationToken))[0].Counts;

        var ids = page.Select(a => a.AssetId).ToArray();
        var blocks = await db.CalendarBlocks.AsNoTracking()
            .Where(b => ids.Contains(b.AssetId) && b.StartDate <= criteria.To && b.EndDate >= criteria.From).ToListAsync(cancellationToken);
        var allocationIds = intervals.Where(i => ids.Contains(i.AssetId) && i.Start <= criteria.To && i.End >= criteria.From)
            .Select(i => i.Id);
        var allocations = await db.AssetAllocations.AsNoTracking().Where(a => allocationIds.Contains(a.Id)).ToListAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new OwnerCalendarSnapshot(statistics, counts.Values.Sum(), days, listings, page, blocks, allocations);
    }

    private static async Task<List<OwnerCalendarDay>> CountDaysAsync(
        IQueryable<Entities.InventoryAsset> assets, IQueryable<DateOnly> dates,
        IQueryable<AssetAvailabilityPolicy.Occupancy> intervals, CancellationToken cancellationToken)
    {
        var states = from date in dates
                     from a in assets
                     select new
                     {
                         Date = date,
                         Rental = intervals.Any(i => i.AssetId == a.Id && !i.Held && i.Start <= date && i.End >= date),
                         Blocked = a.CalendarBlocks.Any(b => b.StartDate <= date && b.EndDate >= date),
                         Unavailable = !a.AcceptingBookings || a.Listing.Status != EquipmentListingStatus.Active ||
                             intervals.Any(i => i.AssetId == a.Id && i.Held && i.Start <= date && i.End >= date)
                     };
        var totals = from state in states
                     group state by state.Date into day
                     select new
                     {
                         Date = day.Key,
                         Total = day.Count(),
                         Rental = day.Count(a => a.Rental),
                         Blocked = day.Count(a => !a.Rental && a.Blocked),
                         Unavailable = day.Count(a => !a.Rental && !a.Blocked && a.Unavailable)
                     };
        return await (from date in dates
                      join day in totals on date equals day.Date into matches
                      from day in matches.DefaultIfEmpty()
                      orderby date
                      select new OwnerCalendarDay(date, new OwnerCalendarCounts(
                          (int?)day.Total ?? 0, (int?)day.Rental ?? 0, (int?)day.Blocked ?? 0, (int?)day.Unavailable ?? 0)))
            .ToListAsync(cancellationToken);
    }

    public async Task<UpcomingCalendarPage> UpcomingAsync(Guid ownerId, DateOnly today,
        int page, int pageSize, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead, cancellationToken);
        var end = today.AddMonths(6);
        var blocks = db.CalendarBlocks.AsNoTracking()
            .Where(b => b.Asset.Listing.OwnerUserId == ownerId && b.StartDate >= today && b.StartDate <= end)
            .Select(b => new
            {
                b.Id,
                b.AssetId,
                ListingId = b.Asset.EquipmentListingId,
                ListingName = b.Asset.Listing.Name,
                b.Asset.AssetCode,
                b.StartDate,
                b.EndDate,
                Type = "CalendarBlock"
            });
        var rentals = db.AssetAllocations.AsNoTracking()
            .Where(a => a.Asset.Listing.OwnerUserId == ownerId && a.Status == AllocationStatus.Allocated &&
                a.RentalPeriod.StartDate >= today && a.RentalPeriod.StartDate <= end)
            .Select(a => new
            {
                a.Id,
                a.AssetId,
                ListingId = a.Asset.EquipmentListingId,
                ListingName = a.Asset.Listing.Name,
                a.Asset.AssetCode,
                a.RentalPeriod.StartDate,
                a.RentalPeriod.EndDate,
                Type = "Allocated"
            });
        var query = blocks.Concat(rentals);
        var total = await query.CountAsync(cancellationToken);
        var items = await query.OrderBy(a => a.StartDate).ThenBy(a => a.Id).Skip((page - 1) * pageSize)
            .Take(pageSize).Select(a => new UpcomingCalendarEntry(a.Id, a.AssetId, a.ListingId, a.ListingName,
                a.AssetCode, a.StartDate, a.EndDate, a.Type)).ToListAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new UpcomingCalendarPage(total, page, pageSize, items);
    }
}
