using System.Diagnostics;
using Dprental.RecommendationService.Application.IServices;
using Dprental.RecommendationService.Domain.IRepositories;
using Microsoft.Extensions.Logging;

namespace Dprental.RecommendationService.Application.Services;

public sealed class SnapshotPublishingService : ISnapshotPublishingService
{
    private static readonly TimeSpan SnapshotTtl = TimeSpan.FromSeconds(300);
    private static readonly TimeSpan PublishDeadline = TimeSpan.FromSeconds(5);
    private const int UserPageSize = 100;
    private const int MaxUserInterests = 20;
    private const int MaxGlobalPopularListings = 300;

    private readonly IUserEquipmentTypeInterestRepository _userInterestRepository;
    private readonly IListingPopularityRepository _listingPopularityRepository;
    private readonly IValkeyProjectionRepository _valkeyRepository;
    private readonly ILogger<SnapshotPublishingService> _logger;

    public SnapshotPublishingService(
        IUserEquipmentTypeInterestRepository userInterestRepository,
        IListingPopularityRepository listingPopularityRepository,
        IValkeyProjectionRepository valkeyRepository,
        ILogger<SnapshotPublishingService> logger)
    {
        _userInterestRepository = userInterestRepository;
        _listingPopularityRepository = listingPopularityRepository;
        _valkeyRepository = valkeyRepository;
        _logger = logger;
    }

    public async Task<PublishResult> PublishUserAsync(Guid userId, CancellationToken cancellationToken)
    {
        var outcomes = await PublishUsersAsync([userId], cancellationToken);
        return outcomes[0].Result;
    }

    public async Task<PublishResult> PublishGlobalAsync(CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();

        using var internalCts = new CancellationTokenSource(PublishDeadline);
        using var linkedCts = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken, internalCts.Token);
        var token = linkedCts.Token;

