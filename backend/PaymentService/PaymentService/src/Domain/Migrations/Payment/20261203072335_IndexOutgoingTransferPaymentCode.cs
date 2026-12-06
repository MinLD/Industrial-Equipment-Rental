using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PaymentService.Domain.Migrations.Payment
{
    /// <inheritdoc />
    public partial class IndexOutgoingTransferPaymentCode : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateIndex(
                name: "IX_payment_transactions_outgoing_PaymentCode",
                table: "payment_transactions",
                column: "PaymentCode",
                filter: "\"TransferType\" = 'out'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_payment_transactions_outgoing_PaymentCode",
                table: "payment_transactions");
        }
    }
}
