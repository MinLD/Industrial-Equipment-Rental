using AdaptiveBackgroundProcessing.PostgreSql;
using Dprental.InventoryService.Application.Kafka.Outbox;
using Dprental.InventoryService.Application.Search.Workers;
using AdaptiveBackgroundProcessing;
using Dprental.InventoryService.Application.Caching;
using Dprental.InventoryService.Application.DTOs.Availability;
using Dprental.InventoryService.Application.IServices;
using Dprental.InventoryService.Application.Services;
using Dprental.InventoryService.Application.Validation;
using Dprental.InventoryService.Application.Locations;
using Dprental.InventoryService.Application.Options;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
namespace Dprental.InventoryService.Application.DependencyInjection;

public static class ApplicationServiceCollectionExtensions
{
    internal static readonly TimeSpan DefaultWorkerFallbackInterval = TimeSpan.FromSeconds(30);

    /// <summary>
    /// Đăng ký các application services của Inventory Service với Scoped lifetime theo chuẩn Clean Architecture.
    /// </summary>
    public static IServiceCollection AddInventoryApplication(
        this IServiceCollection services,
        IConfiguration? configuration = null)
    {
        ArgumentNullException.ThrowIfNull(services);

        services.AddSingleton<IVietnamDivisionsCatalog, VietnamDivisionsCatalog>();
        services.AddSingleton<AssetSearchQueryValidator>();
        services.AddScoped<AssetSearchFilterResolver>();
        services.AddScoped<IEquipmentListingService, EquipmentListingService>();
        services.AddScoped<IWarehouseService, WarehouseService>();
        services.AddScoped<IInventoryAssetService, InventoryAssetService>();
        services.AddScoped<IPublicEquipmentListingService, PublicEquipmentListingService>();
        services.AddScoped<IBehaviorEventRecorder, BehaviorEventRecorder>();
        services.AddScoped<ICalendarService, CalendarService>();
        services.AddScoped<OwnerCalendarService>();
        services.AddHttpClient<Dprental.InventoryService.Application.Clients.OwnerCalendarOrderClient>(client =>
            client.Timeout = TimeSpan.FromSeconds(3));
        services.AddScoped<IInventoryMediaService, InventoryMediaService>();
        services.AddScoped<IInventoryAllocationService, InventoryAllocationService>();
        services.AddOptions<InventoryCacheOptions>();
        services.AddOptions<UnapprovedInventoryLimitsOptions>()
            .Validate(o => o.IsValid(), "Inventory:UnapprovedLimits: hạn mức phải dương và trần tuyệt đối không nhỏ hơn hạn mức thường.")
            .ValidateOnStart();
        services.TryAddSingleton<IInventoryReadCache>(NoOpInventoryReadCache.Instance);
        services.AddScoped<IInventoryAvailabilityService, InventoryAvailabilityService>();
        services.AddSingleton<CacheInvalidationWorker>();
        services.AddAdaptiveBackgroundProcessing()
            .AddWorker<CacheInvalidationWorker>(CacheInvalidationWorker.WorkerName, options =>
                ConfigureWorker(options, configuration, "CacheInvalidation", CacheInvalidationWorker.DefaultBatchSize));

        return services;
    }

    internal static void ConfigureWorker(
        WorkerOptions options,
        IConfiguration? configuration,
        string workerSection,
        int batchSize)
    {
        options.BatchSize = batchSize;
        options.AcceptSignals = configuration?.GetValue($"Workers:{workerSection}:AcceptSignals", true) ?? true;
        options.FallbackInterval = configuration?.GetValue(
            $"Workers:{workerSection}:FallbackInterval", DefaultWorkerFallbackInterval) ?? DefaultWorkerFallbackInterval;
    }

    internal const string QueueChannel = "inventory_work_available";

    public static IServiceCollection AddInventoryQueueWakeups(
        this IServiceCollection services,
        string? listenerConnection,
        IConfiguration? configuration = null)
    {
        if (configuration is not null && !AnyWorkerAcceptsSignals(configuration))
        {
            return services;
        }

        if (string.IsNullOrWhiteSpace(listenerConnection))
        {
            throw new InvalidOperationException("Thiếu chuỗi kết nối PostgreSQL cho Inventory queue listener.");
        }

        return services.AddPostgresWakeups(listenerConnection, TimeSpan.FromSeconds(1),
            new PostgresWakeupRoute(QueueChannel, OutboxPublisherWorker.WorkerName, OutboxPublisherWorker.WorkerName),
            new PostgresWakeupRoute(QueueChannel, CacheInvalidationWorker.WorkerName, CacheInvalidationWorker.WorkerName),
            new PostgresWakeupRoute(QueueChannel, SearchProjectionWorker.WorkerName, SearchProjectionWorker.WorkerName));
    }

    private static bool AnyWorkerAcceptsSignals(IConfiguration configuration) =>
        configuration.GetValue("Workers:Outbox:AcceptSignals", true) ||
        configuration.GetValue("Workers:CacheInvalidation:AcceptSignals", true) ||
        configuration.GetValue("Workers:SearchProjection:AcceptSignals", true);
}
