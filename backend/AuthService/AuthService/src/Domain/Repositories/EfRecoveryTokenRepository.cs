using Dprental.AuthService.Domain.Entities;
using Microsoft.EntityFrameworkCore;

using Dprental.AuthService.Domain.IRepositories;

namespace Dprental.AuthService.Domain.Repositories;

public class EfRecoveryTokenRepository(AuthDbContext dbContext) : IRecoveryTokenRepository
{
    private async Task AddAsync(RecoveryToken token, CancellationToken cancellationToken = default)
    {
        await dbContext.RecoveryTokens.AddAsync(token, cancellationToken);
        await dbContext.SaveChangesAsync(cancellationToken);
    }

    public async Task IssueOtpAsync(RecoveryToken otp, CancellationToken cancellationToken = default)
    {
        await using var transaction = dbContext.Database.IsRelational()
            ? await dbContext.Database.BeginTransactionAsync(cancellationToken)
            : null;
        if (transaction is not null)
        {
            // Serialize issuance for a user even when no prior recovery code exists.
            await dbContext.Database.ExecuteSqlInterpolatedAsync(
                $"""SELECT pg_advisory_xact_lock(hashtextextended({"auth:recovery:" + otp.UserId}, 0))""",
                cancellationToken);
        }

        await InvalidateActiveByUserAndPurposeAsync(otp.UserId, otp.Purpose, otp.CreatedAtUtc, cancellationToken);
        await AddAsync(otp, cancellationToken);
        if (transaction is not null)
            await transaction.CommitAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<RecoveryEmailDelivery>> ClaimPendingEmailsAsync(DateTime now, CancellationToken cancellationToken)
    {
        await dbContext.RecoveryTokens
            .Where(token => token.ProtectedOtp != null && (token.UsedAtUtc != null || token.ExpiresAtUtc <= now || !token.User.IsActive))
            .ExecuteUpdateAsync(update => update.SetProperty(token => token.ProtectedOtp, (string?)null)
                .SetProperty(token => token.EmailRetryAtUtc, (DateTime?)null), cancellationToken);

        var pending = dbContext.RecoveryTokens
            .Where(token => token.ProtectedOtp != null && token.UsedAtUtc == null && token.ExpiresAtUtc > now && token.User.IsActive
                && (token.EmailRetryAtUtc == null || token.EmailRetryAtUtc <= now));
        var candidates = await pending.OrderBy(token => token.CreatedAtUtc).Take(5)
            .Select(token => new RecoveryEmailDelivery(token.Id, token.User.Email, token.ProtectedOtp!))
            .ToListAsync(cancellationToken);

        var claimed = new List<RecoveryEmailDelivery>(candidates.Count);
        foreach (var candidate in candidates)
        {
            int changed = await pending.Where(token => token.Id == candidate.OtpId)
                .ExecuteUpdateAsync(update => update.SetProperty(token => token.EmailRetryAtUtc, now.AddMinutes(1)), cancellationToken);
            if (changed == 1)
                claimed.Add(candidate);
        }

        return claimed;
    }

    public Task CompleteEmailAsync(Guid otpId, CancellationToken cancellationToken) =>
        dbContext.RecoveryTokens.Where(token => token.Id == otpId)
            .ExecuteUpdateAsync(update => update.SetProperty(token => token.ProtectedOtp, (string?)null)
                .SetProperty(token => token.EmailRetryAtUtc, (DateTime?)null), cancellationToken);

    public async Task<RecoveryToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken = default)
    {
        return await dbContext.RecoveryTokens
            .FirstOrDefaultAsync(rt => rt.TokenHash == tokenHash, cancellationToken);
    }

    public async Task<bool> ExchangeOtpAsync(Guid otpId, RecoveryToken resetToken, CancellationToken cancellationToken = default)
    {
        DateTime now = resetToken.CreatedAtUtc;
        var activeOtp = dbContext.RecoveryTokens.Where(token => token.Id == otpId
            && token.UserId == resetToken.UserId && token.Purpose == "ResetPasswordOtp"
            && token.UsedAtUtc == null && token.ExpiresAtUtc > now);

        await using var transaction = dbContext.Database.IsRelational()
            ? await dbContext.Database.BeginTransactionAsync(cancellationToken)
            : null;
        if (transaction is not null)
        {
            int changed = await activeOtp.ExecuteUpdateAsync(update => update.SetProperty(token => token.UsedAtUtc, now)
                .SetProperty(token => token.ProtectedOtp, (string?)null)
                .SetProperty(token => token.EmailRetryAtUtc, (DateTime?)null), cancellationToken);
            if (changed != 1)
                return false;
        }
        else
        {
            RecoveryToken? otp = await activeOtp.SingleOrDefaultAsync(cancellationToken);
            if (otp is null)
                return false;
            otp.UsedAtUtc = now;
            otp.ProtectedOtp = null;
            otp.EmailRetryAtUtc = null;
        }

        await AddAsync(resetToken, cancellationToken);
        if (transaction is not null)
            await transaction.CommitAsync(cancellationToken);
        return true;
    }

    public async Task<int> InvalidateActiveByUserAndPurposeAsync(Guid userId, string purpose, DateTime utcNow, CancellationToken cancellationToken = default)
    {
        List<RecoveryToken> activeTokens = await dbContext.RecoveryTokens
            .Where(rt => rt.UserId == userId && rt.Purpose == purpose && rt.UsedAtUtc == null)
            .ToListAsync(cancellationToken);

        foreach (RecoveryToken token in activeTokens)
        {
            token.UsedAtUtc = utcNow;
            token.ProtectedOtp = null;
            token.EmailRetryAtUtc = null;
        }

        if (activeTokens.Count > 0)
        {
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        return activeTokens.Count;
    }
}
