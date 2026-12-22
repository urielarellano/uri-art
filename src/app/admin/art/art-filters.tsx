"use client";

import { useRouter } from "next/navigation";
import type { ArtFilters } from "@/lib/admin-art";

type Props = {
  filters: ArtFilters;
  series: { id: string; title: string }[];
  /** "2026-12", newest first. */
  months: string[];
};

/** Filter the admin art grid by kind, series and month. Changing one reloads the grid. */
export function ArtFiltersBar({ filters, series, months }: Props) {
  const router = useRouter();
  const set = (change: Partial<ArtFilters>) => {
    const next = { ...filters, ...change };
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(next)) if (value) params.set(key, value);
    router.replace(params.size ? `/admin/art?${params}` : "/admin/art");
  };
  const active = Boolean(filters.category || filters.series || filters.year || filters.month);
  // Picking a month also shows its year.
  const year = filters.year || filters.month.slice(0, 4);
  const years = [...new Set(months.map((month) => month.slice(0, 4)))];
  const monthsShown = year ? months.filter((month) => month.startsWith(year)) : months;
  const small = "field min-w-0 py-1.5 text-sm";

  return (
    <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-4">
      <select value={filters.category} onChange={(e) => set({ category: e.target.value as ArtFilters["category"] })} aria-label="Finished or sketch" className={small}>
        <option value="">Finished and sketches</option>
        <option value="finished">Finished</option>
        <option value="sketch">Sketches</option>
      </select>
      <select value={filters.series} onChange={(e) => set({ series: e.target.value })} aria-label="Series" className={small}>
        <option value="">Any series</option>
        {series.map((s) => (
          <option key={s.id} value={s.id}>
            {s.title}
          </option>
        ))}
      </select>
      <select
        value={year}
        // A different year drops a month that belongs to another one.
        onChange={(e) => set({ year: e.target.value, month: e.target.value && filters.month.startsWith(e.target.value) ? filters.month : "" })}
        aria-label="Year"
        className={small}
      >
        <option value="">Any year</option>
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
      <select value={filters.month} onChange={(e) => set({ month: e.target.value })} aria-label="Month" className={small}>
        <option value="">Any month</option>
        {monthsShown.map((month) => (
          <option key={month} value={month}>
            {monthName(month, !year)}
          </option>
        ))}
      </select>
      {active && (
        <button type="button" onClick={() => router.replace("/admin/art")} className="justify-self-start text-sm text-neutral-500 underline underline-offset-4 hover:text-neutral-900">
          Clear filters
        </button>
      )}
    </div>
  );
}

/** "2026-12" → "December 2026" (or just "December" when the year is already chosen). */
function monthName(month: string, withYear: boolean) {
  return new Intl.DateTimeFormat("en-US", { month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
}
