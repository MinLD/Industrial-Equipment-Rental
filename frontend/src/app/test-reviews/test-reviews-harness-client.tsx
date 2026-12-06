"use client";

import { useState } from "react";
import { ReviewAction } from "@/components/reviews/review-action";
import { ReviewMediaGallery } from "@/components/reviews/review-media-gallery";
import { ReviewViewDialog } from "@/components/reviews/review-view-dialog";
import { ReviewItemCard } from "@/components/reviews/review-item-card";
import { ReviewEditDialog } from "@/components/reviews/review-edit-dialog";
import { ReviewWriteDialog } from "@/components/reviews/review-write-dialog";
import { OrderReviewButton } from "@/components/orders/order-review-button";
import { RenterItemActions } from "@/components/orders/renter-item-actions";
import { OrderDetailDrawer } from "@/components/own/orders/order-detail-drawer";
import { useOwnOrdersController } from "@/hooks/use-own-orders-controller";
import {
  acceptSupplierOrder,
  getSupplierOrder,
  rejectSupplierOrder,
} from "@/services/supplier-orders-service";
import type { ReviewMediaItem, ReviewStatus } from "@/types/reviews";

export function TestReviewsHarnessClient() {
  const [isProductWriteOpen, setIsProductWriteOpen] = useState(false);
  const [writeRefreshCount, setWriteRefreshCount] = useState(0);
  const [detailItemStatus, setDetailItemStatus] = useState("PENDING_PAYMENT");
  const [legacyMode, setLegacyMode] = useState<"own" | "public" | null>(null);
  const [legacyEditOpen, setLegacyEditOpen] = useState(false);
  const [legacyRevision, setLegacyRevision] = useState(0);
  const legacyReview = {
    reviewId: "0194eb8f-3333-7000-8000-000000000003",
    rating: 5,
    comment: "Đánh giá đã lưu trong tài khoản",
    authorName: "Khách hàng kiểm tra",
  };
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>({
    state: "AVAILABLE",
    reviewId: null,
    deadlineAt: "2026-12-01T00:00:00Z",
  });
  const [reviewItemStatus, setReviewItemStatus] = useState("COMPLETED");

  const [galleryItems, setGalleryItems] = useState<ReviewMediaItem[]>([
    {
      mediaId: "0194eb8f-7777-7000-8000-000000000007",
      mediaType: "image/jpeg",
      version: 1,
    },
    {
      mediaId: "0194eb8f-8888-7000-8000-000000000008",
      mediaType: "video/mp4",
      version: 1,
    },
  ]);

  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false);
  const [viewDialogReviewId, setViewDialogReviewId] = useState("0194eb8f-3333-7000-8000-000000000003");

  const supplierController = useOwnOrdersController({
    userId: "mock-supplier-id",
    fetchOrder: getSupplierOrder,
    acceptOrder: acceptSupplierOrder,
    rejectOrder: rejectSupplierOrder,
    onChanged: () => {},
  });

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-8">
      <h1 className="text-xl font-bold">Review Test Harness</h1>
      <section data-testid="renter-detail-actions">
        <label>
          Trạng thái thiết bị trong chi tiết đơn
          <select onChange={(event) => setDetailItemStatus(event.target.value)} value={detailItemStatus}>
            {["PENDING_PAYMENT", "PENDING_SUPPLIER_CONFIRMATION", "AWAITING_HANDOVER", "IN_RENTAL", "PENDING_SETTLEMENT", "REJECTED", "EXPIRED", "CANCELLED", "COMPLETED"].map((status) => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </label>
        <RenterItemActions
          itemId="0194eb8f-2222-7000-8000-000000000002"
          itemName="Máy xúc đào bánh xích CAT 320"
          itemStatus={detailItemStatus}
          orderId="0194eb8f-1111-7000-8000-000000000001"
          reviewStatus={detailItemStatus === "PENDING_PAYMENT"
            ? { state: "AVAILABLE", deadlineAt: "2026-12-01T00:00:00Z" }
            : undefined}
        />
      </section>
      <section className="flex gap-3">
        <OrderReviewButton
          itemId="0194eb8f-2222-7000-8000-000000000002"
          itemName="Máy xúc đào bánh xích CAT 320"
          onSuccess={() => setWriteRefreshCount((count) => count + 1)}
          orderId="0194eb8f-1111-7000-8000-000000000001"
        />
        <button id="btn-open-product-write" onClick={() => setIsProductWriteOpen(true)} type="button">Open product review form</button>
        <output data-testid="write-review-refresh-count">{writeRefreshCount}</output>
        <ReviewWriteDialog
          isAuthenticated
          listingId="0194eb8f-6666-7000-8000-000000000006"
          listingName="Máy xúc đào bánh xích CAT 320"
          onOpenChange={setIsProductWriteOpen}
          onSuccess={() => setWriteRefreshCount((count) => count + 1)}
          open={isProductWriteOpen}
        />
      </section>
      <div className="flex gap-3">
        <button type="button" onClick={() => setLegacyMode("own")}>Open account review</button>
        <button type="button" onClick={() => setLegacyMode("public")}>Open public review</button>
      </div>
      {legacyMode ? (
        <section data-testid="account-review">
          <ReviewItemCard key={`${legacyMode}:${legacyRevision}`} review={legacyReview}
            editable={legacyMode === "own"} onEdit={() => setLegacyEditOpen(true)} />
          <ReviewEditDialog review={legacyReview} open={legacyEditOpen} onOpenChange={setLegacyEditOpen}
            onSuccess={() => setLegacyRevision((value) => value + 1)} />
        </section>
      ) : null}

      {/* Controls to simulate order refresh */}
      <div className="flex flex-wrap gap-2 p-4 bg-muted/40 rounded border">
        <button
          id="btn-set-expired-review-item"
          onClick={() => {
            setReviewItemStatus("EXPIRED");
            setReviewStatus({ state: "UNKNOWN", reviewId: null, deadlineAt: null });
          }}
          type="button"
        >
          Set expired rental item
        </button>
        <button
          id="btn-set-unknown-review-status"
          onClick={() => {
            setReviewItemStatus("COMPLETED");
            setReviewStatus({ state: "UNKNOWN", reviewId: null, deadlineAt: null });
          }}
          type="button"
        >
          Set unknown review status
        </button>
        <button
          className="px-3 py-1 bg-blue-600 text-white rounded text-xs"
          id="btn-set-available"
          onClick={() =>
            setReviewStatus({
              state: "AVAILABLE",
              reviewId: null,
              deadlineAt: "2026-12-01T00:00:00Z",
            })
          }
          type="button"
        >
          Set AVAILABLE
        </button>
        <button
          className="px-3 py-1 bg-green-600 text-white rounded text-xs"
          id="btn-set-reviewed"
          onClick={() =>
            setReviewStatus({
              state: "REVIEWED",
              reviewId: "0194eb8f-3333-7000-8000-000000000003",
              deadlineAt: null,
            })
          }
          type="button"
        >
          Set REVIEWED
        </button>
        <button
          className="px-3 py-1 bg-purple-600 text-white rounded text-xs"
          id="btn-open-view-dialog"
          onClick={() => {
            setViewDialogReviewId("0194eb8f-3333-7000-8000-000000000003");
            setIsViewDialogOpen(true);
          }}
          type="button"
        >
          Open View Dialog
        </button>
        <button
          className="px-3 py-1 bg-amber-600 text-white rounded text-xs"
          id="btn-open-supplier-drawer"
          onClick={() =>
            supplierController.openOrder({
              subOrderId: "0194eb8f-0000-7000-8000-000000000001",
              subOrderCode: "SO-SUPPLIER-01",
              orderCode: "ORD-ROOT-01",
              status: "COMPLETED",
              currency: "VND",
              totalRentalAmount: 5000000,
              totalDepositAmount: 2000000,
              totalAmount: 7000000,
              paidAt: "2026-11-01T00:00:00Z",
              createdAt: "2026-11-01T00:00:00Z",
              itemCount: 1,
            })
          }
          type="button"
        >
          Open Supplier Drawer
        </button>
      </div>

      <div className="p-4 border rounded" data-testid="review-action-harness">
        <h2 className="text-sm font-semibold mb-2">Review Action Component</h2>
        <ReviewAction
          itemId="0194eb8f-2222-7000-8000-000000000002"
          itemName="Máy xúc đào bánh xích CAT 320"
          itemStatus={reviewItemStatus}
          onRefresh={() => {
            setReviewStatus({
              state: "REVIEWED",
              reviewId: "0194eb8f-3333-7000-8000-000000000003",
              deadlineAt: null,
            });
          }}
          orderId="0194eb8f-1111-7000-8000-000000000001"
          reviewStatus={reviewStatus}
        />
      </div>

      <div className="p-4 border rounded">
        <h2 className="text-sm font-semibold mb-2">Review Media Gallery Component</h2>
        <ReviewMediaGallery
          allowDelete
          items={galleryItems}
          onDeleteItem={(item) => {
            setGalleryItems((prev) => prev.filter((i) => i.mediaId !== item.mediaId));
          }}
          reviewId="0194eb8f-3333-7000-8000-000000000003"
        />
      </div>

      <ReviewViewDialog
        onOpenChange={setIsViewDialogOpen}
        open={isViewDialogOpen}
        reviewId={viewDialogReviewId}
      />

      <OrderDetailDrawer
        canDecide={supplierController.canDecide}
        disabledReason={supplierController.decisionState?.reason}
        error={supplierController.detailError}
        isLoading={supplierController.isLoading}
        isRefreshing={supplierController.isRefreshing}
        isSubmitting={supplierController.isSubmitting}
        onAccept={() => supplierController.openDecision("accept")}
        onChanged={supplierController.refreshOrder}
        onClose={supplierController.closeOrder}
        onRefresh={supplierController.refreshOrder}
        onReject={() => supplierController.openDecision("reject")}
        order={supplierController.order}
        refreshError={supplierController.refreshError}
        selectedOrder={supplierController.isDrawerOpen ? supplierController.selectedOrder : null}
      />
    </div>
  );
}
