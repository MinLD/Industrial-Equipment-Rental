"use client";

import { useId, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useProductBrowseNavigation } from "@/hooks/use-product-browse-navigation";
import { parsePublicEquipmentListingListParams } from "@/lib/validations/public-equipment-search";
import type { PublicEquipmentListingSpecFilter } from "@/types/inventory";
import type { ProductBrowseData } from "@/types/product-browse";
import { ProductRefreshButton } from "./product-refresh-button";

type SpecificationDraft = {
  field: string;
  operator: PublicEquipmentListingSpecFilter["operator"];
  value: string;
};

const controlClass =
  "h-8 min-w-0 rounded border border-input bg-background px-2 text-xs outline-none focus:border-primary disabled:opacity-60";
const supportedTypes = new Set([
  "number",
  "integer",
  "text",
  "string",
  "boolean",
  "enum",
]);
const OPERATOR_KEYS = ["eq", "gte", "lte", "gt", "lt"] as const;

function readFilters(serialized?: string): PublicEquipmentListingSpecFilter[] {
  if (!serialized) return [];
  try {
    const parsed = parsePublicEquipmentListingListParams({
      filters: serialized,
    });
    return JSON.parse(parsed.filters ?? "[]");
  } catch {
    return [];
  }
}

export function ProductSpecificationFilters({
  filters,
  onApplied,
  specificationFields,
}: Pick<ProductBrowseData, "filters" | "specificationFields"> & {
  onApplied?: () => void;
}) {
  const t = useTranslations("products.filters");
  const tCommon = useTranslations("products.common");
  const { isPending, navigate } = useProductBrowseNavigation();
  const id = useId();
  const fields = specificationFields?.success
    ? specificationFields.data.filter(
        (field) =>
          field.filterable &&
          field.key &&
          supportedTypes.has(field.dataType ?? ""),
      )
    : [];
  const [error, setError] = useState("");
  const [specificationsChanged, setSpecificationsChanged] = useState(false);
  const [drafts, setDrafts] = useState<SpecificationDraft[]>(() => {
    const applied = readFilters(filters.filters);
    return fields.flatMap((field) => {
      const matches = applied.filter((filter) => filter.field === field.key);
      return matches.length
        ? matches.map((filter) => ({ ...filter, value: String(filter.value) }))
        : [{ field: field.key!, operator: "eq" as const, value: "" }];
    });
  });

  function updateDraft(index: number, changes: Partial<SpecificationDraft>) {
    setDrafts((current) =>
      current.map((draft, position) =>
        position === index ? { ...draft, ...changes } : draft,
      ),
    );
    setSpecificationsChanged(true);
    setError("");
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      let serialized = filters.filters;
      if (specificationsChanged) {
        // Keep URL conditions outside the editable fields, including multiple bounds.
        const conditions = readFilters(filters.filters).filter(
          (filter) => !fields.some((field) => field.key === filter.field),
        );
        for (const draft of drafts) {
          const value = draft.value.trim();
          if (!value) continue;
          const field = fields.find((field) => field.key === draft.field)!;
          const numeric =
            field.dataType === "number" || field.dataType === "integer";
          if (numeric && !Number.isFinite(Number(value))) {
            throw new Error(
              t("specInvalidNumber", { label: field.label ?? field.key ?? "" }),
            );
          }
          conditions.push({
            field: draft.field,
            operator: numeric ? draft.operator : "eq",
            value: numeric
              ? Number(value)
              : field.dataType === "boolean"
                ? value === "true"
                : value,
          });
        }
        serialized = conditions.length ? JSON.stringify(conditions) : undefined;
      }
      const next = parsePublicEquipmentListingListParams({
        ...filters,
        filters: serialized,
      });
      setError("");
      navigate({ filters: next.filters });
      onApplied?.();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : t("specInvalidGeneric"),
      );
    }
  }

  return (
    <form className="space-y-4" noValidate onSubmit={apply}>
      <details open>
        <summary className="cursor-pointer text-[11px] font-bold uppercase">
          {t("specSectionTitle")}
        </summary>
        <div className="mt-3 space-y-3">
          {specificationFields && !specificationFields.success ? (
            <div className="space-y-2">
              <p className="text-xs text-error" role="alert">
                {t("specLoadError")}
              </p>
              <ProductRefreshButton />
            </div>
          ) : fields.length ? (
            <fieldset className="min-w-0 space-y-3" disabled={isPending}>
              <legend className="sr-only">{t("specFieldsetLegend")}</legend>
              {drafts.map((draft, index) => {
                const field = fields.find(
                  (field) => field.key === draft.field,
                )!;
                const label = `${field.label ?? field.key}${field.unit ? ` (${field.unit})` : ""}`;
                const fieldId = `${id}-spec-${index}`;
                const numeric =
                  field.dataType === "number" || field.dataType === "integer";
                return (
                  <div className="space-y-1.5" key={fieldId}>
                    <label className="block text-xs" htmlFor={fieldId}>
                      {label}
                    </label>
                    {numeric ? (
                      <div className="grid grid-cols-[76px_minmax(0,1fr)] gap-1.5">
                        <select
                          aria-label={t("specConditionAria", { label })}
                          className={controlClass}
                          onChange={(event) =>
                            updateDraft(index, {
                              operator: event.target
                                .value as SpecificationDraft["operator"],
                            })
                          }
                          value={draft.operator}
                        >
                          {OPERATOR_KEYS.map((op) => (
                            <option key={op} value={op}>
                              {t(`operators.${op}`)}
                            </option>
                          ))}
                        </select>
                        <Input
                          className="h-8 px-2 text-xs md:text-xs"
                          id={fieldId}
                          onChange={(event) =>
                            updateDraft(index, { value: event.target.value })
                          }
                          placeholder={t("specValuePlaceholder")}
                          step="any"
                          type="number"
                          value={draft.value}
                        />
                      </div>
                    ) : field.dataType === "boolean" ||
                      field.dataType === "enum" ? (
                      <select
                        className={`${controlClass} w-full`}
                        id={fieldId}
                        onChange={(event) =>
                          updateDraft(index, { value: event.target.value })
                        }
                        value={draft.value}
                      >
                        <option value="">{tCommon("all")}</option>
                        {field.dataType === "boolean" ? (
                          <>
                            <option value="true">{tCommon("yes")}</option>
                            <option value="false">{tCommon("no")}</option>
                          </>
                        ) : (
                          field.options
                            ?.filter(
                              (option) =>
                                option.value != null && option.value !== "",
                            )
                            .map((option) => (
                              <option key={option.value} value={option.value!}>
                                {option.label ?? option.value}
                              </option>
                            ))
                        )}
                      </select>
                    ) : (
                      <Input
                        className="h-8 text-xs md:text-xs"
                        id={fieldId}
                        onChange={(event) =>
                          updateDraft(index, { value: event.target.value })
                        }
                        placeholder={tCommon("all")}
                        value={draft.value}
                      />
                    )}
                  </div>
                );
              })}
            </fieldset>
          ) : (
            <p className="text-xs text-muted-foreground">{t("specEmpty")}</p>
          )}
        </div>
      </details>
      {error ? (
        <p className="text-xs text-error" role="alert">
          {error}
        </p>
      ) : null}
      <Button className="w-full" disabled={isPending} size="sm" type="submit">
        {isPending ? tCommon("applying") : tCommon("apply")}
      </Button>
    </form>
  );
}
