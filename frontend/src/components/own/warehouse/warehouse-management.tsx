"use client";

import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Save,
  Warehouse as WarehouseIcon,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import { SearchableSelectField } from "@/components/forms/searchable-select-field";
import { ErrorState } from "@/components/error-state";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { LocationPicker } from "@/components/maps/location-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiResource } from "@/hooks/use-api-resource";
import { getIntlLocale } from "@/i18n/locales";
import { matchMapAddressToDivisions } from "@/lib/locations/match-map-address";
import { VIETNAM_PROVINCES } from "@/lib/locations/vietnam-divisions";
import { VIETNAM_PROVINCE_MAP_CENTERS } from "@/config/vietnam-map-centers";
import { findMapAddress, findWardMapCenter } from "@/services/map-geocoding";
import { WarehouseDeliveryPolicyForm } from "@/components/own/warehouse/warehouse-delivery-policy-form";
import {
  warehouseFormSchema,
  type Warehouse,
  type WarehouseFormValues,
  type WarehouseRequest,
  type WarehouseDeliveryPolicy,
} from "@/lib/validations/warehouse";
import type { ApiResult } from "@/services/api-error";
import type { MapCoordinates } from "@/types/map";
import { parseMapCoordinates } from "@/utils/map-coordinates";

type WarehouseManagementProps = {
  embedded?: boolean;
  section?: "warehouse" | "delivery-policy";
  fetchWarehouse: () => Promise<ApiResult<Warehouse | null>>;
  saveWarehouse: (request: WarehouseRequest) => Promise<ApiResult<Warehouse>>;
  initialWarehouse?: ApiResult<Warehouse | null>;
  initialPolicyResult?: ApiResult<WarehouseDeliveryPolicy | null>;
};

const PROVINCE_OPTIONS = VIETNAM_PROVINCES.map(({ code, name }) => ({
  value: code,
  label: name,
}));

function getFormValues(warehouse: Warehouse | null): WarehouseFormValues {
  return {
    addressDetail: warehouse?.addressDetail ?? "",
    provinceCode: warehouse?.provinceCode ?? "",
    wardCode: warehouse?.wardCode ?? "",
    latitude: warehouse?.latitude == null ? "" : String(warehouse.latitude),
    longitude: warehouse?.longitude == null ? "" : String(warehouse.longitude),
  };
}

