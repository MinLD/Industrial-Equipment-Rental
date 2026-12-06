using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using System.Text;
using Dprental.NotificationService.Application.Email;
using Microsoft.AspNetCore.Mvc;

namespace Dprental.NotificationService.Api.Controllers;

[ApiController]
[ApiExplorerSettings(IgnoreApi = true)]
[Route("api/v1/notifications/internal/password-reset-email")]
public sealed class PasswordResetEmailController(IEmailSender sender, IConfiguration configuration) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> SendAsync(PasswordResetEmailRequest request, CancellationToken cancellationToken)
    {
        string? key = configuration["InternalAuthentication:ApiKey"];
        if (string.IsNullOrWhiteSpace(key) || !Request.Headers.TryGetValue("X-Api-Key", out var supplied)
            || supplied.Count != 1 || !CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(key), Encoding.UTF8.GetBytes(supplied.ToString())))
        {
            return Unauthorized();
        }

        if (request.OtpId == Guid.Empty)
            return BadRequest();

        EmailSendResult result = await sender.SendEmailAsync(request.OtpId, request.Email,
            "DPRENTAL – Mã khôi phục mật khẩu",
            $"<p>Mã khôi phục mật khẩu của bạn là <strong>{request.Otp}</strong>.</p>",
            cancellationToken);
        return result.Outcome switch
        {
            EmailSendOutcome.Success => NoContent(),
            EmailSendOutcome.PermanentRejection => UnprocessableEntity(),
            _ => StatusCode(StatusCodes.Status503ServiceUnavailable)
        };
    }
}

public sealed record PasswordResetEmailRequest(
    Guid OtpId,
    [property: Required, EmailAddress, StringLength(254)] string Email,
    [property: Required, RegularExpression("[0-9]{6}")] string Otp);
