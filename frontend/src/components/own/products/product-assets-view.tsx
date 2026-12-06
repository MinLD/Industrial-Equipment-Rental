"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  DataTable,
  TableAction,
  type DataTableColumn,
} from "@/components/data-table";
import { DataTableImageCellSkeleton } from "@/components/data-table/data-table-skeleton";
import { AvatarWithSkeleton } from "@/components/ui/avatar-with-skeleton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ClickToCopy } from "@/components/ui/click-to-copy";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSearchParams } from "next/navigation";
import { getIntlLocale } from "@/i18n/locales";
import type { ApiResult } from "@/services/api-error";
import type {
  DataTableFetchParams,
  DataTableFetchResult,
} from "@/types/data-table";
import type { EquipmentListing, InventoryAsset } from "@/types/inventory";
import { ProductAssetDrawer } from "./product-asset-drawer";
import type { ProductPageActions } from "./product-management-types";

type ProductAssetsFilterParams = {
  productId?: string;
  acceptingBookings?: boolean;
};

type ProductAssetsViewProps = {
  actions: ProductPageActions;
  initialProducts: EquipmentListing[];
  fixedProduct?: EquipmentListing;
};

export function ProductAssetsView({
  actions,
  initialProducts,
  fixedProduct,
}: ProductAssetsViewProps) {
  const t = useTranslations("own");
  const locale = useLocale();
  const intlLocale = getIntlLocale(locale);
  const searchParams = useSearchParams();
  const queryProductId = searchParams.get("productId") ?? "";

  const getProductName = useCallback(
    (product: EquipmentListing) =>
      product.name?.trim() ||
      product.model?.trim() ||
      t("common.unnamedProduct"),
    [t],
  );

  const formatDate = useCallback(
    (value: string | null | undefined) => {
      if (!value) return "—";
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return "—";
      return new Intl.DateTimeFormat(intlLocale, {
        dateStyle: "short",
        timeStyle: "short",
        timeZone: "Asia/Ho_Chi_Minh",
      }).format(date);
    },
    [intlLocale],
  );

  const [revision, setRevision] = useState(0);
  const [activeAsset, setActiveAsset] = useState<InventoryAsset | null>(null);
  const [drawerMode, setDrawerMode] = useState<"create" | "view" | "edit">(
    "view",
  );
  const [isAssetDrawerOpen, setIsAssetDrawerOpen] = useState(false);
  const [createForProductId, setCreateForProductId] = useState<string>(
    fixedProduct?.id ?? "",
  );
  const [currentFilterProductId, setCurrentFilterProductId] = useState<string>(
    fixedProduct
      ? fixedProduct.id
      : queryProductId && initialProducts.some((p) => p.id === queryProductId)
        ? queryProductId
        : "",
  );
  const [isPickProductOpen, setIsPickProductOpen] = useState(false);
  const [selectedProductForCreate, setSelectedProductForCreate] =
    useState<string>(initialProducts[0]?.id ?? "");

  const tableRefreshRef = useRef<(() => void) | null>(null);

  const productMap = useMemo(
    () => new Map(initialProducts.map((p) => [p.id, p])),
    [initialProducts],
  );

  const columns: DataTableColumn<InventoryAsset>[] = useMemo(
    () => [
      {
        cell: (asset) => {
          const prod = productMap.get(asset.equipmentListingId);
          const name = prod ? getProductName(prod) : "—";
          return (
            <div className="flex min-w-0 items-center gap-3">
              <AvatarWithSkeleton
                alt={name}
                className="size-10 shrink-0 rounded border border-border"
                fallback={name.slice(0, 2).toUpperCase() || "SP"}
                fallbackClassName="rounded bg-muted text-xs font-bold text-foreground"
                imageClassName="rounded object-contain"
                loading="lazy"
                src={prod?.thumbnailUrl}
              />
              <div className="min-w-0">
                <span
                  className="block truncate font-semibold text-foreground"
                  title={name}
                >
                  {name}
                </span>
                {prod?.model ? (
                  <span className="block truncate text-xs text-muted-foreground">
                    {t("common.model")}: {prod.model}
                  </span>
                ) : null}
              </div>
            </div>
          );
        },
        header: t("products.assetsView.columns.product"),
        truncate: true,
        id: "product",
        lines: 2,
        skeleton: <DataTableImageCellSkeleton textLines={2} />,
        minWidth: 220,
        width: 280,
      },
      {
        cell: (asset) => (
          <ClickToCopy
            className="font-mono font-semibold text-foreground"
            text={asset.assetCode || "—"}
          />
        ),
        header: t("products.assetsView.columns.assetCode"),
        truncate: true,
        id: "assetCode",
        width: 170,
      },
      {
        cell: (asset) =>
          asset.serialNumber ? (
            <ClickToCopy
              className="font-mono text-muted-foreground"
              text={asset.serialNumber}
            />
          ) : (
            <span className="italic text-xs text-muted-foreground">
              {t("products.assetsView.columns.noSerial")}
            </span>
          ),
        header: t("products.assetsView.columns.serialNumber"),
        truncate: true,
        id: "serialNumber",
        width: 170,
      },
      {
        cell: (asset) => (
          <span className="font-medium tabular-nums">
            {asset.manufactureYear ?? "—"}
          </span>
        ),
        header: t("products.assetsView.columns.manufactureYear"),
        id: "manufactureYear",
        width: 140,
      },
      {
        cell: (asset) => (
          <Badge variant={asset.acceptingBookings ? "success" : "warning"}>
            {asset.acceptingBookings
              ? t("products.assetsView.bookingStatus.accepting")
              : t("products.assetsView.bookingStatus.paused")}
          </Badge>
        ),
        header: t("products.assetsView.columns.acceptingBookings"),
        minWidth: 240,
        id: "acceptingBookings",
        width: 240,
      },
      {
        cell: (asset) => (
          <span className="whitespace-nowrap font-medium text-muted-foreground">
            {formatDate(asset.createdAt)}
          </span>
        ),
        header: t("products.assetsView.columns.createdAt"),
        id: "createdAt",
        width: 170,
      },
      {
        cell: (asset) => (
          <span className="whitespace-nowrap font-medium text-muted-foreground">
            {formatDate(asset.updatedAt)}
          </span>
        ),
        header: t("products.assetsView.columns.updatedAt"),
        id: "updatedAt",
        width: 170,
      },
    ],
    [productMap, getProductName, formatDate, t],
  );

  const fetchAssetsData = useCallback(
    async (
      params: DataTableFetchParams<ProductAssetsFilterParams>,
    ): Promise<ApiResult<DataTableFetchResult<InventoryAsset>>> => {
      const filters = params.filters ?? {};
      const targetProductId = filters.productId;

      if (targetProductId) {
        const result = await actions.fetchAssets(targetProductId, params);
        if (!result.success) return result;

        let filtered = result.data.data;
        if (filters.acceptingBookings !== undefined) {
          filtered = filtered.filter(
            (a) => a.acceptingBookings === filters.acceptingBookings,
          );
        }

        return {
          success: true,
          data: {
            data: filtered,
            totalItems:
              filters.acceptingBookings !== undefined
                ? filtered.length
                : result.data.totalItems,
          },
        };
      }

      // If "Tất cả sản phẩm", fetch from all products and combine
      const results = await Promise.all(
        initialProducts.map((p) =>
          actions.fetchAssets(p.id, {
            keyword: params.keyword,
            page: 1,
            pageSize: 100,
          }),
        ),
      );

      let allAssets: InventoryAsset[] = [];
      for (const res of results) {
        if (res.success && Array.isArray(res.data.data)) {
          allAssets.push(...res.data.data);
        }
      }

      if (filters.acceptingBookings !== undefined) {
        allAssets = allAssets.filter(
          (a) => a.acceptingBookings === filters.acceptingBookings,
        );
      }

      if (params.keyword?.trim()) {
        const kw = params.keyword.trim().toLowerCase();
        allAssets = allAssets.filter(
          (a) =>
            a.serialNumber?.toLowerCase().includes(kw) ||
            a.assetCode?.toLowerCase().includes(kw),
        );
      }

      const page = params.page || 1;
      const pageSize = params.pageSize || 20;
      const start = (page - 1) * pageSize;
      const paged = allAssets.slice(start, start + pageSize);

      return {
        success: true,
        data: {
          data: paged,
          totalItems: allAssets.length,
        },
      };
    },
    [actions, initialProducts],
  );

  function handleOpenCreate(currentProductId?: string) {
    const targetId = currentProductId || fixedProduct?.id;
    if (targetId) {
      setCreateForProductId(targetId);
      setActiveAsset(null);
      setDrawerMode("create");
      setIsAssetDrawerOpen(true);
      return;
    }

    if (initialProducts.length === 1 && initialProducts[0]) {
      setCreateForProductId(initialProducts[0].id);
      setActiveAsset(null);
      setDrawerMode("create");
      setIsAssetDrawerOpen(true);
      return;
    }

    setIsPickProductOpen(true);
  }

  function handleConfirmPickProduct() {
    if (!selectedProductForCreate) return;
    setIsPickProductOpen(false);
    setCreateForProductId(selectedProductForCreate);
    setActiveAsset(null);
    setDrawerMode("create");
    setIsAssetDrawerOpen(true);
  }

  function handleViewAsset(asset: InventoryAsset) {
    setCreateForProductId(asset.equipmentListingId);
    setActiveAsset(asset);
    setDrawerMode("edit");
    setIsAssetDrawerOpen(true);
  }

  function handleAssetChanged() {
    setRevision((prev) => prev + 1);
    tableRefreshRef.current?.();
  }

  const activeProductName = useMemo(() => {
    const prod = productMap.get(createForProductId);
    return prod
      ? getProductName(prod)
      : t("products.assetsView.defaultProductName");
  }, [createForProductId, productMap, getProductName, t]);

  return (
    <div className="flex h-full min-w-0 flex-col overflow-hidden bg-background">
      <DataTable<InventoryAsset, ProductAssetsFilterParams>
        bodyClassName="min-h-[260px]"
        className="h-full"
        columns={
          fixedProduct ? columns.filter((col) => col.id !== "product") : columns
        }
        csvColumns={[
          {
            header: t("products.assetsView.columns.product"),
            value: (asset) => {
              const p = productMap.get(asset.equipmentListingId);
              return p ? getProductName(p) : "";
            },
          },
          {
            header: t("products.assetsView.columns.assetCodeCsv"),
            value: (asset) => asset.assetCode || "",
          },
          {
            header: t("products.assetsView.columns.serialNumber"),
            value: (asset) => asset.serialNumber || "",
          },
          {
            header: t("products.assetsView.columns.manufactureYear"),
            value: "manufactureYear",
          },
          {
            header: t("products.assetsView.columns.acceptingBookingsCsv"),
            value: (asset) =>
              asset.acceptingBookings
                ? t("products.assetsView.bookingStatus.accepting")
                : t("products.assetsView.bookingStatus.paused"),
          },
          {
            header: t("products.assetsView.columns.createdAt"),
            value: (asset) => formatDate(asset.createdAt),
          },
          {
            header: t("products.assetsView.columns.updatedAt"),
            value: (asset) => formatDate(asset.updatedAt),
          },
        ]}
        csvFilename={t("products.assetsView.csvFilename")}
        description={
          fixedProduct
            ? t("products.assetsView.descriptionFixed", {
                name: getProductName(fixedProduct),
              })
            : t("products.assetsView.descriptionAll")
        }
        emptyState={t("products.assetsView.emptyState")}
        fetchData={fetchAssetsData}
        fetchDependencies={[revision]}
        getRowId={(asset) => asset.id}
        initialFilterParams={{
          productId: fixedProduct
            ? fixedProduct.id
            : queryProductId && productMap.has(queryProductId)
              ? queryProductId
              : undefined,
        }}
        initialPageSize={20}
        onRowDoubleClick={(asset) => {
          handleViewAsset(asset);
        }}
        pageSizeOptions={[10, 20, 50, 100]}
        renderFilters={({ filters, setFilters }) => (
          <>
            {!fixedProduct ? (
              <select
                aria-label={t("products.assetsView.filterProductAria")}
                className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-64"
                onChange={(event) => {
                  const val = event.target.value;
                  setCurrentFilterProductId(val);
                  setFilters({
                    ...filters,
                    productId: val || undefined,
                  });
                }}
                value={filters.productId ?? ""}
              >
                <option value="">{t("products.assetsView.allProducts")}</option>
                {initialProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {getProductName(p)}
                  </option>
                ))}
              </select>
            ) : null}
            <select
              aria-label={t("products.assetsView.filterBookingAria")}
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary sm:w-56"
              onChange={(event) => {
                setFilters({
                  ...filters,
                  acceptingBookings:
                    event.target.value === ""
                      ? undefined
                      : event.target.value === "true",
                });
              }}
              value={
                filters.acceptingBookings === undefined
                  ? ""
                  : String(filters.acceptingBookings)
              }
            >
              <option value="">
                {t("products.assetsView.allBookingStatuses")}
              </option>
              <option value="true">
                {t("products.assetsView.bookingStatus.accepting")}
              </option>
              <option value="false">
                {t("products.assetsView.bookingStatus.pausedFilter")}
              </option>
            </select>
          </>
        )}
        renderRowActions={(asset) => (
          <TableAction
            icon={Pencil}
            label={t("products.assetsView.viewAssetAria")}
            onClick={() => {
              handleViewAsset(asset);
            }}
          />
        )}
        renderToolbarActions={({ refresh }) => {
          tableRefreshRef.current = refresh;
          return (
            <Button
              onClick={() =>
                handleOpenCreate(currentFilterProductId || undefined)
              }
              type="button"
            >
              <Plus className="size-4" />
              {t("products.assetsView.addAsset")}
            </Button>
          );
        }}
        searchDebounceMs={300}
        searchPlaceholder={t("products.assetsView.searchPlaceholder")}
        title={t("products.assetsView.title")}
      />

      {/* Product Asset Drawer */}
      {isAssetDrawerOpen && createForProductId ? (
        <ProductAssetDrawer
          actions={actions}
          initialMode={drawerMode}
          onChanged={handleAssetChanged}
          onClose={() => {
            setIsAssetDrawerOpen(false);
            setActiveAsset(null);
          }}
          productId={createForProductId}
          productName={activeProductName}
          selectedAsset={activeAsset}
        />
      ) : null}

      {/* Pick Product Dialog when creating asset without filter */}
      <Dialog onOpenChange={setIsPickProductOpen} open={isPickProductOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {t("products.assetsView.pickDialog.title")}
            </DialogTitle>
            <DialogDescription>
              {t("products.assetsView.pickDialog.description")}
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <label
              className="mb-2 block text-xs font-semibold text-foreground"
              htmlFor="pick-product-select"
            >
              {t("products.assetsView.pickDialog.productLabel")}
            </label>
            <select
              className="h-10 w-full cursor-pointer rounded border border-input bg-background px-3 text-sm font-semibold text-foreground outline-none focus:border-primary"
              id="pick-product-select"
              onChange={(e) => setSelectedProductForCreate(e.target.value)}
              value={selectedProductForCreate}
            >
              {initialProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {getProductName(p)}
                </option>
              ))}
            </select>
          </div>

          <DialogFooter>
            <Button
              onClick={() => setIsPickProductOpen(false)}
              type="button"
              variant="secondary"
            >
              {t("common.cancel")}
            </Button>
            <Button
              disabled={!selectedProductForCreate}
              onClick={handleConfirmPickProduct}
              type="button"
            >
              {t("common.continue")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
