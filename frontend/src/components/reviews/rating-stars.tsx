"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn } from "@/utils/cn";

type RatingStarsProps = {
  rating: number;
  maxStars?: number;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
  interactive?: boolean;
  disabled?: boolean;
  onRatingChange?: (newRating: number) => void;
};

const SIZE_MAP = {
  xs: "size-3",
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
  xl: "size-7",
};

export function RatingStars({
  rating,
  maxStars = 5,
  size = "md",
  className,
  interactive = false,
  disabled = false,
  onRatingChange,
}: RatingStarsProps) {
  const t = useTranslations("reviews");
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const activeRating = hoverRating !== null ? hoverRating : rating;
  const iconSize = SIZE_MAP[size];

  return (
    <div
      className={cn("flex items-center gap-1", className)}
      role={interactive ? "radiogroup" : "img"}
      aria-label={t("stars.ariaOutOf", { rating, max: maxStars })}
    >
      {Array.from({ length: maxStars }, (_, i) => {
        const starValue = i + 1;
        const isFilled = activeRating >= starValue;
        const isHalf =
          !isFilled && activeRating >= starValue - 0.5 && activeRating < starValue;

        if (interactive) {
          return (
            <button
              type="button"
              key={starValue}
              className="cursor-pointer p-0.5 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
              disabled={disabled}
              onClick={() => onRatingChange?.(starValue)}
              onMouseEnter={() => !disabled && setHoverRating(starValue)}
              onMouseLeave={() => setHoverRating(null)}
              onKeyDown={(event) => {
                if (disabled) return;
                let nextRating: number | null = null;
                if (event.key === "ArrowRight" || event.key === "ArrowUp") nextRating = Math.min(maxStars, rating + 1);
                if (event.key === "ArrowLeft" || event.key === "ArrowDown") nextRating = Math.max(1, rating - 1);
                if (/^[1-9]$/.test(event.key) && Number(event.key) <= maxStars) nextRating = Number(event.key);
                if (nextRating !== null) {
                  event.preventDefault();
                  onRatingChange?.(nextRating);
                }
              }}
              aria-label={t("stars.starAria", { count: starValue })}
              aria-checked={rating === starValue}
              role="radio"
            >
              <Star
                className={cn(
                  iconSize,
                  "transition-colors",
                  isFilled
                    ? "fill-amber-400 text-amber-400"
                    : "fill-transparent text-muted-foreground/40",
                )}
              />
            </button>
          );
        }

        return (
          <div key={starValue} className="relative inline-flex items-center">
            {isHalf ? (
              <div className="relative">
                <Star
                  className={cn(
                    iconSize,
                    "fill-transparent text-muted-foreground/30",
                  )}
                />
                <div className="absolute inset-0 overflow-hidden w-1/2">
                  <Star className={cn(iconSize, "fill-amber-400 text-amber-400")} />
                </div>
              </div>
            ) : (
              <Star
                className={cn(
                  iconSize,
                  isFilled
                    ? "fill-amber-400 text-amber-400"
                    : "fill-transparent text-muted-foreground/30",
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
