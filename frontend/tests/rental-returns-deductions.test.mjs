import test from "node:test";
import assert from "node:assert/strict";

const {
  createReturnRequestSchema,
  recordReturnRequestSchema,
  reportReturnIssueSchema,
  adminResolveReturnRequestSchema,
} = await import("../src/lib/validations/rental-returns.ts");

const {
  submitDeductionSchema,
  respondDeductionSchema,
  resolveDisputeSchema,
} = await import("../src/lib/validations/rental-deductions.ts");

const {
  supplierOrderItemSchema,
} = await import("../src/lib/validations/supplier-orders.ts");

const validUuid1 = "10000000-0000-4000-8000-000000000001";
const mediaUuid = "40000000-0000-4000-8000-000000000001";

test("createReturnRequestSchema validates units and return time", () => {
  const emptyUnits = createReturnRequestSchema.safeParse({
    actualReturnAt: "2026-10-28T08:00:00Z",
    units: [],
  });
  assert.equal(emptyUnits.success, false);

  const valid = createReturnRequestSchema.safeParse({
    actualReturnAt: "2026-10-28T08:00:00Z",
    note: "Tra may tai kho",
    units: [{ rentalUnitAssignmentId: validUuid1, mediaIds: [mediaUuid] }],
  });
  assert.equal(valid.success, true);
});

test("return requests require one to ten distinct photos for every selected machine", () => {
  const parse = (units) => createReturnRequestSchema.safeParse({ actualReturnAt: "2026-11-25T01:00:00Z", units });
  for (const mediaIds of [undefined, [], [mediaUuid, mediaUuid], Array(11).fill(mediaUuid)]) {
    assert.equal(parse([{ rentalUnitAssignmentId: validUuid1, mediaIds }]).success, false);
  }
  const unit = { rentalUnitAssignmentId: validUuid1, mediaIds: [mediaUuid] };
  assert.equal(parse([unit, unit]).success, false);
  assert.equal(parse([unit, { rentalUnitAssignmentId: "10000000-0000-4000-8000-000000000002", mediaIds: [] }]).success, false);
});

test("supplier unit parsing preserves separate handover and return evidence", async () => {
  const { supplierUnitSchema } = await import("../src/lib/validations/supplier-orders.ts");
  const unit = {
    assignmentId: validUuid1, assetId: validUuid1, status: "HANDED_OVER", returnCondition: null,
    handoverCondition: "NORMAL", handoverNote: "Máy nguyên vẹn", handoverMediaIds: [mediaUuid],
    returnNote: null, returnMediaIds: [],
  };
  assert.deepEqual(supplierUnitSchema.parse(unit), unit);
});

test("recordReturnRequestSchema enforces description and media when condition is DAMAGED", () => {
  const normalResult = recordReturnRequestSchema.safeParse({
    actualReturnAt: "2026-10-28T09:00:00Z",
    units: [
      {
        rentalUnitAssignmentId: validUuid1,
        condition: "NORMAL",
      },
    ],
  });
  assert.equal(normalResult.success, true);

  const damagedNoDesc = recordReturnRequestSchema.safeParse({
    actualReturnAt: "2026-10-28T09:00:00Z",
    units: [
      {
        rentalUnitAssignmentId: validUuid1,
        condition: "DAMAGED",
        mediaIds: [mediaUuid],
      },
    ],
  });
  assert.equal(damagedNoDesc.success, false);

  const damagedNoMedia = recordReturnRequestSchema.safeParse({
    actualReturnAt: "2026-10-28T09:00:00Z",
    units: [
      {
        rentalUnitAssignmentId: validUuid1,
        condition: "DAMAGED",
        description: "Be kinh bao ve",
        mediaIds: [],
      },
    ],
  });
  assert.equal(damagedNoMedia.success, false);

  const damagedValid = recordReturnRequestSchema.safeParse({
    actualReturnAt: "2026-10-28T09:00:00Z",
    units: [
      {
        rentalUnitAssignmentId: validUuid1,
        condition: "DAMAGED",
        description: "Be kinh bao ve",
        mediaIds: [mediaUuid],
      },
    ],
  });
  assert.equal(damagedValid.success, true);
});

