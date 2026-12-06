using Dprental.PaymentService.Domain.Repositories;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace PaymentService.Domain.Migrations.Payment;

[DbContext(typeof(PaymentServiceDbContext))]
[Migration("20261203120000_AddPaymentOutboxWakeups")]
public sealed class AddPaymentOutboxWakeups : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql("""
            CREATE FUNCTION notify_confirmed_payment_journal() RETURNS trigger
            LANGUAGE plpgsql AS $$
            BEGIN
                IF TG_OP = 'UPDATE' THEN
                    IF OLD."IsConfirmed" AND btrim(OLD."ProofSignature") <> '' THEN
                        RETURN NEW;
                    END IF;
                END IF;
                PERFORM pg_catalog.pg_notify('payment_work_available', 'outbox');
                RETURN NEW;
            END;
            $$;

            CREATE TRIGGER payment_journal_outbox_wakeup
            AFTER INSERT OR UPDATE OF "IsConfirmed", "ProofSignature" ON transaction_journal
            FOR EACH ROW
            WHEN (NEW."IsConfirmed" AND btrim(NEW."ProofSignature") <> ''
                  AND btrim(NEW."OutboxDigest") <> '')
            EXECUTE FUNCTION notify_confirmed_payment_journal();

            CREATE FUNCTION notify_ready_payment_outbox() RETURNS trigger
            LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM transaction_journal j
                    WHERE j."EventId" = NEW."EventId"
                      AND j."IsConfirmed" AND btrim(j."ProofSignature") <> ''
                ) THEN
                    PERFORM pg_catalog.pg_notify('payment_work_available', 'outbox');
                END IF;
                RETURN NEW;
            END;
            $$;

            CREATE TRIGGER payment_outbox_insert_wakeup
            AFTER INSERT ON outbox_messages
            FOR EACH ROW
            WHEN (NEW."EventId" IS NOT NULL AND NEW."PublishedAt" IS NULL AND NEW."QuarantinedAt" IS NULL)
            EXECUTE FUNCTION notify_ready_payment_outbox();
            """);

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.Sql("""
            DROP TRIGGER payment_outbox_insert_wakeup ON outbox_messages;
            DROP FUNCTION notify_ready_payment_outbox();
            DROP TRIGGER payment_journal_outbox_wakeup ON transaction_journal;
            DROP FUNCTION notify_confirmed_payment_journal();
            """);
}
