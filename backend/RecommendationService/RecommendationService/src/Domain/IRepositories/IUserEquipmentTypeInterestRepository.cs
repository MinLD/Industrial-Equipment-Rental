namespace Dprental.RecommendationService.Domain.IRepositories;

public sealed record UserEquipmentTypeInterestItem(Guid EquipmentTypeId, long Score);

public interface IUserEquipmentTypeInterestRepository
{
    Task UpsertAsync(Guid userId, Guid equipmentTypeId, short scoreWeight, DateTimeOffset occurredAt, CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<Guid, IReadOnlyList<UserEquipmentTypeInterestItem>>> GetTopInterestsForUsersAsync(
        Guid[] userIds, int limit, CancellationToken cancellationToken);

    Task<IReadOnlyList<Guid>> GetDistinctUserIdsAsync(Guid? afterUserId, int take, CancellationToken cancellationToken);
}
