using Dprental.AuthService.Api.Security;
using Dprental.AuthService.Domain.IRepositories;

namespace Dprental.AuthService.Api.Background;

internal sealed partial class PasswordResetEmailWorker(
    IServiceScopeFactory scopeFactory,
    IHttpClientFactory clientFactory,
    PasswordResetCodeProtection codeProtection,
    TimeProvider clock,
    ILogger<PasswordResetEmailWorker> logger) : BackgroundService
{
    internal const string ClientName = "PasswordResetEmail";

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5), clock);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var repository = scope.ServiceProvider.GetRequiredService<IRecoveryTokenRepository>();
                using var client = clientFactory.CreateClient(ClientName);
                var emails = await repository.ClaimPendingEmailsAsync(clock.GetUtcNow().UtcDateTime, stoppingToken);
                foreach (var email in emails)
                {
                    try
                    {
                        using var response = await client.PostAsJsonAsync("api/v1/notifications/internal/password-reset-email",
                            new { email.OtpId, email.Email, Otp = codeProtection.Unprotect(email.ProtectedOtp) }, stoppingToken);
                        if (response.IsSuccessStatusCode || response.StatusCode == System.Net.HttpStatusCode.UnprocessableEntity)
                            await repository.CompleteEmailAsync(email.OtpId, stoppingToken);
                        else
                            LogHttpFailure(logger, (int)response.StatusCode);
                    }
                    catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
                    {
                        LogAttemptFailure(logger, ex.GetType().Name);
                    }
                }
            }
            catch (Exception ex) when (!stoppingToken.IsCancellationRequested)
            {
                LogQueueFailure(logger, ex.GetType().Name);
            }
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Password reset email request returned HTTP {StatusCode}.")]
    private static partial void LogHttpFailure(ILogger logger, int statusCode);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Password reset email attempt failed with {ErrorType}.")]
    private static partial void LogAttemptFailure(ILogger logger, string errorType);

    [LoggerMessage(Level = LogLevel.Error, Message = "Password reset email queue processing failed with {ErrorType}.")]
    private static partial void LogQueueFailure(ILogger logger, string errorType);
}
