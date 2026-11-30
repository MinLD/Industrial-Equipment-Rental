"use server";

import { API_ENDPOINTS } from "@/config/api-endpoints";
import { pickLocaleText } from "@/i18n/pure";
import { getServerLocale } from "@/i18n/server-locale";
import { serverApiJson, serverApiResult } from "@/services/server-api";
import type { ApiResult } from "@/services/api-error";
import type { AdminOrganizationDetail } from "@/types/admin-organizations";
import type { AdminOrderDetail, AdminOrdersPage } from "@/types/admin-orders";
import type { AdminUserRow } from "@/types/admin-users";
import { unwrapApiValue, type ApiValueResult } from "@/utils/api-result";

export type ResolvedSupplierInfo = {
  id: string;
  name: string;
  logoUrl?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  address?: string | null;
};

export type ResolvedRenterInfo = {
  id: string;
  name: string;
  email?: string | null;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
};

export type ResolvedDeviceInfo = {
  name: string;
  thumbnailUrl?: string | null;
  rentalDays?: number;
  quantity?: number;
  startDate?: string;
  endDate?: string;
  dailyRate?: number;
};

export type ResolvedOrderInfo = {
  orderId: string;
  orderCode?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  address?: string | null;
  device?: ResolvedDeviceInfo | null;
};

export type ResolvedPayoutEntities = {
  supplier?: ResolvedSupplierInfo | null;
  order?: ResolvedOrderInfo | null;
  completedByUser?: { name: string; email?: string | null } | null;
};

export type ResolvedRefundEntities = {
  renter?: ResolvedRenterInfo | null;
  order?: ResolvedOrderInfo | null;
  completedByUser?: { name: string; email?: string | null } | null;
};

export type ResolvedReturnRequestEntities = {
  renter?: ResolvedRenterInfo | null;
  supplier?: ResolvedSupplierInfo | null;
  order?: ResolvedOrderInfo | null;
};

export type ResolvedOrderEntities = {
  renter?: ResolvedRenterInfo | null;
  suppliersMap?: Record<string, ResolvedSupplierInfo> | null;
};

