"use client";

import type { ReactNode } from "react";
import { ArchiveFilter, CsvMenu, ResetFilters, SearchInput } from "@/components/data";

type CatalogToolbarProps = {
  /** API base path of the catalogue, e.g. `/device-types`; without it, no CSV menu. */
  basePath?: string;
  /** Plural for the CSV dialog: «Gerätetypen importieren». */
  plural?: string;
  searchPlaceholder: string;
  /** API filters of the current view, for «Gefilterte Ansicht exportieren». */
  filters: Record<string, string | undefined>;
  filtered: boolean;
  /** Show the archive filter; off for a catalogue without archiving. */
  archive?: boolean;
  /** The create button. */
  children: ReactNode;
};

/**
 * Toolbar of one Kataloge tab: search, archive filter and reset on the left, CSV menu and the
 * create button on the right (CSV and archive filter only where the catalogue has them). All tabs
 * share `?q=` and `?archiv=`, so a search filters every tab and the tab counts show the hits.
 */
export function CatalogToolbar({
  basePath,
  plural,
  searchPlaceholder,
  filters,
  filtered,
  archive = true,
  children,
}: CatalogToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput placeholder={searchPlaceholder} className="w-72" />
      {archive ? <ArchiveFilter /> : null}
      <ResetFilters />
      <div className="ms-auto flex items-center gap-2">
        {basePath && plural ? (
          <CsvMenu basePath={basePath} plural={plural} filters={filters} filtered={filtered} />
        ) : null}
        {children}
      </div>
    </div>
  );
}
