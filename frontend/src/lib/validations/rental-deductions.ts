import { z } from "zod";
import { pickLocaleText } from "../../i18n/pure.ts";

export const renterDeductionDecisionSchema = z.enum(["ACCEPT", "DISPUTE"]);

export const damageAssessmentItemSchema = z.object({
  assetId: z.string().uuid({
    error: () => pickLocaleText("Asset ID không hợp lệ.", "Invalid Asset ID."),
  }),
  level: z
    .number()
    .int()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Mức độ thiệt hại phải từ mức 1 trở lên.",
          "Damage level must be at least 1.",
        ),
    })
    .max(4, {
      error: () =>
        pickLocaleText(
          "Mức độ thiệt hại tối đa là 4.",
          "Maximum damage level is 4.",
        ),
    }),
});

export const submitDeductionSchema = z.object({
  assessments: z.array(damageAssessmentItemSchema).optional(),
  damageDescription: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập mô tả hư hại.",
          "Please enter a damage description.",
        ),
    })
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Mô tả tối đa 2.000 ký tự.",
          "Description must be at most 2,000 characters.",
        ),
    })
    .nullable()
    .optional(),
  evidenceMediaIds: z
    .array(
      z.string().uuid({
        error: () => pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
      }),
    )
    .max(10, {
      error: () =>
        pickLocaleText("Tối đa 10 ảnh bằng chứng.", "Maximum 10 evidence images."),
    })
    .nullable()
    .optional(),
  deductionAmount: z
    .number()
    .positive({
      error: () =>
        pickLocaleText(
          "Số tiền khấu trừ phải lớn hơn 0.",
          "Deduction amount must be greater than 0.",
        ),
    })
    .optional(),
  affectedAssetIds: z
    .array(
      z.string().uuid({
        error: () => pickLocaleText("Asset ID không hợp lệ.", "Invalid Asset ID."),
      }),
    )
    .nullable()
    .optional(),
});

export const respondDeductionSchema = z
  .object({
    decision: renterDeductionDecisionSchema,
    disputeReason: z
      .string()
      .trim()
      .max(2000, {
        error: () =>
          pickLocaleText(
            "Lý do khiếu nại tối đa 2.000 ký tự.",
            "Dispute reason must be at most 2,000 characters.",
          ),
      })
      .nullable()
      .optional(),
    evidenceMediaIds: z
      .array(
        z.string().uuid({
          error: () => pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
        }),
      )
      .max(10, {
        error: () =>
          pickLocaleText("Tối đa 10 ảnh bằng chứng.", "Maximum 10 evidence images."),
      })
      .nullable()
      .optional(),
  })
  .refine(
    (data) => {
      if (data.decision === "DISPUTE") {
        return Boolean(data.disputeReason && data.disputeReason.trim().length > 0);
      }
      return true;
    },
    {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập lý do khiếu nại đề nghị trừ cọc.",
          "Please enter a reason to dispute the deposit deduction proposal.",
        ),
      path: ["disputeReason"],
    },
  );

export const resolveDisputeSchema = z.object({
  finalDeductionAmount: z.number().nonnegative({
    error: () =>
      pickLocaleText(
        "Số tiền khấu trừ không được âm.",
        "Deduction amount cannot be negative.",
      ),
  }),
  decisionNote: z
    .string()
    .trim()
    .min(1, {
      error: () =>
        pickLocaleText(
          "Vui lòng nhập ghi chú quyết định xử lý.",
          "Please enter a resolution decision note.",
        ),
    })
    .max(2000, {
      error: () =>
        pickLocaleText(
          "Ghi chú tối đa 2.000 ký tự.",
          "Note must be at most 2,000 characters.",
        ),
    })
    .nullable()
    .optional(),
  resolutionMediaIds: z
    .array(
      z.string().uuid({
        error: () => pickLocaleText("Media ID không hợp lệ.", "Invalid Media ID."),
      }),
    )
    .max(10, {
      error: () =>
        pickLocaleText("Tối đa 10 ảnh bằng chứng.", "Maximum 10 evidence images."),
    })
    .nullable()
    .optional(),
});
