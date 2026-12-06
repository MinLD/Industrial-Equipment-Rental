"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useState } from "react";
import { useTranslations } from "next-intl";
import { useForm, useWatch, type FieldPath } from "react-hook-form";
import { toast } from "sonner";

import { useApiResource } from "@/hooks/use-api-resource";
import type { ApiResult } from "@/services/api-error";
import {
  updateWarehouseDeliveryPolicyRequestSchema,
  type UpdateWarehouseDeliveryPolicyRequest,
  type Warehouse,
  type WarehouseDeliveryPolicy,
  type WarehouseDeliveryPolicyFormInput,
} from "@/lib/validations/warehouse";
import {
  getOwnWarehouseDeliveryPolicyAction,
  saveOwnWarehouseDeliveryPolicyAction,
} from "@/services/actions/warehouse-actions";

export type WarehouseDeliveryPolicyFormProps = {
  warehouse: Warehouse;
  onReloadWarehouse?: () => Promise<void>;
  initialPolicy?: WarehouseDeliveryPolicy | null;
  initialPolicyResult?: ApiResult<WarehouseDeliveryPolicy | null>;
};

function getFormValues(
  policy: WarehouseDeliveryPolicy | null,
  version: number,
): UpdateWarehouseDeliveryPolicyRequest {
  return {
    isPickupEnabled: policy?.isPickupEnabled ?? true,
    operatingHours: policy?.operatingHours ?? {
      openTime: "08:00",
      closeTime: "18:00",
      closedDays: [],
    },
    deliveryZones: [],
    expectedVersion: version,
  };
}

export function useWarehouseDeliveryPolicyController({
  warehouse,
  onReloadWarehouse,
  initialPolicy,
  initialPolicyResult,
}: WarehouseDeliveryPolicyFormProps) {
  const t = useTranslations("own");
  const request = useCallback(
    () => getOwnWarehouseDeliveryPolicyAction(warehouse.ownerUserId),
    [warehouse.ownerUserId],
  );
  const policy = useApiResource(
    request,
    true,
    initialPolicyResult ?? (initialPolicy === undefined ? undefined : { success: true, data: initialPolicy }),
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const {
    control,
    formState: { errors, isSubmitting },
    getValues,
    handleSubmit,
    register,
    reset,
    setError,
    setValue,
  } = useForm<WarehouseDeliveryPolicyFormInput, unknown, UpdateWarehouseDeliveryPolicyRequest>({
    resolver: zodResolver(updateWarehouseDeliveryPolicyRequestSchema),
    values: getFormValues(policy.data, warehouse.version),
  });
  const isPickupEnabled = useWatch({ control, name: "isPickupEnabled" });
  const closedDays = useWatch({ control, name: "operatingHours.closedDays" }) ?? [];

  function toggleClosedDay(day: number) {
    const current = getValues("operatingHours.closedDays") ?? [];
    setValue(
      "operatingHours.closedDays",
      current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b),
      { shouldDirty: true, shouldValidate: true },
    );
  }

  async function reload() {
    try {
      // Refresh the warehouse version as well as the policy before another PUT.
      await onReloadWarehouse?.();
      await policy.refresh();
      setSaveError(null);
      setHasConflict(false);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : t("warehouse.deliveryPolicy.toast.reloadError"));
    }
  }

  const submit = handleSubmit(async (values) => {
    setSaveError(null);
    setHasConflict(false);
    try {
      const result = await saveOwnWarehouseDeliveryPolicyAction(values);
      if (!result.success) {
        const conflict = result.error.status === 409;
        setHasConflict(conflict);
        setSaveError(conflict
          ? t("warehouse.deliveryPolicy.toast.conflictError")
          : result.error.message);
        for (const [path, messages] of Object.entries(result.error.fieldErrors)) {
          setError(path as FieldPath<WarehouseDeliveryPolicyFormInput>, {
            type: "server",
            message: messages[0],
          });
        }
        toast.error(result.error.message);
        return;
      }
      reset(getFormValues(result.data, warehouse.version));
      policy.setData(result.data);
      toast.success(t("warehouse.deliveryPolicy.toast.savedSuccess"));
      await onReloadWarehouse?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : t("warehouse.deliveryPolicy.toast.saveError");
      setSaveError(message);
      toast.error(message);
    }
  }, () => toast.error(t("warehouse.deliveryPolicy.toast.validationError")));

  return {
    control,
    errors,
    register,
    setValue,
    closedDays,
    isPickupEnabled,
    isLoading: policy.isLoading && !policy.data,
    loadError: policy.error,
    isSubmitting,
    saveError,
    hasConflict,
    reload,
    submit,
    toggleClosedDay,
  };
}
