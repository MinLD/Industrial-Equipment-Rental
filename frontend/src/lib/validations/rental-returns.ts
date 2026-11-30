import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

export const unitConditionSchema = z.enum(["NORMAL", "DAMAGED"]);

export const returnRequestUnitDtoSchema = z.object({
  rentalUnitAssignmentId: z.string().uuid({
    error: () =>
      pickLocaleText("Assignment ID không hợp lệ.", "Invalid Assignment ID."),
  }),
  mediaIds: z
    .array(
      z.string().uuid({
        error: () => pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
      }),
    )
    .min(1, {
      error: () =>
        pickLocaleText(
          "Mỗi máy cần ít nhất một ảnh hiện trạng lúc trả.",
          "Each unit requires at least one return condition photo.",
        ),
    })
    .max(10, {
      error: () =>
        pickLocaleText(
          "Mỗi máy được tải tối đa 10 ảnh.",
          "Each unit can have at most 10 photos.",
        ),
    })
    .refine((ids) => new Set(ids).size === ids.length, {
      error: () =>
        pickLocaleText(
          "Ảnh của một máy không được trùng lặp.",
          "Photos for a unit cannot be duplicated.",
        ),
    }),
});

export const createReturnRequestSchema = z.object({
  actualReturnAt: z.string().min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng chọn thời điểm trả thiết bị.",
        "Please select the equipment return time.",
      ),
  }),
  note: z
    .string()
    .trim()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Ghi chú tối đa 2.000 ký tự.",
          "Note must be at most 2,000 characters.",
        ),
    })
    .nullable()
    .optional(),
  units: z
    .array(returnRequestUnitDtoSchema)
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng chọn ít nhất một thiết bị cần trả.",
          "Please select at least one equipment unit to return.",
        ),
    })
    .refine(
      (units) =>
        new Set(units.map((unit) => unit.rentalUnitAssignmentId)).size ===
        units.length,
      {
        error: () =>
          pickLocaleText(
            "Mỗi máy chỉ được chọn một lần.",
            "Each unit can only be selected once.",
          ),
      },
    ),
});

export const returnUnitRequestSchema = z
  .object({
    rentalUnitAssignmentId: z.string().uuid({
      error: () =>
        pickLocaleText("Assignment ID không hợp lệ.", "Invalid Assignment ID."),
    }),
    condition: unitConditionSchema,
    description: z
      .string()
      .trim()
      .max(2000, {
        error: () =>
          pickLocaleText(
            "Mô tả tối đa 2.000 ký tự.",
            "Description must be at most 2,000 characters.",
          ),
      })
      .nullable()
      .optional(),
    mediaIds: z
      .array(
        z.string().uuid({
          error: () =>
            pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
        }),
      )
      .optional()
      .default([]),
  })
  .refine(
    (data) => {
      if (data.condition === "DAMAGED") {
        return Boolean(data.description && data.description.trim().length > 0);
      }
      return true;
    },
    {
      error: () =>
        pickLocaleText(
          "Bắt buộc nhập mô tả khi thiết bị bị hư hỏng.",
          "Description is required when the equipment is damaged.",
        ),
      path: ["description"],
    },
  )
  .refine(
    (data) => {
      if (data.condition === "DAMAGED") {
        return Array.isArray(data.mediaIds) && data.mediaIds.length > 0;
      }
      return true;
    },
    {
      error: () =>
        pickLocaleText(
          "Bắt buộc tải lên ít nhất một ảnh chụp hiện trạng khi thiết bị bị hư hỏng.",
          "At least one condition photo is required when the equipment is damaged.",
        ),
      path: ["mediaIds"],
    },
  );

export const recordReturnRequestSchema = z.object({
  actualReturnAt: z.string().min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng chọn thời điểm thực nhận thiết bị.",
        "Please select the actual equipment receipt time.",
      ),
  }),
  note: z
    .string()
    .trim()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Ghi chú tối đa 2.000 ký tự.",
          "Note must be at most 2,000 characters.",
        ),
    })
    .nullable()
    .optional(),
  units: z.array(returnUnitRequestSchema).min(1, {
    error: () =>
      pickLocaleText(
        "Vui lòng chọn ít nhất một thiết bị để thu hồi.",
        "Please select at least one unit to collect.",
      ),
  }),
});

export const reportReturnIssueSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập lý do báo cáo sự cố.",
          "Please enter a reason for reporting the issue.",
        ),
    })
    .max(500, {
      error: () =>
        pickLocaleText(
          "Lý do tối đa 500 ký tự.",
          "Reason must be at most 500 characters.",
        ),
    }),
  note: z
    .string()
    .trim()
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Ghi chú tối đa 2.000 ký tự.",
          "Note must be at most 2,000 characters.",
        ),
    })
    .nullable()
    .optional(),
  mediaIds: z
    .array(
      z.string().uuid({
        error: () => pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
      }),
    )
    .max(10, {
      error: () => pickLocaleText("Tối đa 10 ảnh.", "Maximum 10 photos."),
    })
    .optional()
    .default([]),
  assignmentIds: z
    .array(
      z.string().uuid({
        error: () =>
          pickLocaleText("Assignment ID không hợp lệ.", "Invalid Assignment ID."),
      }),
    )
    .optional(),
});

export const adminResolveReturnRequestSchema = z
  .object({
    decision: z.enum(["ConfirmReceived", "RejectRequest"]),
    decisionNote: z
      .string()
      .trim()
      .min(1, {
        error: () =>
          pickLocaleText(
            "Vui lòng nhập ghi chú phân xử.",
            "Please enter a resolution note.",
          ),
      })
      .max(2000, {
        error: () =>
          pickLocaleText(
            "Ghi chú tối đa 2.000 ký tự.",
            "Note must be at most 2,000 characters.",
          ),
      }),
    assignmentIds: z
      .array(
        z.string().uuid({
          error: () =>
            pickLocaleText("Assignment ID không hợp lệ.", "Invalid Assignment ID."),
        }),
      )
      .min(1, {
        error: () =>
          pickLocaleText(
            "Cần chọn ít nhất một thiết bị.",
            "At least one unit must be selected.",
          ),
      }),
    resolutionMediaIds: z
      .array(
        z.string().uuid({
          error: () =>
            pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
        }),
      )
      .max(10, {
        error: () => pickLocaleText("Tối đa 10 ảnh.", "Maximum 10 photos."),
      })
      .optional()
      .default([]),
    actualReturnAt: z.string().nullable().optional(),
    units: z
      .array(
        z.object({
          rentalUnitAssignmentId: z.string().uuid(),
          condition: unitConditionSchema,
          description: z.string().trim().max(2000).nullable().optional(),
          mediaIds: z.array(z.string().uuid()).optional().default([]),
        }),
      )
      .nullable()
      .optional(),
  })
  .refine(
    (data) => {
      if (data.decision === "ConfirmReceived") {
        if (!data.actualReturnAt) return false;
        if (!data.units || data.units.length === 0) return false;
        if (data.units.length !== data.assignmentIds.length) return false;
        const unitIds = new Set(data.units.map((u) => u.rentalUnitAssignmentId));
        for (const id of data.assignmentIds) {
          if (!unitIds.has(id)) return false;
        }
      }
      return true;
    },
    {
      error: () =>
        pickLocaleText(
          "Xác nhận thực nhận yêu cầu đầy đủ thời điểm nhận và kết quả kiểm định cho từng thiết bị.",
          "Confirming receipt requires the receipt timestamp and inspection result for every unit.",
        ),
      path: ["units"],
    },
  );
