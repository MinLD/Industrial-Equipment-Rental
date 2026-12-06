using Dprental.RentalService.Application.Services.Orders;
using Microsoft.AspNetCore.Mvc;

namespace Dprental.RentalService.Api.Controllers;

[ApiController]
[ApiExplorerSettings(IgnoreApi = true)]
[Microsoft.AspNetCore.Authorization.AllowAnonymous]
[Route("~/internal/owner-calendar/orders")]
public sealed class OwnerCalendarOrdersController(OwnerCalendarOrderLookup orders) : ControllerBase
{
    [HttpPost]
    public async Task<IActionResult> Read(OwnerCalendarOrderRequest request, CancellationToken ct)
    {
        if (request.SupplierId == Guid.Empty || request.AllocationIds is not { Length: > 0 and <= 500 } ||
            request.AllocationIds.Contains(Guid.Empty))
        {
            return BadRequest();
        }

        return Ok(await orders.FindAsync(request.SupplierId, request.AllocationIds, ct));
    }
}

public sealed record OwnerCalendarOrderRequest(Guid SupplierId, Guid[] AllocationIds);