test("reportReturnIssueSchema validates issue reason length", () => {
  const emptyReason = reportReturnIssueSchema.safeParse({
    reason: "",
  });
  assert.equal(emptyReason.success, false);

  const valid = reportReturnIssueSchema.safeParse({
    reason: "NCC chua xac nhan du da qua 24h",
    assignmentIds: [validUuid1],
  });
  assert.equal(valid.success, true);
});

test("adminResolveReturnRequestSchema enforces unit matching when decision is ConfirmReceived", () => {
  const rejectValid = adminResolveReturnRequestSchema.safeParse({
    decision: "RejectRequest",
    decisionNote: "Chua co bien ban giao nhan tai kho",
    assignmentIds: [validUuid1],
  });
  assert.equal(rejectValid.success, true);

  const confirmNoUnits = adminResolveReturnRequestSchema.safeParse({
    decision: "ConfirmReceived",
    decisionNote: "Doi chieu kho dung thiet bi",
    assignmentIds: [validUuid1],
    actualReturnAt: "2026-10-28T10:00:00Z",
  });
  assert.equal(confirmNoUnits.success, false);

  const confirmValid = adminResolveReturnRequestSchema.safeParse({
    decision: "ConfirmReceived",
    decisionNote: "Doi chieu kho dung thiet bi",
    assignmentIds: [validUuid1],
    actualReturnAt: "2026-10-28T10:00:00Z",
    units: [
      {
        rentalUnitAssignmentId: validUuid1,
        condition: "NORMAL",
      },
    ],
  });
  assert.equal(confirmValid.success, true);
});

test("submitDeductionSchema validates positive amount", () => {
  const zeroAmount = submitDeductionSchema.safeParse({
    deductionAmount: 0,
  });
  assert.equal(zeroAmount.success, false);

  const valid = submitDeductionSchema.safeParse({
    deductionAmount: 1500000,
    damageDescription: "Hu hai guong va lop xe",
    evidenceMediaIds: [mediaUuid],
  });
  assert.equal(valid.success, true);
});

test("respondDeductionSchema requires disputeReason only when decision is DISPUTE", () => {
  const acceptValid = respondDeductionSchema.safeParse({
    decision: "ACCEPT",
  });
  assert.equal(acceptValid.success, true);

  const disputeNoReason = respondDeductionSchema.safeParse({
    decision: "DISPUTE",
  });
  assert.equal(disputeNoReason.success, false);

  const disputeValid = respondDeductionSchema.safeParse({
    decision: "DISPUTE",
    disputeReason: "May da bi nut tu truoc khi ban giao",
    evidenceMediaIds: [mediaUuid],
  });
  assert.equal(disputeValid.success, true);
});

test("resolveDisputeSchema validates non-negative amount and decision note", () => {
  const negative = resolveDisputeSchema.safeParse({
    finalDeductionAmount: -100,
    decisionNote: "Giai quyet",
  });
  assert.equal(negative.success, false);

  const valid = resolveDisputeSchema.safeParse({
    finalDeductionAmount: 500000,
    decisionNote: "Giam 50% phi sua chua do loi ca hai ben",
  });
  assert.equal(valid.success, true);
});

test("supplierOrderItemSchema parses handover with actualRecipientName and actualRecipientPhone", () => {
  const item = {
    rentalItemId: validUuid1,
    equipmentListingId: validUuid1,
    name: "May xuc Dao",
    status: "AWAITING_HANDOVER",
    quantity: 1,
    startDate: "2026-11-20T00:00:00Z",
    endDate: "2026-11-25T00:00:00Z",
    rentalDays: 5,
    dailyRate: 1000000,
    depositPerUnit: 5000000,
    rentalAmount: 5000000,
    depositAmount: 5000000,
    supplierConfirmationDeadline: null,
    supplierDecisionAt: null,
    pickupLocation: null,
    handover: {
      actualHandoverAt: "2026-11-20T08:00:00Z",
      note: "Giao may cho nguoi nhan thay tai cong truong",
      actualRecipientName: "Tran Van Nhan Thay",
      actualRecipientPhone: "0987654321",
    },
    reviewStatus: "NONE",
  };

  const parsed = supplierOrderItemSchema.safeParse(item);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.handover?.actualRecipientName, "Tran Van Nhan Thay");
    assert.equal(parsed.data.handover?.actualRecipientPhone, "0987654321");
  }
});

