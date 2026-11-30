"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus, RefreshCw, Star, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";

import { DynamicSpecificationFields } from "@/components/catalog/dynamic-specification-fields";
import { DataTableState } from "@/components/data-table";
import { FormDrawer } from "@/components/forms/form-drawer";
import { MoneyField } from "@/components/forms/money-field";
import { SearchableSelectField } from "@/components/forms/searchable-select-field";
import { TextField } from "@/components/forms/text-field";
import { TextareaField } from "@/components/forms/textarea-field";
import { MediaAvatarUpload } from "@/components/media/media-avatar-upload";
import { Button } from "@/components/ui/button";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { useCatalogSelectOptions } from "@/hooks/use-catalog-select-options";
import {
  buildSpecificationValues,
  getSpecificationSchemaError,
} from "@/lib/validations/catalog-spec-values";
import {
  getProductCreateFormSchema,
  type ProductCreateFormValues,
} from "@/lib/validations/inventory-product";
import type { ApiResult } from "@/services/api-error";
import { uploadMediaFiles } from "@/services/media-service";
import type {
  CatalogBrand,
  CatalogEquipmentTypeListItem,
  CatalogPublishedSpecSchema,
  CatalogSpecField,
} from "@/types/catalog";
import type {
  CreateEquipmentListingRequest,
  EquipmentListing,
  EquipmentListingMedia,
} from "@/types/inventory";

import type { ProductCreateActions } from "./product-management-types";

const FORM_ID = "own-create-product-form";
const IMAGE_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"];
const EMPTY_FIELDS: CatalogSpecField[] = [];

type ProductCreateDrawerProps = {
  actions: ProductCreateActions;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (
    request: CreateEquipmentListingRequest,
  ) => Promise<ApiResult<EquipmentListing> | undefined>;
  brands?: {
    items: CatalogBrand[];
    isLoading: boolean;
    error: string | null;
    retry: () => void;
  };
  equipmentTypes?: {
    items: CatalogEquipmentTypeListItem[];
    isLoading: boolean;
    error: string | null;
    retry: () => void;
  };
};

