"use client";

import type { ReactNode } from "react";
import { ArchiveFilter, ResetFilters, SearchInput } from "@/components/data";

type CatalogToolbarProps = {
  searchPlaceholder: string;
  /** Show the archive filter; off for a catalogue without archiving. */
  archive?: boolean;
  /** The create button. */
  children: ReactNode;
};

/**
 * Toolbar of one Kataloge tab: search, archive filter and reset on the left, the create button on
 * the right. Each tab is its own route, so `?q=` and `?archiv=` belong to that tab.
 */
export function CatalogToolbar({ searchPlaceholder, archive = true, children }: CatalogToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SearchInput placeholder={searchPlaceholder} className="w-72" />
      {archive ? <ArchiveFilter /> : null}
      <ResetFilters />
      <div className="ms-auto flex items-center gap-2">{children}</div>
    </div>
  );
}
