import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ResetFilters } from "./reset-filters";
import { SearchInput } from "./search-input";

type ListToolbarProps = {
  /** Placeholder (and accessible name) of the `?q=` search field. */
  search: string;
  /** Filter controls between the search and «Filter zurücksetzen». */
  children?: ReactNode;
  /** The page's primary action («… anlegen»), always at the right end of the row. */
  action?: ReactNode;
  className?: string;
};

/**
 * The one toolbar of every list: search, filters, reset, and the primary action on the right. Lists
 * use this instead of building the row themselves, so order and spacing stay the same everywhere.
 */
export function ListToolbar({ search, children, action, className }: ListToolbarProps) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <SearchInput placeholder={search} className="w-64" />
      {children}
      <ResetFilters />
      {action ? <div className="ms-auto flex items-center gap-2">{action}</div> : null}
    </div>
  );
}
