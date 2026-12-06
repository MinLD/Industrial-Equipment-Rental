using System.Text.Json;
using Dprental.RentalService.Application.Hubs;
using Microsoft.Extensions.Logging;

namespace Dprental.RentalService.Application.Kafka.Consumers;

public sealed partial class CalendarEventRelay(ICalendarHubNotifier notifier, ILogger<CalendarEventRelay> logger)
{
    public const string Topic = "inventory.calendar.events.v1";
    private static readonly JsonSerializerOptions WireOptions = new(JsonSerializerDefaults.Web);

    public async Task<KafkaIntakeDisposition> ForwardAsync(string json, CancellationToken cancellationToken)
    {
        CalendarHubChange change;
        Guid owner;
        try
        {
            using var document = JsonDocument.Parse(json);
            var envelope = document.RootElement;
            var type = envelope.GetProperty("messageType").GetString();
            if (type is not ("InventoryCalendarChanged" or "InventoryCalendarDeadlineReached"))
                return KafkaIntakeDisposition.Ignored;

            var node = envelope.GetProperty("payload");
            if (type == "InventoryCalendarDeadlineReached")
                node = node.GetProperty("calendar");

            var data = node.Deserialize<CalendarPayload>(WireOptions);
            var id = envelope.GetProperty("messageId").GetString();
            if (data is null || data.OwnerUserId == Guid.Empty || data.ListingId == Guid.Empty ||
                data.AssetIds is null || string.IsNullOrWhiteSpace(data.ChangeType) || string.IsNullOrWhiteSpace(id))
            {
                LogInvalid(logger);
                return KafkaIntakeDisposition.Ignored;
            }
            owner = data.OwnerUserId;
            change = new CalendarHubChange(id, data.ListingId, data.AssetIds, data.From, data.To,
                data.ChangeType, envelope.GetProperty("occurredAt").GetDateTimeOffset());
        }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or KeyNotFoundException or FormatException)
        {
            LogInvalid(logger);
            return KafkaIntakeDisposition.Ignored;
        }

        await notifier.NotifyAsync(owner, change, cancellationToken);
        // SignalR is invalidation only. After a missed send the client reconciles by reading a snapshot on reconnect.
        return KafkaIntakeDisposition.Ignored;
    }

    private sealed record CalendarPayload(Guid OwnerUserId, Guid ListingId, Guid[] AssetIds, DateOnly? From, DateOnly? To,
        string ChangeType);

    [LoggerMessage(Level = LogLevel.Warning, Message = "Ignored malformed inventory calendar invalidation.")]
    private static partial void LogInvalid(ILogger logger);
}
