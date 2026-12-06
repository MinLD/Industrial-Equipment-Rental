using Microsoft.AspNetCore.Http;
using Dprental.InventoryService.Api.Filters;
using Dprental.InventoryService.Application.Security;
using Dprental.InventoryService.Application.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Dprental.InventoryService.Api.Controllers;

[ApiController]
[Authorize]
[Route("owner-calendar")]
public sealed class OwnerCalendarController(OwnerCalendarService calendar, IInventoryCallerContext caller) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType<OwnerCalendarResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Read([FromQuery] OwnerCalendarRequest query, CancellationToken ct)
    {
        var result = await calendar.ReadAsync(query, caller, ct);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }

    [HttpGet("upcoming")]
    [ProducesResponseType<OwnerUpcomingResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Upcoming(CancellationToken ct, int page = 1, int pageSize = 20)
    {
        var result = await calendar.UpcomingAsync(page, pageSize, caller, ct);
        return result.IsSuccess ? Ok(result.Value) : this.ToProblem(result.Error);
    }
}
