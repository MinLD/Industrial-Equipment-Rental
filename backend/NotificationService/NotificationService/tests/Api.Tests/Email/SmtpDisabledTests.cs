using Dprental.NotificationService.Api.Tests.Fixtures;
using Dprental.NotificationService.Api.Tests.Kafka;
using Dprental.NotificationService.Application.Clients;
using Dprental.NotificationService.Application.Email;
using Dprental.NotificationService.Application.Email.Options;
using Dprental.NotificationService.Application.Email.Services;
using Dprental.NotificationService.Application.Kafka.Services;
using Dprental.NotificationService.Application.Templates;
using Dprental.NotificationService.Domain.IRepositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Moq;
using Xunit;

namespace Dprental.NotificationService.Api.Tests.Email;

public sealed class SmtpDisabledTests
{
    [Fact]
    public async Task DisabledSmtp_PreservesInboxAndRealtimeWithoutQueuingEmail()
    {
        var (service, db, _, realtime) = NotificationIngestionTests.CreateTestIngestionService(smtpEnabled: false);
        await using var database = db;
        var recipient = Guid.NewGuid();
        var messageId = Guid.NewGuid();
        var raw = ProducerFixtures.RefundRequestedFinancial(messageId, "REF-SMTP-OFF", Guid.NewGuid(), recipient, amount: 1500000m);

        Assert.Equal(IngestionOutcome.Processed, await service.IngestMessageAsync(raw, "payment.analytics.v1", 0, 1));
        var notification = Assert.Single(await db.Notifications.ToListAsync());
        Assert.Equal(recipient, notification.RecipientUserId);
        Assert.Empty(await db.DeliveryJobs.ToListAsync());
        realtime.Verify(notifier => notifier.NotifyInboxChangedAsync(recipient, notification.Id,
            "CREATED", "PAYMENT", It.IsAny<DateTimeOffset>(), It.IsAny<CancellationToken>()), Times.Once);

        Assert.Equal(IngestionOutcome.Duplicate, await service.IngestMessageAsync(raw, "payment.analytics.v1", 0, 1));
        Assert.Equal(1, await db.Notifications.CountAsync());
    }

    [Fact]
    public async Task DisabledSmtp_DoesNotClaimExistingJobsOrContactExternalServices()
    {
        var jobs = new Mock<IDeliveryJobRepository>(MockBehavior.Strict);
        var contacts = new Mock<IAuthContactClient>(MockBehavior.Strict);
        var sender = new Mock<IEmailSender>(MockBehavior.Strict);
        var service = new EmailDeliveryService(jobs.Object,
            Mock.Of<IPreferenceRepository>(), contacts.Object, Mock.Of<INotificationTemplateRenderer>(), sender.Object,
            Mock.Of<IAggregateWatermarkRepository>(), Mock.Of<IUnitOfWork>(),
            smtpOptions: Options.Create(new SmtpOptions { Enabled = false }));

        Assert.Equal(0, await service.DeliverPendingJobsAsync("disabled-worker"));
        jobs.VerifyNoOtherCalls();
        contacts.VerifyNoOtherCalls();
        sender.VerifyNoOtherCalls();
    }
}
