using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Protocols;
using Microsoft.IdentityModel.Protocols.OpenIdConnect;
using Microsoft.IdentityModel.Tokens;

namespace Dprental.MediaService.Api.Security;

// AuthService exposes a JWKS document rather than an OIDC discovery document.
public sealed class JwksConfigurationManager(HttpClient httpClient, IOptions<JwtOptions> options)
    : IConfigurationManager<OpenIdConnectConfiguration>, IDisposable
{
    private static readonly TimeSpan RefreshCooldown = TimeSpan.FromSeconds(10);

    private sealed record KeyCache(
        OpenIdConnectConfiguration Configuration,
        DateTimeOffset FetchedAt,
        DateTimeOffset RefreshAfter);

    private readonly SemaphoreSlim _gate = new(1, 1);
    private KeyCache? _cache;
    private volatile bool _forceRefresh;
    private long _nextAllowedRefreshTicks;

    public async Task<OpenIdConnectConfiguration> GetConfigurationAsync(CancellationToken cancel)
    {
        KeyCache? cached = Volatile.Read(ref _cache);
        if (cached is not null && !_forceRefresh && DateTimeOffset.UtcNow < cached.RefreshAfter)
        {
            return cached.Configuration;
        }

        await _gate.WaitAsync(cancel);
        try
        {
            cached = Volatile.Read(ref _cache);
            if (cached is not null && !_forceRefresh && DateTimeOffset.UtcNow < cached.RefreshAfter)
            {
                return cached.Configuration;
            }

            try
            {
                using HttpResponseMessage response = await httpClient.GetAsync(options.Value.JwksUri, cancel);
                response.EnsureSuccessStatusCode();
                var keys = new JsonWebKeySet(await response.Content.ReadAsStringAsync(cancel));
                if (keys.Keys.Count == 0)
                {
                    throw new InvalidOperationException("AuthService JWKS contains no signing keys.");
                }

                var configuration = new OpenIdConnectConfiguration();
                foreach (JsonWebKey key in keys.Keys)
                {
                    configuration.SigningKeys.Add(key);
                }

                DateTimeOffset now = DateTimeOffset.UtcNow;
                Volatile.Write(ref _cache, new KeyCache(configuration, now, now.AddMinutes(5)));
                _forceRefresh = false;
                return configuration;
            }
            catch when (!cancel.IsCancellationRequested && cached is not null && DateTimeOffset.UtcNow - cached.FetchedAt < TimeSpan.FromMinutes(10))
            {
                _forceRefresh = false;
                Volatile.Write(ref _cache, cached with { RefreshAfter = DateTimeOffset.UtcNow.AddSeconds(30) });
                return cached.Configuration;
            }
        }
        finally
        {
            _gate.Release();
        }
    }

    public void RequestRefresh()
    {
        long nowTicks = DateTimeOffset.UtcNow.UtcTicks;
        long nextAllowed = Volatile.Read(ref _nextAllowedRefreshTicks);
        if (nowTicks < nextAllowed)
        {
            return;
        }

        if (Interlocked.CompareExchange(ref _nextAllowedRefreshTicks, nowTicks + RefreshCooldown.Ticks, nextAllowed) == nextAllowed)
        {
            _forceRefresh = true;
        }
    }

    public void Dispose() => _gate.Dispose();
}
