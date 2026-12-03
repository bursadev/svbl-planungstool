import type { ComponentProps, ReactNode } from "react";
import { Table, TableCell, TableHead, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { EmptyState } from "./empty-state";

type DataTableProps = ComponentProps<typeof Table> & {
  /**
   * The list of a Stammdaten page: the card takes the rest of the screen, its head stays put and only the
   * rows scroll (with a slim scrollbar). The page around it is held to one screen by the `data-fill-table`
   * rule in `globals.css`. Leave it off for tables inside detail pages, which scroll with the page.
   */
  fill?: boolean;
};

/**
 * Card-framed table: 12px head in sentence case, 13px cells, row padding from the `--cell-x` / `--cell-y`
 * tokens in `globals.css` (one place to tune the density of every list).
 * Compose with `TableHeader`, `TableBody` and `TableRow` from `@/components/ui/table`.
 */
export function DataTable({ className, fill, ...props }: DataTableProps) {
  return (
    <div
      data-fill-table={fill || undefined}
      className={cn(
        "overflow-hidden rounded-xl bg-card shadow-surface ring-1 ring-foreground/10",
        fill && [
          "flex min-h-56 flex-col",
          "[&>[data-slot=table-container]]:min-h-0 [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:overflow-auto [&>[data-slot=table-container]]:scrollbar-sleek",
          "[&_thead_tr]:border-b-0 [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-card [&_thead_th]:shadow-[inset_0_-1px_0_var(--color-border)]",
        ],
      )}
    >
      <Table className={cn("text-[13px]", className)} {...props} />
    </div>
  );
}

export function DataTableHead({ className, ...props }: ComponentProps<typeof TableHead>) {
  return (
    <TableHead
      className={cn(
        "h-auto px-(--cell-x) py-(--cell-y) text-xs font-medium text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function DataTableCell({ className, ...props }: ComponentProps<typeof TableCell>) {
  return <TableCell className={cn("px-(--cell-x) py-(--cell-y)", className)} {...props} />;
}

/** One full-width row with the empty-state text, e.g. «Keine Standorte gefunden.» */
export function DataTableEmpty({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={colSpan} className="p-0 whitespace-normal">
        <EmptyState>{children}</EmptyState>
      </TableCell>
    </TableRow>
  );
}
