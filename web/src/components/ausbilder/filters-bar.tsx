"use client";

import { UrlSelect, type UrlSelectOption } from "@/components/data/url-select";
import { EMPLOYMENT_TYPE_LABELS, LANGUAGES, LANGUAGE_LABELS } from "@/lib/labels";
import type { LocationOption } from "./options";

const LANGUAGE_OPTIONS: UrlSelectOption[] = LANGUAGES.map((value) => ({ value, label: LANGUAGE_LABELS[value] }));
const EMPLOYMENT_OPTIONS: UrlSelectOption[] = Object.entries(EMPLOYMENT_TYPE_LABELS).map(([value, label]) => ({
  value,
  label,
}));
const VALIDITY_OPTIONS: UrlSelectOption[] = [
  { value: "gueltig", label: "Gültig" },
  { value: "laeuft_ab", label: "Läuft ab" },
  { value: "abgelaufen", label: "Abgelaufen" },
];

type FiltersBarProps = {
  qualifications: { id: string; name: string }[];
  locations: LocationOption[];
};

/**
 * The `/ausbilder` selects, all in the URL: `qualifikation`, `gueltigkeit`, `sprache`, `standort`
 * and `anstellung`. The page reads them back and maps them onto the API query.
 */
export function FiltersBar({ qualifications, locations }: FiltersBarProps) {
  return (
    <>
      <UrlSelect
        param="qualifikation"
        label="Qualifikation"
        allLabel="Alle Qualifikationen"
        options={qualifications.map((q) => ({ value: q.id, label: q.name }))}
        className="w-56"
      />
      <UrlSelect param="gueltigkeit" label="Gültigkeit" allLabel="Jede Gültigkeit" options={VALIDITY_OPTIONS} />
      <UrlSelect param="sprache" label="Sprache" allLabel="Alle Sprachen" options={LANGUAGE_OPTIONS} />
      <UrlSelect
        param="standort"
        label="Standort"
        allLabel="Alle Standorte"
        options={locations.map((location) => ({ value: location.id, label: location.name }))}
      />
      <UrlSelect param="anstellung" label="Anstellung" allLabel="Alle Anstellungen" options={EMPLOYMENT_OPTIONS} />
    </>
  );
}
