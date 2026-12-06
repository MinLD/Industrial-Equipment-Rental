using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace AuthService.Domain.Migrations
{
    /// <inheritdoc />
    public partial class QueuePasswordResetEmail : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "EmailRetryAtUtc",
                schema: "auth",
                table: "RecoveryTokens",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ProtectedOtp",
                schema: "auth",
                table: "RecoveryTokens",
                type: "text",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_RecoveryTokens_PendingEmail",
                schema: "auth",
                table: "RecoveryTokens",
                column: "CreatedAtUtc",
                filter: "\"ProtectedOtp\" IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_RecoveryTokens_PendingEmail",
                schema: "auth",
                table: "RecoveryTokens");

            migrationBuilder.DropColumn(
                name: "EmailRetryAtUtc",
                schema: "auth",
                table: "RecoveryTokens");

            migrationBuilder.DropColumn(
                name: "ProtectedOtp",
                schema: "auth",
                table: "RecoveryTokens");
        }
    }
}