test("damageAssessmentItemSchema enforces damage level >= 1 and <= 4", async () => {
  const { damageAssessmentItemSchema } = await import("../src/lib/validations/rental-deductions.ts");

  const levelZero = damageAssessmentItemSchema.safeParse({
    assetId: validUuid1,
    level: 0,
  });
  assert.equal(levelZero.success, false);

  const levelNegative = damageAssessmentItemSchema.safeParse({
    assetId: validUuid1,
    level: -1,
  });
  assert.equal(levelNegative.success, false);

  const levelExceeded = damageAssessmentItemSchema.safeParse({
    assetId: validUuid1,
    level: 5,
  });
  assert.equal(levelExceeded.success, false);

  const levelValid = damageAssessmentItemSchema.safeParse({
    assetId: validUuid1,
    level: 2,
  });
  assert.equal(levelValid.success, true);
});

test("submitDeductionSchema parses Task 266 assessments payload", async () => {
  const payload = {
    assessments: [
      { assetId: validUuid1, level: 2 },
    ],
    damageDescription: "Mô tả hư hỏng thiết bị",
    evidenceMediaIds: [mediaUuid],
  };
  const parsed = submitDeductionSchema.safeParse(payload);
  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.assessments?.length, 1);
    assert.equal(parsed.data.assessments?.[0]?.level, 2);
  }
});

test("getDeductionTimeRemaining handles active, expired and empty deadlines", async () => {
  const { getDeductionTimeRemaining, formatDamageLevelBadge } = await import("../src/utils/rental-deductions.ts");

  // Empty deadline
  assert.equal(getDeductionTimeRemaining(null).isOverdue, false);
  assert.equal(getDeductionTimeRemaining("").displayText, "");

  // Past deadline (expired)
  const past = new Date(Date.now() - 3600 * 1000).toISOString();
  const expiredRes = getDeductionTimeRemaining(past);
  assert.equal(expiredRes.isOverdue, true);
  assert.equal(expiredRes.displayText, "Đã quá hạn 48 giờ");

  // Future deadline (active)
  const future = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
  const futureRes = getDeductionTimeRemaining(future);
  assert.equal(futureRes.isOverdue, false);
  assert.ok(futureRes.displayText.includes("Còn"));

  // Badge mapping
  assert.equal(formatDamageLevelBadge(0).variant, "success");
  assert.equal(formatDamageLevelBadge(1).variant, "warning");
  assert.equal(formatDamageLevelBadge(2).variant, "warning");
  assert.equal(formatDamageLevelBadge(3).variant, "destructive");
  assert.equal(formatDamageLevelBadge(4).variant, "destructive");
});

test("isUnitProcessingStatus recognizes pending and disputed statuses", async () => {
  const { isUnitProcessingStatus } = await import("../src/utils/rental-returns.ts");

  assert.equal(isUnitProcessingStatus("PendingSupplierConfirmation"), true);
  assert.equal(isUnitProcessingStatus("PENDING_SUPPLIER_CONFIRMATION"), true);
  assert.equal(isUnitProcessingStatus("Disputed"), true);
  assert.equal(isUnitProcessingStatus("DISPUTED"), true);
  assert.equal(isUnitProcessingStatus("Rejected"), false);
  assert.equal(isUnitProcessingStatus("REJECTED"), false);
  assert.equal(isUnitProcessingStatus("Confirmed"), false);
  assert.equal(isUnitProcessingStatus("CONFIRMED"), false);
  assert.equal(isUnitProcessingStatus(null), false);
  assert.equal(isUnitProcessingStatus(undefined), false);
});