export async function getPayoutEntitiesDetailsAction(params: {
  supplierId?: string | null;
  rentalOrderId?: string | null;
  rentalItemId?: string | null;
  completedBy?: string | null;
}): Promise<ApiResult<ResolvedPayoutEntities>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    const result: ResolvedPayoutEntities = {};

    // 1. Fetch Nhà cung cấp (Hỗ trợ cả Organization ID lẫn User ID)
    const supplierPromise = (async () => {
      if (!params.supplierId) return null;

      // Thử 1: Tra cứu theo ID tổ chức (Organization)
      try {
        const response = await serverApiJson<
          AdminOrganizationDetail | ApiValueResult<AdminOrganizationDetail>
        >(
          API_ENDPOINTS.backend.adminOrganizations.detail(params.supplierId),
          t("Không thể tải thông tin nhà cung cấp.", "Unable to load supplier details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (data && (data.name || data.contactPhone || data.contactEmail)) {
          return {
            id: data.id || params.supplierId,
            name: data.name || t("Nhà cung cấp", "Supplier"),
            logoUrl: data.logoUrl,
            contactPhone: data.contactPhone,
            contactEmail: data.contactEmail,
            address: data.address
              ? [data.address, data.ward, data.province].filter(Boolean).join(", ")
              : null,
          };
        }
      } catch {
        // Tiếp tục thử tra cứu theo User ID
      }

      // Thử 2: Tra cứu theo User ID (Chủ shop / Supplier account)
      try {
        const userRes = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.supplierId),
          t("Không thể tải thông tin người dùng nhà cung cấp.", "Unable to load supplier user details."),
          { cache: "no-store" },
        );
        const userData = unwrapApiValue(userRes);
        if (userData && (userData.name || userData.email || userData.phone)) {
          const rawUser = userData as AdminUserRow & { phoneNumber?: string | null };
          return {
            id: userData.id || params.supplierId,
            name: userData.name || t("Nhà cung cấp", "Supplier"),
            logoUrl: userData.avatarUrl,
            contactPhone: rawUser.phoneNumber || userData.phone || null,
            contactEmail: userData.email || null,
            address: null,
          };
        }
      } catch {
        // Tiếp tục thử supplierContact
      }

      // Thử 3: Tra cứu qua supplier-contact
      try {
        const contactRes = await serverApiJson<{ name?: string; contactPhone?: string }>(
          API_ENDPOINTS.backend.organizations.supplierContact(params.supplierId),
          t("Không thể tải liên hệ nhà cung cấp.", "Unable to load supplier contact."),
          { cache: "no-store" },
        );
        if (contactRes && (contactRes.name || contactRes.contactPhone)) {
          return {
            id: params.supplierId,
            name: contactRes.name || t("Nhà cung cấp", "Supplier"),
            contactPhone: contactRes.contactPhone || null,
          };
        }
      } catch {
        // Bỏ qua
      }

      return {
        id: params.supplierId,
        name: t("Nhà cung cấp", "Supplier"),
      };
    })();

    // 2. Fetch Đơn thuê & Thiết bị (Order & Item)
    const orderPromise = (async () => {
      if (!params.rentalOrderId) return null;
      try {
        const response = await serverApiJson<AdminOrderDetail>(
          API_ENDPOINTS.backend.rental.adminOrder(params.rentalOrderId),
          t("Không thể tải thông tin đơn thuê.", "Unable to load rental order details."),
          { cache: "no-store" },
        );
        if (!response) return null;

        // Tìm thiết bị trong subOrders
        let matchedItem = null;
        if (params.rentalItemId && response.subOrders) {
          for (const sub of response.subOrders) {
            const found = sub.items?.find(
              (it) => it.rentalItemId === params.rentalItemId,
            );
            if (found) {
              matchedItem = found;
              break;
            }
          }
        }
        if (!matchedItem && response.subOrders?.[0]?.items?.[0]) {
          matchedItem = response.subOrders[0].items[0];
        }

        let device: ResolvedDeviceInfo | null = null;
        if (matchedItem) {
          device = {
            name: matchedItem.name || t("Thiết bị thuê", "Rental equipment"),
            rentalDays: matchedItem.rentalDays,
            quantity: matchedItem.quantity,
            startDate: matchedItem.startDate,
            endDate: matchedItem.endDate,
            dailyRate: matchedItem.dailyRate,
          };

          // Lấy thêm ảnh thiết bị nếu có equipmentListingId
          if (matchedItem.equipmentListingId) {
            try {
              const listing = await serverApiJson<{ thumbnailUrl?: string }>(
                API_ENDPOINTS.backend.inventory.equipmentListings.publicDetail(
                  matchedItem.equipmentListingId,
                ),
                t("Không thể tải ảnh thiết bị.", "Unable to load equipment image."),
                { cache: "no-store" },
              );
              if (listing?.thumbnailUrl) {
                device.thumbnailUrl = listing.thumbnailUrl;
              }
            } catch {
              // Bỏ qua lỗi ảnh
            }
          }
        }

        return {
          orderId: response.orderId,
          orderCode: response.orderCode,
          recipientName: response.delivery?.recipientName,
          recipientPhone: response.delivery?.recipientPhone,
          address: response.delivery?.address,
          device,
        };
      } catch {
        return null;
      }
    })();

    // 3. Fetch Admin hoàn tất (Completed By)
    const completedByPromise = (async () => {
      if (!params.completedBy) return null;
      try {
        const response = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.completedBy),
          t("Không thể tải thông tin người duyệt.", "Unable to load approver details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (!data) return null;
        return {
          name: data.name || t("Quản trị viên", "Administrator"),
          email: data.email,
        };
      } catch {
        return null;
      }
    })();

    const [supplierRes, orderRes, completedByRes] = await Promise.allSettled([
      supplierPromise,
      orderPromise,
      completedByPromise,
    ]);

    result.supplier = supplierRes.status === "fulfilled" ? supplierRes.value : null;
    result.order = orderRes.status === "fulfilled" ? orderRes.value : null;
    result.completedByUser =
      completedByRes.status === "fulfilled" ? completedByRes.value : null;

    return result;
  });
}

