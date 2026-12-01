using Dprental.ReviewService.Application.DTOs.Reviews;
using Dprental.ReviewService.Common;
using Dprental.ReviewService.Common.Enums;
using Dprental.ReviewService.Domain.IRepositories;
using Microsoft.Extensions.Logging;

namespace Dprental.ReviewService.Application.Services;

/// <summary>
/// Dịch vụ xử lý các truy vấn đánh giá (Public, Author, Reputation, Summary, Pending) thông qua repository contracts.
/// </summary>
public sealed class ReviewQueryService : IReviewQueryService
{
    private readonly IReviewRepository _reviewRepository;
    private readonly IReviewProjectionRepository _projectionRepository;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<ReviewQueryService>? _logger;

    public ReviewQueryService(
        IReviewRepository reviewRepository,
        IReviewProjectionRepository projectionRepository,
        TimeProvider? timeProvider = null,
        ILogger<ReviewQueryService>? logger = null)
    {
        _reviewRepository = reviewRepository ?? throw new ArgumentNullException(nameof(reviewRepository));
        _projectionRepository = projectionRepository ?? throw new ArgumentNullException(nameof(projectionRepository));
        _timeProvider = timeProvider ?? TimeProvider.System;
        _logger = logger;
    }

    /// <inheritdoc />
    public async Task<Result<ReviewDetailResponse>> GetReviewDetailAsync(
        Guid reviewId,
        ReviewActorContext actor,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(actor);

        if (actor.ActorId == Guid.Empty)
        {
            return Result.Failure<ReviewDetailResponse>(
                Error.Unauthorized("UNAUTHORIZED", "Người dùng chưa được xác thực."));
        }

        var review = await _reviewRepository.GetByIdAsync(reviewId, cancellationToken);
        if (review == null)
        {
            return Result.Failure<ReviewDetailResponse>(
                Error.NotFound("REVIEW_NOT_FOUND", "Không tìm thấy đánh giá đã chỉ định."));
        }

        // Quyền riêng tư: Chỉ Author, Subject, hoặc Admin mới được xem
        bool isAuthor = actor.ActorId == review.AuthorId;
        bool isSubject = actor.ActorId == review.SubjectId;

        if (!isAuthor && !isSubject && !actor.IsAdmin)
        {
            // Trả về 404 REVIEW_NOT_FOUND để không tiết lộ sự tồn tại của review
            return Result.Failure<ReviewDetailResponse>(
                Error.NotFound("REVIEW_NOT_FOUND", "Không tìm thấy đánh giá đã chỉ định."));
        }

        return Result.Success(ReviewDetailResponse.FromEntity(review));
    }

    /// <inheritdoc />
    public async Task<Result<PagedResult<PublicReviewItemResponse>>> GetListingReviewsAsync(
        Guid listingId,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (listingId == Guid.Empty)
        {
            return Result.Failure<PagedResult<PublicReviewItemResponse>>(
                Error.Validation("INVALID_LISTING_ID", "Mã thiết bị không hợp lệ."));
        }

        var safePage = Math.Max(1, page);
        var safePageSize = pageSize < 1 ? 20 : Math.Min(pageSize, 50);

        var (items, totalCount) = await _reviewRepository.GetPublicListingReviewsAsync(
            listingId,
            safePage,
            safePageSize,
            cancellationToken);

        var mappedItems = items
            .Select(r => PublicReviewItemResponse.FromEntity(r))
            .ToList();

        var totalPages = totalCount <= 0 ? 0 : (int)Math.Ceiling((double)totalCount / safePageSize);

        return Result.Success(new PagedResult<PublicReviewItemResponse>(
            mappedItems,
            safePage,
            safePageSize,
            totalCount,
            totalPages));
    }

    /// <inheritdoc />
    public async Task<Result<PagedResult<PublicReviewItemResponse>>> GetSupplierReviewsAsync(
        Guid supplierId,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (supplierId == Guid.Empty)
        {
            return Result.Failure<PagedResult<PublicReviewItemResponse>>(
                Error.Validation("INVALID_SUPPLIER_ID", "Mã nhà cung cấp không hợp lệ."));
        }

        var safePage = Math.Max(1, page);
        var safePageSize = pageSize < 1 ? 20 : Math.Min(pageSize, 50);

        var (items, totalCount) = await _reviewRepository.GetPublicSupplierReviewsAsync(
            supplierId,
            safePage,
            safePageSize,
            cancellationToken);

        var mappedItems = items
            .Select(r => PublicReviewItemResponse.FromEntity(r))
            .ToList();

        var totalPages = totalCount <= 0 ? 0 : (int)Math.Ceiling((double)totalCount / safePageSize);

        return Result.Success(new PagedResult<PublicReviewItemResponse>(
            mappedItems,
            safePage,
            safePageSize,
            totalCount,
            totalPages));
    }

