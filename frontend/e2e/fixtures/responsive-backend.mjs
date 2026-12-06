import { handleOwnerCalendarFixture } from "./owner-calendar.mjs";
import { createServer } from "node:http";

export const id = (n) => `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const now = new Date().toISOString();
const futureDate = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
const rentalFrom = futureDate(7);
const rentalTo = futureDate(12);
const longName = "Công ty thiết bị xây dựng và công trình chuyên dụng Hà Nội";
const address = { id: id(40), recipientName: "Nguyễn Văn Khách Thuê", recipientPhone: "0901234567", province: "Thành phố Hà Nội", provinceCode: "01", wardCode: "00004", addressDetail: "123 phố Hàng Bông, tòa nhà thiết bị công trình", isDefault: true };
const bank = { id: id(41), bankCode: "VIETCOMBANK", accountNumber: "01234567890123456789", accountHolderName: "NGUYEN VAN KHACH THUE", isDefault: true };
const warehouse = { ownerUserId: id(1), addressDetail: address.addressDetail, provinceCode: "01", provinceName: address.province, wardCode: "00004", wardName: "Phường Ba Đình", latitude: 21.0358, longitude: 105.8498, hasValidAddress: true, updatedAt: now, version: 1 };
const policy = { supplierId: id(1), isPickupEnabled: true, operatingHours: { openTime: "08:00", closeTime: "18:00", closedDays: [0] }, deliveryZones: [] };
const organization = { id: id(2), name: longName, slug: "thiet-bi-ha-noi", taxCode: "0123456789", type: 1, status: 1, logoMediaId: null, logoUrl: null, legalRepresentativeName: "Nguyễn Văn Đại Diện", legalRepresentativeCitizenId: "001090123456", contactEmail: "supplier-responsive@example.test", contactPhone: "0901234567", province: "01", ward: "00004", address: address.addressDetail, createdAtUtc: now, establishedDate: "2020-01-01", businessLicenseDocumentMediaId: id(50), businessLicenseDocumentUrl: null, businessLicenseNumber: "GP-0123456789", businessLicenseIssuedDate: "2020-01-01", businessLicenseIssuedPlace: "Thành phố Hà Nội", website: "https://example.test", description: longName };
const brand = { id: id(3), name: "Thương hiệu thiết bị chuyên dụng", code: "RESPONSIVE", slug: "responsive", isActive: true, listingCount: 6, logoMediaId: null, logoUrl: null, createdAt: now };
const category = { id: id(4), name: "Thiết bị công trường và xây dựng", slug: "construction", isActive: true, listingCount: 6, imageMediaId: null, imageUrl: null, description: longName };
const fields = [{ key: "power", label: "Công suất định mức của thiết bị", dataType: "number", unit: "kW", required: true, primary: true, filterable: true, displayOrder: 0, min: 0, max: 1000 }];
const equipmentType = { id: id(5), name: "Máy phát điện công trình chuyên dụng", code: "GENERATOR", status: 1, listingCount: 6, currentSchemaVersion: 1, categories: [category], categoryIds: [category.id], media: [], primarySpecs: [], specSchema: { version: 1, status: "Published", definition: { fields } } };
const product = { id: id(6), ownerUserId: id(1), equipmentTypeId: equipmentType.id, brandId: brand.id, name: "Máy phát điện công trình Honda công suất lớn chuyên dụng", model: "EG4500CL", description: "Thiết bị phục vụ công trường, hỗ trợ nhiều điều kiện vận hành. ".repeat(5), manufactureYear: 2026, schemaVersion: 1, specValues: { power: 5 }, rentalRate: { dailyRate: 1200000, weeklyRate: 7500000, monthlyRate: 28000000, currency: "VND" }, depositAmount: 5000000, status: 2, media: [], thumbnailMediaId: null, thumbnailUrl: null, totalQuantity: 5, availableQuantity: 4, warehouseArea: { provinceCode: "01", provinceName: address.province, wardCode: "00004", wardName: "Phường Ba Đình" }, organizationId: organization.id, organizationName: longName, categoryIds: [category.id], createdAt: now, updatedAt: now, missingRequirements: [] };
const asset = { id: id(7), equipmentListingId: product.id, assetCode: "MAY-RESPONSIVE-000000001", serialNumber: "SN-012345678901234567890123456789", manufactureYear: 2026, acceptingBookings: true, suspensionReason: null, createdAt: now, updatedAt: now };
const unit = { assignmentId: id(8), assetId: asset.id, allocationId: id(9), status: "HANDED_OVER", returnCondition: null, handoverCondition: "NORMAL", handoverNote: "Thiết bị vận hành bình thường.", handoverMediaIds: [] };
const item = { rentalItemId: id(10), equipmentListingId: product.id, supplierId: id(1), name: product.name, status: "IN_RENTAL", quantity: 1, startDate: rentalFrom, endDate: rentalTo, rentalDays: 6, dailyRate: 1200000, depositPerUnit: 5000000, rentalAmount: 7200000, depositAmount: 5000000, deliveryFee: 0, returnFee: 0, supplierConfirmationDeadline: null, supplierDecisionAt: now, pickupLocation: address.addressDetail, reviewStatus: null, units: [unit], handover: { actualHandoverAt: now, note: "Thiết bị được kiểm tra trước khi bàn giao", renterAcknowledgedAt: now }, returnRequests: [], returns: [], settlement: null, listing: { id: product.id, equipmentListingId: product.id, thumbnailMediaId: null, brandName: brand.name, model: product.model, equipmentTypeName: equipmentType.name, description: product.description } };
const subOrder = { subOrderId: id(11), subOrderCode: "DH-NCC-RESPONSIVE-000000000001", orderId: id(12), orderCode: "DH-RESPONSIVE-000000000001", supplierId: id(1), status: "IN_RENTAL", currency: "VND", totalRentalAmount: 7200000, totalDepositAmount: 5000000, totalAmount: 12200000, paidAt: now, createdAt: now, itemCount: 1, items: [item], orderVersion: 1, supplierConfirmationDeadline: null, delivery: { method: "Delivery", recipientName: address.recipientName, recipientPhone: address.recipientPhone, address: address.addressDetail, note: "Gọi điện trước khi giao thiết bị" } };
const order = { ...subOrder, orderId: id(12), orderCode: "DH-RESPONSIVE-000000000001", renterId: id(1), supplierIds: [id(1)], subOrderCount: 1, paymentState: "PAID", paymentDeadline: "2026-12-31T23:59:59Z", invoiceRef: "INVOICE-RESPONSIVE-01234567890123456789", refundState: "NONE", refundedAmount: 0, subOrders: [subOrder], refundAccount: { ...bank, maskedAccountNumber: "********1234" }, version: 1, history: [] };
const request = { returnRequestId: id(20), itemId: item.rentalItemId, actualReturnAt: now, note: "Yêu cầu trả thiết bị công trình", submittedAt: now, units: [{ rentalUnitAssignmentId: unit.assignmentId, assignmentId: unit.assignmentId, mediaIds: [], closedAt: null, rejectedAt: null, status: "Disputed", isOverdue: true, overdueNotifiedAt: null }], status: "Disputed", confirmationDeadlineAt: "2026-12-31T23:59:59Z", isOverdue: true, issues: [], resolutions: [] };
const returnSummary = { ...request, orderId: order.orderId, orderCode: order.orderCode, renterId: id(1), supplierId: id(1), totalUnits: 1, actionableUnits: 1, disputedUnits: 1, confirmedUnits: 0, rejectedUnits: 0 };
const financial = { payoutId: id(30), payoutRef: "PAYOUT-RESPONSIVE-0123456789", requirementId: id(31), requirementRef: "REFUND-RESPONSIVE-0123456789", rentalOrderId: order.orderId, rentalItemId: item.rentalItemId, settlementId: id(32), settlementRef: "SETTLEMENT-0123456789", supplierId: id(1), renterId: id(1), orderCode: order.orderCode, amount: 6200000, rentalAmount: 7200000, platformFeeAmount: 1000000, finalDeductionAmount: 0, currency: "VND", status: "PendingManualRefund", transferCode: "CHUYEN KHOAN THIET BI 0123456789", externalTransferReference: null, createdAt: now, completedAt: null, recipientBankCode: bank.bankCode, recipientAccountNumber: bank.accountNumber, recipientAccountHolderName: bank.accountHolderName, qrUrl: null };
const notification = { id: id(60), notificationType: "OrderUpdated", category: "ORDER", severity: "INFO", title: "Đơn thuê thiết bị công trình đã được cập nhật", body: "Nhà cung cấp đã xác nhận bàn giao thiết bị cho công trình của bạn. ".repeat(3), resourceType: "ORDER", resourceId: order.orderId, deepLinkUrl: `/orders/${order.orderId}`, isActionable: true, actionUrl: `/orders/${order.orderId}`, isRead: false, readAt: null, occurredAt: now, createdAt: now };
const overview = { from: "2026-11-01", to: "2026-11-30", currency: "VND", orders: { totalOrders: 123456, paidOrders: 112345, activeOrders: 1000, completedOrders: 100000, cancelledOrders: 100, expiredOrders: 10, rejectedItems: 2 }, financial: { grossRentalValue: 123456789000, completedRentalValue: 120000000000, depositCollected: 5000000000, platformRevenue: 12345678900, deductionAmount: 200000, refundAmount: 5000000, supplierPayable: 100000000, payoutCompleted: 90000000, pendingRefund: 1000000 }, rental: { paidItems: 10000, rentedQuantity: 12345, completedRentals: 1000 } };
const revenue = { from: overview.from, to: overview.to, granularity: "day", currency: "VND", totalPlatformRevenue: 12345678900, totalGrossRentalValue: 123456789000, totalRefundAmount: 10000, totalSupplierPayout: 9000000, buckets: Array.from({ length: 12 }, (_, i) => ({ periodStart: `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00Z`, grossRentalValue: 123456789 * (i + 1), platformRevenue: 12345678 * (i + 1), refundAmount: 10000, supplierPayout: 1200000 })) };
const listingStats = { byEquipmentType: { [equipmentType.id]: 123456 }, byBrand: { [brand.id]: 123456 } };
const dashboardProfiles = new Map();

function cookieValue(request, name) { return request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1); }
function userFor(request) {
  const token = cookieValue(request, "accessToken");
  if (!token) return null;
  let roles = ["cus"];
  try { roles = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString()).roles; } catch { /* Fixture tokens only. */ }
  return { id: id(1), fullName: "Nguyễn Văn Người Dùng Kiểm Thử Responsive", email: "responsive-user-with-long-address@example.test", phoneNumber: "0901234567", avatarMediaId: null, avatarUrl: null, createdAt: now, dateOfBirth: "1990-01-01", hasPassword: true, isProfileCompleted: true, maskedCitizenId: "********3456", organizations: [{ organizationId: organization.id, name: longName, slug: organization.slug, type: 1, roleName: roles.includes("customer") ? "Member" : "Owner" }], permissions: [], roles };
}

createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:3017");
  const path = url.pathname;
  const state = cookieValue(req, "responsive_state") || "data";
  const profileId = cookieValue(req, "dashboard_profile");
  const dashboardProfile = dashboardProfiles.get(profileId);
  const user = userFor(req);
  const json = (body, status = 200) => { res.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": req.headers.origin || "http://127.0.0.1:3009", "Access-Control-Allow-Credentials": "true" }); res.end(JSON.stringify(body)); };
  const paged = (items) => ({ items: state === "empty" ? [] : items, page: 1, pageSize: 20, totalCount: state === "empty" ? 0 : items.length, totalPages: state === "empty" ? 0 : 1, hasNext: false, hasPrevious: false });
  if (path === "/__ready") return json({ ok: true });
  if (path === "/__dashboard-profile") {
    const key = url.searchParams.get("id");
    const profile = dashboardProfiles.get(key) ?? { delays: {}, failures: {}, requests: [], peakAnalytics: 0, refreshRequests: 0 };
    if (req.method === "POST") {
      let body = "";
      for await (const chunk of req) body += chunk;
      Object.assign(profile, JSON.parse(body));
      dashboardProfiles.set(key, profile);
    }
    return json(profile);
  }
  if (await handleOwnerCalendarFixture(req, url, dashboardProfile, product, json)) return;
  if (path === "/api/v1/auth/users/me") return json(user || { detail: "Guest fixture" }, user ? 200 : 401);
  if (path === "/api/v1/auth/users/me/citizen-id") return json({ citizenId: "001090123456" });
  if (path === "/api/v1/auth/users/organizations") return json(user?.organizations || []);
  if (path === "/api/v1/auth/users/external-logins") return json([{ provider: "Google", email: user?.email, linkedAtUtc: now }]);
  if (path === "/api/v1/auth/refresh") {
    if (!dashboardProfile?.refreshTokens) return json({ detail: "Fixture session cannot refresh" }, 401);
    dashboardProfile.refreshRequests++;
    res.setHeader("Set-Cookie", [
      `accessToken=refreshed-${profileId}; Path=/; HttpOnly`,
      `refreshToken=rotated-${profileId}; Path=/; HttpOnly`,
    ]);
    return json({});
  }
  if (path === "/api/v1/catalog/categories" && dashboardProfile?.calendarCategoryDelay) {
    dashboardProfile.calendarCategoriesPending = true;
    await new Promise((resolve) => setTimeout(resolve, dashboardProfile.calendarCategoryDelay));
    dashboardProfile.calendarCategoriesPending = false;
  }
  const trackedLoadingResource = path === "/api/v1/inventory/warehouse/me" || path.includes("/warehouse/") && path.endsWith("delivery-policy") || path === "/api/v1/catalog/brands" || path === "/api/v1/catalog/equipment-types";
  if (dashboardProfile && trackedLoadingResource) {
    (dashboardProfile.loadingRequests ??= []).push({ path, query: url.search, method: req.method });
    if (dashboardProfile.delays.loading) await new Promise((resolve) => setTimeout(resolve, dashboardProfile.delays.loading));
    if (path.endsWith("delivery-policy") && req.method === "PUT" && dashboardProfile.forcePolicyConflict) {
      dashboardProfile.forcePolicyConflict = false;
      dashboardProfile.warehouseVersion = 2;
      return json({ detail: "Warehouse version conflict" }, 409);
    }
    if (path.endsWith("delivery-policy") && req.method === "PUT" && dashboardProfile.warehouseVersion) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const payload = JSON.parse(body);
      if (payload.expectedVersion !== dashboardProfile.warehouseVersion) return json({ detail: "Warehouse version conflict" }, 409);
      dashboardProfile.policySavedVersion = payload.expectedVersion;
      dashboardProfile.warehouseVersion++;
    }
  }
  if (state === "error") return json({ title: "Responsive fixture error", detail: "Không thể tải dữ liệu kiểm thử. Vui lòng thử lại sau." }, 503);
  const dashboardResource = path.includes("/analytics/") && path.endsWith("/overview") ? "overview"
    : path.includes("/analytics/") && path.endsWith("/revenue") ? "revenue"
    : path.endsWith("/equipment-listings/statistics") ? "listings" : null;
  if (dashboardResource) {
    const profile = dashboardProfile;
    const data = { overview, revenue, listings: listingStats }[dashboardResource];
    if (!profile) return json(data);

    const record = {
      resource: dashboardResource,
      path,
      granularity: url.searchParams.get("granularity"),
      state: "pending",
    };
    profile.requests.push(record);
    const concurrent = profile.requests.filter(({ resource, state }) => resource !== "listings" && state === "pending").length;
    profile.peakAnalytics = Math.max(profile.peakAnalytics, concurrent);
    const configuredFailure = profile.failures[dashboardResource];
    const refreshed = profile.refreshTokens && cookieValue(req, "accessToken") === `refreshed-${profileId}`;
    const failure = refreshed && configuredFailure === 401 ? undefined : configuredFailure;
    const timer = setTimeout(() => {
      record.state = "completed";
      return failure ? json({ detail: "Dashboard fixture failure" }, failure) : json(data);
    }, profile.delays[dashboardResource] ?? 0);
    res.once("close", () => {
      clearTimeout(timer);
      if (!res.writableEnded) record.state = "aborted";
    });
    return;
  }
  if (path.endsWith("/unread-count")) return json({ unreadCount: state === "empty" ? 0 : 3 });
  if (path === "/api/v1/notifications") return json(paged([notification, { ...notification, id: id(61), category: "PAYMENT", severity: "SUCCESS" }]));
  if (path === "/api/v1/auth/organizations/mine") return state === "partner" || state === "empty" ? json({ detail: "No organization" }, 404) : json(organization);
  if (path.includes("/organizations/") && path.endsWith("supplier-contact")) return json({ organizationId: organization.id, organizationName: longName, name: longName, taxCode: organization.taxCode, contactName: organization.legalRepresentativeName, contactPhone: organization.contactPhone, contactEmail: organization.contactEmail, address: organization.address, provinceName: address.province, wardName: "Phường Ba Đình", logoUrl: null });
  if (path === "/api/v1/auth/admin/organizations") return json(paged([organization]));
  if (path.includes("/organizations/") && path.endsWith("history")) return json(paged([{ id: id(70), action: "Approved", actorId: id(1), result: "Success", reason: longName, timestamp: now }]));
  if (path.includes("/organizations/")) return json(organization);
  if (path === "/api/v1/auth/admin/users/roles") return json([{ id: id(80), name: "Admin", description: "Quản trị viên" }, { id: id(81), name: "Customer" }, { id: id(82), name: "Supplier" }]);
  if (path === "/api/v1/auth/admin/users") return json(paged([{ ...user, id: id(1), fullName: "Nguyễn Văn Người Dùng Kiểm Thử Responsive", email: "responsive-long-email-address@example.test", roles: ["cus"], isActive: true, createdAtUtc: now }]));
  if (path.startsWith("/api/v1/auth/admin/users/")) return json({ ...user, fullName: "Nguyễn Văn Người Dùng Kiểm Thử Responsive", roles: ["cus"], globalRoles: ["cus"], isActive: true, createdAtUtc: now, citizenId: "001090123456" });
  if (path.startsWith("/api/v1/catalog/")) {
    const selected = path.includes("brands") ? brand : path.includes("categories") ? category : equipmentType;
    if (state === "catalog-options" && ["/api/v1/catalog/brands", "/api/v1/catalog/equipment-types"].includes(path)) {
      return json(paged(Array.from({ length: 20 }, (_, i) => ({
        ...selected, id: id(200 + i), name: `${selected.name} ${i + 1}`,
      }))));
    }
    if (state === "catalog-status" && dashboardProfile && selected === equipmentType) {
      const current = { ...equipmentType, status: dashboardProfile.equipmentTypeStatus ?? 0 };
      if (path.endsWith("/publish") && req.method === "POST") {
        dashboardProfile.publishRequests = (dashboardProfile.publishRequests ?? 0) + 1;
        if (dashboardProfile.rejectPublish) {
          dashboardProfile.rejectPublish = false;
          return json({ detail: "Chưa thể công khai loại thiết bị." }, 409);
        }
        dashboardProfile.equipmentTypeStatus = 1;
        return json({ ...current, status: 1 });
      }
      return json(path.endsWith(equipmentType.id) ? current : paged([current]));
    }
    if (path.includes("/schemas/") || /\/schema$/.test(path)) return json({ equipmentTypeId: equipmentType.id, version: 1, schemaVersion: 1, fields });
    if (path.includes("spec-schemas")) return json(path.endsWith("spec-schemas") ? [{ id: id(90), version: 1, status: "Published", definition: { fields } }] : { id: id(90), version: 1, status: "Published", definition: { fields } });
    return json(/\/[0-9a-f-]{36}$/.test(path) ? selected : paged([selected]));
  }
  if (path.includes("/warehouse/") && path.endsWith("delivery-policy")) return json(policy);
  if (path === "/api/v1/inventory/warehouse/me") return json({ ...warehouse, version: dashboardProfile?.warehouseVersion ?? warehouse.version });
  if (path.includes("/equipment-listings/") && path.endsWith("availability/check")) return json({ listingId: product.id, availableQuantity: 4, isAvailable: true, startDate: rentalFrom, endDate: rentalTo, requestedQuantity: 1 });
  if (path.includes("/equipment-listings/") && path.endsWith("assets") && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const payload = JSON.parse(body);
    if (dashboardProfile) (dashboardProfile.assetCreateRequests ??= []).push(payload);
    return json({ ...asset, serialNumber: payload.serialNumber }, 201);
  }
  if (path.includes("/equipment-listings/") && path.endsWith("assets")) return json(paged([asset, { ...asset, id: id(71), assetCode: "MAY-002", serialNumber: "SN-002" }]));
  if (path.includes("/equipment-listings/") && path.endsWith("calendar")) {
    const from = url.searchParams.get("from") || "2026-12-01"; const to = url.searchParams.get("to") || "2026-12-31";
    const listingId = path.split("/equipment-listings/")[1].split("/")[0];
    if (dashboardProfile) {
      (dashboardProfile.calendarRequests ??= []).push({ listingId, from, to });
      if (dashboardProfile.delays.calendar) await new Promise((resolve) => setTimeout(resolve, dashboardProfile.delays.calendar));
      if (dashboardProfile.failures.calendar) return json({ detail: "Calendar fixture failure" }, dashboardProfile.failures.calendar);
    }
    const count = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
    return json({ listingId, from, to, totalQuantity: 5, days: Array.from({ length: count }, (_, i) => ({ date: new Date(Date.parse(from) + i * 86400000).toISOString().slice(0, 10), occupiedQuantity: 1, blockedQuantity: 1, availableQuantity: 3, suspendedOccupiedQuantity: 0, suspendedBlockedQuantity: 0 })) });
  }
  if (path.includes("/assets/") && path.endsWith("calendar")) return json({ assetId: asset.id, startDate: "2026-12-01", endDate: "2026-12-31", entries: [{ id: id(73), type: "Maintenance", startDate: "2026-12-05", endDate: rentalFrom, reason: "Maintenance", note: longName, holdExpiresAt: null }] });
  if (path.includes("/assets/")) return json(asset);
  if (path === "/api/v1/inventory/public/equipment-listings" && url.searchParams.get("sort") === "recommended") {
    return json(paged(Array.from({ length: 6 }, (_, i) => ({
      ...product, id: id(101 + i), name: `Thiết bị gợi ý ${i + 1}`,
    }))));
  }
  if (path.includes("/equipment-listings")) {
    const detailProduct = { ...product, totalQuantity: dashboardProfile?.productQuantity ?? product.totalQuantity };
    return json(/\/[0-9a-f-]{36}$/.test(path) ? detailProduct : paged([product, { ...product, id: id(72), name: `${product.name} - phiên bản thứ hai` }]));
  }
  if (path.endsWith("/me/addresses")) return json(state === "empty" ? [] : [address]);
  if (path.endsWith("/me/bank-accounts")) return json(state === "empty" ? [] : [bank]);
  if (path.endsWith("/cart")) return json({ cartId: id(42), items: state === "empty" ? [] : [{ cartItemId: id(43), equipmentListingId: product.id, supplierId: id(1), supplierName: longName, quantity: 1, expectedStartDate: rentalFrom, expectedEndDate: rentalTo, currentDailyRate: 1200000, currentDeposit: 5000000, estimatedRentalAmount: 7200000, currentPriceVersion: "1", status: "AVAILABLE", interactionStatus: "ENABLED", message: null }] });
  if (path.endsWith("/checkout/preview")) return json({ totalRentalAmount: 7200000, totalDepositAmount: 5000000, deliveryFee: 0, returnFee: 0, totalAmount: 12200000, currency: "VND", deliveryMethod: "Delivery", returnMethod: "Pickup", lines: [{ equipmentListingId: product.id, supplierId: id(1), quantity: 1, expectedStartDate: rentalFrom, expectedEndDate: rentalTo, listingName: product.name, rentalDays: 6, dailyRate: 1200000, rentalAmount: 7200000, depositAmount: 5000000, depositPerUnit: 5000000 }] });
  if (path.includes("/checkout/operations/")) return json({ operationId: id(44), status: "PROCESSING", orderId: null, orderCode: null, order: null, errorCode: null, errorMessage: null, invoiceStatus: null, readyForPayment: false });
  if (path.includes("/invoices/")) return json({ invoiceRef: order.invoiceRef, rentalOrderId: order.orderId, totalAmount: order.totalAmount, currency: "VND", qrUrl: null, bank: bank.bankCode, account: bank.accountNumber, transferContent: "THANH TOAN DON THUE THIET BI", status: "PAID", paymentDeadline: order.paymentDeadline, paidAt: now });
  if (path.endsWith("/admin/return-requests")) return json(paged([returnSummary]));
  if (path.includes("/admin/return-requests/")) return json({ request, orderId: order.orderId, orderCode: order.orderCode, renterId: id(1), supplierId: id(1), itemStatus: "IN_RENTAL", inventoryUnits: [{ rentalUnitAssignmentId: unit.assignmentId, assetId: asset.id, allocationId: id(9), assignmentStatus: unit.status, returnRecordId: null, returnCondition: null, allocationClosedAt: null, inventoryDispositionRef: null }] });
  if (path.endsWith("/admin/orders") || path === "/api/v1/rental/orders") return json(paged([order]));
  if (/\/orders\/[0-9a-f-]{36}$/.test(path)) {
    if (!dashboardProfile?.deductionStatus) return json(order);
    const settlement = { returnsCompletedAt: now, deductionDeadline: now, deductionStatus: dashboardProfile.deductionStatus, proposedDeductionAmount: 1000, renterResponseDeadline: "2026-12-31T23:59:59Z", finalDeductionAmount: dashboardProfile.deductionStatus === "ACCEPTED" || dashboardProfile.deductionStatus === "RESOLVED" ? 1000 : null, depositRefundAmount: null, settledAt: null };
    return json({ ...order, status: "PENDING_SETTLEMENT", subOrders: order.subOrders.map((sub) => ({ ...sub, status: "PENDING_SETTLEMENT", items: sub.items.map((line) => ({ ...line, status: "PENDING_SETTLEMENT", settlement })) })) });
  }
  if (path.endsWith("/supplier/sub-orders")) return json(paged([subOrder]));
  if (path.includes("/supplier/sub-orders/") && path.includes("/units/")) return json({ rentalItemId: item.rentalItemId, equipmentListingId: product.id, name: product.name, unit, renterReturnEvidence: [] });
  if (path.includes("/supplier/sub-orders/")) return json({ ...subOrder, renterName: "Khách thuê riêng", delivery: { ...subOrder.delivery, recipientName: "Người nhận máy riêng" } });
  if (path.includes("/manual-refunds") || path.includes("/payouts")) return json(paged([{ ...financial, ...dashboardProfile?.financialOverrides, status: dashboardProfile?.financialStatus ?? (path.includes("payouts") ? "PENDING_PAYOUT" : "PendingManualRefund") }]));
  if (path.includes("/settlements/")) return json({ id: id(32), ...financial, payout: financial, refund: financial, items: [item], summary: { rentalAmount: 7200000, platformFeeAmount: 1000000, finalDeductionAmount: 0, payoutAmount: 6200000 } });
  if (path.includes("/reviews")) {
    if (path.includes("summary") || path.includes("reputation")) return json({ targetId: product.id, targetType: "listing", averageRating: 4.8, reviewCount: 0, totalReviews: 0, ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } });
    return json(paged([]));
  }
  return json({ detail: `Unhandled responsive fixture: ${path}` }, 404);
}).listen(3017, "127.0.0.1");
