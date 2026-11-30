import type { CatalogSpecField } from "../../types/catalog.ts";
import { pickLocaleText } from "../../i18n/pure.ts";

export type SpecificationInputValue = string | boolean;

export function validateSpecificationValue(
  field: CatalogSpecField,
  value: SpecificationInputValue | undefined,
): string | undefined {
  const type = field.dataType?.toLowerCase();
  if (!["text", "number", "integer", "boolean", "enum"].includes(type ?? "")) {
    return pickLocaleText(
      "Kiểu thông số này chưa được hỗ trợ.",
      "This specification type is not supported yet.",
    );
  }
  if (type === "boolean") {
    return typeof value === "boolean"
      ? undefined
      : pickLocaleText(
          "Vui lòng chọn Có hoặc Không.",
          "Please choose Yes or No.",
        );
  }
  if (typeof value !== "string") {
    return pickLocaleText(
      "Giá trị thông số không hợp lệ.",
      "Invalid specification value.",
    );
  }
  if (!value.trim()) {
    return field.required
      ? pickLocaleText(
          "Vui lòng nhập thông số này.",
          "Please enter this specification.",
        )
      : undefined;
  }
  if (type === "number" || type === "integer") {
    const number = Number(value);
    if (!Number.isFinite(number)) {
      return pickLocaleText(
        "Vui lòng nhập một số hợp lệ.",
        "Please enter a valid number.",
      );
    }
    if (type === "integer" && !Number.isInteger(number)) {
      return pickLocaleText(
        "Thông số này phải là số nguyên.",
        "This specification must be an integer.",
      );
    }
    if (field.min != null && number < field.min) {
      return pickLocaleText(
        `Giá trị phải từ ${field.min} trở lên.`,
        `Value must be at least ${field.min}.`,
      );
    }
    if (field.max != null && number > field.max) {
      return pickLocaleText(
        `Giá trị không được vượt quá ${field.max}.`,
        `Value must not exceed ${field.max}.`,
      );
    }
  }
  if (
    type === "enum" &&
    !field.options?.some((option) => option.value === value)
  ) {
    return pickLocaleText(
      "Vui lòng chọn một giá trị hợp lệ.",
      "Please select a valid value.",
    );
  }
}

export function buildSpecificationValues(
  fields: CatalogSpecField[],
  values: SpecificationInputValue[],
): Record<string, string | number | boolean> {
  return Object.fromEntries(
    fields.flatMap<[string, string | number | boolean]>((field, index) => {
      const value = values[index];
      if (!field.key || value === undefined) return [];
      if (typeof value === "boolean") return [[field.key, value]];
      if (!value.trim()) return [];
      const type = field.dataType?.toLowerCase();
      return [
        [
          field.key,
          type === "number" || type === "integer"
            ? Number(value)
            : value.trim(),
        ],
      ];
    }),
  );
}

export function getSpecificationSchemaError(fields: CatalogSpecField[]) {
  const keys = new Set<string>();
  for (const field of fields) {
    if (!field.key || keys.has(field.key)) {
      return pickLocaleText(
        "Thông số của loại thiết bị chưa hợp lệ. Vui lòng chọn loại thiết bị khác.",
        "This equipment type has invalid specifications. Please choose another equipment type.",
      );
    }
    keys.add(field.key);
    if (
      !["text", "number", "integer", "boolean", "enum"].includes(
        field.dataType?.toLowerCase() ?? "",
      )
    ) {
      return pickLocaleText(
        "Loại thiết bị có thông số chưa được hỗ trợ. Vui lòng chọn loại thiết bị khác.",
        "This equipment type contains an unsupported specification. Please choose another equipment type.",
      );
    }
    if (field.min != null && field.max != null && field.min > field.max) {
      return pickLocaleText(
        "Giới hạn thông số của loại thiết bị chưa hợp lệ.",
        "The specification bounds for this equipment type are invalid.",
      );
    }
    if (field.dataType?.toLowerCase() === "enum" && !field.options?.length) {
      return pickLocaleText(
        "Loại thiết bị có thông số chưa có lựa chọn. Vui lòng chọn loại thiết bị khác.",
        "This equipment type has a specification with no options. Please choose another equipment type.",
      );
    }
  }
  return null;
}