    /// <inheritdoc />
    public async Task<Result<PagedResult<ReviewDetailResponse>>> GetMyReviewsAsync(
        Guid actorId,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (actorId == Guid.Empty)
        {
            return Result.Failure<PagedResult<ReviewDetailResponse>>(
                Error.Unauthorized("UNAUTHORIZED", "Mã người dùng không hợp lệ."));
        }

        var safePage = Math.Max(1, page);
        var safePageSize = pageSize < 1 ? 20 : Math.Min(pageSize, 50);

        var (items, totalCount) = await _reviewRepository.GetMyReviewsAsync(
            actorId,
            safePage,
            safePageSize,
            cancellationToken);

        var mappedItems = items
            .Select(ReviewDetailResponse.FromEntity)
            .ToList();

        var totalPages = totalCount <= 0 ? 0 : (int)Math.Ceiling((double)totalCount / safePageSize);

        return Result.Success(new PagedResult<ReviewDetailResponse>(
            mappedItems,
            safePage,
            safePageSize,
            totalCount,
            totalPages));
    }

    /// <inheritdoc />
    public Task<Result<PagedResult<ReviewDetailResponse>>> GetMyReviewsAsync(
        ReviewActorContext actor,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(actor);
        return GetMyReviewsAsync(actor.ActorId, page, pageSize, cancellationToken);
    }

    /// <inheritdoc />
    public async Task<Result<ReviewSummaryResponse>> GetSummaryAsync(
        string targetType,
        Guid targetId,
        CancellationToken cancellationToken = default)
    {
        var isListing = string.Equals(targetType, "listing", StringComparison.OrdinalIgnoreCase);
        var isSupplier = string.Equals(targetType, "supplier", StringComparison.OrdinalIgnoreCase);

        if (!isListing && !isSupplier)
        {
            return Result.Failure<ReviewSummaryResponse>(
                Error.Validation(
                    "INVALID_TARGET_TYPE",
                    $"Loại đối tượng không hợp lệ: '{targetType}'. Chỉ chấp nhận 'listing' hoặc 'supplier'."));
        }

        if (targetId == Guid.Empty)
        {
            return Result.Failure<ReviewSummaryResponse>(
                Error.Validation("INVALID_TARGET_ID", "Mã đối tượng không hợp lệ."));
        }

        var normalizedTargetType = isListing ? "listing" : "supplier";

        var summaries = await GetSummariesAsync(normalizedTargetType, [targetId], cancellationToken);
        return Result.Success(summaries[0]);
    }

    public async Task<Result<IReadOnlyList<ReviewSummaryResponse>>> GetListingSummariesAsync(
        IReadOnlyList<Guid>? listingIds,
        CancellationToken cancellationToken = default)
    {
        if (listingIds is null || listingIds.Count is < 1 or > 100 || listingIds.Contains(Guid.Empty))
        {
            return Result.Failure<IReadOnlyList<ReviewSummaryResponse>>(
                Error.Validation("INVALID_LISTING_IDS", "Provide 1 to 100 non-empty listing UUIDs."));
        }

        return Result.Success(await GetSummariesAsync("listing", listingIds.Distinct().ToArray(), cancellationToken));
    }

    private async Task<IReadOnlyList<ReviewSummaryResponse>> GetSummariesAsync(
        string targetType, IReadOnlyList<Guid> ids, CancellationToken cancellationToken)
    {
        var ratings = await _reviewRepository.GetRatingSummariesAsync(targetType, ids, cancellationToken);
        return ids.Select(id =>
        {
            var (count, average, distribution) = ratings[id];
            var stars = ReviewSummaryResponse.CreateEmptyDistribution();
            foreach (var (rating, total) in distribution)
            {
                stars[rating.ToString(System.Globalization.CultureInfo.InvariantCulture)] = total;
            }

            return new ReviewSummaryResponse(targetType, id, average, count, stars);
        }).ToArray();
    }

    /// <inheritdoc />
    public async Task<Result<PagedResult<PendingReviewItemResponse>>> GetPendingReviewsAsync(
        Guid actorId,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (actorId == Guid.Empty)
        {
            return Result.Failure<PagedResult<PendingReviewItemResponse>>(
                Error.Unauthorized("UNAUTHORIZED", "Xác thực không hợp lệ."));
        }

        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 50) pageSize = 50;