export function WarehouseManagement({
  embedded = false,
  section = "warehouse",
  fetchWarehouse,
  saveWarehouse,
  initialWarehouse,
  initialPolicyResult,
}: WarehouseManagementProps) {
  const t = useTranslations("own");
  const {
    data: warehouse,
    error,
    isLoading,
    refresh,
    setData,
  } = useApiResource(fetchWarehouse, true, initialWarehouse);

  const content = (
    <>
      {!embedded ? (
        <header className="space-y-1">
          <h1 className="text-xl font-bold text-foreground">
            {section === "delivery-policy"
              ? t("warehouse.policyPageTitle")
              : t("warehouse.pageTitle")}
          </h1>
          <p className="text-sm text-muted-foreground">
            {section === "delivery-policy"
              ? t("warehouse.policyPageDescription")
              : t("warehouse.pageDescription")}
          </p>
        </header>
      ) : null}

      {error && warehouse && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-error/20 p-3 text-sm text-error" role="alert">
          <p>{error}</p>
          <Button disabled={isLoading} onClick={() => void refresh()} type="button" variant="secondary">{t("common.retry")}</Button>
        </div>
      )}
      {isLoading && !warehouse ? (
          <div
            aria-label={t("warehouse.loadingAria")}
            className="space-y-5 rounded-lg border border-border p-5"
            role="status"
          >
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-16 w-full" />
            <div className="grid gap-5 sm:grid-cols-2">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton className="h-16 w-full" key={index} />
              ))}
            </div>
            <span className="sr-only">{t("warehouse.loadingSrOnly")}</span>
          </div>
        ) : error && !warehouse ? (
          <ErrorState
            action={
              <Button onClick={() => void refresh()} type="button" variant="secondary">
                <RefreshCw aria-hidden="true" className="size-4" />
                {t("common.retry")}
              </Button>
            }
            description={t("warehouse.errorDescription")}
            title={t("warehouse.errorTitle")}
          />
        ) : (
          <div className="space-y-6">
            {section === "warehouse" ? <WarehouseAddressForm
              key={warehouse ? `warehouse-${warehouse.version}` : "new-warehouse"}
              onSaved={setData}
              onReload={refresh}
              saveWarehouse={saveWarehouse}
              warehouse={warehouse}
            /> : warehouse?.hasValidAddress ? (
              <WarehouseDeliveryPolicyForm
                key={`policy-${warehouse.ownerUserId}`}
                initialPolicyResult={initialPolicyResult}
                onReloadWarehouse={refresh}
                warehouse={warehouse}
              />
            ) : (
              <section className="space-y-3 rounded-lg border border-border bg-background p-5 shadow-sm sm:p-6">
                <h2 className="text-lg font-semibold">{t("warehouse.setupRequiredTitle")}</h2>
                <p className="text-sm text-muted-foreground">
                  {t("warehouse.setupRequiredDescription")}
                </p>
                <Button asChild variant="secondary">
                  <Link href="/own/account?section=warehouse">{t("warehouse.setupRequiredCta")}</Link>
                </Button>
              </section>
            )}
          </div>
        )}
    </>
  );

  if (embedded) {
    return <div className="space-y-6">{content}</div>;
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl space-y-6 p-4 md:p-6">
        {content}
      </div>
    </div>
  );
}

