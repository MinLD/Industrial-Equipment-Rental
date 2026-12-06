using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace Dprental.InventoryService.Application.Clients;

public sealed record CalendarOrderMetadata(Guid AllocationId, Guid AssetId, Guid SubOrderId, string SubOrderCode,
    Guid RentalItemId, Guid AssignmentId, JsonElement ItemStatus, JsonElement SubOrderStatus);

public sealed partial class OwnerCalendarOrderClient(HttpClient client, IConfiguration configuration,
    ILogger<OwnerCalendarOrderClient> logger)
{
    public async Task<(bool Complete, IReadOnlyList<CalendarOrderMetadata> Orders)> ReadAsync(
        Guid supplierId, IEnumerable<Guid> allocationIds, CancellationToken ct)
    {
        var results = new List<CalendarOrderMetadata>();
        var batches = allocationIds.Distinct().Chunk(500);
        var address = configuration["Services:Rental:BaseUrl"];
        var key = configuration["InternalAuthentication:ApiKey"] ?? configuration["INTERNAL_API_KEY"];

        try
        {
            foreach (var batch in batches)
            {
                if (!Uri.TryCreate(address, UriKind.Absolute, out var baseUri) || string.IsNullOrWhiteSpace(key))
                    return (false, results);

                using var request = new HttpRequestMessage(HttpMethod.Post, new Uri(baseUri, "/internal/owner-calendar/orders"));
                request.Headers.Add("X-Api-Key", key);
                request.Content = JsonContent.Create(new { supplierId, allocationIds = batch });
                using var response = await client.SendAsync(request, ct);
                response.EnsureSuccessStatusCode();
                var orders = await response.Content.ReadFromJsonAsync<CalendarOrderMetadata[]>(cancellationToken: ct);
                if (orders is null) return (false, results);
                results.AddRange(orders);
            }
            return (true, results);
        }
        catch (Exception exception) when (exception is HttpRequestException or JsonException ||
                                          exception is OperationCanceledException && !ct.IsCancellationRequested)
        {
            LogLookupFailed(logger, exception.GetType().Name);
            return (false, results);
        }
    }

    [LoggerMessage(Level = LogLevel.Warning, Message = "Không thể đọc metadata đơn thuê cho lịch ({ErrorType}).")]
    private static partial void LogLookupFailed(ILogger logger, string errorType);
}