export async function getRefundEntitiesDetailsAction(params: {
  renterId?: string | null;
  rentalItemId?: string | null;
  completedBy?: string | null;
}): Promise<ApiResult<ResolvedRefundEntities>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    const result: ResolvedRefundEntities = {};

    // 1. Fetch Khách thuê (Renter User)
    const renterPromise = (async () => {
      if (!params.renterId) return null;
      try {
        const response = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.renterId),
          t("Không thể tải thông tin khách thuê.", "Unable to load renter details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (!data) return null;
        const rawUser = data as AdminUserRow & { phoneNumber?: string | null };
        return {
          id: data.id || params.renterId,
          name: data.name || t("Khách thuê", "Renter"),
          email: data.email,
          phoneNumber: rawUser.phoneNumber || data.phone || null,
          avatarUrl: data.avatarUrl,
        };
      } catch {
        return null;
      }
    })();

    // 2. Fetch Đơn thuê & Thiết bị qua rentalItemId
    const orderPromise = (async () => {
      if (!params.rentalItemId) return null;
      try {
        // Tìm order chứa rentalItemId
        const listRes = await serverApiJson<AdminOrdersPage>(
          API_ENDPOINTS.backend.rental.adminOrders({
            rentalItemId: params.rentalItemId,
            pageSize: 1,
          }),
          t("Không thể tìm đơn thuê cho thiết bị.", "Unable to find rental order for equipment."),
          { cache: "no-store" },
        );
        const firstOrder = listRes.items?.[0];
        if (!firstOrder) return null;

        const orderDetail = await serverApiJson<AdminOrderDetail>(
          API_ENDPOINTS.backend.rental.adminOrder(firstOrder.orderId),
          t("Không thể tải chi tiết đơn thuê.", "Unable to load rental order details."),
          { cache: "no-store" },
        );
        if (!orderDetail) return null;

        let matchedItem = null;
        if (orderDetail.subOrders) {
          for (const sub of orderDetail.subOrders) {
            const found = sub.items?.find(
              (it) => it.rentalItemId === params.rentalItemId,
            );
            if (found) {
              matchedItem = found;
              break;
            }
          }
        }
        if (!matchedItem && orderDetail.subOrders?.[0]?.items?.[0]) {
          matchedItem = orderDetail.subOrders[0].items[0];
        }

        let device: ResolvedDeviceInfo | null = null;
        if (matchedItem) {
          device = {
            name: matchedItem.name || t("Thiết bị thuê", "Rental equipment"),
            rentalDays: matchedItem.rentalDays,
            quantity: matchedItem.quantity,
            startDate: matchedItem.startDate,
            endDate: matchedItem.endDate,
            dailyRate: matchedItem.dailyRate,
          };

          if (matchedItem.equipmentListingId) {
            try {
              const listing = await serverApiJson<{ thumbnailUrl?: string }>(
                API_ENDPOINTS.backend.inventory.equipmentListings.publicDetail(
                  matchedItem.equipmentListingId,
                ),
                t("Không thể tải ảnh thiết bị.", "Unable to load equipment image."),
                { cache: "no-store" },
              );
              if (listing?.thumbnailUrl) {
                device.thumbnailUrl = listing.thumbnailUrl;
              }
            } catch {
              // Bỏ qua lỗi ảnh
            }
          }
        }

        return {
          orderId: orderDetail.orderId,
          orderCode: orderDetail.orderCode,
          recipientName: orderDetail.delivery?.recipientName,
          recipientPhone: orderDetail.delivery?.recipientPhone,
          address: orderDetail.delivery?.address,
          device,
        };
      } catch {
        return null;
      }
    })();

    // 3. Fetch Admin hoàn tất (Completed By)
    const completedByPromise = (async () => {
      if (!params.completedBy) return null;
      try {
        const response = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.completedBy),
          t("Không thể tải thông tin người duyệt.", "Unable to load approver details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (!data) return null;
        return {
          name: data.name || t("Quản trị viên", "Administrator"),
          email: data.email,
        };
      } catch {
        return null;
      }
    })();

    const [renterRes, orderRes, completedByRes] = await Promise.allSettled([
      renterPromise,
      orderPromise,
      completedByPromise,
    ]);

    result.renter = renterRes.status === "fulfilled" ? renterRes.value : null;
    result.order = orderRes.status === "fulfilled" ? orderRes.value : null;
    result.completedByUser =
      completedByRes.status === "fulfilled" ? completedByRes.value : null;

    return result;
  });
}

