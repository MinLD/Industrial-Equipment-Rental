using Dprental.CatalogService.Application.IServices;
using Dprental.CatalogService.Common;

namespace Dprental.CatalogService.Application.Clients;

/// <summary>
/// DTO chứa số lượng listing nhóm theo equipmentTypeId và brandId từ InventoryService.
/// </summary>
public sealed record InventoryListingStatisticsDto(
    IReadOnlyDictionary<Guid, int> ByEquipmentType,
    IReadOnlyDictionary<Guid, int> ByBrand
);

/// <summary>
/// HTTP client tích hợp với InventoryService để đọc thống kê số lượng listing.
/// </summary>
public interface IInventoryServiceClient
{
    /// <summary>
    /// Đọc thống kê số tin đăng theo scope (public | mine) và trạng thái tùy chọn.
    /// </summary>
    Task<Result<InventoryListingStatisticsDto>> GetListingStatisticsAsync(
        string scope,
        string? listingStatus,
        CancellationToken cancellationToken = default);
}

internal static class InventoryDiscoveryStatistics
{
    public static Task<Result<InventoryListingStatisticsDto>> GetDiscoveryStatisticsAsync(
        this IInventoryServiceClient client,
        ICatalogCallerContext? caller,
        string? requestedScope,
        string? listingStatus,
        CancellationToken cancellationToken)
    {
        string scope = string.IsNullOrWhiteSpace(requestedScope) ? "public" : requestedScope.Trim().ToLowerInvariant();
        if (scope == "mine" && (caller is null || !caller.IsAuthenticated || !caller.UserId.HasValue))
        {
            return Task.FromResult<Result<InventoryListingStatisticsDto>>(
                Error.Unauthorized("AUTH_REQUIRED", "Yêu cầu đăng nhập để truy cập scope=mine."));
        }

        return client.GetListingStatisticsAsync(scope, listingStatus, cancellationToken);
    }
}
