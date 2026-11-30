"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { AcknowledgeReceiptDialog } from "@/components/orders/acknowledge-receipt-dialog";
import { ReturnRequestDialog } from "@/components/orders/return-request-dialog";
import { SupplierUnitEvidence } from "@/components/own/orders/supplier-unit-evidence";
import { RenterItemActions } from "@/components/orders/renter-item-actions";

const itemId = "10000000-0000-4000-8000-000000000001";
const units = [1, 2].map((index) => ({
  assignmentId: `20000000-0000-4000-8000-00000000000${index}`,
  status: "HANDED_OVER", canRequestReturn: true, hasOpenReturnRequest: false,
  handoverCondition: "NORMAL", handoverNote: `Ghi chú bàn giao máy ${index}`,
  handoverMediaIds: [`30000000-0000-4000-8000-00000000000${index}`],
}));

export function EvidenceHarnessClient({ history = false }: { history?: boolean }) {
  const [view, setView] = useState<"ack" | "return" | null>(null);
  if (history) return (
    <div className="mx-auto max-w-3xl p-5">
      <RenterItemActions
        itemId={itemId} itemName="Hai máy thử" itemStatus="IN_RENTAL"
        units={units}
        returnRequests={[{
          returnRequestId: itemId, itemId, actualReturnAt: "2026-11-25T02:56:00Z",
          submittedAt: "2026-11-25T02:58:00Z", confirmationDeadlineAt: "2026-11-26T02:58:00Z",
          note: "Tôi yêu cầu trả thiết bị", status: "PENDING_SUPPLIER_CONFIRMATION", isOverdue: false,
          issues: [], resolutions: [],
          units: units.map((unit, index) => ({
            rentalUnitAssignmentId: unit.assignmentId, assignmentId: unit.assignmentId,
            mediaIds: [`40000000-0000-4000-8000-00000000000${index + 1}`],
            closedAt: null, rejectedAt: null, status: "PENDING_SUPPLIER_CONFIRMATION",
            isOverdue: false, overdueNotifiedAt: null,
          })),
        }]}
      />
    </div>
  );
  return (
    <div className="space-y-4 p-4">
      <Button onClick={() => setView("ack")}>Mở nhận máy</Button>
      <Button onClick={() => setView("return")}>Mở trả máy</Button>
      {view === "ack" && <AcknowledgeReceiptDialog itemId={itemId} itemName="Hai máy thử" units={units} open onOpenChange={() => setView(null)} />}
      {view === "return" && <ReturnRequestDialog itemId={itemId} itemName="Hai máy thử" units={units} open onOpenChange={() => setView(null)} />}
      <SupplierUnitEvidence subOrderId="50000000-0000-4000-8000-000000000001" itemId={itemId} assignmentId={units[0].assignmentId} />
    </div>
  );
}
