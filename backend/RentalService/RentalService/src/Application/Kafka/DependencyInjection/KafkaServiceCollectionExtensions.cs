using AdaptiveBackgroundProcessing;
using AdaptiveBackgroundProcessing.PostgreSql;
using Dprental.RentalService.Application.Kafka.Configuration;
using Dprental.RentalService.Application.Kafka.Consumers;
using Dprental.RentalService.Application.Kafka.Producers;
using Dprental.RentalService.Application.Kafka.Workers;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;

namespace Dprental.RentalService.Application.Kafka.DependencyInjection;

/// <remarks>
/// Program → AddRentalServiceApplication → AddKafka: bind/validate cấu hình, đăng ký transport singleton,
/// writer/producer/dispatcher scoped và ba hosted worker gửi Outbox, nhận Kafka, xử lý Inbox.
/// Đăng ký DI không tự bật Kafka; các worker kiểm tra Enabled trước khi chạy.
/// </remarks>
public static class KafkaServiceCollectionExtensions
{
    public static IServiceCollection AddKafka(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        ArgumentNullException.ThrowIfNull(services);
        ArgumentNullException.ThrowIfNull(configuration);

        // Đọc section Kafka và kiểm tra cấu hình lúc startup trước khi worker chạy.
        services.AddOptions<KafkaOptions>()
            .Bind(configuration.GetSection(KafkaOptions.SectionName))
            .ValidateOnStart();
        services.AddSingleton<IValidateOptions<KafkaOptions>, KafkaOptionsValidator>();

        // Transport singleton tái sử dụng producer kết nối broker; không giữ DbContext scoped.
        services.AddSingleton<IKafkaProducerTransport>(sp =>
        {
            var options = sp.GetRequiredService<IOptions<KafkaOptions>>();
            var logger = sp.GetRequiredService<ILogger<KafkaProducerTransport>>();
            return new KafkaProducerTransport(options, logger);
        });

        // Writer scoped dùng repository trong cùng scope/transaction của use case.
        services.AddScoped<IKafkaOutboxWriter, KafkaOutboxWriter>();

        // Producer nghiệp vụ dựng contract và ghi Outbox, chưa gửi broker.
        services.AddScoped<IInventoryCommandProducer, InventoryCommandProducer>();
        services.AddScoped<IRentalEventProducer, RentalEventProducer>();

        // Dispatcher tiếp nhận và phân phối Inbox tới handler Payment/Inventory.
        services.AddScoped<IPaymentEventsDispatcher, PaymentEventsDispatcher>();
        services.AddScoped<IInventoryAllocationResultHandler, InventoryAllocationResultHandler>();
        services.AddScoped<InventoryReturnResultHandler>();

        // Ba vòng chạy độc lập: gửi Outbox, nhận broker, xử lý Inbox đã lưu.
        var kafka = configuration.GetSection(KafkaOptions.SectionName).Get<KafkaOptions>() ?? new KafkaOptions();
        var connection = configuration.GetConnectionString("Postgres");
        bool listen = kafka.Enabled && !string.IsNullOrWhiteSpace(connection);
        services.AddSingleton<OutboxPublisherWorker>();
        services.AddSingleton<InboxProcessingWorker>();
        services.AddAdaptiveBackgroundProcessing()
            .AddWorker<OutboxPublisherWorker>(OutboxPublisherWorker.WorkerName, worker =>
            {
                worker.BatchSize = Math.Max(1, kafka.MaxBatchPerRound);
                worker.FallbackInterval = TimeSpan.FromSeconds(Math.Max(1, kafka.OutboxPollingIntervalSeconds));
                worker.AcceptSignals = listen;
            })
            .AddWorker<InboxProcessingWorker>(InboxProcessingWorker.WorkerName, worker =>
            {
                worker.BatchSize = 50;
                worker.FallbackInterval = TimeSpan.FromSeconds(Math.Max(1, kafka.InboxPollingIntervalSeconds));
                worker.AcceptSignals = listen;
            });
        if (listen)
        {
            const string channel = "rental_work_available";
            services.AddPostgresWakeups(connection!, TimeSpan.FromSeconds(1),
                new PostgresWakeupRoute(channel, InboxProcessingWorker.WorkerName, InboxProcessingWorker.WorkerName),
                new PostgresWakeupRoute(channel, OutboxPublisherWorker.WorkerName, OutboxPublisherWorker.WorkerName));
        }

        services.AddHostedService<KafkaPaymentEventsConsumerWorker>();
        // Calendar push depends on SignalR and Valkey. Its retries must stay outside payment intake.
        services.AddSingleton<IHostedService>(sp => new KafkaPaymentEventsConsumerWorker(
            sp.GetRequiredService<IServiceScopeFactory>(), sp.GetRequiredService<IOptions<KafkaOptions>>(),
            sp.GetRequiredService<ILogger<KafkaPaymentEventsConsumerWorker>>(), calendarOnly: true));

        return services;
    }
}