export async function getReturnRequestEntitiesDetailsAction(params: {
  renterId?: string | null;
  supplierId?: string | null;
  orderId?: string | null;
  itemId?: string | null;
}): Promise<ApiResult<ResolvedReturnRequestEntities>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    const result: ResolvedReturnRequestEntities = {};

    // 1. Fetch Khách thuê (Renter)
    const renterPromise = (async () => {
      if (!params.renterId) return null;
      try {
        const response = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.renterId),
          t("Không thể tải thông tin khách thuê.", "Unable to load renter details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (!data) return null;
        const rawUser = data as AdminUserRow & { phoneNumber?: string | null };
        return {
          id: data.id || params.renterId,
          name: data.name || t("Khách thuê", "Renter"),
          email: data.email,
          phoneNumber: rawUser.phoneNumber || data.phone || null,
          avatarUrl: data.avatarUrl,
        };
      } catch {
        return null;
      }
    })();

    // 2. Fetch Nhà cung cấp (Supplier) - Đa tầng hỗ trợ cả Organization ID và User ID
    const supplierPromise = (async () => {
      if (!params.supplierId) return null;
      try {
        const response = await serverApiJson<
          AdminOrganizationDetail | ApiValueResult<AdminOrganizationDetail>
        >(
          API_ENDPOINTS.backend.adminOrganizations.detail(params.supplierId),
          t("Không thể tải thông tin nhà cung cấp.", "Unable to load supplier details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (data && (data.name || data.contactPhone || data.contactEmail)) {
          return {
            id: data.id || params.supplierId,
            name: data.name || t("Nhà cung cấp", "Supplier"),
            logoUrl: data.logoUrl,
            contactPhone: data.contactPhone,
            contactEmail: data.contactEmail,
            address: data.address
              ? [data.address, data.ward, data.province].filter(Boolean).join(", ")
              : null,
          };
        }
      } catch {
        // Tiếp tục kiểm tra theo User ID
      }

      try {
        const userRes = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.supplierId),
          t("Không thể tải thông tin nhà cung cấp.", "Unable to load supplier details."),
          { cache: "no-store" },
        );
        const userData = unwrapApiValue(userRes);
        if (userData && (userData.name || userData.email || userData.phone)) {
          const rawUser = userData as AdminUserRow & { phoneNumber?: string | null };
          return {
            id: userData.id || params.supplierId,
            name: userData.name || t("Nhà cung cấp", "Supplier"),
            logoUrl: userData.avatarUrl,
            contactPhone: rawUser.phoneNumber || userData.phone || null,
            contactEmail: userData.email || null,
            address: null,
          };
        }
      } catch {
        // Tiếp tục thử supplierContact
      }

      try {
        const contactRes = await serverApiJson<{ name?: string; contactPhone?: string }>(
          API_ENDPOINTS.backend.organizations.supplierContact(params.supplierId),
          t("Không thể tải thông tin liên hệ.", "Unable to load contact details."),
          { cache: "no-store" },
        );
        if (contactRes && (contactRes.name || contactRes.contactPhone)) {
          return {
            id: params.supplierId,
            name: contactRes.name || t("Nhà cung cấp", "Supplier"),
            contactPhone: contactRes.contactPhone || null,
          };
        }
      } catch {
        // Bỏ qua
      }

      return {
        id: params.supplierId,
        name: t("Nhà cung cấp", "Supplier"),
      };
    })();

    // 3. Fetch Đơn thuê & Thiết bị (Order & Device)
    const orderPromise = (async () => {
      let orderIdToFetch = params.orderId;
      if (!orderIdToFetch && params.itemId) {
        try {
          const listRes = await serverApiJson<AdminOrdersPage>(
            API_ENDPOINTS.backend.rental.adminOrders({
              rentalItemId: params.itemId,
              pageSize: 1,
            }),
            t("Không thể tìm đơn thuê.", "Unable to find rental order."),
            { cache: "no-store" },
          );
          orderIdToFetch = listRes.items?.[0]?.orderId;
        } catch {
          // Bỏ qua
        }
      }

      if (!orderIdToFetch) return null;
      try {
        const orderDetail = await serverApiJson<AdminOrderDetail>(
          API_ENDPOINTS.backend.rental.adminOrder(orderIdToFetch),
          t("Không thể tải chi tiết đơn thuê.", "Unable to load rental order details."),
          { cache: "no-store" },
        );
        if (!orderDetail) return null;

        let matchedItem = null;
        if (params.itemId && orderDetail.subOrders) {
          for (const sub of orderDetail.subOrders) {
            const found = sub.items?.find((it) => it.rentalItemId === params.itemId);
            if (found) {
              matchedItem = found;
              break;
            }
          }
        }
        if (!matchedItem && orderDetail.subOrders?.[0]?.items?.[0]) {
          matchedItem = orderDetail.subOrders[0].items[0];
        }

        let device: ResolvedDeviceInfo | null = null;
        if (matchedItem) {
          device = {
            name: matchedItem.name || t("Thiết bị thuê", "Rental equipment"),
            rentalDays: matchedItem.rentalDays,
            quantity: matchedItem.quantity,
            startDate: matchedItem.startDate,
            endDate: matchedItem.endDate,
            dailyRate: matchedItem.dailyRate,
          };

          if (matchedItem.equipmentListingId) {
            try {
              const listing = await serverApiJson<{ thumbnailUrl?: string }>(
                API_ENDPOINTS.backend.inventory.equipmentListings.publicDetail(
                  matchedItem.equipmentListingId,
                ),
                t("Không thể tải ảnh thiết bị.", "Unable to load equipment image."),
                { cache: "no-store" },
              );
              if (listing?.thumbnailUrl) {
                device.thumbnailUrl = listing.thumbnailUrl;
              }
            } catch {
              // Bỏ qua
            }
          }
        }

        return {
          orderId: orderDetail.orderId,
          orderCode: orderDetail.orderCode,
          recipientName: orderDetail.delivery?.recipientName,
          recipientPhone: orderDetail.delivery?.recipientPhone,
          address: orderDetail.delivery?.address,
          device,
        };
      } catch {
        return null;
      }
    })();

    const [renterRes, supplierRes, orderRes] = await Promise.allSettled([
      renterPromise,
      supplierPromise,
      orderPromise,
    ]);

    result.renter = renterRes.status === "fulfilled" ? renterRes.value : null;
    result.supplier = supplierRes.status === "fulfilled" ? supplierRes.value : null;
    result.order = orderRes.status === "fulfilled" ? orderRes.value : null;

    return result;
  });
}

