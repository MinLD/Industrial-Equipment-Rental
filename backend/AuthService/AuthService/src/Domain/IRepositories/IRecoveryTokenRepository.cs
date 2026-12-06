using Dprental.AuthService.Domain.Entities;

namespace Dprental.AuthService.Domain.IRepositories;

public interface IRecoveryTokenRepository
{
    Task IssueOtpAsync(RecoveryToken otp, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<RecoveryEmailDelivery>> ClaimPendingEmailsAsync(DateTime now, CancellationToken cancellationToken);
    Task CompleteEmailAsync(Guid otpId, CancellationToken cancellationToken);
    Task<RecoveryToken?> FindByHashAsync(string tokenHash, CancellationToken cancellationToken = default);
    Task<bool> ExchangeOtpAsync(Guid otpId, RecoveryToken resetToken, CancellationToken cancellationToken = default);
    Task<int> InvalidateActiveByUserAndPurposeAsync(Guid userId, string purpose, DateTime utcNow, CancellationToken cancellationToken = default);
}

public sealed record RecoveryEmailDelivery(Guid OtpId, string Email, string ProtectedOtp);
