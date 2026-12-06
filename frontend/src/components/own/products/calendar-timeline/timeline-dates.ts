export type TimelineScale = "day" | "week" | "month";
export type TimelineMode = "equipment" | "model" | "overview";

export function addTimelineDays(date: string, amount: number) {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + amount);
  return value.toISOString().slice(0, 10);
}

export function timelineDayDifference(from: string, to: string) {
  return Math.round(
    (Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) /
      86400000,
  );
}

export function timelineWeekStart(date: string) {
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  return addTimelineDays(date, -((weekday + 6) % 7));
}

export function timelineRange(anchor: string, scale: TimelineScale) {
  const start =
    scale === "week"
      ? timelineWeekStart(anchor)
      : scale === "month"
        ? `${anchor.slice(0, 7)}-01`
        : anchor;
  const count =
    scale === "month"
      ? new Date(
          Date.UTC(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)), 0),
        ).getUTCDate()
      : scale === "week"
        ? 7
        : 1;
  return {
    start,
    end: addTimelineDays(start, count - 1),
    dates: Array.from({ length: count }, (_, index) =>
      addTimelineDays(start, index),
    ),
  };
}

export function formatTimelineDate(
  date: string,
  locale: string,
  options: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit" },
) {
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "vi-VN", {
    ...options,
    timeZone: "UTC",
  }).format(new Date(`${date}T12:00:00Z`));
}

export function navigateTimeline(
  anchor: string,
  scale: TimelineScale,
  direction: number,
) {
  if (scale === "month") {
    const date = new Date(`${anchor.slice(0, 7)}-01T12:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + direction);
    return date.toISOString().slice(0, 10);
  }
  return addTimelineDays(anchor, direction * (scale === "week" ? 7 : 1));
}
