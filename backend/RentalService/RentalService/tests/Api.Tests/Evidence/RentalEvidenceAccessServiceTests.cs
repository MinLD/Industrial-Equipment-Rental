using Dprental.RentalService.Api.Tests.Domain;
using Dprental.RentalService.Application.Clients;
using Dprental.RentalService.Application.DTOs.Media;
using Dprental.RentalService.Application.Security;
using Dprental.RentalService.Application.Security.Jwt;
using Dprental.RentalService.Application.Services.Evidence;
using Dprental.RentalService.Common;
using Dprental.RentalService.Common.Enums;
using Dprental.RentalService.Domain.Entities;
using Dprental.RentalService.Domain.IRepositories;
using Moq;
using Xunit;

namespace Dprental.RentalService.Api.Tests.Evidence;

public sealed class RentalEvidenceAccessServiceTests
{
    private readonly Guid _renterId = Guid.NewGuid();
    private readonly Guid _supplierId = Guid.NewGuid();
    private readonly Guid _handoverMediaId = Guid.NewGuid();
    private readonly RentalOrder _order;
    private readonly Mock<IRentalOrderRepository> _orders = new();
    private readonly Mock<IRentalMediaClient> _media = new();
    private readonly RentalEvidenceAccessService _service;

    public RentalEvidenceAccessServiceTests()
    {
        _order = CreateOrder(_renterId, _supplierId);
        _order.Items.First().UnitAssignments.First()
            .RecordHandover(Guid.NewGuid(), UnitCondition.Normal, "Máy chạy tốt", [_handoverMediaId]);

        _orders.Setup(r => r.GetEvidenceReadAsync(ItemId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RentalEvidenceReadRecord(_renterId, _supplierId, new HashSet<Guid> { _handoverMediaId }));
        _media.Setup(m => m.CreatePrivateReadAccessAsync(It.IsAny<Guid>(), It.IsAny<CreateMediaAccessRequest>(), It.IsAny<CancellationToken>()))
            .Returns<Guid, CreateMediaAccessRequest, CancellationToken>((id, _, _) => Task.FromResult(
                Result.Success(new MediaAccessDto(id, $"https://media.test/{id}?sig=x", DateTimeOffset.UtcNow.AddMinutes(5)))));

        _service = new RentalEvidenceAccessService(_orders.Object, _media.Object);
    }

    private Guid ItemId => _order.Items.First().Id;

    public static TheoryData<string> Participants => ["renter", "supplier", "admin"];

    [Theory]
    [MemberData(nameof(Participants))]
    public async Task Participant_GetsSignedReadUrl(string who)
    {
        IRentalCallerContext caller = who switch
        {
            "renter" => UserCaller(_renterId),
            "supplier" => UserCaller(_supplierId),
            _ => UserCaller(Guid.NewGuid(), roles: ["admin"])
        };

        var result = await _service.CreateReadAccessAsync(ItemId, _handoverMediaId, caller);

        Assert.True(result.IsSuccess);
        Assert.Equal(_handoverMediaId, result.Value.MediaId);
        _media.Verify(m => m.CreatePrivateReadAccessAsync(_handoverMediaId,
            It.Is<CreateMediaAccessRequest>(r => r.Action == "read" && !r.Download), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Stranger_UnrelatedMedia_AndMissingItem_AllGetSameNotFound_WithoutCallingMedia()
    {
        _orders.Setup(r => r.GetEvidenceReadAsync(It.Is<Guid>(id => id != ItemId), It.IsAny<CancellationToken>()))
            .ReturnsAsync((RentalEvidenceReadRecord?)null);

        var stranger = await _service.CreateReadAccessAsync(ItemId, _handoverMediaId, UserCaller(Guid.NewGuid()));
        var unrelatedMedia = await _service.CreateReadAccessAsync(ItemId, Guid.NewGuid(), UserCaller(_renterId));
        var missingItem = await _service.CreateReadAccessAsync(Guid.NewGuid(), _handoverMediaId, UserCaller(_renterId));

        Assert.Equal("Media.EvidenceNotFound", stranger.Error.Code);
        Assert.Equal(ErrorType.NotFound, stranger.Error.Type);
        Assert.Equal(stranger.Error, unrelatedMedia.Error);
        Assert.Equal(stranger.Error, missingItem.Error);
        _media.Verify(m => m.CreatePrivateReadAccessAsync(It.IsAny<Guid>(), It.IsAny<CreateMediaAccessRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ServiceToken_IsRejected_WithoutCallingMedia()
    {
        var result = await _service.CreateReadAccessAsync(ItemId, _handoverMediaId, ServiceCaller());

        Assert.True(result.IsFailure);
        Assert.Equal("Auth.ServiceTokenNotAllowed", result.Error.Code);
        _media.Verify(m => m.CreatePrivateReadAccessAsync(It.IsAny<Guid>(), It.IsAny<CreateMediaAccessRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task MediaFailure_IsReturnedUnchanged()
    {
        Error mediaError = Error.Failure("Media.Unavailable", "MediaService không phản hồi.");
        _media.Setup(m => m.CreatePrivateReadAccessAsync(It.IsAny<Guid>(), It.IsAny<CreateMediaAccessRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Failure<MediaAccessDto>(mediaError));

        var result = await _service.CreateReadAccessAsync(ItemId, _handoverMediaId, UserCaller(_renterId));

        Assert.True(result.IsFailure);
        Assert.Equal(mediaError, result.Error);
    }

    [Fact]
    public async Task Batch_LoadsOnceAndPreservesOrderAndPerImageErrors()
    {
        var unknown = Guid.NewGuid();
        var result = await _service.CreateBatchReadAccessAsync(
            ItemId, [unknown, _handoverMediaId, unknown], UserCaller(_renterId));

        Assert.Collection(result.Value,
            entry =>
            {
                Assert.Equal(unknown, entry.MediaId);
                Assert.Equal("Media.EvidenceNotFound", entry.Access.Error.Code);
            },
            entry => Assert.Equal(_handoverMediaId, entry.Access.Value.MediaId));
        _orders.Verify(r => r.GetEvidenceReadAsync(ItemId, It.IsAny<CancellationToken>()), Times.Once);
        _media.Verify(r => r.CreatePrivateReadAccessAsync(
            unknown, It.IsAny<CreateMediaAccessRequest>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task InvalidBatch_DoesNotReadDatabase()
    {
        foreach (var ids in new IReadOnlyList<Guid>?[] { null, [], [Guid.Empty], new Guid[21] })
        {
            var result = await _service.CreateBatchReadAccessAsync(ItemId, ids, UserCaller(_renterId));
            Assert.Equal("Media.InvalidEvidenceBatch", result.Error.Code);
        }
        _orders.Verify(r => r.GetEvidenceReadAsync(It.IsAny<Guid>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Batch_LimitsConcurrentMediaCallsAndKeepsUpstreamFailureLocal()
    {
        var ids = Enumerable.Range(0, 20).Select(_ => Guid.NewGuid()).ToArray();
        _orders.Setup(r => r.GetEvidenceReadAsync(ItemId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RentalEvidenceReadRecord(_renterId, _supplierId, ids.ToHashSet()));
        using var cancellation = new CancellationTokenSource(TimeSpan.FromSeconds(10));
        var fourStarted = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var unavailable = Error.ServiceUnavailable("Media.Unavailable", "MediaService không phản hồi.");
        int started = 0;
        _media.Setup(m => m.CreatePrivateReadAccessAsync(It.IsAny<Guid>(),
                It.IsAny<CreateMediaAccessRequest>(), It.IsAny<CancellationToken>()))
            .Returns<Guid, CreateMediaAccessRequest, CancellationToken>(async (id, _, ct) =>
            {
                if (Interlocked.Increment(ref started) == 4) fourStarted.TrySetResult();
                await release.Task.WaitAsync(ct);
                return id == ids[0] ? unavailable : new MediaAccessDto(id, "https://media.test/private", DateTimeOffset.UtcNow.AddMinutes(5));
            });

        var pending = _service.CreateBatchReadAccessAsync(ItemId, ids, UserCaller(_renterId), cancellation.Token);
        try
        {
            await fourStarted.Task.WaitAsync(cancellation.Token);
            Assert.Equal(4, Volatile.Read(ref started));
        }
        finally
        {
            release.TrySetResult();
        }

        var result = await pending;
        Assert.Equal(unavailable, result.Value[0].Access.Error);
        Assert.All(result.Value.Skip(1), entry => Assert.True(entry.Access.IsSuccess));
        Assert.Equal(20, started);
    }

    private static RentalCallerContext UserCaller(Guid userId, IEnumerable<string>? roles = null)
    {
        List<KeyValuePair<string, string>> claims =
        [
            new(RentalAuthClaims.Subject, userId.ToString("D")),
            new(RentalAuthClaims.ProfileCompleted, "true")
        ];
        if (roles is not null)
        {
            claims.Add(new(RentalAuthClaims.Roles, string.Join(",", roles)));
        }
        return RentalCallerContext.FromClaims(claims);
    }

    private static RentalCallerContext ServiceCaller() => RentalCallerContext.FromClaims(
    [
        new(RentalAuthClaims.Subject, Guid.NewGuid().ToString("D")),
        new(RentalAuthClaims.UserTypeOrAlias, RentalAuthClaims.ServiceIndicator)
    ]);

    private static RentalOrder CreateOrder(Guid renterId, Guid supplierId)
    {
        InitialRentalUnitAssignmentDto unit = new(Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid());
        InitialRentalItemDto item = new(
            Guid.NewGuid(),
            Guid.NewGuid(),
            supplierId,
            1,
            new(2026, 10, 10),
            new(2026, 10, 15),
            "Máy phát điện xách tay Honda EU10i",
            "Máy phát điện công trường",
            "Kho quận 9",
            1_000m,
            2_000m,
            "grp-01",
            [unit],
            TestListingSnapshots.Default);

        return RentalOrder.Create(
            Guid.NewGuid(),
            "ORD-TEST-EVIDENCE",
            renterId,
            "VND",
            "Pickup",
            "Customer",
            "0909123456",
            "Address",
            null,
            null,
            "v1.0",
            "doc-01",
            "hash-01",
            "op-create-evidence",
            DateTimeOffset.UtcNow,
            [item]).Value;
    }
}
