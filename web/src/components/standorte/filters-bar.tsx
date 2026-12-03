"use client";

import { UrlSelect, type UrlSelectOption } from "@/components/data/url-select";
import { LANGUAGES, LANGUAGE_LABELS } from "@/lib/labels";

const LANGUAGE_OPTIONS: UrlSelectOption[] = LANGUAGES.map((value) => ({ value, label: LANGUAGE_LABELS[value] }));
const UK_OPTIONS: UrlSelectOption[] = [
  { value: "ja", label: "Mit ÜK" },
  { value: "nein", label: "Ohne ÜK" },
];

/** The `/standorte` selects, both in the URL: `sprache`, `uek`. */
export function LocationFiltersBar() {
  return (
    <>
      <UrlSelect param="sprache" label="Sprachregion" allLabel="Alle Sprachen" options={LANGUAGE_OPTIONS} />
      <UrlSelect param="uek" label="ÜK" allLabel="ÜK und ohne" options={UK_OPTIONS} />
    </>
  );
}
