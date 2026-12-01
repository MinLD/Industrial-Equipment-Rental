using Dprental.PaymentService.Domain.Entities;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace Dprental.PaymentService.Domain.Repositories;

public sealed class SensitiveDataMaterializationInterceptor : IMaterializationInterceptor
{
    internal static SensitiveDataMaterializationInterceptor Instance { get; } = new();

    private SensitiveDataMaterializationInterceptor() { }

    public object InitializedInstance(
        MaterializationInterceptionData materializationData,
        object entity)
    {
        if (entity is PaymentTransaction transaction && materializationData.Context is PaymentServiceDbContext context)
        {
            context.DecryptTransaction(transaction);
        }
        return entity;
    }
}
