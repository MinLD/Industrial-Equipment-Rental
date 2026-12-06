export const DATA_TABLE_DEFAULT_COLUMN_WIDTH = 160;
export const DATA_TABLE_DEFAULT_ACTIONS_WIDTH = 128;
export const DATA_TABLE_DEFAULT_ROW_HEIGHT = 72;

export type DataTableContentLines = 1 | 2 | 3;

export function getDataTableRowHeight(
  columns: ReadonlyArray<{ lines?: DataTableContentLines }>,
) {
  if (columns.some((column) => column.lines === 3)) return 104;
  if (columns.some((column) => column.lines === 2)) return 80;
  return DATA_TABLE_DEFAULT_ROW_HEIGHT;
}
