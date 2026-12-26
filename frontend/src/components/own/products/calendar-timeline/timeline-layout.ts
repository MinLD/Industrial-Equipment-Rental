export const TIMELINE_ROOT_CLASS =
  "[--timeline-asset-width:180px] md:[--timeline-asset-width:260px] flex h-full min-h-0 min-w-0 flex-col overflow-y-auto bg-slate-50/50 px-4 py-5 text-sm text-slate-800 md:px-6";
export const TIMELINE_PANELS_CLASS =
  "grid min-h-min min-w-0 shrink-0 gap-5 lg:flex-1 xl:grid-cols-[minmax(0,1fr)_244px]";
// Long calendars scroll inside the grid without increasing its minimum panel height.
export const TIMELINE_SCROLL_CLASS =
  "h-[540px] min-w-0 shrink-0 overflow-auto scroll-pl-[var(--timeline-asset-width)] lg:h-96 lg:min-h-96 lg:flex-1 lg:[contain:size]";
