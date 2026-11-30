using AdaptiveBackgroundProcessing;
using Dprental.InventoryService.Application.Caching;
using Dprental.InventoryService.Application.Kafka.DependencyInjection;
using Dprental.InventoryService.Application.Kafka.Outbox;
using Dprental.InventoryService.Application.Search.DependencyInjection;
using Dprental.InventoryService.Application.Search.Workers;
using Dprental.InventoryService.Domain.IRepositories;
using Dprental.InventoryService.Domain.Repositories;
using Dprental.InventoryService.Api.Controllers;
using Dprental.InventoryService.Api.Tests.Security;
using Dprental.InventoryService.Application.DependencyInjection;
using Dprental.InventoryService.Application.IServices;
using Dprental.InventoryService.Application.Services;
using Dprental.InventoryService.Application.Validation;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace Dprental.InventoryService.Api.Tests.Architecture;

public sealed class ApplicationDependencyInjectionTests
{
    [Fact]
    public void AddInventoryApplication_RegistersAllFourServiceInterfacesWithScopedLifetime()
    {
        var services = new ServiceCollection();
        services.AddInventoryApplication();

        var assetDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IInventoryAssetService));
        Assert.NotNull(assetDescriptor);
        Assert.Equal(typeof(InventoryAssetService), assetDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, assetDescriptor.Lifetime);

        var calendarDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(ICalendarService));
        Assert.NotNull(calendarDescriptor);
        Assert.Equal(typeof(CalendarService), calendarDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, calendarDescriptor.Lifetime);

        var mediaDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IInventoryMediaService));
        Assert.NotNull(mediaDescriptor);
        Assert.Equal(typeof(InventoryMediaService), mediaDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, mediaDescriptor.Lifetime);
        var allocationDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IInventoryAllocationService));
        Assert.NotNull(allocationDescriptor);
        Assert.Equal(typeof(InventoryAllocationService), allocationDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, allocationDescriptor.Lifetime);

        var listingDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IEquipmentListingService));
        Assert.NotNull(listingDescriptor);
        Assert.Equal(typeof(EquipmentListingService), listingDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, listingDescriptor.Lifetime);

        var publicListingDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IPublicEquipmentListingService));
        Assert.NotNull(publicListingDescriptor);
        Assert.Equal(typeof(PublicEquipmentListingService), publicListingDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, publicListingDescriptor.Lifetime);

        var validatorDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(AssetSearchQueryValidator));
        Assert.NotNull(validatorDescriptor);
        Assert.Equal(typeof(AssetSearchQueryValidator), validatorDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Singleton, validatorDescriptor.Lifetime);

        var resolverDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(AssetSearchFilterResolver));
        Assert.NotNull(resolverDescriptor);
        Assert.Equal(typeof(AssetSearchFilterResolver), resolverDescriptor.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, resolverDescriptor.Lifetime);
    }

    [Fact]
    public async Task Controllers_CanBeResolvedFromScopedProvider_UsingInterfacesOnly()
    {
        await using var factory = new InventorySecurityTestFactory();
        using var scope = factory.Services.CreateScope();

        // Xác nhận cả 3 interface đều resolve thành công từ DI container
        var assetService = scope.ServiceProvider.GetService<IInventoryAssetService>();
        Assert.NotNull(assetService);

        var calendarService = scope.ServiceProvider.GetService<ICalendarService>();
        Assert.NotNull(calendarService);

        var mediaService = scope.ServiceProvider.GetService<IInventoryMediaService>();
        Assert.NotNull(mediaService);
        var allocationService = scope.ServiceProvider.GetService<IInventoryAllocationService>();
        Assert.NotNull(allocationService);

        var listingService = scope.ServiceProvider.GetService<IEquipmentListingService>();
        Assert.NotNull(listingService);
        var publicListingService = scope.ServiceProvider.GetService<IPublicEquipmentListingService>();
        Assert.NotNull(publicListingService);

        // Khẳng định Controllers kích hoạt thành công phụ thuộc vào interfaces
        var assetController = ActivatorUtilities.CreateInstance<InventoryAssetsController>(scope.ServiceProvider);
        Assert.NotNull(assetController);

        var calendarController = ActivatorUtilities.CreateInstance<InventoryCalendarController>(scope.ServiceProvider);
        Assert.NotNull(calendarController);
        var allocationController = ActivatorUtilities.CreateInstance<InventoryAllocationsController>(scope.ServiceProvider);
        Assert.NotNull(allocationController);

        var listingController = ActivatorUtilities.CreateInstance<EquipmentListingsController>(scope.ServiceProvider);
        Assert.NotNull(listingController);

        var publicListingController = ActivatorUtilities.CreateInstance<PublicEquipmentListingsController>(scope.ServiceProvider);
        Assert.NotNull(publicListingController);
    }

    [Fact]
    public void DomainRepositories_RegisteredWithExpectedScopedLifetime()
    {
        var services = new ServiceCollection();
        services.AddInventoryServiceDomainRepositories("Host=localhost;Database=test;Username=test;Password=test");

        var assetRepoDesc = services.SingleOrDefault(d => d.ServiceType == typeof(IInventoryAssetRepository));
        Assert.NotNull(assetRepoDesc);
        Assert.Equal(typeof(InventoryAssetRepository), assetRepoDesc.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, assetRepoDesc.Lifetime);

        var allocRepoDesc = services.SingleOrDefault(d => d.ServiceType == typeof(IAssetAllocationRepository));
        Assert.NotNull(allocRepoDesc);
        Assert.Equal(typeof(AssetAllocationRepository), allocRepoDesc.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, allocRepoDesc.Lifetime);

        var calRepoDesc = services.SingleOrDefault(d => d.ServiceType == typeof(ICalendarBlockRepository));
        Assert.NotNull(calRepoDesc);
        Assert.Equal(typeof(CalendarBlockRepository), calRepoDesc.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, calRepoDesc.Lifetime);

        var listingRepoDesc = services.SingleOrDefault(d => d.ServiceType == typeof(IEquipmentListingRepository));
        Assert.NotNull(listingRepoDesc);
        Assert.Equal(typeof(EquipmentListingRepository), listingRepoDesc.ImplementationType);
        Assert.Equal(ServiceLifetime.Scoped, listingRepoDesc.Lifetime);
    }

    [Fact]
    public void Workers_BindAcceptSignalsAndFallbackInterval_AndValidateOnStartup()
    {
        var pollingConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workers:Outbox:AcceptSignals"] = "false",
                ["Workers:Outbox:FallbackInterval"] = "00:00:01",
                ["Workers:CacheInvalidation:AcceptSignals"] = "false",
                ["Workers:CacheInvalidation:FallbackInterval"] = "00:00:01",
                ["Workers:SearchProjection:AcceptSignals"] = "true",
                ["Workers:SearchProjection:FallbackInterval"] = "00:00:30"
            })
            .Build();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddInventoryKafkaInfrastructure(pollingConfig);
        services.AddInventoryApplication(pollingConfig);
        services.AddInventoryMeilisearch(pollingConfig);
        using var provider = services.BuildServiceProvider();

        var signal = provider.GetRequiredService<IWorkerSignal>();
        Assert.False(signal.TryNotify(OutboxPublisherWorker.WorkerName));
        Assert.False(signal.TryNotify(CacheInvalidationWorker.WorkerName));
        Assert.True(signal.TryNotify(SearchProjectionWorker.WorkerName));

        var invalidConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workers:Outbox:FallbackInterval"] = "00:00:00"
            })
            .Build();

        Assert.Throws<ArgumentOutOfRangeException>(() =>
            new ServiceCollection().AddInventoryKafkaInfrastructure(invalidConfig));

        // Khi tất cả 3 worker tắt tín hiệu (quay lui về polling), không đăng ký listener PostgreSQL.
        var allPollingConfig = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Workers:Outbox:AcceptSignals"] = "false",
                ["Workers:CacheInvalidation:AcceptSignals"] = "false",
                ["Workers:SearchProjection:AcceptSignals"] = "false"
            })
            .Build();
        var pollingOnlyServices = new ServiceCollection();
        pollingOnlyServices.AddInventoryQueueWakeups("", allPollingConfig);
        Assert.DoesNotContain(pollingOnlyServices, d => d.ServiceType == typeof(IHostedService));

        // Khi ít nhất 1 worker bật tín hiệu, đăng ký đúng 1 listener PostgreSQL.
        var listenerServices = new ServiceCollection();
        listenerServices.AddInventoryQueueWakeups("Host=localhost;Database=test;Username=test;Password=test", pollingConfig);
        Assert.Single(listenerServices, d => d.ServiceType == typeof(IHostedService));
    }

    [Fact]
    public async Task Program_WhenPostgresListenerIsBlank_FallsBackToPostgresConnection()
    {
        await using var baseFactory = new InventorySecurityTestFactory();
        using var factory = baseFactory.WithWebHostBuilder(builder =>
            builder.UseSetting("ConnectionStrings:PostgresListener", ""));
        using var client = factory.CreateClient();
        Assert.NotNull(client);
    }
}
