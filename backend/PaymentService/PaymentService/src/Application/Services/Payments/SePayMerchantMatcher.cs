using Dprental.PaymentService.Application.Options;
using Dprental.PaymentService.Domain.Entities;

namespace Dprental.PaymentService.Application.Services;

internal static class SePayMerchantMatcher
{
    public static bool MatchesIncoming(string gateway, string accountNumber, string? subAccount,
        Invoice invoice, PaymentMerchantOptions merchant, SePayOptions options)
    {
        string? bank = MapBank(gateway, merchant.Bank, options);
        if (bank is null ||
            !string.Equals(bank, invoice.MerchantBank, StringComparison.OrdinalIgnoreCase) ||
            !string.Equals(bank, merchant.Bank, StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        string? recipient = accountNumber;
        if (!string.IsNullOrWhiteSpace(options.VirtualAccountParentNumber))
        {
            if (!string.Equals(accountNumber, options.VirtualAccountParentNumber, StringComparison.Ordinal))
            {
                return false;
            }

            recipient = subAccount;
        }

        return !string.IsNullOrWhiteSpace(recipient) &&
               string.Equals(recipient, invoice.MerchantAccount, StringComparison.Ordinal) &&
               string.Equals(recipient, merchant.Account, StringComparison.Ordinal) &&
               (string.IsNullOrWhiteSpace(options.AccountNumber) ||
                string.Equals(recipient, options.AccountNumber, StringComparison.Ordinal));
    }

    private static string? MapBank(string gateway, string merchantBank, SePayOptions options)
    {
        if (string.IsNullOrWhiteSpace(gateway)) return null;
        if (options.GatewayMapping.TryGetValue(gateway, out string? mappedBank)) return mappedBank;
        if (string.Equals(gateway, options.Gateway, StringComparison.OrdinalIgnoreCase) ||
            string.Equals(gateway, merchantBank, StringComparison.OrdinalIgnoreCase)) return merchantBank;
        return null;
    }
}
