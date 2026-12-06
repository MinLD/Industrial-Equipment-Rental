using Dprental.InventoryService.Common.Enums;
using Dprental.InventoryService.Domain.Repositories;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace InventoryService.Domain.Migrations;

[DbContext(typeof(InventoryServiceDbContext))]
[Migration("20261203090000_AddCalendarBlockUpdatedAt")]
public sealed class AddCalendarBlockUpdatedAt : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<DateTimeOffset>("updated_at", "calendar_blocks",
            type: "timestamp with time zone", schema: "inventory", nullable: true);

        // Existing holds and handovers have no scheduled notification from their original write.
        migrationBuilder.Sql($"""
            WITH deadlines AS (
                SELECT a.id AS allocation_id, a.asset_id, a.start_date, a.end_date,
                       l.owner_user_id, l.id AS listing_id, a.status,
                       CASE WHEN a.status = {(int)AllocationStatus.Held} THEN a.hold_expires_at
                            ELSE (a.end_date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                        END AS deadline
                FROM inventory.asset_allocations a
                JOIN inventory.assets u ON u.id = a.asset_id
                JOIN inventory.equipment_listings l ON l.id = u.equipment_listing_id
                WHERE (a.status = {(int)AllocationStatus.Held} AND a.hold_expires_at > CURRENT_TIMESTAMP)
                   OR (a.status = {(int)AllocationStatus.Allocated} AND a.handed_over_at IS NOT NULL
                       AND a.returned_at IS NULL
                       AND a.end_date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
                       AND a.end_date < DATE '9999-12-31')
            ), events AS (
                SELECT *, gen_random_uuid() AS event_id,
                       'calendar-deadline:bootstrap:' || allocation_id AS event_key
                FROM deadlines
            )
            INSERT INTO inventory.outbox_messages
                (id, topic, kafka_key, payload, created_at, next_attempt_at, retry_count)
            SELECT event_id, 'inventory.calendar.events.v1', event_key,
                   jsonb_build_object(
                       'messageId', event_id,
                       'messageType', 'InventoryCalendarDeadlineReached',
                       'version', 1, 'correlationId', event_id::text, 'aggregateId', event_key,
                       'occurredAt', deadline, 'producer', 'InventoryService',
                       'payload', jsonb_build_object(
                           'allocationId', allocation_id, 'deadline', deadline,
                           'calendar', jsonb_build_object(
                               'ownerUserId', owner_user_id, 'listingId', listing_id,
                               'assetIds', jsonb_build_array(asset_id),
                               'from', CASE WHEN status = {(int)AllocationStatus.Held} THEN start_date ELSE end_date + 1 END,
                               'to', CASE WHEN status = {(int)AllocationStatus.Held} THEN end_date END,
                               'changeType', CASE WHEN status = {(int)AllocationStatus.Held} THEN 'HoldExpired' ELSE 'Overdue' END))),
                   CURRENT_TIMESTAMP, deadline, 0
            FROM events
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql("""
            DELETE FROM inventory.outbox_messages
            WHERE topic = 'inventory.calendar.events.v1' AND kafka_key LIKE 'calendar-deadline:bootstrap:%'
              AND published_at IS NULL
            """);
        migrationBuilder.DropColumn("updated_at", "calendar_blocks", "inventory");
    }
}
