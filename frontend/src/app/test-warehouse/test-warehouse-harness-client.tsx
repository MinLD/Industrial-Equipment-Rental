"use client";

import { WarehouseDeliveryPolicyForm } from "@/components/own/warehouse/warehouse-delivery-policy-form";
import { warehouseE2EFixture, warehousePolicyE2EFixture } from "@/mocks/warehouse-e2e";

export function TestWarehouseHarnessClient() {
  return (
    <div
      className="h-screen overflow-y-auto bg-background p-4 md:p-6"
      data-testid="test-warehouse-scroll-container"
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="space-y-1">
          <h1 className="text-xl font-bold">Quản lý kho thử nghiệm</h1>
          <p className="text-sm text-muted-foreground">
            Trang kiểm thử biểu phí và ngày nghỉ của kho.
          </p>
        </header>

        <div className="h-64 rounded-lg border border-dashed border-border p-4 flex items-center justify-center text-muted-foreground">
          [Phần thông tin phía trên kho]
        </div>

        <WarehouseDeliveryPolicyForm
          initialPolicy={warehousePolicyE2EFixture}
          warehouse={warehouseE2EFixture}
        />
      </div>
    </div>
  );
}