        var nowUtc = _timeProvider.GetUtcNow();

        var (items, totalCount) = await _projectionRepository.GetPendingEligibleItemsAsync(
            actorId,
            nowUtc,
            page,
            pageSize,
            cancellationToken);

        var responses = items.Select(p =>
        {
            var isRenter = p.RenterId == actorId;
            var counterpartId = isRenter ? p.SupplierId : p.RenterId;
            var dirStr = isRenter ? "renter_to_supplier_listing" : "supplier_to_renter";
            var daysRemaining = (int)Math.Max(0, Math.Ceiling((p.DeadlineAt!.Value - nowUtc).TotalDays));

            return new PendingReviewItemResponse(
                OrderId: p.OrderId,
                ItemId: p.ItemId,
                EquipmentListingId: p.EquipmentListingId,
                CounterpartId: counterpartId,
                Direction: dirStr,
                CompletedAt: p.CompletedAt!.Value,
                DeadlineAt: p.DeadlineAt!.Value,
                DaysRemaining: daysRemaining);
        }).ToList();

        return Result.Success(PagedResult<PendingReviewItemResponse>.Create(
            items: responses,
            page: page,
            pageSize: pageSize,
            totalCount: totalCount));
    }

    /// <inheritdoc />
    public async Task<Result<PagedResult<ReviewDetailResponse>>> GetReceivedReviewsAsync(
        Guid actorId,
        int page = 1,
        int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (actorId == Guid.Empty)
        {
            return Result.Failure<PagedResult<ReviewDetailResponse>>(
                Error.Unauthorized("UNAUTHORIZED", "Xác thực không hợp lệ."));
        }

        if (page < 1) page = 1;
        if (pageSize < 1) pageSize = 20;
        if (pageSize > 50) pageSize = 50;

        var (items, totalCount) = await _reviewRepository.GetReceivedReviewsAsync(
            actorId,
            page,
            pageSize,
            cancellationToken);

        var responses = items.Select(r => new ReviewDetailResponse(
            ReviewId: r.Id,
            OrderId: r.OrderId,
            ItemId: r.ItemId,
            Direction: r.Direction == ReviewDirection.supplier_to_renter ? "supplier_to_renter" : "renter_to_supplier_listing",
            AuthorId: r.AuthorId,
            SubjectId: r.SubjectId,
            EquipmentListingId: r.EquipmentListingId,
            Rating: r.Rating,
            Comment: r.Comment,
            AuthorState: r.AuthorState.ToString(),
            ModerationState: r.ModerationState.ToString(),
            Version: r.Version,
            CreatedAt: r.CreatedAt,
            UpdatedAt: r.UpdatedAt,
            WithdrawnAt: r.WithdrawnAt,
            CanEditUntil: r.CanEditUntil)).ToList();

        return Result.Success(PagedResult<ReviewDetailResponse>.Create(
            items: responses,
            page: page,
            pageSize: pageSize,
            totalCount: totalCount));
    }

    /// <inheritdoc />
    public async Task<Result<RenterReputationResponse>> GetRenterReputationAsync(
        Guid renterId,
        CancellationToken cancellationToken = default)
    {
        if (renterId == Guid.Empty)
        {
            return Result.Failure<RenterReputationResponse>(
                Error.Unauthorized("UNAUTHORIZED", "Xác thực không hợp lệ."));
        }

        var (count, avg, dist) = await _reviewRepository.GetRenterReputationAsync(renterId, cancellationToken);

        var stringDistribution = new Dictionary<string, int>
        {
            ["5"] = dist.TryGetValue(5, out var c5) ? c5 : 0,
            ["4"] = dist.TryGetValue(4, out var c4) ? c4 : 0,
            ["3"] = dist.TryGetValue(3, out var c3) ? c3 : 0,
            ["2"] = dist.TryGetValue(2, out var c2) ? c2 : 0,
            ["1"] = dist.TryGetValue(1, out var c1) ? c1 : 0
        };

        return Result.Success(new RenterReputationResponse(renterId, avg, count, stringDistribution));
    }

    /// <inheritdoc />
    public async Task<Result<BatchReviewStatusResponse>> GetBatchReviewStatusAsync(
        Guid actorId,
        BatchReviewStatusRequest request,
        CancellationToken cancellationToken = default)
    {
        if (actorId == Guid.Empty)
        {
            return Result.Failure<BatchReviewStatusResponse>(
                Error.Unauthorized("UNAUTHORIZED", "Xác thực không hợp lệ."));
        }

        if (request == null || request.Items == null || request.Items.Count == 0)
        {
            return Result.Failure<BatchReviewStatusResponse>(
                Error.Validation("EMPTY_BATCH_ITEMS", "Danh sách mục kiểm tra trạng thái đánh giá không được để trống."));
        }

        if (request.Items.Count > 100)
        {
            return Result.Failure<BatchReviewStatusResponse>(
                Error.Validation("BATCH_LIMIT_EXCEEDED", "Số lượng mục vượt quá giới hạn tối đa cho phép (100)."));
        }

        var seenPairs = new HashSet<(Guid OrderId, Guid ItemId)>();
        foreach (var item in request.Items)
        {
            if (item.OrderId == Guid.Empty || item.ItemId == Guid.Empty)
            {
                return Result.Failure<BatchReviewStatusResponse>(
                    Error.Validation("INVALID_IDENTIFIER", "Mã định danh orderId hoặc itemId không hợp lệ (Guid rỗng)."));
            }

            if (!seenPairs.Add((item.OrderId, item.ItemId)))
            {
                return Result.Failure<BatchReviewStatusResponse>(
                    Error.Validation("DUPLICATE_BATCH_ITEM", $"Cặp orderId và itemId bị trùng lặp: ({item.OrderId}, {item.ItemId})."));
            }
        }

        var nowUtc = _timeProvider.GetUtcNow();
        var itemIds = request.Items.Select(i => i.ItemId).Distinct().ToList();

        var projections = await _projectionRepository.GetByItemIdsAsync(itemIds, cancellationToken);
        var projectionMap = projections.ToDictionary(p => p.ItemId);

        var actorReviews = await _reviewRepository.GetActorReviewsByItemIdsAsync(actorId, itemIds, cancellationToken);
        var reviewMap = actorReviews.ToLookup(r => (r.OrderId, r.ItemId));

        var resultItems = new List<ReviewItemStatusResponse>(request.Items.Count);

        foreach (var item in request.Items)
        {
            var actorReview = reviewMap[(item.OrderId, item.ItemId)].FirstOrDefault();
            projectionMap.TryGetValue(item.ItemId, out var projection);

            // 1. Có review do actor tạo cho đúng order/item: REVIEWED, kể cả đã rút hoặc bị admin ẩn; trả ID review của chính actor.
            if (actorReview != null)
            {
                var deadlineAt = projection != null && projection.OrderId == item.OrderId ? projection.DeadlineAt : null;
                resultItems.Add(new ReviewItemStatusResponse(
                    item.OrderId,
                    item.ItemId,
                    new ReviewStatusDto(ReviewStatusState.Reviewed, actorReview.ReviewId, deadlineAt)));
                continue;
            }

            // 2. Không có projection đáng tin cậy hoặc actor không phải participant: UNKNOWN, không lộ ID review hay deadline.
            if (projection == null ||
                projection.OrderId != item.OrderId ||
                !projection.CompletedAt.HasValue ||
                !projection.DeadlineAt.HasValue ||
                (actorId != projection.RenterId && actorId != projection.SupplierId))
            {
                resultItems.Add(new ReviewItemStatusResponse(
                    item.OrderId,
                    item.ItemId,
                    new ReviewStatusDto(ReviewStatusState.Unknown, null, null)));
                continue;
            }

            // 3. Projection không đủ điều kiện hoặc actor trùng cả renter và supplier: NOT_ELIGIBLE.
            if (!projection.IsEligible || projection.RenterId == projection.SupplierId)
            {
                resultItems.Add(new ReviewItemStatusResponse(
                    item.OrderId,
                    item.ItemId,
                    new ReviewStatusDto(ReviewStatusState.NotEligible, null, null)));
                continue;
            }

            // 4. Projection hợp lệ nhưng now >= deadlineAt: EXPIRED.
            if (nowUtc >= projection.DeadlineAt.Value)
            {
                resultItems.Add(new ReviewItemStatusResponse(
                    item.OrderId,
                    item.ItemId,
                    new ReviewStatusDto(ReviewStatusState.Expired, null, projection.DeadlineAt)));
                continue;
            }

            // 5. Còn lại: AVAILABLE.
            resultItems.Add(new ReviewItemStatusResponse(
                item.OrderId,
                item.ItemId,
                new ReviewStatusDto(ReviewStatusState.Available, null, projection.DeadlineAt)));
        }

        return Result.Success(new BatchReviewStatusResponse(resultItems));
    }
}