        RankingLease? lease = null;
        try
        {
            var acquireResult = await _valkeyRepository.TryAcquireGlobalLeaseAsync(token);
            if (acquireResult.Status == LeaseAcquireStatus.Busy)
            {
                return new PublishResult(PublishOutcome.Busy, acquireResult.Reason ?? "Global ranking is busy.");
            }

            if (acquireResult.Status == LeaseAcquireStatus.Unavailable)
            {
                return new PublishResult(PublishOutcome.Unavailable, acquireResult.Reason ?? "Valkey is unavailable.");
            }

            if (acquireResult.Status == LeaseAcquireStatus.Failed || acquireResult.Lease == null)
            {
                return new PublishResult(PublishOutcome.Failed, acquireResult.Reason ?? "Failed to acquire global lease.");
            }

            lease = acquireResult.Lease;

            var items = await _listingPopularityRepository.GetTopPopularListingsAsync(MaxGlobalPopularListings, token);
            var outcome = await _valkeyRepository.ReplaceGlobalRankingAsync(lease, items, SnapshotTtl, token);
            return new PublishResult(outcome);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            throw;
        }
        catch (OperationCanceledException) when (internalCts.IsCancellationRequested)
        {
            _logger.LogWarning("Publish global ranking exceeded 5-second deadline.");
            return new PublishResult(PublishOutcome.Unavailable, "Publish global ranking timed out after 5 seconds.");
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Unexpected error publishing global ranking.");
            return new PublishResult(PublishOutcome.Failed, "An error occurred while publishing global ranking.");
        }
        finally
        {
            if (lease != null)
            {
                try
                {
                    await _valkeyRepository.ReleaseLeaseAsync(lease, token);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to release global lease during cleanup.");
                }
            }
        }
    }

    private async Task<(Guid UserId, PublishResult Result)[]> PublishUsersAsync(Guid[] userIds, CancellationToken cancellationToken)
    {
        cancellationToken.ThrowIfCancellationRequested();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        deadline.CancelAfter(PublishDeadline);
        CancellationToken token = deadline.Token;

        var leases = new Dictionary<Guid, RankingLease>();
        var outcomes = new Dictionary<Guid, PublishResult>();
        try
        {
            foreach (Guid userId in userIds)
            {
                var acquired = await _valkeyRepository.TryAcquireUserLeaseAsync(userId, token);
                if (GetLeaseFailure(acquired) is { } failure)
                    outcomes.Add(userId, failure);
                else
                    leases.Add(userId, acquired.Lease!);
                token.ThrowIfCancellationRequested();
            }

            // Read after acquiring leases so a sweep cannot overwrite a newer publish for the same user.
            if (leases.Count > 0)
            {
                var rankings = await _userInterestRepository.GetTopInterestsForUsersAsync(
                    leases.Keys.ToArray(), MaxUserInterests, token);
                foreach (var (userId, lease) in leases)
                {
                    var items = rankings.GetValueOrDefault(userId) ?? [];
                    outcomes.Add(userId, new PublishResult(
                        await _valkeyRepository.ReplaceUserRankingAsync(lease, items, SnapshotTtl, token)));
                }
            }
        }
        catch (Exception ex) when (!cancellationToken.IsCancellationRequested)
        {
            _logger.LogWarning(ex, "Failed to publish a batch of {Count} user rankings.", userIds.Length);
            var failure = deadline.IsCancellationRequested
                ? new PublishResult(PublishOutcome.Unavailable, "Publish user ranking timed out after 5 seconds.")
                : new PublishResult(PublishOutcome.Failed, "An error occurred while publishing user ranking.");
            foreach (Guid userId in userIds)
                outcomes.TryAdd(userId, failure);
        }
        finally
        {
            using var cleanup = new CancellationTokenSource(TimeSpan.FromMilliseconds(250));
            foreach (var (userId, lease) in leases)
            {
                if (outcomes.GetValueOrDefault(userId)?.Outcome is PublishOutcome.Published or PublishOutcome.LeaseLost)
                    continue;

                try
                {
                    await _valkeyRepository.ReleaseLeaseAsync(lease, cleanup.Token);
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "Failed to release a user ranking lease.");
                }
            }
        }

        return userIds.Select(userId => (userId, outcomes[userId])).ToArray();
    }

    private static PublishResult? GetLeaseFailure(LeaseAcquireResult result) => result.Status switch
    {
        LeaseAcquireStatus.Busy => new PublishResult(PublishOutcome.Busy, result.Reason ?? "User ranking is busy."),
        LeaseAcquireStatus.Unavailable => new PublishResult(PublishOutcome.Unavailable, result.Reason ?? "Valkey is unavailable."),
        LeaseAcquireStatus.Acquired when result.Lease is not null => null,
        _ => new PublishResult(PublishOutcome.Failed, result.Reason ?? "Failed to acquire user lease.")
    };

    public async Task<RebuildCacheResult> RebuildCacheAsync(CancellationToken cancellationToken)
    {
        long startedAt = Stopwatch.GetTimestamp();
        int totalEvaluated = 0;
        int publishedCount = 0;
        int busyCount = 0;
        int leaseLostCount = 0;
        int failedCount = 0;
        var errors = new List<RebuildErrorDetail>();

        // 1. Publish global popular listings first
        totalEvaluated++;
        var globalResult = await PublishGlobalAsync(cancellationToken);
        switch (globalResult.Outcome)
        {
            case PublishOutcome.Published:
                publishedCount++;
                break;
            case PublishOutcome.Busy:
                busyCount++;
                break;
            case PublishOutcome.LeaseLost:
                leaseLostCount++;
                break;
            case PublishOutcome.Unavailable:
                failedCount++;
                errors.Add(new RebuildErrorDetail("global", "VALKEY_UNAVAILABLE", globalResult.Reason ?? "Valkey is unavailable."));
                _logger.LogWarning("Valkey is unavailable during rebuild. Terminating rebuild cycle early.");
                return new RebuildCacheResult(totalEvaluated, publishedCount, busyCount, leaseLostCount, failedCount, errors);
            case PublishOutcome.Failed:
                failedCount++;
                errors.Add(new RebuildErrorDetail("global", "PUBLISH_FAILED", globalResult.Reason ?? "Failed to publish global ranking."));
                break;
        }

        // 2. Iterate all users with interest using cursor-based pagination
        Guid? afterUserId = null;
        while (true)
        {
            cancellationToken.ThrowIfCancellationRequested();

            IReadOnlyList<Guid> userIds;
            try
            {
                userIds = await _userInterestRepository.GetDistinctUserIdsAsync(afterUserId, UserPageSize, cancellationToken);
            }
            catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
            {
                throw;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "PostgreSQL query error during user enumeration cursor after {AfterUserId}. Aborting cycle.", afterUserId);
                errors.Add(new RebuildErrorDetail("user_enumeration", "POSTGRES_ERROR", "Failed to query distinct users from database."));
                break;
            }

            if (userIds.Count == 0)
            {
                break;
            }

            foreach (var batch in userIds.Chunk(20))
            foreach (var (userId, userResult) in await PublishUsersAsync(batch, cancellationToken))
            {
                cancellationToken.ThrowIfCancellationRequested();
                totalEvaluated++;

                switch (userResult.Outcome)
                {
                    case PublishOutcome.Published:
                        publishedCount++;
                        break;
                    case PublishOutcome.Busy:
                        busyCount++;
                        break;
                    case PublishOutcome.LeaseLost:
                        leaseLostCount++;
                        break;
                    case PublishOutcome.Unavailable:
                        failedCount++;
                        errors.Add(new RebuildErrorDetail($"user:{userId:D}", "VALKEY_UNAVAILABLE", userResult.Reason ?? "Valkey is unavailable."));
                        _logger.LogWarning("Valkey is unavailable during user rebuild. Terminating rebuild cycle early.");
                        return new RebuildCacheResult(totalEvaluated, publishedCount, busyCount, leaseLostCount, failedCount, errors);
                    case PublishOutcome.Failed:
                        failedCount++;
                        errors.Add(new RebuildErrorDetail($"user:{userId:D}", "PUBLISH_FAILED", userResult.Reason ?? "Failed to publish user ranking."));
                        break;
                }

                afterUserId = userId;
            }
        }

        cancellationToken.ThrowIfCancellationRequested();

        _logger.LogInformation(
            "Cache rebuild cycle summary: Evaluated={Total}, Published={Published}, Busy={Busy}, LeaseLost={LeaseLost}, Failed={Failed}, Errors={Errors}, DurationMs={DurationMs}.",
            totalEvaluated, publishedCount, busyCount, leaseLostCount, failedCount, errors.Count,
            Stopwatch.GetElapsedTime(startedAt).TotalMilliseconds);

        return new RebuildCacheResult(totalEvaluated, publishedCount, busyCount, leaseLostCount, failedCount, errors);
    }
}