function WarehouseAddressForm({
  warehouse,
  saveWarehouse,
  onSaved,
  onReload,
}: {
  warehouse: Warehouse | null;
  saveWarehouse: WarehouseManagementProps["saveWarehouse"];
  onSaved: (warehouse: Warehouse) => void;
  onReload: () => Promise<void>;
}) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasConflict, setHasConflict] = useState(false);
  const [mapFocus, setMapFocus] = useState<{
    coordinates: MapCoordinates;
    zoom: number;
  } | null>(null);
  const [mapMessage, setMapMessage] = useState<string | null>(null);
  const [isLocationResolving, setIsLocationResolving] = useState(false);
  const geocodeRequestRef = useRef(0);
  const preservePinForCorrectionRef = useRef(false);
  function cancelMapLookup() {
    geocodeRequestRef.current += 1;
    setMapFocus(null);
    setMapMessage(null);
    setIsLocationResolving(false);
  }
  const savingRef = useRef(false);
  const {
    control,
    register,
    setValue,
    setError,
    clearErrors,
    getValues,
    reset,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<WarehouseFormValues, unknown, WarehouseRequest>({
    resolver: zodResolver(warehouseFormSchema),
    defaultValues: getFormValues(warehouse),
  });
  const provinceCode = useWatch({ control, name: "provinceCode" });
  const addressDetail = useWatch({ control, name: "addressDetail" });
  const latitude = useWatch({ control, name: "latitude" });
  const longitude = useWatch({ control, name: "longitude" });
  const latitudeField = register("latitude");
  const longitudeField = register("longitude");
  const wardOptions = useMemo(
    () =>
      (
        VIETNAM_PROVINCES.find((province) => province.code === provinceCode)
          ?.wards ?? []
      ).map(({ code, name }) => ({ value: code, label: name })),
    [provinceCode],
  );
  const savedAddress = [
    warehouse?.addressDetail,
    warehouse?.wardName,
    warehouse?.provinceName,
  ]
    .filter(Boolean)
    .join(", ");

  function placePin(coordinates: MapCoordinates, zoom: number) {
    setMapFocus({ coordinates, zoom });
    setValue("latitude", String(coordinates.latitude), {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("longitude", String(coordinates.longitude), {
      shouldDirty: true,
      shouldValidate: true,
    });
  }

  async function selectMapPosition(coordinates: MapCoordinates) {
    const currentProvinceCode = getValues("provinceCode");
    const requestId = ++geocodeRequestRef.current;
    preservePinForCorrectionRef.current = true;
    setMapFocus(null);
    setValue("latitude", String(coordinates.latitude), {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("longitude", String(coordinates.longitude), {
      shouldDirty: true,
      shouldValidate: true,
    });
    setValue("addressDetail", "", { shouldDirty: true });
    clearErrors("addressDetail");
    setMapMessage(t("warehouse.mapMessages.findingAddress"));
    setIsLocationResolving(true);

    const address = await findMapAddress(coordinates);
    if (geocodeRequestRef.current !== requestId) return;
    setIsLocationResolving(false);
    if (!address) {
      setMapMessage(t("warehouse.mapMessages.addressNotFound"));
      return;
    }

    const matched = matchMapAddressToDivisions(address, currentProvinceCode);
    if (matched.provinceCode) {
      setValue("provinceCode", matched.provinceCode, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue("wardCode", matched.wardCode ?? "", {
        shouldDirty: true,
        shouldValidate: true,
      });
    } else {
      setValue("wardCode", "", { shouldDirty: true, shouldValidate: true });
    }
    if (address.addressDetail) {
      setValue("addressDetail", address.addressDetail, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
    preservePinForCorrectionRef.current = !matched.wardCode;
    setMapMessage(
      !matched.provinceCode
        ? t("warehouse.mapMessages.unmatchedProvince")
        : !matched.wardCode
          ? t("warehouse.mapMessages.unmatchedWard")
          : !address.addressDetail
            ? t("warehouse.mapMessages.missingAddressDetail")
            : null,
    );
  }

  async function submit(values: WarehouseRequest) {
    if (savingRef.current || hasConflict || isLocationResolving) return;
    savingRef.current = true;
    setSaveError(null);
    try {
      const result = await saveWarehouse({
        addressDetail: values.addressDetail,
        provinceCode: values.provinceCode,
        wardCode: values.wardCode,
        latitude: values.latitude,
        longitude: values.longitude,
        ...(warehouse ? { expectedVersion: warehouse.version } : {}),
      });
      if (!result.success) {
        setSaveError(result.error.message);
        setHasConflict(result.error.status === 409);
        const fields = [
          "addressDetail",
          "provinceCode",
          "wardCode",
          "latitude",
          "longitude",
        ] as const;
        for (const [name, messages] of Object.entries(
          result.error.fieldErrors,
        )) {
          const field = fields.find(
            (field) =>
              field.toLowerCase() === name.replace(/^\$\./, "").toLowerCase(),
          );
          if (field && messages[0])
            setError(field, { type: "server", message: messages[0] });
        }
        return;
      }
      geocodeRequestRef.current += 1;
      reset(getFormValues(result.data));
      onSaved(result.data);
      toast.success(
        warehouse ? t("warehouse.toast.updated") : t("warehouse.toast.created"),
      );
    } catch {
      setSaveError(t("warehouse.toast.saveError"));
    } finally {
      savingRef.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <section className="flex items-start gap-3 rounded-lg border border-border bg-muted/30 p-4 md:p-5">
        <span className="rounded-lg bg-hover-accent p-2.5 text-primary">
          <WarehouseIcon aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">
              {warehouse
                ? t("warehouse.summary.titleExisting")
                : t("warehouse.summary.titleNew")}
            </h2>
            <span
              className={
                warehouse?.hasValidAddress
                  ? "inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-1 text-xs font-medium text-green-700"
                  : "rounded-full bg-amber-100 px-2.5 py-1 text-xs font-medium text-amber-800"
              }
            >
              {warehouse?.hasValidAddress ? (
                <>
                  <CheckCircle2 aria-hidden="true" className="size-3" />
                  {t("warehouse.summary.statusValid")}
                </>
              ) : (
                t("warehouse.summary.statusIncomplete")
              )}
            </span>
          </div>
          <p className="break-words text-sm text-muted-foreground">
            {savedAddress || t("warehouse.summary.emptyAddress")}
          </p>
          {warehouse?.updatedAt && (
            <p className="text-xs text-muted-foreground">
              {t("warehouse.summary.updatedAt", {
                date: new Date(warehouse.updatedAt).toLocaleString(intlLocale),
              })}
            </p>
          )}
        </div>
      </section>

      <form
        className="rounded-lg border border-border bg-background"
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <div className="border-b border-border px-4 py-4 md:px-6">
          <h2 className="flex items-center gap-2 font-semibold">
            <MapPin aria-hidden="true" className="size-4 text-primary" />
            {t("warehouse.form.sectionTitle")}
          </h2>
        </div>
        <fieldset
          className="min-w-0 space-y-5 p-4 disabled:opacity-70 md:p-6"
          disabled={isSubmitting}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Controller
              control={control}
              name="provinceCode"
              render={({ field }) => (
                <SearchableSelectField
                  {...field}
                  error={errors.provinceCode?.message}
                  id="warehouse-province"
                  label={t("warehouse.form.provinceLabel")}
                  onChange={(value) => {
                    field.onChange(value);
                    if (value !== field.value) {
                      geocodeRequestRef.current += 1;
                      setIsLocationResolving(false);
                      setMapMessage(null);
                      // Đổi tỉnh làm phường cũ không còn hợp lệ. Đợi người dùng chọn
                      // phường mới trước khi kiểm tra, tránh lỗi cũ hiện trên lựa chọn mới.
                      setValue("wardCode", "", { shouldDirty: true });
                      clearErrors("wardCode");
                      clearErrors("provinceCode");
                      if (!preservePinForCorrectionRef.current) {
                        setValue("addressDetail", "", { shouldDirty: true });
                        const coordinates = VIETNAM_PROVINCE_MAP_CENTERS[value];
                        if (coordinates) placePin(coordinates, 11);
                        else setMapFocus(null);
                      }
                    }
                  }}
                  options={PROVINCE_OPTIONS}
                  placeholder={t("warehouse.form.provincePlaceholder")}
                  required
                />
              )}
            />
            <Controller
              control={control}
              name="wardCode"
              render={({ field }) => (
                <SearchableSelectField
                  {...field}
                  disabled={!provinceCode || isSubmitting}
                  error={errors.wardCode?.message}
                  id="warehouse-ward"
                  label={t("warehouse.form.wardLabel")}
                  onChange={(value) => {
                    setValue("wardCode", value, {
                      shouldDirty: true,
                      shouldTouch: true,
                      shouldValidate: true,
                    });
                    geocodeRequestRef.current += 1;
                    setIsLocationResolving(false);
                    setMapMessage(null);
                    if (preservePinForCorrectionRef.current) {
                      preservePinForCorrectionRef.current = false;
                      return;
                    }
                    const province = VIETNAM_PROVINCES.find(
                      (item) => item.code === provinceCode,
                    );
                    const ward = province?.wards.find(
                      (item) => item.code === value,
                    );
                    const fallback = VIETNAM_PROVINCE_MAP_CENTERS[provinceCode];
                    const requestId = geocodeRequestRef.current;
                    setValue("addressDetail", "", { shouldDirty: true });
                    if (fallback) placePin(fallback, 12);
                    if (ward && province) {
                      setIsLocationResolving(true);
                      setMapMessage(t("warehouse.mapMessages.findingWard"));
                      void findWardMapCenter(ward.name, province.name).then(
                        (coordinates) => {
                          if (geocodeRequestRef.current !== requestId) return;
                          setIsLocationResolving(false);
                          if (coordinates) placePin(coordinates, 14);
                          setMapMessage(
                            coordinates
                              ? null
                              : t("warehouse.mapMessages.wardNotFound"),
                          );
                        },
                      );
                    }
                  }}
                  options={wardOptions}
                  placeholder={t("warehouse.form.wardPlaceholder")}
                  required
                />
              )}
            />
          </div>
          <TextareaField
            {...register("addressDetail")}
            characterCount={addressDetail.length}
            className="min-h-28"
            error={errors.addressDetail?.message}
            id="warehouse-address"
            label={t("warehouse.form.addressDetailLabel")}
            maxLength={500}
            placeholder={t("warehouse.form.addressDetailPlaceholder")}
            required
          />
          <div className="space-y-2">
            <div className="space-y-1">
              <h3 className="text-xs font-semibold uppercase">
                {t("warehouse.form.mapTitle")}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t("warehouse.form.mapDescription")}
              </p>
            </div>
            <LocationPicker
              ariaLabel={t("warehouse.form.mapAriaLabel")}
              disabled={isSubmitting || hasConflict}
              focusCenter={mapFocus?.coordinates}
              focusZoom={mapFocus?.zoom}
              onChange={(coordinates) => {
                void selectMapPosition(coordinates);
              }}
              value={parseMapCoordinates(latitude, longitude)}
            />
            {mapMessage && (
              <p aria-live="polite" className="text-xs text-muted-foreground">
                {mapMessage}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                {...latitudeField}
                onChange={(event) => {
                  void latitudeField.onChange(event);
                  cancelMapLookup();
                }}
                error={errors.latitude?.message}
                id="warehouse-latitude"
                label={t("warehouse.form.latitudeLabel")}
                max={90}
                min={-90}
                placeholder={t("warehouse.form.latitudePlaceholder")}
                required
                step="any"
                type="number"
              />
              <TextField
                {...longitudeField}
                onChange={(event) => {
                  void longitudeField.onChange(event);
                  cancelMapLookup();
                }}
                error={errors.longitude?.message}
                id="warehouse-longitude"
                label={t("warehouse.form.longitudeLabel")}
                max={180}
                min={-180}
                placeholder={t("warehouse.form.longitudePlaceholder")}
                required
                step="any"
                type="number"
              />
            </div>
          </div>
        </fieldset>

        {(saveError || hasConflict) && (
          <div
            className="mx-4 mb-5 space-y-3 rounded border border-error/30 bg-error/5 p-4 text-sm md:mx-6"
            role="alert"
          >
            <p className="text-error">
              {hasConflict
                ? t("warehouse.form.conflictTitle")
                : saveError}
            </p>
            {hasConflict && (
              <>
                <p className="text-muted-foreground">
                  {t("warehouse.form.conflictDescription")}
                </p>
                <Button
                  disabled={isSubmitting}
                  onClick={() => void onReload()}
                  type="button"
                  variant="secondary"
                >
                  <RefreshCw aria-hidden="true" className="size-4" />
                  {t("warehouse.form.reloadLatest")}
                </Button>
              </>
            )}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-3 border-t border-border p-4 md:px-6">
          <Button
            disabled={isSubmitting || !isDirty || hasConflict}
            onClick={() => {
              cancelMapLookup();
              preservePinForCorrectionRef.current = false;
              reset(getFormValues(warehouse));
              setSaveError(null);
            }}
            type="button"
            variant="secondary"
          >
            {t("common.cancelChanges")}
          </Button>
          <Button
            disabled={
              isSubmitting ||
              isLocationResolving ||
              hasConflict ||
              (Boolean(warehouse?.hasValidAddress) && !isDirty)
            }
            type="submit"
          >
            {isSubmitting ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4 animate-spin"
              />
            ) : (
              <Save aria-hidden="true" className="size-4" />
            )}
            {isSubmitting
              ? t("common.saving")
              : warehouse
                ? t("common.saveChanges")
                : t("warehouse.form.submitNew")}
          </Button>
        </div>
      </form>
    </div>
  );
}
