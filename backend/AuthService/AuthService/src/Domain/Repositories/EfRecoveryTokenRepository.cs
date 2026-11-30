using Dprental.AuthService.Domain.Entities;
using Microsoft.EntityFrameworkCore;

using Dprental.AuthService.Domain.IRepositories;

namespace Dprental.AuthService.Domain.Repositories;

public class EfRecoveryTokenRepository(AuthDbContext dbContext) : IRecoveryTokenRepository
{
    public async Task AddAsync(RecoveryToken token, CancellationToken cancellationToken = default)
    {
        await dbContext.RecoveryTokens.AddAsync(token, cancellationToken);
        await dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<RecoveryToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken = default)
    {
        return await dbContext.RecoveryTokens
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);
    }

    public async Task UpdateAsync(RecoveryToken token, CancellationToken cancellationToken = default)
    {
        dbContext.RecoveryTokens.Update(token);
        await dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task<int> InvalidateActiveByUserAndPurposeAsync(Guid userId, string purpose, DateTime utcNow, CancellationToken cancellationToken = default)
    {
        List<RecoveryToken> activeTokens = await dbContext.RecoveryTokens
            .Where(rt => rt.UserId == userId && rt.Purpose == purpose && rt.UsedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (RecoveryToken token in activeTokens)
        {
            token.UsedAtUtc = utcNow;
        }

        if (activeTokens.Count > 0)
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        return activeTokens.Count;
    }
}
