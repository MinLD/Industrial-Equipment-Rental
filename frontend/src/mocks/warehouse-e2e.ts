import { API_ENDPOINTS } from "../config/api-endpoints.ts";
import type { AuthUser } from "../types/auth.ts";
import type { Warehouse, WarehouseDeliveryPolicy } from "../lib/validations/warehouse.ts";

// Only the explicit E2E harness and fixture cookie enable these responses.
// Services and actions still run their normal validation and error handling.
const user: AuthUser = {
  id: "owner-1",
  email: "seed.owner01@demo.indurental.test",
  fullName: "Chủ Kho Demo",
  phoneNumber: "0901234567",
  isProfileCompleted: true,
  roles: ["own", "Owner", "Supplier"],
  avatarMediaId: null,
  avatarUrl: null,
  createdAt: "2026-01-01T00:00:00Z",
  dateOfBirth: null,
  hasPassword: true,
  maskedCitizenId: null,
  organizations: [],
  permissions: ["inventory:warehouse:manage"],
};

export const warehouseE2EFixture: Warehouse = {
  ownerUserId: user.id,
  addressDetail: "12 phố Hàng Bông",
  provinceCode: "01",
  provinceName: "Thành phố Hà Nội",
  wardCode: "00004",
  wardName: "Phường Ba Đình",
  latitude: 21.0358,
  longitude: 105.8498,
  hasValidAddress: true,
  updatedAt: "2026-11-16T07:08:52.296127+00:00",
  version: 1,
};

export const warehousePolicyE2EFixture: WarehouseDeliveryPolicy = {
  supplierId: user.id,
  isPickupEnabled: true,
  operatingHours: { openTime: "08:00", closeTime: "18:00", closedDays: [0] },
  deliveryZones: [],
};

export function getWarehouseE2EResponse(
  endpoint: string,
  cookieHeader: string | null | undefined,
  init?: { method?: string; json?: unknown },
): Response | null {
  if (
    process.env.E2E_TEST_HARNESS !== "true" ||
    !cookieHeader?.split(";").some((cookie) => cookie.trim() === "e2e_fixture=warehouse")
  ) return null;

  const path = endpoint.split("?")[0];
  const method = init?.method?.toUpperCase() ?? "GET";
  const endpoints = API_ENDPOINTS.backend;
  const json = (data: unknown) => Response.json(data);

  if (method === "GET") {
    if (path === endpoints.currentUser.me) return json(user);
    if (path === endpoints.currentUser.citizenId) return json({ citizenId: null });
    if (path === endpoints.inventory.warehouse.me) return json(warehouseE2EFixture);
    if (path === endpoints.inventory.warehouse.deliveryPolicy(user.id)) return json(warehousePolicyE2EFixture);
    if (path === endpoints.organizations.mine) return json({
      id: "11111111-1111-4111-8111-111111111111",
      name: "Kho Thiết Bị Hà Nội",
      taxCode: "0123456789",
      logoUrl: null,
      status: 1,
      type: 1,
      slug: "kho-thiet-bi-ha-noi",
    });
    if (path === endpoints.currentUser.organizations) return json([]);
    if (path === endpoints.notifications.unreadCount) return json({ unreadCount: 0 });
    if (path === endpoints.notifications.list({}).split("?")[0]) return json({ items: [], totalCount: 0, page: 1, pageSize: 10 });
  }

  if (method === "PUT" && path === endpoints.inventory.warehouse.myDeliveryPolicy) {
    return json({ ...warehousePolicyE2EFixture, ...init?.json as object });
  }
  return null;
}