export async function getOrderEntitiesDetailsAction(params: {
  renterId?: string | null;
  supplierIds?: string[] | null;
}): Promise<ApiResult<ResolvedOrderEntities>> {
  return serverApiResult(async () => {
    const locale = await getServerLocale();
    const t = (vi: string, en: string) => pickLocaleText(vi, en, locale);
    const result: ResolvedOrderEntities = {
      suppliersMap: {},
    };

    // 1. Fetch Khách thuê (Renter)
    if (params.renterId) {
      try {
        const response = await serverApiJson<
          AdminUserRow | ApiValueResult<AdminUserRow>
        >(
          API_ENDPOINTS.backend.adminUsers.detail(params.renterId),
          t("Không thể tải thông tin khách thuê.", "Unable to load renter details."),
          { cache: "no-store" },
        );
        const data = unwrapApiValue(response);
        if (data) {
          const rawUser = data as AdminUserRow & { phoneNumber?: string | null };
          result.renter = {
            id: data.id || params.renterId,
            name: data.name || t("Khách thuê", "Renter"),
            email: data.email,
            phoneNumber: rawUser.phoneNumber || data.phone || null,
            avatarUrl: data.avatarUrl,
          };
        }
      } catch {
        // Bỏ qua
      }
    }

    // 2. Fetch Các Nhà cung cấp (Suppliers)
    const uniqueSupplierIds = Array.from(new Set(params.supplierIds?.filter(Boolean) || []));
    await Promise.allSettled(
      uniqueSupplierIds.map(async (supplierId) => {
        // Thử theo Organization
        try {
          const response = await serverApiJson<
            AdminOrganizationDetail | ApiValueResult<AdminOrganizationDetail>
          >(
            API_ENDPOINTS.backend.adminOrganizations.detail(supplierId),
            t("Không thể tải thông tin nhà cung cấp.", "Unable to load supplier details."),
            { cache: "no-store" },
          );
          const data = unwrapApiValue(response);
          if (data && (data.name || data.contactPhone || data.contactEmail)) {
            result.suppliersMap![supplierId] = {
              id: data.id || supplierId,
              name: data.name || t("Nhà cung cấp", "Supplier"),
              logoUrl: data.logoUrl,
              contactPhone: data.contactPhone,
              contactEmail: data.contactEmail,
              address: data.address
                ? [data.address, data.ward, data.province].filter(Boolean).join(", ")
                : null,
            };
            return;
          }
        } catch {
          // Bỏ qua
        }

        // Thử theo User
        try {
          const userRes = await serverApiJson<
            AdminUserRow | ApiValueResult<AdminUserRow>
          >(
            API_ENDPOINTS.backend.adminUsers.detail(supplierId),
            t("Không thể tải thông tin nhà cung cấp.", "Unable to load supplier details."),
            { cache: "no-store" },
          );
          const userData = unwrapApiValue(userRes);
          if (userData && (userData.name || userData.email || userData.phone)) {
            const rawUser = userData as AdminUserRow & { phoneNumber?: string | null };
            result.suppliersMap![supplierId] = {
              id: userData.id || supplierId,
              name: userData.name || t("Nhà cung cấp", "Supplier"),
              logoUrl: userData.avatarUrl,
              contactPhone: rawUser.phoneNumber || userData.phone || null,
              contactEmail: userData.email || null,
              address: null,
            };
            return;
          }
        } catch {
          // Bỏ qua
        }

        // Thử theo supplier-contact
        try {
          const contactRes = await serverApiJson<{ name?: string; contactPhone?: string }>(
            API_ENDPOINTS.backend.organizations.supplierContact(supplierId),
            t("Không thể tải thông tin liên hệ.", "Unable to load contact details."),
            { cache: "no-store" },
          );
          if (contactRes && (contactRes.name || contactRes.contactPhone)) {
            result.suppliersMap![supplierId] = {
              id: supplierId,
              name: contactRes.name || t("Nhà cung cấp", "Supplier"),
              contactPhone: contactRes.contactPhone || null,
            };
            return;
          }
        } catch {
          // Bỏ qua
        }

        result.suppliersMap![supplierId] = {
          id: supplierId,
          name: t("Nhà cung cấp", "Supplier"),
        };
      })
    );

    return result;
  });
}
