using Dprental.RentalService.Application.Clients;
using Dprental.RentalService.Application.DTOs.Media;
using Dprental.RentalService.Application.IServices.Evidence;
using Dprental.RentalService.Application.Security;
using Dprental.RentalService.Common;
using Dprental.RentalService.Domain.IRepositories;

namespace Dprental.RentalService.Application.Services.Evidence;

public sealed class RentalEvidenceAccessService(
    IRentalOrderRepository orders,
    IRentalMediaClient mediaClient) : IRentalEvidenceAccessService
{
    public async Task<Result<MediaAccessDto>> CreateReadAccessAsync(
        Guid itemId, Guid mediaId, IRentalCallerContext caller, CancellationToken cancellationToken = default)
    {
        var result = await CreateAccessAsync(itemId, [mediaId], caller, cancellationToken);
        return result.IsFailure ? result.Error : result.Value[0].Access;
    }

    public Task<Result<IReadOnlyList<(Guid MediaId, Result<MediaAccessDto> Access)>>> CreateBatchReadAccessAsync(
        Guid itemId, IReadOnlyList<Guid>? mediaIds, IRentalCallerContext caller, CancellationToken cancellationToken = default)
    {
        if (mediaIds is null || mediaIds.Count is < 1 or > 20 || mediaIds.Contains(Guid.Empty))
        {
            var error = Error.Validation("Media.InvalidEvidenceBatch", "Yêu cầu từ 1 đến 20 MediaId hợp lệ.");
            return Task.FromResult(Result.Failure<IReadOnlyList<(Guid, Result<MediaAccessDto>)>>(error));
        }

        return CreateAccessAsync(itemId, mediaIds.Distinct().ToArray(), caller, cancellationToken);
    }

    private async Task<Result<IReadOnlyList<(Guid MediaId, Result<MediaAccessDto> Access)>>> CreateAccessAsync(
        Guid itemId, Guid[] mediaIds, IRentalCallerContext caller, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(caller);

        var evidence = await orders.GetEvidenceReadAsync(itemId, cancellationToken);
        if (evidence is null) return RentalAuthorizationPolicy.EvidenceNotFound;

        var access = RentalAuthorizationPolicy.AuthorizeEvidenceViewer(caller, evidence.RenterId, evidence.SupplierId);
        if (access.IsFailure) return access.Error;

        var results = new (Guid, Result<MediaAccessDto>)[mediaIds.Length];
        await Parallel.ForEachAsync(Enumerable.Range(0, mediaIds.Length), new ParallelOptions
        {
            MaxDegreeOfParallelism = 4,
            CancellationToken = cancellationToken,
        },
        async (index, token) =>
        {
            var mediaId = mediaIds[index];
            var link = evidence.MediaIds.Contains(mediaId)
                ? await mediaClient.CreatePrivateReadAccessAsync(mediaId, new CreateMediaAccessRequest(), token)
                : RentalAuthorizationPolicy.EvidenceNotFound;
            results[index] = (mediaId, link.IsSuccess && link.Value.MediaId != mediaId
                ? Error.ServiceUnavailable("MEDIA_INVALID_RESPONSE", "Media returned an invalid response.")
                : link);
        });

        return Result.Success<IReadOnlyList<(Guid, Result<MediaAccessDto>)>>(results);
    }
}