export function ProductCreateDrawer({
  actions,
  isSubmitting,
  onOpenChange,
  onSubmit,
  brands: providedBrands,
  equipmentTypes: providedEquipmentTypes,
}: ProductCreateDrawerProps) {
  const t = useTranslations("own");
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const { fetchSchema } = actions;
  const [activeTab, setActiveTab] = useState("detail");
  const [schema, setSchema] = useState<CatalogPublishedSpecSchema | null>(null);
  const [isLoadingSchema, setIsLoadingSchema] = useState(false);
  const [schemaError, setSchemaError] = useState<string | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imagePreviewUrls, setImagePreviewUrls] = useState<
    Record<string, string | null>
  >({});
  const schemaRequestIdRef = useRef(0);
  const fallbackEquipmentTypes = useCatalogSelectOptions(
    actions.fetchEquipmentTypes,
    !providedEquipmentTypes,
  );
  const fallbackBrands = useCatalogSelectOptions(
    actions.fetchBrands,
    !providedBrands,
  );
  const equipmentTypes = providedEquipmentTypes ?? fallbackEquipmentTypes;
  const brands = providedBrands ?? fallbackBrands;
  const fields = schema?.fields ?? EMPTY_FIELDS;
  const resolverSchema = useMemo(
    () => getProductCreateFormSchema(fields),
    [fields],
  );
  const form = useForm<ProductCreateFormValues>({
    defaultValues: {
      equipmentTypeId: "",
      brandId: "",
      name: "",
      description: "",
      model: "",
      serialNumber: "",
      manufactureYear: "",
      mediaIds: [],
      dailyRate: "",
      weeklyRate: "",
      monthlyRate: "",
      depositAmount: "0",
      thumbnailMediaId: "",
      specInputs: [],
    },
    resolver: zodResolver(resolverSchema),
    shouldFocusError: false,
  });
  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = form;
  const equipmentTypeId = useWatch({ control, name: "equipmentTypeId" });
  const specInputs = useWatch({ control, name: "specInputs" });
  const thumbnailMediaId = useWatch({ control, name: "thumbnailMediaId" });
  const isBusy = isSubmitting || isUploadingImage;
  const schemaReady = Boolean(
    schema &&
    schema.equipmentTypeId === equipmentTypeId &&
    !isLoadingSchema &&
    !schemaError,
  );

  const loadSchema = useCallback(async () => {
    if (!equipmentTypeId) return;
    const requestId = ++schemaRequestIdRef.current;
    setSchema(null);
    setSchemaError(null);
    setIsLoadingSchema(true);
    setValue("specInputs", []);
    clearErrors("specInputs");
    try {
      const result = await fetchSchema(equipmentTypeId);
      if (requestId !== schemaRequestIdRef.current) return;
      if (!result.success) {
        setSchemaError(result.error.message);
        return;
      }
      const version = result.data.schemaVersion ?? result.data.version;
      if (!Number.isInteger(version) || (version ?? 0) < 1) {
        setSchemaError(
          tRef.current("products.createDrawer.errors.invalidSchemaVersion"),
        );
        return;
      }
      if (
        result.data.equipmentTypeId &&
        result.data.equipmentTypeId !== equipmentTypeId
      ) {
        setSchemaError(
          tRef.current("products.createDrawer.errors.mismatchedTypeSchema"),
        );
        return;
      }
      const nextFields = result.data.fields ?? [];
      const invalidSchema = getSpecificationSchemaError(nextFields);
      if (invalidSchema) {
        setSchemaError(invalidSchema);
        return;
      }
      setSchema({ ...result.data, equipmentTypeId, schemaVersion: version });
      setValue(
        "specInputs",
        nextFields.map((field) =>
          field.dataType?.toLowerCase() === "boolean" ? false : "",
        ),
      );
    } catch (error) {
      if (requestId === schemaRequestIdRef.current) {
        setSchemaError(
          error instanceof Error
            ? error.message
            : tRef.current("products.createDrawer.errors.loadSpecsError"),
        );
      }
    } finally {
      if (requestId === schemaRequestIdRef.current) setIsLoadingSchema(false);
    }
  }, [fetchSchema, clearErrors, equipmentTypeId, setValue]);

  useEffect(() => {
    const requestRef = schemaRequestIdRef;
    const timeout = window.setTimeout(() => void loadSchema(), 0);
    return () => {
      window.clearTimeout(timeout);
      ++requestRef.current;
    };
  }, [loadSchema]);

  async function submitForm(values: ProductCreateFormValues) {
    if (isBusy || !schemaReady || !schema?.schemaVersion) return;
    clearErrors();
    try {
      const result = await onSubmit({
        equipmentTypeId: values.equipmentTypeId,
        brandId: values.brandId,
        name: values.name,
        description: values.description || null,
        model: values.model,
        serialNumber: values.serialNumber?.trim() || null,
        manufactureYear: values.manufactureYear
          ? Number(values.manufactureYear)
          : null,
        mediaIds: values.mediaIds,
        schemaVersion: schema.schemaVersion,
        specValues: buildSpecificationValues(fields, values.specInputs),
        rentalRate: {
          dailyRate: Number(values.dailyRate),
          weeklyRate: Number(values.weeklyRate),
          monthlyRate: Number(values.monthlyRate),
          currency: "VND",
        },
        thumbnailMediaId: values.thumbnailMediaId || null,
        depositAmount: Number(values.depositAmount || 0),
      });
      if (result && !result.success) {
        setError("root.server", { message: result.error.message });
        let hasSpecError = false;
        for (const [path, messages] of Object.entries(
          result.error.fieldErrors,
        )) {
          const normalizedPath = path.replace(/^\$\./, "").toLowerCase();
          const specIndex = fields.findIndex(
            (field) =>
              normalizedPath === `specvalues.${field.key}`.toLowerCase() ||
              normalizedPath === field.key?.toLowerCase(),
          );
          if (specIndex >= 0) {
            setError(`specInputs.${specIndex}`, {
              message: messages.join("\n"),
            });
            hasSpecError = true;
          } else {
            const name = normalizedPath.replace(/^rentalrate\./, "");
            const formField = (
              [
                "equipmentTypeId",
                "brandId",
                "name",
                "description",
                "model",
                "serialNumber",
                "manufactureYear",
                "mediaIds",
                "dailyRate",
                "weeklyRate",
                "monthlyRate",
                "depositAmount",
                "thumbnailMediaId",
              ] as const
            ).find((key) => key.toLowerCase() === name);
            if (formField)
              setError(formField, { message: messages.join("\n") });
          }
        }
        if (hasSpecError) setActiveTab("specs");
        else if (
          Object.keys(result.error.fieldErrors).some((k) =>
            [
              "dailyrate",
              "weeklyrate",
              "monthlyrate",
              "depositamount",
            ].includes(k.toLowerCase()),
          )
        ) {
          setActiveTab("pricing");
        }
      }
    } catch (error) {
      setError("root.server", {
        message:
          error instanceof Error
            ? error.message
            : t("products.createDrawer.errors.createError"),
      });
    }
  }

  return (
    <FormDrawer
      activeTab={activeTab}
      className="sm:max-w-2xl"
      description={t("products.createDrawer.description")}
      footer={
        <div className="flex w-full justify-end gap-2">
          <Button
            disabled={isBusy}
            onClick={() => onOpenChange(false)}
            type="button"
            variant="secondary"
          >
            {t("common.cancel")}
          </Button>
          <Button
            disabled={isBusy || !schemaReady}
            form={FORM_ID}
            type="submit"
          >
            {isSubmitting ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Plus className="size-4" />
            )}
            {isSubmitting
              ? t("products.createDrawer.creating")
              : t("products.createDrawer.createButton")}
          </Button>
        </div>
      }
      onOpenChange={(open) => {
        if (!isBusy) onOpenChange(open);
      }}
      onTabChange={setActiveTab}
      open
      tabs={[
        { label: t("products.createDrawer.tabs.detail"), value: "detail" },
        { label: t("products.createDrawer.tabs.specs"), value: "specs" },
        { label: t("products.createDrawer.tabs.pricing"), value: "pricing" },
      ]}
      title={t("products.createDrawer.title")}
    >
      <form
        className="grid min-w-0 gap-5"
        id={FORM_ID}
        noValidate
        onSubmit={handleSubmit(submitForm, (formErrors) => {
          const keys = Object.keys(formErrors);
          const hasDetailError = keys.some((key) =>
            [
              "equipmentTypeId",
              "brandId",
              "name",
              "description",
              "model",
              "serialNumber",
              "manufactureYear",
              "mediaIds",
              "thumbnailMediaId",
            ].includes(key),
          );
          if (hasDetailError) {
            setActiveTab("detail");
            return;
          }
          if (keys.includes("specInputs")) {
            setActiveTab("specs");
            return;
          }
          if (
            keys.some((key) =>
              [
                "dailyRate",
                "weeklyRate",
                "monthlyRate",
                "depositAmount",
              ].includes(key),
            )
          ) {
            setActiveTab("pricing");
          }
        })}
      >
        {errors.root?.server?.message ? (
          <p
            className="whitespace-pre-line break-words rounded border border-error/20 bg-error/5 p-3 text-sm text-error"
            role="alert"
          >
            {errors.root.server.message}
          </p>
        ) : null}
        <div className="space-y-5" hidden={activeTab !== "detail"}>
          <TextField
            {...register("name")}
            disabled={isBusy}
            error={errors.name?.message}
            id={`${FORM_ID}-name`}
            label={t("products.createDrawer.nameLabel")}
            placeholder={t("products.createDrawer.namePlaceholder")}
            required
          />
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Controller
                control={control}
                name="equipmentTypeId"
                render={({ field, fieldState }) => (
                  <SearchableSelectField
                    {...field}
                    disabled={
                      isBusy ||
                      (equipmentTypes.isLoading && !equipmentTypes.items.length)
                    }
                    error={fieldState.error?.message}
                    id={`${FORM_ID}-equipmentTypeId`}
                    label={t("products.createDrawer.equipmentTypeLabel")}
                    onChange={(value) => {
                      if (value === field.value) return;
                      ++schemaRequestIdRef.current;
                      setSchema(null);
                      setSchemaError(null);
                      setIsLoadingSchema(true);
                      setValue("specInputs", []);
                      clearErrors();
                      field.onChange(value);
                    }}
                    options={equipmentTypes.items.map((item) => ({
                      label: item.name,
                      value: item.id,
                    }))}
                    placeholder={
                      equipmentTypes.isLoading
                        ? t("products.createDrawer.loadingTypes")
                        : t("products.createDrawer.selectType")
                    }
                    required
                  />
                )}
              />
              <CatalogOptionsState
                {...equipmentTypes}
                disabled={isBusy}
                label={t("products.table.typeLabel")}
              />
            </div>
            <div className="space-y-2">
              <Controller
                control={control}
                name="brandId"
                render={({ field, fieldState }) => (
                  <SearchableSelectField
                    {...field}
                    disabled={
                      isBusy || (brands.isLoading && !brands.items.length)
                    }
                    error={fieldState.error?.message}
                    id={`${FORM_ID}-brandId`}
                    label={t("products.createDrawer.brandLabel")}
                    options={brands.items.map((item) => ({
                      label: item.name,
                      value: item.id,
                    }))}
                    placeholder={
                      brands.isLoading
                        ? t("products.createDrawer.loadingBrands")
                        : t("products.createDrawer.selectBrand")
                    }
                    required
                  />
                )}
              />
              <CatalogOptionsState
                {...brands}
                disabled={isBusy}
                label={t("products.table.brandLabel")}
              />
            </div>
            <TextField
              disabled={isBusy}
              error={errors.model?.message}
              id={`${FORM_ID}-model`}
              label={t("products.createDrawer.modelLabel")}
              placeholder={t("products.createDrawer.modelPlaceholder")}
              required
              {...register("model")}
            />
            <TextField
              disabled={isBusy}
              error={errors.serialNumber?.message}
              id={`${FORM_ID}-serialNumber`}
              label={t("products.createDrawer.serialLabel")}
              placeholder={t("products.createDrawer.serialPlaceholder")}
              {...register("serialNumber")}
            />
            <TextField
              {...register("manufactureYear")}
              disabled={isBusy}
              error={errors.manufactureYear?.message}
              id={`${FORM_ID}-manufactureYear`}
              label={t("products.createDrawer.yearLabel")}
              placeholder={t("products.createDrawer.yearPlaceholder")}
              inputMode="numeric"
              maxLength={4}
              required
            />
          </div>
          <TextareaField
            {...register("description")}
            className="min-h-24"
            disabled={isBusy}
            error={errors.description?.message}
            id={`${FORM_ID}-description`}
            label={t("products.createDrawer.descriptionLabel")}
            placeholder={t("products.createDrawer.descriptionPlaceholder")}
          />
          <Controller
            control={control}
            name="mediaIds"
            render={({ field, fieldState }) => (
              <ProductImageField
                disabled={isBusy}
                error={
                  fieldState.error?.message || errors.thumbnailMediaId?.message
                }
                onChange={(media, thumbnail) => {
                  field.onChange(media.map((item) => item.id));
                  setValue("thumbnailMediaId", thumbnail, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  setImagePreviewUrls(
                    Object.fromEntries(
                      media.map((item) => [item.id, item.url]),
                    ),
                  );
                }}
                onUploadingChange={setIsUploadingImage}
                thumbnailMediaId={thumbnailMediaId}
                value={field.value.map((id) => ({
                  id,
                  url: imagePreviewUrls[id] ?? null,
                }))}
              />
            )}
          />

          {equipmentTypeId ? (
            <SchemaLoadState
              error={schemaError}
              isLoading={isLoadingSchema}
              onRetry={loadSchema}
              disabled={isBusy}
            />
          ) : null}
        </div>
        <div className="space-y-5" hidden={activeTab !== "specs"}>
          {!equipmentTypeId ? (
            <div className="grid min-h-64 place-items-center">
              <DataTableState
                message={t("products.createDrawer.specsSelectTypePrompt")}
              />
            </div>
          ) : (
            <>
              <SchemaLoadState
                error={schemaError}
                isLoading={isLoadingSchema}
                onRetry={loadSchema}
                disabled={isBusy}
              />
              {schemaReady ? (
                <>
                  <h2 className="text-sm font-semibold">
                    {t("products.createDrawer.specsTitle")}
                  </h2>
                  {fields.length ? (
                    <DynamicSpecificationFields
                      disabled={isBusy}
                      errors={fields.map(
                        (_, index) => errors.specInputs?.[index]?.message,
                      )}
                      fields={fields}
                      onChange={(index, value) => {
                        setValue(`specInputs.${index}`, value, {
                          shouldDirty: true,
                        });
                        clearErrors(`specInputs.${index}`);
                      }}
                      values={specInputs}
                    />
                  ) : (
                    <div className="grid min-h-64 place-items-center">
                      <DataTableState
                        message={t("products.createDrawer.specsEmpty")}
                      />
                    </div>
                  )}
                </>
              ) : null}
            </>
          )}
        </div>
        <div className="space-y-5" hidden={activeTab !== "pricing"}>
          <section className="space-y-4">
            <h2 className="text-sm font-semibold">
              {t("products.createDrawer.pricingTitle")}
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              {(
                [
                  ["dailyRate", t("products.createDrawer.dailyRate")],
                  ["weeklyRate", t("products.createDrawer.weeklyRate")],
                  ["monthlyRate", t("products.createDrawer.monthlyRate")],
                ] as const
              ).map(([name, label]) => (
                <Controller
                  control={control}
                  key={name}
                  name={name}
                  render={({ field, fieldState }) => (
                    <MoneyField
                      {...field}
                      disabled={isBusy}
                      error={fieldState.error?.message}
                      id={`${FORM_ID}-${name}`}
                      label={label}
                      placeholder={t("products.createDrawer.ratePlaceholder")}
                      required
                      rightElement={
                        <span className="px-2 text-xs text-muted-foreground">
                          {t("common.currencyVnd")}
                        </span>
                      }
                    />
                  )}
                />
              ))}
            </div>
          </section>
          <Controller
            control={control}
            name="depositAmount"
            render={({ field, fieldState }) => (
              <MoneyField
                {...field}
                disabled={isBusy}
                error={fieldState.error?.message}
                id={`${FORM_ID}-depositAmount`}
                label={t("products.createDrawer.depositLabel")}
                placeholder={t("products.createDrawer.depositPlaceholder")}
                rightElement={
                  <span className="px-2 text-xs text-muted-foreground">
                    {t("common.currencyVnd")}
                  </span>
                }
              />
            )}
          />
        </div>
      </form>
    </FormDrawer>
  );
}

