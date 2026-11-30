"use client";

import { useRouter } from "next/navigation";
import { ReviewAction } from "./review-action";

type RenterReviewActionProps = {
  orderId: string;
  itemId: string;
  itemName: string;
  itemStatus?: string | null;
  reviewStatus?: unknown;
  className?: string;
};

export function RenterReviewAction({
  orderId,
  itemId,
  itemName,
  itemStatus,
  reviewStatus,
  className,
}: RenterReviewActionProps) {
  const router = useRouter();

  return (
    <ReviewAction
      className={className}
      itemId={itemId}
      itemName={itemName}
      itemStatus={itemStatus}
      onRefresh={() => router.refresh()}
      orderId={orderId}
      reviewStatus={reviewStatus}
    />
  );
}
