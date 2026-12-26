"use client";

import { useEffect, useCallback, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Box,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Plus,
  Search,
  Ban,
  Pencil,
  Trash2,
  X,
  Clock,
  RefreshCw,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { ApiResult } from "@/services/api-error";
import type {
  OwnerCalendarQuery,
  OwnerCalendarResponse,
  OwnerUpcomingItem,
} from "@/lib/validations/owner-calendar";
import {
  getOwnerCalendarAction,
  getOwnerUpcomingAction,
  updateOwnerCalendarBlockAction,
  getOwnerCalendarBlockAction,
} from "@/services/actions/owner-calendar-actions";
import {
  createOwnInventoryCalendarBlockAction,
  deleteOwnInventoryCalendarBlockAction,
} from "@/services/actions/inventory-actions";
import { useOwnerCalendarRealtime } from "@/hooks/use-owner-calendar-realtime";
import {
  TimelineCategoryFilter,
  type TimelineCategory,
} from "./timeline-category-filter";
import { TimelineGrid } from "./timeline-grid";
import { TimelineGridSkeleton } from "./timeline-skeleton";
import {
  TIMELINE_ROOT_CLASS,
  TIMELINE_PANELS_CLASS,
  TIMELINE_SCROLL_CLASS,
} from "./timeline-layout";
import { TimelineEventDetails } from "./timeline-event-details";
import { TimelineBlockDrawer } from "./timeline-block-drawer";
import { FormDrawer } from "@/components/forms/form-drawer";
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/utils/cn";
import {
  mapOwnerCalendar,
  getTimelineAssetLabel,
  mapCalendarEntry,
  findTimelineAsset,
  type TimelineContext,
  type TimelineAsset,
  type TimelineEquipment,
  type TimelineEvent,
  type TimelineBlockEvent,
  type TimelineBlockDraft,
} from "./timeline-model";
import {
  formatTimelineDate,
  navigateTimeline,
  timelineDayDifference,
  timelineRange,
  type TimelineMode,
  type TimelineScale,
} from "./timeline-dates";
import {
  TimelineLegend,
  TimelineMiniCalendar,
  TimelineUpcoming,
} from "./timeline-sidebar";

const SELECT_CLASS =
  "h-10 min-w-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition-colors focus:border-primary";

const STATUS_TO_API = {
  available: "Available",
  rented: "Rental",
  blocked: "Blocked",
  unavailable: "Unavailable",
} as const;

export function EquipmentTimeline({
  initialToday,
  initialParams,
  initialResult,
  embedded = false,
  categories = [],
}: {
  initialToday: string;
  initialParams: OwnerCalendarQuery;
  initialResult?: ApiResult<OwnerCalendarResponse>;
  embedded?: boolean;
  categories?: TimelineCategory[] | Promise<TimelineCategory[]>;
}) {
  const t = useTranslations("own.products.timeline");
  const tPage = useTranslations("common.pagination");
  const locale = useLocale();
  const [params, setParams] = useState(initialParams);
  const [scale, setScale] = useState<TimelineScale>("week");
  const [mode, setMode] = useState<TimelineMode>("equipment");
  const [query, setQuery] = useState(initialParams.q ?? "");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [selectedContext, setSelectedContext] =
    useState<TimelineContext | null>(null);
  const [drawerMode, setDrawerMode] = useState<"details" | "upcoming" | null>(
    null,
  );
  const [blockEditor, setBlockEditor] = useState<{
    assetId?: string;
    block?: TimelineBlockEvent;
    groups?: TimelineEquipment[];
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TimelineBlockEvent | null>(
    null,
  );
  const [deletePending, setDeletePending] = useState(false);
  const deleteLock = useRef(false);
  const [upcomingPage, setUpcomingPage] = useState(1);
  const [pendingUpcoming, setPendingUpcoming] = useState<string | null>(null);
  const lookupSequence = useRef(0);
  const anchor = params.snapshotDate;
  const category = params.categoryId ?? "all";
  const status =
    Object.entries(STATUS_TO_API).find(
      ([, value]) => value === params.status,
    )?.[0] ?? "all";
  const [miniMonth, setMiniMonth] = useState(initialToday.slice(0, 7));
  const result = useQuery({
    queryKey: ["owner-calendar", params],
    queryFn: async () => {
      const response = await getOwnerCalendarAction(params);
      if (!response.success) throw response.error;
      return response;
    },
    initialData:
      JSON.stringify(params) === JSON.stringify(initialParams)
        ? initialResult
        : undefined,
    placeholderData: (previous) => (previous?.success ? previous : undefined),
    staleTime: Infinity,
    retry: false,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const data = result.data?.success ? result.data.data : undefined;
  const loadError =
    result.data && !result.data.success
      ? result.data.error.message
      : result.isError
        ? result.error &&
          typeof result.error === "object" &&
          "message" in result.error &&
          typeof result.error.message === "string"
          ? result.error.message
          : t("loadError")
        : null;
  const groups = data?.groups;
  const { equipmentGroups, events } = useMemo(
    () => mapOwnerCalendar(groups ? { groups } : undefined),
    [groups],
  );
  const assetSerials = useMemo(
    () =>
      new Map(
        equipmentGroups.flatMap((equipment) =>
          equipment.assets.map((asset) => [asset.id, asset.serial] as const),
        ),
      ),
    [equipmentGroups],
  );
  const selectedEvent = selectedContext?.event ?? null;
  const { refresh: refreshCalendar } = useOwnerCalendarRealtime(
    params,
    initialToday,
  );
  const upcomingResult = useQuery({
    queryKey: ["owner-calendar-upcoming", upcomingPage],
    queryFn: () => getOwnerUpcomingAction(upcomingPage, 20),
    enabled: drawerMode === "upcoming",
    staleTime: Infinity,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const upcomingData = upcomingResult.data?.success
    ? upcomingResult.data.data
    : undefined;
  useEffect(() => {
    if (query.trim() === (params.q ?? "")) return;
    const timer = setTimeout(
      () =>
        setParams((current) => ({
          ...current,
          q: query.trim() || undefined,
          page: 1,
        })),
      300,
    );
    return () => clearTimeout(timer);
  }, [query, params.q]);
  const range = { start: params.from, end: params.to };
  const gridScale: TimelineScale = data
    ? data.from === data.to
      ? "day"
      : timelineDayDifference(data.from, data.to) === 6
        ? "week"
        : "month"
    : scale;
  const counts = embedded
    ? data?.days.find((day) => day.date === data.snapshotDate)?.counts
    : data?.statistics;
  const hasFilters = Boolean(params.categoryId || params.status || params.q);
  const inventoryEmpty = Boolean(
    data &&
    (data.statistics.total === 0 ||
      (params.listingId && !hasFilters && data.totalCount === 0)),
  );
  const allAssets = equipmentGroups.flatMap((equipment) => equipment.assets);
  const totalPages = Math.max(
    1,
    Math.ceil((data?.totalCount ?? 0) / params.pageSize),
  );

  function setCategory(value: string) {
    setParams((current) => ({
      ...current,
      categoryId: value === "all" ? undefined : value,
      page: 1,
    }));
  }
  function setStatus(value: string) {
    setParams((current) => ({
      ...current,
      status: STATUS_TO_API[value as keyof typeof STATUS_TO_API],
      page: 1,
    }));
  }
  const focusDate = useCallback(
    (date: string, nextScale = scale) => {
      const period = timelineRange(date, nextScale);
      setParams((current) => ({
        ...current,
        from: period.start,
        to: period.end,
        snapshotDate: date,
        page: 1,
      }));
      setMiniMonth(date.slice(0, 7));
    },
    [scale],
  );
  const toggleGroup = useCallback(
    (id: string) => {
      if (mode !== "equipment") {
        setMode("equipment");
        setCollapsed(
          new Set(
            equipmentGroups
              .filter((equipment) => equipment.id !== id)
              .map((equipment) => equipment.id),
          ),
        );
        return;
      }
      setCollapsed((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [mode, equipmentGroups],
  );
  const toggleAllGroups = useCallback(
    () =>
      setCollapsed((current) =>
        equipmentGroups.some((equipment) => !current.has(equipment.id))
          ? new Set(equipmentGroups.map((equipment) => equipment.id))
          : new Set(),
      ),
    [equipmentGroups],
  );
  const blockAsset = useCallback(
    (assetId: string) => setBlockEditor({ assetId }),
    [],
  );
  const selectGridDate = useCallback(
    (date: string, drillDown = false) => {
      focusDate(date, drillDown ? "day" : undefined);
      if (drillDown) setScale("day");
      setMode("equipment");
    },
    [focusDate],
  );
  const viewEvent = useCallback(
    (event: TimelineEvent) => {
      lookupSequence.current++;
      const item = findTimelineAsset(event.assetId, equipmentGroups);
      if (!item) return;
      setPendingUpcoming(null);
      setSelectedContext({ ...item, event });
      setDrawerMode("details");
    },
    [equipmentGroups],
  );
  function clearFilters() {
    setQuery("");
    setParams((current) => ({
      ...current,
      categoryId: undefined,
      status: undefined,
      q: undefined,
      page: 1,
    }));
  }
  async function saveBlock(
    draft: TimelineBlockDraft,
  ): Promise<ApiResult<unknown>> {
    const request = {
      startDate: draft.startDate,
      endDate: draft.endDate,
      reason: draft.reason,
      note: draft.note,
    };
    const saved = blockEditor?.block
      ? await updateOwnerCalendarBlockAction(
          draft.assetId,
          blockEditor.block.id,
          { ...request, expectedVersion: blockEditor.block.version },
        )
      : await createOwnInventoryCalendarBlockAction(draft.assetId, request);
    if (saved.success) {
      setBlockEditor(null);
      setCollapsed(new Set());
      refreshCalendar();
      toast.success(t(blockEditor?.block ? "updatedBlock" : "createdBlock"));
    }
    return saved;
  }
  function editBlock(block: TimelineBlockEvent) {
    if (!selectedContext || block.to < initialToday) return;
    setDrawerMode(null);
    setBlockEditor({
      block,
      groups: [
        { ...selectedContext.equipment, assets: [selectedContext.asset] },
      ],
    });
  }
  async function reloadEditor() {
    if (!blockEditor?.block) return;
    const response = await getOwnerCalendarBlockAction(
      blockEditor.block.assetId,
      blockEditor.block.id,
    );
    if (!response.success) {
      toast.error(response.error.message);
      return;
    }
    if (!response.data) {
      setBlockEditor(null);
      refreshCalendar();
      toast.info(t("blockMissing"));
      return;
    }
    const entry = mapCalendarEntry(response.data);
    if (entry.kind === "blocked")
      setBlockEditor((current) =>
        current ? { ...current, block: entry } : null,
      );
    refreshCalendar();
  }
  async function deleteBlock() {
    if (!deleteTarget || deleteLock.current) return;
    deleteLock.current = true;
    setDeletePending(true);
    try {
      const removed = await deleteOwnInventoryCalendarBlockAction(
        deleteTarget.assetId,
        deleteTarget.id,
        deleteTarget.version,
      );
      if (removed.success) {
        setDeleteTarget(null);
        setDrawerMode(null);
        setSelectedContext(null);
        refreshCalendar();
        toast.success(t("deletedBlock"));
      } else {
        toast.error(removed.error.message);
        if (
          removed.error.code === "STALE_INVENTORY_WRITE" ||
          removed.error.status === 404
        ) {
          setDeleteTarget(null);
          setDrawerMode(null);
          refreshCalendar();
        }
      }
    } catch {
      toast.error(t("deleteError"));
    } finally {
      deleteLock.current = false;
      setDeletePending(false);
    }
  }
  const viewUpcoming = useCallback(
    async (item: OwnerUpcomingItem) => {
      const sequence = ++lookupSequence.current;
      setPendingUpcoming(`${item.assetId}:${item.id}`);
      try {
        let event: TimelineEvent;
        if (item.type === "CalendarBlock") {
          const block = await getOwnerCalendarBlockAction(
            item.assetId,
            item.id,
          );
          if (sequence !== lookupSequence.current) return;
          if (!block.success) {
            toast.error(block.error.message);
            return;
          }
          if (!block.data) {
            toast.info(t("blockMissing"));
            refreshCalendar();
            return;
          }
          event = mapCalendarEntry(block.data);
        } else
          event = {
            id: item.id,
            assetId: item.assetId,
            kind: "rented",
            from: item.startDate,
            to: item.endDate,
            reference: item.order?.subOrderCode ?? "",
            order: item.order,
          };
        if (sequence !== lookupSequence.current) return;
        const known = findTimelineAsset(item.assetId, equipmentGroups);
        const asset: TimelineAsset = known?.asset ?? {
          id: item.assetId,
          code: item.assetCode,
          serial: null,
          acceptingBookings: true,
          suspensionReason: null,
          listingActive: true,
        };
        const equipment: TimelineEquipment = known?.equipment ?? {
          id: item.listingId,
          name: item.listingName,
          model: "",
          icon: "equipment",
          thumbnailUrl: null,
          totalCount: 1,
          matchedCount: 1,
          pageComplete: false,
          assets: [asset],
        };
        setSelectedContext({ event, asset, equipment });
        setDrawerMode("details");
      } catch {
        if (sequence === lookupSequence.current) toast.error(t("loadError"));
      } finally {
        if (sequence === lookupSequence.current) setPendingUpcoming(null);
      }
    },
    [equipmentGroups, refreshCalendar, t],
  );

  const rangeTitle =
    scale === "day"
      ? formatTimelineDate(anchor, locale, {
          weekday: "long",
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })
      : scale === "month"
        ? formatTimelineDate(range.start, locale, {
            month: "long",
            year: "numeric",
          })
        : `${formatTimelineDate(range.start, locale)} – ${formatTimelineDate(range.end, locale, { day: "2-digit", month: "2-digit", year: "numeric" })}`;
  const stats = [
    { label: t("stats.total"), value: counts?.total, Icon: Box },
    {
      label: t("stats.available"),
      value: counts?.available,
      Icon: CircleCheck,
    },
    { label: t("stats.occupied"), value: counts?.rental, Icon: CalendarDays },
    { label: t("stats.blocked"), value: counts?.blocked, Icon: Ban },
    { label: t("stats.unavailable"), value: counts?.unavailable, Icon: Clock },
  ];
  return (
    <div className={TIMELINE_ROOT_CLASS} data-testid="equipment-timeline">
      <header className="mb-5 flex shrink-0 flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            {embedded ? (
              <h2 className="text-base font-semibold">{t("productTitle")}</h2>
            ) : (
              <h1 className="text-xl font-semibold tracking-tight">
                {t("title")}
              </h1>
            )}
          </div>
          <p className="mt-1.5 text-sm text-slate-500">
            {t(embedded ? "productDescription" : "description")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={refreshCalendar}
            disabled={result.isFetching}
          >
            <RefreshCw
              className={cn("size-4", result.isFetching && "animate-spin")}
            />
            {t("reload")}
          </Button>
          <Button
            className="shrink-0"
            disabled={!allAssets.length || result.isFetching}
            onClick={() => setBlockEditor({})}
            size="sm"
          >
            <Plus className="size-4" />
            {t("addBlock")}
          </Button>
        </div>
      </header>
      {loadError ? (
        <div
          role="alert"
          className="mb-3 flex flex-wrap items-center gap-3 text-sm text-error"
        >
          <span>{loadError}</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void result.refetch()}
          >
            {t("reload")}
          </Button>
        </div>
      ) : null}
      <div className={TIMELINE_PANELS_CLASS}>
        <div className="flex min-h-0 min-w-0 flex-col">
          <dl
            className="mb-4 grid shrink-0 grid-cols-2 gap-3 md:grid-cols-5"
            aria-label={`${t("today")} · ${formatTimelineDate(anchor, locale)}`}
          >
            {stats.map(({ label, value, Icon }, index) => (
              <div
                className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3.5 shadow-2xs"
                key={label}
              >
                <Icon
                  aria-hidden="true"
                  className="hidden size-6 shrink-0 text-primary sm:block"
                />
                <div className="min-w-0">
                  <dt className="text-sm leading-5 text-slate-500">{label}</dt>
                  <dd className="mt-1 flex items-baseline gap-2 text-2xl font-semibold leading-7 tabular-nums">
                    {value ?? "—"}
                    {index === 1 && counts ? (
                      <span className="text-sm font-normal text-slate-400">
                        {counts?.total && value != null
                          ? Math.round((value / counts.total) * 100)
                          : 0}
                        %
                      </span>
                    ) : null}
                  </dd>
                </div>
              </div>
            ))}
          </dl>
          <section
            className="flex min-h-0 min-w-0 flex-col rounded-xl border border-slate-200 bg-white shadow-2xs lg:flex-1"
            aria-label={t("timelineLabel")}
          >
            <div className="shrink-0 space-y-3 border-b border-slate-200 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div
                  className="inline-flex max-w-full rounded-lg border border-slate-200 bg-slate-50 p-1"
                  role="tablist"
                  aria-label={t("timelineLabel")}
                >
                  {(["equipment", "model", "overview"] as TimelineMode[]).map(
                    (item) => (
                      <button
                        aria-selected={mode === item}
                        className={cn(
                          "min-h-8 cursor-pointer whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                          mode === item
                            ? "outline outline-1 -outline-offset-1 outline-primary text-hover-accent-foreground shadow-sm"
                            : "text-slate-500 hover:text-slate-800",
                        )}
                        key={item}
                        onClick={() => setMode(item)}
                        role="tab"
                        type="button"
                      >
                        {t(`mode.${item}`)}
                      </button>
                    ),
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {!embedded ? (
                    <>
                      <TimelineCategoryFilter
                        categories={categories}
                        value={category}
                        onChange={setCategory}
                      />
                    </>
                  ) : null}
                  <select
                    aria-label={t("statusLabel")}
                    className={cn(SELECT_CLASS, "w-44")}
                    onChange={(event) => setStatus(event.target.value)}
                    value={status}
                  >
                    <option value="all">{t("allStatuses")}</option>
                    {(
                      ["available", "rented", "blocked", "unavailable"] as const
                    ).map((item) => (
                      <option key={item} value={item}>
                        {t(`status.${item}`)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <div className="inline-flex gap-1">
                    <Button
                      aria-label={t("previous")}
                      className="size-8 rounded-full"
                      onClick={() =>
                        focusDate(navigateTimeline(anchor, scale, -1))
                      }
                      size="icon"
                      variant="secondary"
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <Button
                      aria-label={t("next")}
                      className="size-8 rounded-full"
                      onClick={() =>
                        focusDate(navigateTimeline(anchor, scale, 1))
                      }
                      size="icon"
                      variant="secondary"
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                  <label className="relative inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md px-1 text-sm font-semibold capitalize">
                    <span>{rangeTitle}</span>
                    <CalendarDays className="size-4 shrink-0 text-slate-400" />
                    <input
                      aria-label={t("selectDate")}
                      className="absolute inset-0 w-full cursor-pointer opacity-0"
                      onChange={(event) => {
                        if (event.target.value) focusDate(event.target.value);
                      }}
                      type="date"
                      value={anchor}
                    />
                  </label>
                  <button
                    className="min-h-8 cursor-pointer rounded-md px-2 text-sm text-slate-500 hover:bg-slate-50 hover:text-primary"
                    onClick={() => focusDate(initialToday)}
                    type="button"
                  >
                    {t("today")}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-44">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      aria-label={t("searchLabel")}
                      maxLength={200}
                      className={cn(SELECT_CLASS, "h-9 w-full pl-8 pr-7")}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder={t("search")}
                      value={query}
                    />
                    {query ? (
                      <button
                        aria-label={t("clearFilters")}
                        className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400"
                        onClick={() => setQuery("")}
                        type="button"
                      >
                        <X className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
                  <div
                    className="inline-flex rounded-lg bg-slate-100 p-1"
                    role="group"
                    aria-label={t("period")}
                  >
                    {(["day", "week", "month"] as TimelineScale[]).map(
                      (item) => (
                        <button
                          aria-pressed={scale === item}
                          className={cn(
                            "min-h-7 cursor-pointer rounded-md px-3 py-1 text-sm font-medium transition-colors",
                            scale === item
                              ? "bg-white text-primary shadow-sm"
                              : "text-slate-500 hover:text-slate-800",
                          )}
                          key={item}
                          onClick={() => {
                            setScale(item);
                            focusDate(anchor, item);
                          }}
                          type="button"
                        >
                          {t(`scale.${item}`)}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div
              className={TIMELINE_SCROLL_CLASS}
              aria-busy={result.isFetching || undefined}
              aria-label={t("timelineLabel")}
              data-testid="timeline-scroll"
              role="region"
              tabIndex={0}
            >
              {result.isPending ? (
                <div role="status" aria-label={t("loadingCalendar")}>
                  <span className="sr-only">{t("loadingCalendar")}</span>
                  <TimelineGridSkeleton />
                </div>
              ) : loadError && !data ? (
                <div className="grid min-h-64 place-items-center px-4 text-sm text-muted-foreground">
                  {t("loadErrorTitle")}
                </div>
              ) : data && data.totalCount > 0 ? (
                <TimelineGrid
                  equipmentGroups={equipmentGroups}
                  events={events}
                  days={data.days}
                  from={data.from}
                  to={data.to}
                  anchor={data.snapshotDate}
                  totalCount={data.totalCount}
                  initialToday={initialToday}
                  scale={gridScale}
                  mode={mode}
                  collapsed={collapsed}
                  inert={result.isPlaceholderData}
                  onToggleGroup={toggleGroup}
                  onToggleAll={toggleAllGroups}
                  onBlockAsset={blockAsset}
                  onSelectDate={selectGridDate}
                  onViewEvent={viewEvent}
                />
              ) : (
                <EmptyState
                  action={
                    inventoryEmpty ? undefined : (
                      <Button
                        onClick={clearFilters}
                        size="sm"
                        variant="secondary"
                      >
                        {t("clearFilters")}
                      </Button>
                    )
                  }
                  className="min-h-80 [&_[data-slot=empty-media]]:bg-transparent"
                  description={t(
                    inventoryEmpty
                      ? "noEquipmentDescription"
                      : "emptyDescription",
                  )}
                  title={t(inventoryEmpty ? "noEquipmentTitle" : "emptyTitle")}
                />
              )}
            </div>
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-3.5 py-2.5 text-sm text-slate-500">
              <span>
                {t("pageAssets", {
                  count: allAssets.length,
                  total: data?.totalCount ?? 0,
                })}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label={t("pageSize")}
                  className={cn(SELECT_CLASS, "h-8")}
                  value={params.pageSize}
                  disabled={result.isFetching}
                  onChange={(event) =>
                    setParams((current) => ({
                      ...current,
                      pageSize: Number(event.target.value),
                      page: 1,
                    }))
                  }
                >
                  {[20, 50, 100].map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
                <Button
                  aria-label={tPage("previous")}
                  size="icon"
                  variant="secondary"
                  disabled={params.page <= 1 || result.isFetching}
                  onClick={() =>
                    setParams((current) => ({
                      ...current,
                      page: current.page - 1,
                    }))
                  }
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <span>
                  {tPage("pageOf", {
                    page: data?.page ?? params.page,
                    total: totalPages,
                  })}
                </span>
                <Button
                  aria-label={tPage("next")}
                  size="icon"
                  variant="secondary"
                  disabled={params.page >= totalPages || result.isFetching}
                  onClick={() =>
                    setParams((current) => ({
                      ...current,
                      page: current.page + 1,
                    }))
                  }
                >
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </footer>
          </section>
        </div>
        <aside
          className="hidden min-h-0 space-y-4 overflow-y-auto xl:block"
          aria-label={t("legend")}
        >
          <TimelineMiniCalendar
            anchor={anchor}
            from={range.start}
            month={miniMonth}
            onMonthChange={setMiniMonth}
            onSelect={focusDate}
            to={range.end}
            today={initialToday}
          />
          <TimelineLegend />
          <TimelineUpcoming
            assetSerials={assetSerials}
            items={data?.upcoming.items ?? []}
            total={data?.upcoming.totalCount ?? 0}
            pendingId={pendingUpcoming}
            onSelect={viewUpcoming}
            onViewAll={() => {
              setUpcomingPage(1);
              setDrawerMode("upcoming");
            }}
          />
        </aside>
      </div>
      <FormDrawer
        className="detail-view sm:max-w-lg"
        description={
          drawerMode === "details" && selectedEvent
            ? selectedEvent.reference
            : undefined
        }
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            {drawerMode === "details" && selectedEvent?.kind === "blocked" ? (
              <>
                <Button
                  className="mr-auto text-error"
                  onClick={() => setDeleteTarget(selectedEvent)}
                  size="sm"
                  variant="secondary"
                >
                  <Trash2 className="size-4" />
                  {t("deleteBlock")}
                </Button>
                <Button
                  disabled={selectedEvent.to < initialToday}
                  onClick={() => editBlock(selectedEvent)}
                  size="sm"
                >
                  <Pencil className="size-4" />
                  {t("editBlock")}
                </Button>
              </>
            ) : null}
            <Button
              onClick={() => setDrawerMode(null)}
              size="sm"
              variant="secondary"
            >
              {t("close")}
            </Button>
          </div>
        }
        onOpenChange={(open) => {
          if (!open) {
            lookupSequence.current++;
            setPendingUpcoming(null);
            setDrawerMode(null);
          }
        }}
        open={drawerMode !== null}
        title={t(drawerMode === "upcoming" ? "upcoming" : "eventDetails")}
      >
        {drawerMode === "details" && selectedContext ? (
          <TimelineEventDetails context={selectedContext} />
        ) : (
          <div className="space-y-4">
            {upcomingResult.isPending ? (
              <p role="status">{t("loadingCalendar")}</p>
            ) : null}
            {(upcomingResult.data && !upcomingResult.data.success) ||
            upcomingResult.isError ? (
              <div role="alert">
                <p className="text-sm text-error">
                  {upcomingResult.data && !upcomingResult.data.success
                    ? upcomingResult.data.error.message
                    : t("loadError")}
                </p>
                <Button
                  onClick={() => void upcomingResult.refetch()}
                  variant="secondary"
                >
                  {t("reload")}
                </Button>
              </div>
            ) : null}
            <TimelineUpcoming
              assetSerials={assetSerials}
              items={upcomingData?.items ?? []}
              total={upcomingData?.totalCount ?? 0}
              pendingId={pendingUpcoming}
              onSelect={viewUpcoming}
            />
            <div className="flex items-center justify-end gap-2">
              <Button
                disabled={upcomingPage <= 1 || upcomingResult.isFetching}
                aria-label={tPage("previous")}
                size="icon"
                variant="secondary"
                onClick={() => setUpcomingPage((page) => page - 1)}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span>
                {tPage("pageOf", {
                  page: upcomingPage,
                  total: Math.max(
                    1,
                    Math.ceil((upcomingData?.totalCount ?? 0) / 20),
                  ),
                })}
              </span>
              <Button
                disabled={
                  upcomingPage * 20 >= (upcomingData?.totalCount ?? 0) ||
                  upcomingResult.isFetching
                }
                aria-label={tPage("next")}
                size="icon"
                variant="secondary"
                onClick={() => setUpcomingPage((page) => page + 1)}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
        )}
      </FormDrawer>
      {blockEditor ? (
        <TimelineBlockDrawer
          key={
            blockEditor.block
              ? `${blockEditor.block.id}:${blockEditor.block.version}`
              : "new"
          }
          equipmentGroups={blockEditor.groups ?? equipmentGroups}
          today={initialToday}
          anchor={anchor}
          assetId={blockEditor.assetId}
          block={blockEditor.block}
          onClose={() => setBlockEditor(null)}
          onSave={saveBlock}
          onReload={reloadEditor}
        />
      ) : null}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteTarget(null);
        }}
        title={t("deleteBlockTitle")}
        description={
          deleteTarget
            ? t("deleteBlockDescription", {
                code: selectedContext
                  ? getTimelineAssetLabel(
                      selectedContext.asset,
                      t("serialUnavailable"),
                    )
                  : "—",
                from: formatTimelineDate(deleteTarget.from, locale),
                to: formatTimelineDate(deleteTarget.to, locale),
              })
            : ""
        }
        confirmLabel={t("deleteBlock")}
        isSubmitting={deletePending}
        onConfirm={() => void deleteBlock()}
        variant="danger"
        icon={<Trash2 className="size-5" />}
      />
    </div>
  );
}
