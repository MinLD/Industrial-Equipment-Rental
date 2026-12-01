import { createServer } from "node:http";

const userId = "0194eb8f-0000-7000-8000-000000000001";
const uuid = (index) => `0194eb8f-1111-7000-8000-${String(index).padStart(12, "0")}`;
const requests = [];
let failManualRefunds = false;
const rows = Array.from({ length: 24 }, (_, index) => {
  const day = index + 1;
  const createdAt = `2026-11-${String(day).padStart(2, "0")}T08:00:00Z`;
  return {
    orderId: uuid(day), subOrderId: uuid(day), rentalItemId: uuid(day),
    orderCode: `DH-SORT-${String(day).padStart(2, "0")}`,
    subOrderCode: `DH-SUPPLIER-${String(day).padStart(2, "0")}`,
    status: "COMPLETED", state: "PENDING", itemStatus: "COMPLETED",
    currency: "VND", totalRentalAmount: 1000, totalDepositAmount: 2000, totalAmount: 3000,
    itemCount: 1, subOrderCount: 1, createdAt, paidAt: createdAt,
    paymentDeadline: "2026-12-01T00:00:00Z", supplierIds: [], renterId: userId, supplierId: userId,
    invoiceRef: null, items: [], orderVersion: 1, supplierConfirmationDeadline: null,
    refundAmount: 2000, rentalAmount: 1000, depositAmount: 2000, deductionAmount: 0,
    kind: "DEPOSIT_RETURN", refundAccount: {}, requestedAt: createdAt, confirmation: null,
    renterName: `Khách ${day}`, renterPhone: null, equipmentName: `Máy ${day}`, paymentRequestStatus: "Pending",
    payoutId: uuid(day), payoutRef: `PAYOUT-${day}`, requirementId: uuid(day), requirementRef: `REFUND-${day}`,
    amount: 2000, completedAt: null,
  };
});

createServer(async (request, response) => {
  const url = new URL(request.url, "http://127.0.0.1:3016");
  const json = (body, status = 200) => {
    response.writeHead(status, { "Content-Type": "application/json" });
    response.end(JSON.stringify(body));
  };
  if (url.pathname === "/__reset") {
    requests.length = 0;
    failManualRefunds = false;
    return json({ ok: true });
  }
  if (url.pathname === "/__fail-manual-refunds") {
    failManualRefunds = true;
    return json({ ok: true });
  }
  if (url.pathname === "/__requests") return json(requests);
  requests.push({ path: url.pathname, query: Object.fromEntries(url.searchParams) });
  if (url.pathname === "/api/v1/auth/users/me") return json({
    id: userId, fullName: "Người thuê thử nghiệm", email: "sort@example.test", roles: ["cus"],
    phoneNumber: null, avatarUrl: null, organizations: [], permissions: [], isProfileCompleted: false,
  });

  const listPaths = [
    "/api/v1/rental/orders", "/api/v1/rental/supplier/sub-orders", "/api/v1/rental/admin/orders", "/api/v1/rental/admin/refunds",
    "/api/v1/payment/admin/payouts", "/api/v1/payment/admin/manual-refunds",
  ];
  if (listPaths.includes(url.pathname)) {
    if (failManualRefunds && url.pathname === "/api/v1/payment/admin/manual-refunds") {
      return json({ title: "Payment.Unavailable", detail: "Chưa thể tải danh sách hoàn tiền thử nghiệm." }, 503);
    }
    const sort = url.searchParams.get("sort") ?? url.searchParams.get("Sort") ?? "NEWEST";
    const page = Number(url.searchParams.get("page") ?? url.searchParams.get("Page") ?? 1);
    const pageSize = Number(url.searchParams.get("pageSize") ?? url.searchParams.get("PageSize") ?? 20);
    const orderedRows = sort === "OLDEST" ? rows : rows.toReversed();
    let items = url.pathname === "/api/v1/payment/admin/payouts"
      ? orderedRows.map((row) => ({ ...row, rentalAmount: 10_000, platformFeeAmount: 1_000, finalDeductionAmount: 2_000, amount: 11_000 }))
      : orderedRows;
    if (url.pathname === "/api/v1/payment/admin/manual-refunds") {
      const status = url.searchParams.get("Status") ?? "PendingManualRefund";
      if (!["ALL", "PendingManualRefund", "Completed"].includes(status)) {
        return json({ title: "Payment.RefundStatusInvalid", detail: "Invalid refund status." }, 400);
      }
      items = orderedRows.map((row, index) => ({
        ...row,
        status: index % 2 === 0 ? "Completed" : "PendingManualRefund",
      })).filter((row) => status === "ALL" || row.status === status);
    }
    return json({ items: items.slice((page - 1) * pageSize, page * pageSize), page, pageSize, totalCount: items.length, totalPages: Math.ceil(items.length / pageSize) });
  }
  if (url.pathname === "/api/v1/payment/manual-refunds") return json({ detail: "Cursor fallback must not be used" }, 500);
  if (url.pathname.endsWith("/unread-count")) return json({ unreadCount: 0 });
  if (url.pathname.endsWith("/cart")) return json({ items: [] });
  return json({ items: [], totalCount: 0, page: 1, pageSize: 20, totalPages: 1 });
}).listen(3016, "127.0.0.1");
