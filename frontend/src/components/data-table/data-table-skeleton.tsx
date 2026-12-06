"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/utils/cn";
import {
  DATA_TABLE_DEFAULT_ACTIONS_WIDTH,
  DATA_TABLE_DEFAULT_ROW_HEIGHT,
  type DataTableContentLines,
} from "./data-table-layout";

type DataTableSkeletonProps = {
  className?: string;
  columnCount?: number;
  filterCount?: number;
  rowCount?: number;
  showActions?: boolean;
  showHeader?: boolean;
  showPagination?: boolean;
  showToolbar?: boolean;
};

export function DataTableSkeleton({
  className,
  columnCount = 6,
  filterCount = 3,
  rowCount = 10,
  showActions = true,
  showHeader = true,
  showPagination = true,
  showToolbar = true,
}: DataTableSkeletonProps) {
  const t = useTranslations("common.dataTable");
  return (
    <section
      className={cn(
        "grid h-full min-h-0 min-w-0 grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden",
        className,
      )}
      aria-busy="true"
      aria-label={t("loadingTable")}
    >
      {showToolbar ? (
        <div className="shrink-0 border-b border-border p-4 md:p-5">
          <div className="grid gap-2">
            <Skeleton className="h-6 w-56" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Skeleton className="h-10 w-full sm:w-[360px]" />
            {Array.from({ length: filterCount }, (_, index) => (
              <Skeleton className="h-10 w-28" key={index} />
            ))}
            <Skeleton className="h-10 w-28" />
            <div className="flex gap-2 sm:ml-auto">
              <Skeleton className="h-10 w-28" />
              <Skeleton className="h-10 w-36" />
            </div>
          </div>
        </div>
      ) : null}

      <div className="scrollbar-gutter-stable min-h-0 overflow-y-scroll overflow-x-auto">
        <DataTableRowsSkeleton
          columnCount={columnCount}
          rowCount={rowCount}
          showActions={showActions}
          showHeader={showHeader}
        />
      </div>

      {showPagination ? (
        <div className="z-20 flex justify-end gap-2 border-t border-border bg-background px-4 py-3">
          <Skeleton className="h-10 w-16" />
          <Skeleton className="h-10 w-10" />
          <Skeleton className="h-10 w-24" />
          <Skeleton className="h-10 w-10" />
        </div>
      ) : null}
    </section>
  );
}

type DataTableRowsSkeletonProps = {
  columnCount: number;
  rowCount: number;
  showActions?: boolean;
  showHeader?: boolean;
};

type DataTableSkeletonColumn = {
  className?: string;
  lines?: DataTableContentLines;
  minWidth?: number;
  skeleton?: ReactNode;
  width?: number | string;
};

export function DataTableImageCellSkeleton({
  showText = true,
  shape = "square",
  textLines = 1,
}: {
  showText?: boolean;
  shape?: "square" | "circle";
  textLines?: DataTableContentLines;
}) {
  return (
    <div
      className="flex min-w-0 items-center gap-3"
      data-slot="data-table-image-skeleton"
    >
      <Skeleton
        className={cn(
          "size-10 shrink-0",
          shape === "circle" ? "rounded-full" : "rounded",
        )}
      />
      {showText ? (
        <div className="min-w-0 flex-1 space-y-1">
          {Array.from({ length: textLines }, (_, index) => (
            <Skeleton
              className={index ? "h-4 w-1/2" : "h-4 w-3/4"}
              key={index}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function DataTableRowsSkeleton({
  columnCount,
  rowCount,
  showActions = true,
  showHeader = true,
}: DataTableRowsSkeletonProps) {
  const totalColumns = columnCount + (showActions ? 1 : 0);

  return (
    <Table className="min-w-[980px]">
      {showHeader ? (
        <TableHeader>
          <TableRow>
            {Array.from({ length: totalColumns }, (_, index) => (
              <TableHead
                className={cn(
                  "sticky top-0 z-20 bg-[#f8fafc]",
                  showActions &&
                    index === totalColumns - 1 &&
                    "sticky right-0 z-30 whitespace-nowrap text-right",
                )}
                key={index}
              >
                <Skeleton
                  className={cn(
                    "h-4 max-w-[80%]",
                    showActions && index === totalColumns - 1 ? "w-12" : "w-20",
                  )}
                />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
      ) : null}
      <TableBody>
        <DataTableBodySkeletonRows
          columnCount={columnCount}
          rowCount={rowCount}
          showActions={showActions}
        />
      </TableBody>
    </Table>
  );
}

export function DataTableBodySkeletonRows({
  columnCount,
  columns,
  rowCount,
  showActions = true,
  actionsWidth = DATA_TABLE_DEFAULT_ACTIONS_WIDTH,
  rowHeight = DATA_TABLE_DEFAULT_ROW_HEIGHT,
}: Omit<DataTableRowsSkeletonProps, "columnCount" | "showHeader"> & {
  columnCount?: number;
  columns?: DataTableSkeletonColumn[];
  actionsWidth?: number;
  rowHeight?: number;
}) {
  const skeletonColumns: DataTableSkeletonColumn[] =
    columns ?? Array.from({ length: columnCount ?? 0 }, () => ({}));

  return (
    <>
      {Array.from({ length: rowCount }, (_, rowIndex) => (
        <TableRow key={rowIndex} style={{ height: rowHeight }}>
          {skeletonColumns.map((column, columnIndex) => (
            <TableCell
              className={cn("min-w-0 overflow-hidden", column.className)}
              key={columnIndex}
              style={{
                width: column.width,
                minWidth: column.minWidth,
              }}
            >
              {column.skeleton ?? (
                <div className="space-y-1">
                  {Array.from({ length: column.lines ?? 1 }, (_, index) => (
                    <Skeleton
                      className={index ? "h-4 w-1/2" : "h-4 w-3/4"}
                      key={index}
                    />
                  ))}
                </div>
              )}
            </TableCell>
          ))}
          {showActions ? (
            <TableCell
              className="sticky right-0 z-10 whitespace-nowrap bg-background text-right"
              style={{ width: actionsWidth, minWidth: actionsWidth }}
            >
              <div className="inline-flex w-max items-center justify-end">
                <Skeleton className="size-8" />
              </div>
            </TableCell>
          ) : null}
        </TableRow>
      ))}
    </>
  );
}
