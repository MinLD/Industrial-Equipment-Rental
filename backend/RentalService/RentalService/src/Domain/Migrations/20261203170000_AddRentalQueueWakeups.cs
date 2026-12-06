using Dprental.RentalService.Domain.Repositories;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace RentalService.Domain.Migrations;

[DbContext(typeof(RentalServiceDbContext))]
[Migration("20261203170000_AddRentalQueueWakeups")]
public sealed class AddRentalQueueWakeups : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        CREATE FUNCTION rental.notify_queue_wakeup() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
            PERFORM pg_catalog.pg_notify('rental_work_available', TG_ARGV[0]);
            RETURN NEW;
        END;
        $$;

        CREATE TRIGGER rental_inbox_wakeup
        AFTER INSERT ON rental.rental_inbox_messages
        FOR EACH ROW WHEN (NEW."Status" = 'Received')
        EXECUTE FUNCTION rental.notify_queue_wakeup('inbox');

        CREATE TRIGGER rental_outbox_wakeup
        AFTER INSERT ON rental.rental_outbox_messages
        FOR EACH ROW WHEN (NEW."Status" = 'Pending')
        EXECUTE FUNCTION rental.notify_queue_wakeup('outbox');

        CREATE TRIGGER rental_outbox_replay_wakeup
        AFTER UPDATE OF "Status", "ScheduledAt" ON rental.rental_outbox_messages
        FOR EACH ROW WHEN (NEW."Status" = 'Pending' AND (
            OLD."Status" <> 'Pending'
            OR (OLD."ScheduledAt" IS NOT NULL
                AND (NEW."ScheduledAt" IS NULL OR NEW."ScheduledAt" < OLD."ScheduledAt"))
        ))
        EXECUTE FUNCTION rental.notify_queue_wakeup('outbox');
        """);

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.Sql("""
        DROP TRIGGER rental_outbox_replay_wakeup ON rental.rental_outbox_messages;
        DROP TRIGGER rental_outbox_wakeup ON rental.rental_outbox_messages;
        DROP TRIGGER rental_inbox_wakeup ON rental.rental_inbox_messages;
        DROP FUNCTION rental.notify_queue_wakeup();
        """);
}
