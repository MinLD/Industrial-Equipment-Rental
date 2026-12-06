namespace Dprental.RentalService.Application.Hubs;

public sealed record CalendarHubChange(string EventId, Guid ListingId, Guid[] AssetIds, DateOnly? From,
    DateOnly? To, string ChangeType, DateTimeOffset OccurredAt);

public interface ICalendarHubNotifier
{
    Task NotifyAsync(Guid ownerUserId, CalendarHubChange change, CancellationToken cancellationToken);
}
