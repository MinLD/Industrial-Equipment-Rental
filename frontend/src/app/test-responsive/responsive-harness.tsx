"use client";

import { useState } from "react";
import { CartPage } from "@/components/cart/cart-page";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { DataTable } from "@/components/data-table";
import { AdminDateFilter } from "@/components/admin/dashboard/admin-date-filter";
import { FormDrawer } from "@/components/forms/form-drawer";
import { ProductCard } from "@/components/products/product-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CartProvider } from "@/providers/cart-provider";
import { QueryProvider } from "@/providers/query-provider";
import { PRODUCT_FEED_GRID_CLASS_NAME } from "@/config/product-images";
import type { CartItem } from "@/types/cart";
import type { PublicEquipmentListing } from "@/types/inventory";
import { addDays } from "@/utils/cart";
import { getTodayRentalDate } from "@/utils/product-detail";

const product: PublicEquipmentListing = {
  id: "10000000-0000-4000-8000-000000000001",
  equipmentTypeId: "20000000-0000-4000-8000-000000000001",
  brandId: "30000000-0000-4000-8000-000000000001",
  description: null, schemaVersion: 1, specValues: {}, media: [], thumbnailUrl: null,
  name: "Máy phát điện công trình Honda công suất lớn chuyên dụng",
  model: "EG4500CL", manufactureYear: 2026,
  totalQuantity: 20, availableQuantity: 15,
  rentalRate: { dailyRate: 1_200_000, currency: "VND", weeklyRate: null, monthlyRate: null },
  warehouseArea: { provinceCode: "01", provinceName: "Thành phố Hà Nội", wardCode: "00004", wardName: "Phường Ba Đình" },
};
const rows = Array.from({ length: 12 }, (_, i) => ({ id: String(i), code: `DH-2026-00000${i}`, name: product.name }));
const getRows = async () => ({ data: rows, totalItems: 24 });

export function ResponsiveHarness({ view }: { view?: string }) {
  return <QueryProvider><ResponsiveHarnessContent view={view} /></QueryProvider>;
}

function ResponsiveHarnessContent({ view }: { view?: string }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [dates, setDates] = useState({ from: "2026-11-01", to: "2026-11-30" });
  const today = getTodayRentalDate();
  const cartItem: CartItem = {
    cartItemId: "responsive-cart", equipmentListingId: product.id, name: product.name!,
    quantity: 2, expectedStartDate: addDays(today, 5), expectedEndDate: addDays(today, 10),
    thumbnailUrl: null, currency: "VND", currentDailyRate: 1_200_000,
    currentDeposit: 5_000_000, estimatedRentalAmount: 14_400_000,
    status: "AVAILABLE", message: null, availableQuantity: 15,
    supplierId: "responsive-supplier", supplierName: "Công ty thiết bị xây dựng và công trình Hà Nội",
  };

  if (view === "cart") return <CartProvider userId={null} initialItems={[cartItem]} enabled={false}><CartPage /></CartProvider>;
  if (view === "catalog") return (
    <main className="mx-auto max-w-7xl p-4">
      <ul className={PRODUCT_FEED_GRID_CLASS_NAME}>
        {Array.from({ length: 6 }, (_, i) => <li key={i}><ProductCard product={{ ...product, id: `${product.id}-${i}` }} /></li>)}
      </ul>
    </main>
  );

  return (
    <DashboardShell homeHref="/own" user={null} navigation={[
      { href: "/test-responsive?view=table", label: "Đơn thuê", icon: "file-text" },
      { href: "/test-responsive?view=dates", label: "Thống kê", icon: "bar-chart" },
    ]}>
      {view === "dates" ? (
        <div className="h-full overflow-y-auto p-4">
          <AdminDateFilter {...dates} onDateChange={(from, to) => setDates({ from, to })} onRefresh={() => {}} />
        </div>
      ) : (
        <DataTable
          title="Quản lý đơn thuê toàn sàn"
          description="Tra cứu và quản lý toàn bộ các đơn thuê thiết bị phát sinh trên sàn InduRental."
          bodyClassName="min-h-[260px]"
          columns={[
            { id: "code", header: "Mã đơn", minWidth: 180, cell: (row: typeof rows[number]) => row.code },
            { id: "name", header: "Thiết bị", minWidth: 320, cell: (row: typeof rows[number]) => row.name },
          ]}
          getRowId={(row) => row.id}
          fetchData={getRows}
          renderFilters={() => <select aria-label="Trạng thái" className="h-11 w-full rounded border border-border px-3 sm:w-48"><option>Tất cả trạng thái đơn</option></select>}
          renderRowActions={() => <Button size="sm" variant="secondary" onClick={() => setDrawerOpen(true)}>Chi tiết</Button>}
          showCsvExport
        />
      )}
      <FormDrawer title="Chi tiết đơn thuê thiết bị công trình" description="Kiểm tra thông tin và lưu ghi chú cho đơn thuê." open={drawerOpen} onOpenChange={setDrawerOpen} footer={<Button onClick={() => setDrawerOpen(false)}>Lưu ghi chú</Button>}>
        <div className="space-y-5">{Array.from({ length: 10 }, (_, i) => (
          <label key={i} className="block space-y-2 text-sm">Ghi chú {i + 1}<Input aria-label={`Ghi chú ${i + 1}`} /></label>
        ))}</div>
      </FormDrawer>
    </DashboardShell>
  );
}
