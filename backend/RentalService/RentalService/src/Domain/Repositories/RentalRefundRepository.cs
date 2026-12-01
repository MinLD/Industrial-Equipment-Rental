using Dprental.RentalService.Common.Enums;
using Dprental.RentalService.Domain.Entities;
using Dprental.RentalService.Domain.IRepositories;
using Microsoft.EntityFrameworkCore;

namespace Dprental.RentalService.Domain.Repositories;

public sealed class RentalRefundRepository(RentalServiceDbContext dbContext) : IRentalRefundRepository
{
    private const string RequestRefundAction = "RequestRefund";

    public async Task<RecordPage<RefundQueueRecord>> GetQueuePageAsync(
        bool? completed,
        int skip,
        int take,
        ListSortOrder sort = ListSortOrder.Newest,
        CancellationToken cancellationToken = default)
    {
        var query =
            from receipt in dbContext.RentalOperationReceipts.AsNoTracking()
            where receipt.TargetItemId != null
                && (receipt.Action == RequestRefundAction || receipt.Action == RentalItem.SettleRentalAction)
            join item in dbContext.RentalItems.AsNoTracking() on receipt.TargetItemId equals (Guid?)item.Id
            where receipt.Action == RequestRefundAction
                || (item.Status != Common.Enums.RentalItemStatus.Disputed
                    && item.FinalDeductionAmount != null
                    && item.DepositAmount - item.FinalDeductionAmount.Value > 0m)
            join confirmation in dbContext.RentalRefundConfirmations.AsNoTracking()
                on item.Id equals confirmation.RentalItemId into confirmations
            from confirmation in confirmations.DefaultIfEmpty()
            select new { receipt, item, order = item.RentalOrder!, confirmation };

        if (completed.HasValue)
        {
            query = completed.Value
                ? query.Where(x => x.confirmation != null)
                : query.Where(x => x.confirmation == null);
        }

        int totalCount = await query.CountAsync(cancellationToken);

        // Mốc gần nhất của khoản: lúc Admin xác nhận chuyển khoản, nếu chưa thì lúc khoản phát sinh.
        List<RefundQueueRecord> items = await (sort == ListSortOrder.Oldest
                ? query.OrderBy(x => x.confirmation != null ? x.confirmation.ConfirmedAt : x.receipt.CreatedAt)
                : query.OrderByDescending(x => x.confirmation != null ? x.confirmation.ConfirmedAt : x.receipt.CreatedAt))
            .ThenBy(x => x.receipt.Id)
            .Skip(skip)
            .Take(take)
            .Select(x => new RefundQueueRecord(
                x.item.Id,
                x.order.Id,
                x.order.OrderCode,
                x.order.RenterId,
                x.order.RecipientName,
                x.order.RecipientPhone,
                x.order.RefundDestinationRef,
                x.item.ListingTitleSnapshot,
                x.item.SupplierId,
                x.item.Status,
                x.receipt.Action,
                x.receipt.Status,
                x.item.RentalAmount,
                x.item.DepositAmount,
                x.item.FinalDeductionAmount,
                x.receipt.CreatedAt,
                x.confirmation == null
                    ? null
                    : new RefundConfirmationRecord(
                        x.confirmation.RefundAmount,
                        x.confirmation.BankCode,
                        x.confirmation.AccountNumber,
                        x.confirmation.AccountHolderName,
                        x.confirmation.BankTransactionRef,
                        x.confirmation.Note,
                        x.confirmation.ConfirmedBy,
                        x.confirmation.ConfirmedAt)))
            .ToListAsync(cancellationToken);

        return new RecordPage<RefundQueueRecord>(items, totalCount);
    }

    public async Task<IReadOnlyList<Guid>> GetReconciliationItemIdsAsync(Guid? after, int take,
        CancellationToken cancellationToken = default) =>
        await dbContext.RentalItems.AsNoTracking()
            .Where(i => (!after.HasValue || i.Id.CompareTo(after.Value) > 0) &&
                dbContext.RentalOperationReceipts.Any(r => r.TargetItemId == i.Id &&
                    (r.Action == RequestRefundAction || (r.Action == RentalItem.SettleRentalAction &&
                        i.Status != Common.Enums.RentalItemStatus.Disputed && i.FinalDeductionAmount != null &&
                        i.DepositAmount - i.FinalDeductionAmount.Value > 0m))) &&
                (!dbContext.RentalRefundConfirmations.Any(c => c.RentalItemId == i.Id) ||
                 (i.Status == Common.Enums.RentalItemStatus.PendingSettlement && i.FinancialClosureConfirmedAt == null) ||
                 dbContext.RentalOperationReceipts.Any(r => r.TargetItemId == i.Id &&
                     r.Action == RequestRefundAction && r.RefundCompletionJson == null)))
            .OrderBy(i => i.Id).Take(take).Select(i => i.Id).ToListAsync(cancellationToken);

    public Task<RentalOrder?> GetOrderForRefundAsync(Guid orderId, Guid itemId, CancellationToken cancellationToken = default) =>
        dbContext.RentalOrders
            .Include(o => o.Items.Where(i => i.Id == itemId))
            .Include(o => o.OperationReceipts.Where(r => r.TargetItemId == itemId &&
                (r.Action == RequestRefundAction || r.Action == RentalItem.SettleRentalAction)))
            .Include(o => o.RefundConfirmations.Where(c => c.RentalItemId == itemId))
            .FirstOrDefaultAsync(o => o.Id == orderId, cancellationToken);

    public Task<bool> IsBankTransactionRefUsedAsync(string bankTransactionRef, CancellationToken cancellationToken = default) =>
        dbContext.RentalRefundConfirmations
            .AsNoTracking()
            .AnyAsync(c => c.BankTransactionRef == bankTransactionRef, cancellationToken);
}
