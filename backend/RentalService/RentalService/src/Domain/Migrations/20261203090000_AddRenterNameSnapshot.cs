using Dprental.RentalService.Domain.Repositories;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

namespace RentalService.Domain.Migrations;

[DbContext(typeof(RentalServiceDbContext))]
[Migration("20261203090000_AddRenterNameSnapshot")]
public sealed class AddRenterNameSnapshot : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder) =>
        migrationBuilder.AddColumn<string>("RenterName", "rental_orders",
            type: "character varying(200)", schema: "rental", maxLength: 200, nullable: true);

    protected override void Down(MigrationBuilder migrationBuilder) =>
        migrationBuilder.DropColumn("RenterName", "rental_orders", "rental");
}
