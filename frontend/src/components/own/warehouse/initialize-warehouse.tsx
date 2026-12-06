"use client";

import { useEffect, useRef } from "react";
import { findProvince } from "@/lib/locations/vietnam-divisions";
import { getMyOrganization } from "@/services/organization-service";
import { getOwnWarehouseAction, saveOwnWarehouseAction } from "@/services/actions/warehouse-actions";
import type { ApiResult } from "@/services/api-error";
import type { Warehouse } from "@/lib/validations/warehouse";

export function InitializeWarehouse({ initialResult }: { initialResult?: ApiResult<Warehouse | null> }) {
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    async function initialize() {
      const warehouse = initialResult ?? await getOwnWarehouseAction();
      if (!warehouse.success || warehouse.data?.addressDetail || warehouse.data?.provinceCode || warehouse.data?.wardCode) return;

      const company = await getMyOrganization();
      if (!company?.address || !company.province || !company.ward) return;
      const province = findProvince(company.province);
      const ward = province?.wards.find((entry) => entry.name === company.ward);
      if (!province || !ward) return;

      await saveOwnWarehouseAction({
        addressDetail: company.address,
        provinceCode: province.code,
        wardCode: ward.code,
        latitude: null,
        longitude: null,
        initializeOnly: true,
      });
    }
    void initialize().catch(() => {
      // The supplier can still set the address manually from Warehouse.
      started.current = false;
    });
  }, [initialResult]);

  return null;
}
