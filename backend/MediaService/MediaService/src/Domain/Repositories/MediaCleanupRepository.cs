using Dprental.MediaService.Common.Enums;
using Dprental.MediaService.Domain.Entities;
using Dprental.MediaService.Domain.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Dprental.MediaService.Domain.Repositories;

public class MediaCleanupRepository : IMediaCleanupRepository
{
    private readonly MediaDbContext _context;

    public MediaCleanupRepository(MediaDbContext context)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
    }

    public async Task AddAsync(MediaCleanupItem item, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(item);
        await _context.MediaCleanupItems.AddAsync(item, cancellationToken);
    }

    public async Task<IReadOnlyList<MediaCleanupItem>> GetPendingItemsAsync(int limit, CancellationToken cancellationToken = default)
    {
        return await _context.MediaCleanupItems
            .Where(c => c.EligibleAtUtc <= DateTimeOffset.UtcNow &&
                (c.Status == CleanupItemStatus.Pending || (c.Status == CleanupItemStatus.Failed && c.RetryCount < 3)))
            .OrderBy(c => c.CreatedAtUtc)
            .Take(limit)
            .ToListAsync(cancellationToken);
    }

    public async Task<bool> TryUpdateClaimAsync(MediaCleanupItem item, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(item);
        var utcNow = DateTimeOffset.UtcNow;
        var claim = _context.MediaCleanupItems.Where(current => current.Id == item.Id &&
            current.ClaimedByWorkerId == item.ClaimedByWorkerId &&
            current.ClaimedAtUtc == item.ClaimedAtUtc && current.LeaseExpiresAtUtc > utcNow);

        if (_context.Database.IsRelational())
        {
            return await claim.ExecuteUpdateAsync(setters => setters
                .SetProperty(current => current.Status, item.Status)
                .SetProperty(current => current.ProcessedAtUtc, item.ProcessedAtUtc)
                .SetProperty(current => current.RetryCount, item.RetryCount)
                .SetProperty(current => current.LastError, item.LastError)
                .SetProperty(current => current.LeaseExpiresAtUtc, item.LeaseExpiresAtUtc), cancellationToken) == 1;
        }

        if (!await claim.AnyAsync(cancellationToken))
        {
            return false;
        }

        _context.MediaCleanupItems.Update(item);
        await _context.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task RemoveRangeByStorageKeysAsync(IEnumerable<string> storageKeys, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(storageKeys);
        var keyList = storageKeys.ToList();
        if (keyList.Count == 0) return;

        var items = await _context.MediaCleanupItems
            .Where(c => keyList.Contains(c.StorageKey))
            .ToListAsync(cancellationToken);

        if (items.Count > 0)
        {
            _context.MediaCleanupItems.RemoveRange(items);
        }
    }

    public async Task<IReadOnlyList<MediaCleanupItem>> ClaimPendingItemsAsync(
        int limit, TimeSpan leaseDuration, string workerId, CancellationToken cancellationToken = default)
    {
        DateTimeOffset now = DateTimeOffset.UtcNow;
        List<MediaCleanupItem> items;

        if (string.Equals(_context.Database.ProviderName, "Npgsql.EntityFrameworkCore.PostgreSQL", StringComparison.Ordinal))
        {
            await using var tx = await _context.Database.BeginTransactionAsync(cancellationToken);
            items = await _context.MediaCleanupItems
                .FromSqlInterpolated($"""
                    SELECT * FROM media.media_cleanup_items
                    WHERE "EligibleAtUtc" <= {now}
                      AND ("Status" = 'Pending' OR ("Status" = 'Failed' AND "RetryCount" < 3))
                      AND ("LeaseExpiresAtUtc" IS NULL OR "LeaseExpiresAtUtc" < {now})
                    ORDER BY "CreatedAtUtc"
                    LIMIT {limit}
                    FOR UPDATE SKIP LOCKED
                    """)
                .ToListAsync(cancellationToken);

            if (items.Count == 0)
            {
                await tx.CommitAsync(cancellationToken);
                return items;
            }

            foreach (var item in items)
            {
                item.ClaimedAtUtc = now;
                item.LeaseExpiresAtUtc = now.Add(leaseDuration);
                item.ClaimedByWorkerId = workerId;
            }

            await _context.SaveChangesAsync(cancellationToken);
            await tx.CommitAsync(cancellationToken);
            foreach (var item in items)
            {
                _context.Entry(item).State = EntityState.Detached;
            }
            return items;
        }

        items = await _context.MediaCleanupItems
            .Where(c => c.EligibleAtUtc <= now &&
                (c.Status == CleanupItemStatus.Pending || (c.Status == CleanupItemStatus.Failed && c.RetryCount < 3)) &&
                (c.LeaseExpiresAtUtc == null || c.LeaseExpiresAtUtc < now))
            .OrderBy(c => c.CreatedAtUtc)
            .Take(limit)
            .ToListAsync(cancellationToken);

        if (items.Count == 0) return items;

        foreach (var item in items)
        {
            item.ClaimedAtUtc = now;
            item.LeaseExpiresAtUtc = now.Add(leaseDuration);
            item.ClaimedByWorkerId = workerId;
        }

        await _context.SaveChangesAsync(cancellationToken);
        return items;
    }

    public async Task<bool> HasClaimedMarkersAsync(
        IEnumerable<string> storageKeys, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(storageKeys);
        var keyList = storageKeys.ToList();
        if (keyList.Count == 0) return false;

        DateTimeOffset now = DateTimeOffset.UtcNow;
        return await _context.MediaCleanupItems
            .AnyAsync(c => keyList.Contains(c.StorageKey) &&
                c.LeaseExpiresAtUtc != null && c.LeaseExpiresAtUtc > now,
                cancellationToken);
    }
}
