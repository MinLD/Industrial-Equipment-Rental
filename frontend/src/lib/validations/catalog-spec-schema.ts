import { z } from "zod";

import { pickLocaleText } from "../../i18n/pure.ts";
import type { CatalogSpecDefinition, CatalogSpecField } from "@/types/catalog";

const optionalNumber = z
  .string()
  .refine(
    (value) => !value.trim() || Number.isFinite(Number(value)),
    {
      error: () => pickLocaleText("Nhập một số hợp lệ.", "Enter a valid number."),
    },
  );

const specFieldSchema = z
  .object({
    key: z.string().trim().min(1, {
      error: () =>
        pickLocaleText("Nhập key của thông số.", "Enter the specification key."),
    }),
    label: z.string().trim().min(1, {
      error: () =>
        pickLocaleText("Nhập tên thông số.", "Enter the specification label."),
    }),
    dataType: z.enum(["text", "number", "boolean", "enum"]),
    required: z.boolean(),
    filterable: z.boolean(),
    primary: z.boolean(),
    displayOrder: z
      .number()
      .int({
        error: () =>
          pickLocaleText("Thứ tự phải là số nguyên.", "Order must be an integer."),
      })
      .min(0, {
        error: () =>
          pickLocaleText("Thứ tự phải từ 0 trở lên.", "Order must be 0 or greater."),
      })
      .max(2147483647),
    min: optionalNumber,
    max: optionalNumber,
    options: z.array(
      z.object({
        value: z.string().trim().min(1, {
          error: () =>
            pickLocaleText("Nhập giá trị lựa chọn.", "Enter an option value."),
        }),
        label: z.string().trim().min(1, {
          error: () =>
            pickLocaleText("Nhập tên lựa chọn.", "Enter an option label."),
        }),
      }),
    ),
    unit: z.string().trim(),
    description: z.string().trim(),
    metadata: z.string().refine(
      (value) => {
        if (!value.trim()) return true;
        try {
          JSON.parse(value);
          return true;
        } catch {
          return false;
        }
      },
      {
        error: () =>
          pickLocaleText(
            "Metadata phải là JSON hợp lệ.",
            "Metadata must be valid JSON.",
          ),
      },
    ),
  })
  .superRefine((field, context) => {
    if (
      field.dataType === "number" &&
      field.min.trim() &&
      field.max.trim() &&
      Number(field.min) > Number(field.max)
    ) {
      context.addIssue({
        code: "custom",
        path: ["max"],
        message: pickLocaleText(
          "Giá trị tối đa phải lớn hơn hoặc bằng tối thiểu.",
          "Maximum value must be greater than or equal to minimum value.",
        ),
      });
    }
    if (field.dataType === "enum") {
      if (!field.options.length) {
        context.addIssue({
          code: "custom",
          path: ["options"],
          message: pickLocaleText(
            "Thêm ít nhất một lựa chọn.",
            "Add at least one option.",
          ),
        });
      }
      const values = new Set<string>();
      field.options.forEach((option, index) => {
        if (values.has(option.value)) {
          context.addIssue({
            code: "custom",
            path: ["options", index, "value"],
            message: pickLocaleText(
              "Giá trị lựa chọn bị trùng.",
              "Duplicate option value.",
            ),
          });
        }
        values.add(option.value);
      });
    }
  });

export const catalogSpecFieldsFormSchema = z
  .array(specFieldSchema)
  .superRefine((fields, context) => {
    const keys = new Set<string>();
    fields.forEach((field, index) => {
      if (keys.has(field.key)) {
        context.addIssue({
          code: "custom",
          path: [index, "key"],
          message: pickLocaleText(
            "Key bị trùng trong schema.",
            "Duplicate key in schema.",
          ),
        });
      }
      keys.add(field.key);
    });
  });

export const catalogSpecSchemaFormSchema = z.object({
  fields: catalogSpecFieldsFormSchema.min(1, {
    error: () =>
      pickLocaleText(
        "Thêm ít nhất một thông số.",
        "Add at least one specification.",
      ),
  }),
});

export type CatalogSpecSchemaFormValues = z.infer<
  typeof catalogSpecSchemaFormSchema
>;

export function getSpecFieldFormValues(
  field?: CatalogSpecField,
  displayOrder = 0,
): CatalogSpecSchemaFormValues["fields"][number] {
  return {
    key: field?.key ?? "",
    label: field?.label ?? "",
    dataType: (field?.dataType ??
      "text") as CatalogSpecSchemaFormValues["fields"][number]["dataType"],
    required: field?.required ?? false,
    filterable: field?.filterable ?? false,
    primary: field?.primary ?? false,
    displayOrder: field?.displayOrder ?? displayOrder,
    min: field?.min == null ? "" : String(field.min),
    max: field?.max == null ? "" : String(field.max),
    options: (field?.options ?? []).map((option) => ({
      value: option.value ?? "",
      label: option.label ?? "",
    })),
    unit: field?.unit ?? "",
    description: field?.description ?? "",
    metadata:
      field?.metadata === undefined
        ? ""
        : JSON.stringify(field.metadata, null, 2),
  };
}

export function toSpecDefinition(
  values: CatalogSpecSchemaFormValues,
): CatalogSpecDefinition {
  return {
    fields: values.fields
      .map((field) => ({
        key: field.key,
        label: field.label,
        dataType: field.dataType,
        required: field.required,
        filterable: field.filterable,
        primary: field.primary,
        displayOrder: field.displayOrder,
        ...(field.dataType === "number" && field.min.trim()
          ? { min: Number(field.min) }
          : {}),
        ...(field.dataType === "number" && field.max.trim()
          ? { max: Number(field.max) }
          : {}),
        ...(field.dataType === "enum" ? { options: field.options } : {}),
        unit: field.unit || null,
        description: field.description || null,
        ...(field.metadata.trim()
          ? { metadata: JSON.parse(field.metadata) }
          : {}),
      }))
      .sort((left, right) => left.displayOrder - right.displayOrder),
  };
}
