using Dprental.AuthService.Application.IServices;
using Microsoft.AspNetCore.DataProtection;

namespace Dprental.AuthService.Api.Security;

/// <summary>Protects recovery codes while they are queued for delivery.</summary>
public sealed class PasswordResetCodeProtection(IDataProtectionProvider provider) : IPasswordResetCodeProtection
{
    private readonly IDataProtector _protector = provider.CreateProtector("DPRENTAL.Auth.PasswordResetEmail.v1");

    /// <inheritdoc />
    public string Protect(string otp) => _protector.Protect(otp);

    internal string Unprotect(string protectedOtp) => _protector.Unprotect(protectedOtp);
}