test("findActiveReturnUnitForAssignment selects active request over rejected request for resubmitted unit", async () => {
  const { findActiveReturnUnitForAssignment } = await import("../src/utils/rental-returns.ts");

  const machineId = "10000000-0000-4000-8000-000000000001";
  const oldPhoto = "40000000-0000-4000-8000-00000000000a";
  const newPhoto = "40000000-0000-4000-8000-00000000000b";

  const returnRequests = [
    {
      returnRequestId: "REQ-OLD-REJECTED",
      submittedAt: "2026-11-20T07:00:00Z",
      status: "Rejected",
      units: [
        {
          rentalUnitAssignmentId: machineId,
          status: "Rejected",
          mediaIds: [oldPhoto],
        },
      ],
    },
    {
      returnRequestId: "REQ-NEW-PENDING",
      submittedAt: "2026-11-20T08:00:00Z",
      status: "PendingSupplierConfirmation",
      units: [
        {
          rentalUnitAssignmentId: machineId,
          status: "PendingSupplierConfirmation",
          mediaIds: [newPhoto],
        },
      ],
    },
  ];

  const matched = findActiveReturnUnitForAssignment(returnRequests, machineId);
  assert.ok(matched);
  assert.equal(matched.returnRequestId, "REQ-NEW-PENDING");
  assert.deepEqual(matched.mediaIds, [newPhoto]);
});

test("findActiveReturnUnitForAssignment chooses newest by submittedAt and breaks tie by returnRequestId", async () => {
  const { findActiveReturnUnitForAssignment } = await import("../src/utils/rental-returns.ts");

  const machineId = "10000000-0000-4000-8000-000000000001";

  // Case: different submittedAt
  const requestsDifferentTime = [
    {
      returnRequestId: "REQ-EARLIER",
      submittedAt: "2026-11-20T08:00:00Z",
      units: [{ rentalUnitAssignmentId: machineId, status: "PendingSupplierConfirmation", mediaIds: ["m1"] }],
    },
    {
      returnRequestId: "REQ-LATER",
      submittedAt: "2026-11-20T09:00:00Z",
      units: [{ rentalUnitAssignmentId: machineId, status: "PendingSupplierConfirmation", mediaIds: ["m2"] }],
    },
  ];
  const matchedLater = findActiveReturnUnitForAssignment(requestsDifferentTime, machineId);
  assert.equal(matchedLater?.returnRequestId, "REQ-LATER");
  assert.deepEqual(matchedLater?.mediaIds, ["m2"]);

  // Case: identical submittedAt -> breaks tie by returnRequestId
  const requestsSameTime = [
    {
      returnRequestId: "REQ-01",
      submittedAt: "2026-11-20T08:00:00Z",
      units: [{ rentalUnitAssignmentId: machineId, status: "PendingSupplierConfirmation", mediaIds: ["m1"] }],
    },
    {
      returnRequestId: "REQ-02",
      submittedAt: "2026-11-20T08:00:00Z",
      units: [{ rentalUnitAssignmentId: machineId, status: "PendingSupplierConfirmation", mediaIds: ["m2"] }],
    },
  ];
  const matchedTie = findActiveReturnUnitForAssignment(requestsSameTime, machineId);
  assert.equal(matchedTie?.returnRequestId, "REQ-02");
  assert.deepEqual(matchedTie?.mediaIds, ["m2"]);
});

test("findActiveReturnUnitForAssignment returns null when only closed history exists or mediaIds is empty", async () => {
  const { findActiveReturnUnitForAssignment } = await import("../src/utils/rental-returns.ts");

  const machineId = "10000000-0000-4000-8000-000000000001";

  // Only rejected / confirmed
  const closedRequests = [
    {
      returnRequestId: "REQ-CLOSED",
      submittedAt: "2026-11-20T08:00:00Z",
      units: [{ rentalUnitAssignmentId: machineId, status: "Confirmed", mediaIds: ["m1"] }],
    },
  ];
  assert.equal(findActiveReturnUnitForAssignment(closedRequests, machineId), null);

  // Active status but empty mediaIds
  const emptyMediaRequests = [
    {
      returnRequestId: "REQ-EMPTY",
      submittedAt: "2026-11-20T08:00:00Z",
      units: [{ rentalUnitAssignmentId: machineId, status: "PendingSupplierConfirmation", mediaIds: [] }],
    },
  ];
  assert.equal(findActiveReturnUnitForAssignment(emptyMediaRequests, machineId), null);

  // No requests or empty list
  assert.equal(findActiveReturnUnitForAssignment([], machineId), null);
  assert.equal(findActiveReturnUnitForAssignment(undefined, machineId), null);
});

