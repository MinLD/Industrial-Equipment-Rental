using Dprental.PaymentService.Domain.Entities;

namespace Dprental.PaymentService.Domain.IRepositories;

public interface IUnitOfWork
{
    Task<IExecutionTransaction> BeginTransactionAsync(CancellationToken cancellationToken = default);
    Task ExecuteStreamLockAsync(string streamId, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<OutgoingTransferEvidence>> LockAndFindOutgoingTransfersAsync(string? transferCode, decimal amount, string reason, CancellationToken ct);
    Task SaveChangesAsync(CancellationToken cancellationToken = default);
}
