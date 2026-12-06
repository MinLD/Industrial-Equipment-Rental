using Dprental.InventoryService.Common.Enums;
using Dprental.InventoryService.Domain.Entities;
using Dprental.InventoryService.Domain.IRepositories;
using Dprental.InventoryService.Domain.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Xunit;

namespace Dprental.InventoryService.Api.Tests.Integration;

public sealed class PostgresOwnerCalendarTests(PostgresFixture fixture) : IClassFixture<PostgresFixture>
{
    [Fact]
    public async Task Aggregates_Across_Pages_And_Exclude_Other_Owners()
    {
        var owner = Guid.NewGuid();
        var day = new DateOnly(2026, 12, 3);
        var now = new DateTimeOffset(2026, 12, 3, 1, 0, 0, TimeSpan.Zero);
        var options = new DbContextOptionsBuilder<InventoryServiceDbContext>().UseNpgsql(fixture.ConnectionString).Options;
        await using var db = new InventoryServiceDbContext(options);
        var first = await IntegrationTestHelper.InsertTestAssetAsync(db, ownerId: owner, model: "Same model", now: now);
        await IntegrationTestHelper.InsertTestAssetAsync(db, ownerId: owner, model: "Same model", now: now);
        await IntegrationTestHelper.InsertTestAssetAsync(db, ownerId: Guid.NewGuid(), model: "Same model", now: now);
        db.CalendarBlocks.Add(CalendarBlock.Create(Guid.NewGuid(), first.Id, day, day,
            CalendarBlockReason.Maintenance, "owner", now, day).Value);
        await db.SaveChangesAsync(CancellationToken.None);

        var repository = new OwnerCalendarRepository(db);
        var ct = CancellationToken.None;
        var criteria = new OwnerCalendarCriteria(owner, day, day.AddDays(1), day,
            null, null, null, "same model", 0, 1, now);
        var result = await repository.ReadAsync(criteria, ct);

        Assert.Single(result.Assets);
        Assert.Equal(2, result.TotalCount);
        Assert.Equal(2, result.Listings.Count);
        Assert.Equal(2, result.Statistics.Total);
        Assert.Equal(1, result.Statistics.Blocked);
        Assert.Equal(1, result.Days[0].Counts.Blocked);
        Assert.Equal(0, result.Days[1].Counts.Blocked);
        var blocked = await repository.ReadAsync(criteria with { Status = OwnerCalendarStatus.Blocked }, ct);
        Assert.Equal(first.Id, Assert.Single(blocked.Assets).AssetId);
        Assert.Single(blocked.Blocks);
        Assert.Equal(2, blocked.Statistics.Total);
        Assert.Single((await repository.UpcomingAsync(owner, day, 1, 3, ct)).Items);
    }

    [Fact]
    public async Task One_Rental_Group_With_Two_Allocations_Keeps_Both_Real_Machines_Busy()
    {
        var owner = Guid.NewGuid();
        var day = new DateOnly(2026, 12, 3);
        var now = new DateTimeOffset(2026, 12, 3, 1, 0, 0, TimeSpan.Zero);
        var options = new DbContextOptionsBuilder<InventoryServiceDbContext>().UseNpgsql(fixture.ConnectionString).Options;
        await using var db = new InventoryServiceDbContext(options);
        var listing = await IntegrationTestHelper.InsertTestListingAsync(db, ownerId: owner, now: now, initialUnits: 2);
        var assets = await db.Assets.Where(a => a.EquipmentListingId == listing.Id).ToArrayAsync();
        Assert.Equal(2, assets.Length);
        var period = new Dprental.InventoryService.Domain.ValueObjects.RentalPeriod(day.AddDays(-3), day.AddDays(-1));
        foreach (var asset in assets)
        {
            var allocationTime = now.AddDays(-4);
            var create = AssetAllocation.CreateHold(Guid.NewGuid(), asset.Id, period,
                allocationTime.AddHours(2), allocationTime, "rental", Guid.NewGuid().ToString("N"), groupReference: "one-rental-line");
            Assert.True(create.IsSuccess, create.Error.Message);
            var allocation = create.Value;
            Assert.True(allocation.Allocate(allocationTime).IsSuccess);
            Assert.True(allocation.Handover(now.AddDays(-3), now.AddDays(-3)).IsSuccess);
            db.AssetAllocations.Add(allocation);
        }
        await db.SaveChangesAsync();

        var criteria = new OwnerCalendarCriteria(owner, day, day.AddDays(1), day,
            listing.Id, null, OwnerCalendarStatus.Rental, null, 0, 1, now);
        var result = await new OwnerCalendarRepository(db).ReadAsync(criteria, CancellationToken.None);
        Assert.Equal(2, result.TotalCount);
        Assert.Equal(2, result.Statistics.Rental);
        Assert.Equal(2, Assert.Single(result.Listings).MatchedAssetCount);
        Assert.Equal(Assert.Single(result.Assets).AssetId, Assert.Single(result.Allocations).AssetId);
        Assert.All(result.Days, date => Assert.Equal(2, date.Counts.Rental));
    }

    [Fact]
    public async Task Upgrade_Schedules_Hold_That_Already_Existed()
    {
        var upgrade = new PostgresFixture { TargetMigration = "20261116045457_AddQueueNotificationTriggers" };
        await upgrade.InitializeAsync();
        try
        {
            var options = new DbContextOptionsBuilder<InventoryServiceDbContext>()
                .UseNpgsql(upgrade.ConnectionString, postgres => postgres.MigrationsHistoryTable(
                    InventoryServiceDbContext.MigrationsHistoryTableName, InventoryServiceDbContext.SchemaName)).Options;
            await using var db = new InventoryServiceDbContext(options);
            var now = Dprental.InventoryService.Common.Utils.BusinessDateTime.NormalizeUtc(DateTimeOffset.UtcNow);
            var start = Dprental.InventoryService.Common.Utils.BusinessDateTime.ToVietnamDate(now).AddDays(2);
            var asset = await IntegrationTestHelper.InsertTestAssetAsync(db, now: now);
            var rental = new Dprental.InventoryService.Domain.ValueObjects.RentalPeriod(start, start.AddDays(1));
            var held = AssetAllocation.CreateHold(Guid.NewGuid(), asset.Id, rental, now.AddMinutes(15),
                now, "rental", Guid.NewGuid().ToString("N")).Value;
            db.AssetAllocations.Add(held);
            await db.SaveChangesAsync();

            await db.GetService<IMigrator>().MigrateAsync();
            var deadline = await db.OutboxMessages.AsNoTracking().SingleAsync();
            Assert.Equal(held.HoldExpiresAt, deadline.NextAttemptAt);
            Assert.Equal("inventory.calendar.events.v1", deadline.Topic);
            using var document = System.Text.Json.JsonDocument.Parse(deadline.Payload);
            var payload = document.RootElement.GetProperty("payload");
            Assert.Equal(held.Id, payload.GetProperty("allocationId").GetGuid());
            Assert.Equal(asset.Listing.OwnerUserId, payload.GetProperty("calendar").GetProperty("ownerUserId").GetGuid());
        }
        finally
        {
            await upgrade.DisposeAsync();
        }
    }
}
