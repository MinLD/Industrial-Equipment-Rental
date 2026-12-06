using Dprental.RentalService.Api.Tests.TestHelpers;
using Dprental.RentalService.Domain.Entities;
using Dprental.RentalService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using Xunit;

namespace Dprental.RentalService.Api.Tests.Integration;

public sealed class RentalQueueWakeupTests
{
    [Fact]
    public async Task PostgreSql_notifies_each_queue_only_after_commit_and_exposes_future_deadlines()
    {
        var (connection, database) = await PostgresTestDatabaseHelper.CreateTestDatabaseAsync();
        try
        {
            await using var db = new RentalServiceDbContext(PostgresTestDatabaseHelper.CreateOptions(connection));
            await db.Database.MigrateAsync();
            await using var listener = new NpgsqlConnection(connection);
            await listener.OpenAsync();
            await using var listen = new NpgsqlCommand("LISTEN rental_work_available", listener);
            await listen.ExecuteNonQueryAsync();
            var received = new List<string>();
            listener.Notification += (_, notification) => received.Add(notification.Payload);

            var now = DateTimeOffset.UtcNow;
            var due = now.AddMinutes(1);
            await using (var transaction = await db.Database.BeginTransactionAsync())
            {
                AddWork(db, now, due);
                await db.SaveChangesAsync();
                Assert.False(await listener.WaitAsync(100));
                await transaction.RollbackAsync();
            }
            db.ChangeTracker.Clear();
            Assert.False(await listener.WaitAsync(100));

            var (inbox, outbox) = AddWork(db, now, due);
            await db.SaveChangesAsync();
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            while (received.Count < 2)
            {
                await listener.WaitAsync(timeout.Token);
            }
            Assert.Equal(["inbox", "outbox"], received.Order());

            inbox.MarkFailed("fixture", due);
            await db.SaveChangesAsync();
            Assert.False(await listener.WaitAsync(100));
            var inboxDeadline = await new InboxRepository(db).GetNextDueAtAsync(now);
            var outboxDeadline = await new OutboxRepository(db).GetNextDueAtAsync(now);
            Assert.InRange(inboxDeadline!.Value, due.AddMilliseconds(-1), due);
            Assert.InRange(outboxDeadline!.Value, due.AddMilliseconds(-1), due);

            outbox.ResetForReplay(now);
            await db.SaveChangesAsync();
            Assert.True(await listener.WaitAsync(3000));
            Assert.Equal("outbox", received[^1]);
        }
        finally
        {
            await PostgresTestDatabaseHelper.DropTestDatabaseAsync(database);
        }
    }

    private static (RentalInboxMessage Inbox, RentalOutboxMessage Outbox) AddWork(
        RentalServiceDbContext db, DateTimeOffset now, DateTimeOffset due)
    {
        var inbox = new RentalInboxMessage(Guid.NewGuid(), Guid.NewGuid(), "Test", "test",
            Guid.NewGuid().ToString("D"), null, null, "{}", now);
        var outbox = new RentalOutboxMessage(Guid.NewGuid(), "test", Guid.NewGuid().ToString("D"), "Test", "{}", now);
        outbox.ResetForReplay(due);
        db.RentalInboxMessages.Add(inbox);
        db.RentalOutboxMessages.Add(outbox);
        return (inbox, outbox);
    }
}