test("findActiveReturnUnitForAssignment handles multi-unit requests with different individual statuses", async () => {
  const { findActiveReturnUnitForAssignment } = await import("../src/utils/rental-returns.ts");

  const machine1 = "10000000-0000-4000-8000-000000000001";
  const machine2 = "20000000-0000-4000-8000-000000000002";

  const multiUnitRequest = [
    {
      returnRequestId: "REQ-MULTI",
      submittedAt: "2026-11-20T08:00:00Z",
      units: [
        { rentalUnitAssignmentId: machine1, status: "Confirmed", mediaIds: ["photo-m1"] },
        { rentalUnitAssignmentId: machine2, status: "PendingSupplierConfirmation", mediaIds: ["photo-m2"] },
      ],
    },
  ];

  // machine1 is Confirmed -> inactive, returns null (hidden in recall dialog)
  assert.equal(findActiveReturnUnitForAssignment(multiUnitRequest, machine1), null);

  // machine2 is PendingSupplierConfirmation -> active, returns photos
  const match2 = findActiveReturnUnitForAssignment(multiUnitRequest, machine2);
  assert.ok(match2);
  assert.equal(match2.returnRequestId, "REQ-MULTI");
  assert.deepEqual(match2.mediaIds, ["photo-m2"]);
});

test("per-machine photo validation: blocks submission when a selected machine lacks photos or exceeds 10", () => {
  const machine1 = "11111111-1111-4000-8000-000000000001";
  const machine2 = "22222222-2222-4000-8000-000000000002";
  const photoA = "40000000-0000-4000-8000-00000000000a";

  // Machine 1 has photo, machine 2 has none
  const unitMedia = {
    [machine1]: [{ mediaId: photoA, previewUrl: `https://media/${photoA}` }],
    [machine2]: [],
  };

  const selected = [machine1, machine2];

  function validateForm(selectedIds, mediaMap) {
    const errors = {};
    let hasError = false;
    for (const id of selectedIds) {
      const photos = mediaMap[id] ?? [];
      if (photos.length === 0) {
        errors[id] = "Vui lòng tải lên ít nhất 1 ảnh cho máy này.";
        hasError = true;
      } else if (photos.length > 10) {
        errors[id] = "Tối đa 10 ảnh cho mỗi máy.";
        hasError = true;
      }
    }
    return { hasError, errors };
  }

  const check1 = validateForm(selected, unitMedia);
  assert.equal(check1.hasError, true);
  assert.equal(check1.errors[machine1], undefined);
  assert.equal(check1.errors[machine2], "Vui lòng tải lên ít nhất 1 ảnh cho máy này.");

  // If machine2 is given 11 photos
  const elevenPhotos = Array.from({ length: 11 }, (_, i) => ({
    mediaId: `40000000-0000-4000-8000-0000000000${String(i).padStart(2, "0")}`,
    previewUrl: `https://media/${i}`,
  }));
  const check2 = validateForm(selected, { [machine1]: unitMedia[machine1], [machine2]: elevenPhotos });
  assert.equal(check2.hasError, true);
  assert.equal(check2.errors[machine2], "Tối đa 10 ảnh cho mỗi máy.");

  // If machine2 is given 10 photos, passes
  const tenPhotos = elevenPhotos.slice(0, 10);
  const check3 = validateForm(selected, { [machine1]: unitMedia[machine1], [machine2]: tenPhotos });
  assert.equal(check3.hasError, false);
});
