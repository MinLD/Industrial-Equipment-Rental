using Dprental.RecommendationService.Domain.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Dprental.RecommendationService.Domain.Repositories;

public sealed class UserEquipmentTypeInterestRepository : IUserEquipmentTypeInterestRepository
{
    private readonly RecommendationServiceDbContext _dbContext;

    public UserEquipmentTypeInterestRepository(RecommendationServiceDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task UpsertAsync(Guid userId, Guid equipmentTypeId, short scoreWeight, DateTimeOffset occurredAt, CancellationToken cancellationToken)
    {
        const string sql = @"
            INSERT INTO recommendation.user_equipment_type_interest (
                user_id,
                equipment_type_id,
                score,
                last_occurred_at,
                updated_at
            ) VALUES (
                {0},
                {1},
                {2},
                {3},
                clock_timestamp()
            )
            ON CONFLICT (user_id, equipment_type_id) DO UPDATE SET
                score = recommendation.user_equipment_type_interest.score + EXCLUDED.score,
                last_occurred_at = GREATEST(recommendation.user_equipment_type_interest.last_occurred_at, EXCLUDED.last_occurred_at),
                updated_at = clock_timestamp();
        ";

        await _dbContext.Database.ExecuteSqlRawAsync(
            sql,
            [userId, equipmentTypeId, (long)scoreWeight, occurredAt],
            cancellationToken);
    }

    public async Task<IReadOnlyDictionary<Guid, IReadOnlyList<UserEquipmentTypeInterestItem>>> GetTopInterestsForUsersAsync(
        Guid[] userIds, int limit, CancellationToken cancellationToken)
    {
        var interests = _dbContext.UserEquipmentTypeInterests.AsNoTracking();
        var users = _dbContext.Database.SqlQuery<Guid>($"""SELECT unnest({userIds}) AS "Value" """);
        var rows = await users
            .SelectMany(userId => interests.Where(item => item.UserId == userId)
                .OrderByDescending(item => item.Score)
                .ThenByDescending(item => item.EquipmentTypeId)
                .Take(limit))
            .Select(item => new { item.UserId, item.EquipmentTypeId, item.Score })
            .ToListAsync(cancellationToken);

        return rows.GroupBy(item => item.UserId).ToDictionary(group => group.Key,
            group => (IReadOnlyList<UserEquipmentTypeInterestItem>)group
                .OrderByDescending(item => item.Score).ThenByDescending(item => item.EquipmentTypeId)
                .Select(item => new UserEquipmentTypeInterestItem(item.EquipmentTypeId, item.Score)).ToArray());
    }

    public async Task<IReadOnlyList<Guid>> GetDistinctUserIdsAsync(Guid? afterUserId, int take, CancellationToken cancellationToken)
    {
        var query = _dbContext.UserEquipmentTypeInterests
            .AsNoTracking();

        if (afterUserId.HasValue)
        {
            var cursor = afterUserId.Value;
            query = query.Where(x => x.UserId.CompareTo(cursor) > 0);
        }

        return await query
            .Select(x => x.UserId)
            .Distinct()
            .OrderBy(u => u)
            .Take(take)
            .ToListAsync(cancellationToken);
    }
}
