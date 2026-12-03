"use client";

import { UrlSelect } from "@/components/data/url-select";

/** The `/berufsschulen` select, in the URL: `standort` (ÜK-Standort id). */
export function SchoolFiltersBar({ locations }: { locations: { id: string; name: string }[] }) {
  return (
    <>
      <UrlSelect
        param="standort"
        label="ÜK-Standort"
        allLabel="Alle ÜK-Standorte"
        options={locations.map((location) => ({ value: location.id, label: location.name }))}
        className="w-52"
      />
    </>
  );
}
