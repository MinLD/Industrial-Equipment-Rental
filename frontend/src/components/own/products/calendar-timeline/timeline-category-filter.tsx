"use client";

import { Suspense, use } from "react";
import { useTranslations } from "next-intl";

export type TimelineCategory = { id: string; name: string };
type Props = {
  categories: TimelineCategory[] | Promise<TimelineCategory[]>;
  value: string;
  onChange: (value: string) => void;
};
function CategorySelect({
  options,
  value,
  onChange,
  loading = false,
}: Omit<Props, "categories"> & {
  options: TimelineCategory[];
  loading?: boolean;
}) {
  const t = useTranslations("own.products.timeline");
  return (
    <select
      aria-label={t("categoryLabel")}
      aria-busy={loading || undefined}
      disabled={loading}
      className="h-10 w-44 min-w-0 cursor-pointer rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none transition-colors focus:border-primary disabled:opacity-60"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      <option value="all">{t("allCategories")}</option>
      {options.map((category) => (
        <option key={category.id} value={category.id}>
          {category.name}
        </option>
      ))}
    </select>
  );
}
function CategoryOptions({ categories, ...props }: Props) {
  const options = Array.isArray(categories) ? categories : use(categories);
  return <CategorySelect {...props} options={options} />;
}
export function TimelineCategoryFilter(props: Props) {
  return (
    <Suspense
      fallback={
        <CategorySelect
          value={props.value}
          onChange={props.onChange}
          options={[]}
          loading
        />
      }
    >
      <CategoryOptions {...props} />
    </Suspense>
  );
}