export function CatalogOptionsState({
  error,
  isLoading,
  items,
  disabled,
  label,
  retry,
  showLoadingMessage = true,
}: {
  error: string | null;
  isLoading: boolean;
  items: unknown[];
  disabled: boolean;
  label: string;
  retry: () => void;
  showLoadingMessage?: boolean;
}) {
  const t = useTranslations("own");
  if (error)
    return (
      <div className="space-y-1">
        <p className="text-xs text-error" role="alert">
          {error}
        </p>
        <Button
          disabled={disabled || isLoading}
          onClick={retry}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("common.retry")}
        </Button>
      </div>
    );
  if (isLoading)
    return showLoadingMessage ? (
      <p className="text-xs text-muted-foreground" role="status">
        {t("products.createDrawer.catalogState.loading", { label })}
      </p>
    ) : null;
  if (!items.length)
    return (
      <p className="text-xs text-muted-foreground">
        {t("products.createDrawer.catalogState.empty", { label })}
      </p>
    );
  return null;
}

export function SchemaLoadState({
  error,
  isLoading,
  onRetry,
  disabled,
}: {
  error: string | null;
  isLoading: boolean;
  onRetry: () => Promise<void>;
  disabled: boolean;
}) {
  const t = useTranslations("own");
  if (isLoading)
    return (
      <div
        aria-busy="true"
        aria-label={t("products.createDrawer.schemaState.loadingAria")}
        className="space-y-3"
      >
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  if (error)
    return (
      <div
        className="space-y-3 rounded border border-error/20 bg-error/5 p-3"
        role="alert"
      >
        <p className="text-sm text-error">{error}</p>
        <Button
          disabled={disabled}
          onClick={() => void onRetry()}
          size="sm"
          type="button"
          variant="secondary"
        >
          <RefreshCw className="size-4" />
          {t("products.createDrawer.schemaState.reloadSpecs")}
        </Button>
      </div>
    );
  return null;
}

export const MAX_PRODUCT_IMAGES = 10;

export function ProductImageField({
  disabled,
  error,
  onChange,
  onUploadingChange,
  thumbnailMediaId,
  value,
}: {
  disabled: boolean;
  error?: string;
  onChange: (media: EquipmentListingMedia[], thumbnailMediaId: string) => void;
  onUploadingChange: (uploading: boolean) => void;
  thumbnailMediaId: string;
  value: EquipmentListingMedia[];
}) {
  const t = useTranslations("own");
  const isFull = value.length >= MAX_PRODUCT_IMAGES;
  const remainingSlots = Math.max(0, MAX_PRODUCT_IMAGES - value.length);

  const uploadProductImages = useCallback(
    async (files: File[]) => {
      if (files.some((file) => !IMAGE_CONTENT_TYPES.includes(file.type)))
        throw new Error(t("products.createDrawer.images.invalidFormatError"));
      if (files.length > MAX_PRODUCT_IMAGES)
        throw new Error(
          t("products.createDrawer.images.maxFilesError", {
            max: MAX_PRODUCT_IMAGES,
          }),
        );
      const oversized = files.find((file) => file.size > 20 * 1024 * 1024);
      if (oversized) {
        throw new Error(
          t("products.createDrawer.images.oversizedError", {
            name: oversized.name,
          }),
        );
      }
      const uploads = await uploadMediaFiles(files, {
        maxFiles: MAX_PRODUCT_IMAGES,
      });
      if (uploads.some((upload) => upload.status.toLowerCase() !== "ready"))
        throw new Error(t("products.createDrawer.images.notReadyError"));
      return uploads;
    },
    [t],
  );

  return (
    <div className="space-y-3 rounded border border-border bg-muted/40 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase">
          {t("products.createDrawer.images.title")}{" "}
          <span className="ml-1 text-error">*</span>
        </p>
        <span
          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
            isFull
              ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
              : "bg-muted text-muted-foreground"
          }`}
        >
          {value.length}/{MAX_PRODUCT_IMAGES}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <MediaAvatarUpload
          accept={IMAGE_CONTENT_TYPES.join(",")}
          disabled={disabled || isFull}
          maxFiles={remainingSlots}
          mode="multiple"
          onChange={(_, upload) => {
            const uploads = Array.isArray(upload) ? upload : [upload];
            const media = Array.from(
              new Map([
                ...value.map((item) => [item.id, item] as const),
                ...uploads.map(
                  (item) =>
                    [
                      item.mediaId,
                      {
                        id: item.mediaId,
                        url: item.previewUrl || `/api/v1/media/${item.mediaId}/content`,
                      },
                    ] as const,
                ),
              ]).values(),
            ).slice(0, MAX_PRODUCT_IMAGES);
            onChange(media, thumbnailMediaId || media[0]?.id || "");
          }}
          onUploadingChange={onUploadingChange}
          uploadFiles={uploadProductImages}
          uploadLabel={
            isFull
              ? t("products.createDrawer.images.maxReachedLabel", {
                  max: MAX_PRODUCT_IMAGES,
                })
              : t("products.createDrawer.images.addLabel")
          }
          variant="add"
        />
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {t("products.createDrawer.images.formatHint", {
              max: MAX_PRODUCT_IMAGES,
              count: value.length,
            })}
          </p>
          <p className="text-xs text-muted-foreground">
            {isFull
              ? t("products.createDrawer.images.fullHint", {
                  max: MAX_PRODUCT_IMAGES,
                })
              : t("products.createDrawer.images.remainingHint", {
                  remaining: remainingSlots,
                })}
          </p>
        </div>
      </div>
      {value.map((item, index) => (
        <div
          className="flex min-w-0 flex-wrap items-center gap-3 rounded border border-border bg-background p-3"
          key={item.id}
        >
          <AvatarWithSkeleton
            alt={t("products.createDrawer.images.imageAlt", {
              index: index + 1,
            })}
            className="size-16 shrink-0 rounded border border-border"
            fallback={`${index + 1}`}
            fallbackClassName="rounded bg-muted text-sm"
            imageClassName="object-contain"
            src={item.url}
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">
              {t("products.createDrawer.images.imageNumber", {
                index: index + 1,
              })}
            </p>
            {item.id === thumbnailMediaId ? (
              <p className="text-xs text-muted-foreground">
                {t("products.createDrawer.images.thumbnailBadge")}
              </p>
            ) : null}
          </div>
          <Button
            aria-label={t("products.createDrawer.images.setThumbnailAria", {
              index: index + 1,
            })}
            aria-pressed={item.id === thumbnailMediaId}
            disabled={disabled}
            onClick={() => onChange(value, item.id)}
            size="icon"
            title={t("products.createDrawer.images.setThumbnailTitle")}
            type="button"
            variant="default"
          >
            <Star
              className={
                item.id === thumbnailMediaId
                  ? "size-4 fill-amber-400 text-amber-500"
                  : "size-4"
              }
            />
          </Button>
          <Button
            aria-label={t("products.createDrawer.images.deleteAria", {
              index: index + 1,
            })}
            disabled={disabled}
            onClick={() => {
              const media = value.filter((image) => image.id !== item.id);
              onChange(
                media,
                item.id === thumbnailMediaId
                  ? media[0]?.id || ""
                  : thumbnailMediaId,
              );
            }}
            size="icon"
            title={t("products.createDrawer.images.deleteTitle")}
            type="button"
            variant="default"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      ))}
      {error ? <p className="text-xs text-error">{error}</p> : null}
    </div>
  );
}
