namespace Dprental.AuthService.Application.IServices;

public interface IPasswordResetCodeProtection
{
    string Protect(string otp);
}
