"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatSchoolYear } from "@/lib/format";

type SchoolYearSelectProps = {
  /** Start year of the selected school year (2026 for «2026/27»). */
  value: number;
  onChange: (value: number) => void;
  /** Start years offered, in display order. */
  years: number[];
  id?: string;
  className?: string;
};

/** Picks a school year, shown as «2026/27» and stored as its start year. */
export function SchoolYearSelect({ value, onChange, years, id, className }: SchoolYearSelectProps) {
  return (
    <Select value={String(value)} onValueChange={(next) => onChange(Number(next))}>
      <SelectTrigger id={id} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {years.map((year) => (
          <SelectItem key={year} value={String(year)} className="font-mono tabular-nums">
            {formatSchoolYear(year)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
