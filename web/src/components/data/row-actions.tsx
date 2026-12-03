"use client";

import { Fragment, type ComponentProps, type MouseEvent } from "react";
import { MoreHorizontalIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DataTableCell, DataTableHead } from "./data-table";

/**
 * Whether a click on a table row is meant for the row itself: not for a control inside it, not from a
 * portaled menu or dialog (React bubbles those to the row too), and not the end of a text selection.
 */
export function isRowClick(event: MouseEvent<HTMLTableRowElement>): boolean {
  if (event.defaultPrevented) return false;
  const target = event.target as HTMLElement;
  if (!event.currentTarget.contains(target)) return false;
  if (target.closest("a, button, input, select, textarea, label, [role=menuitem]")) return false;
  return !window.getSelection()?.toString();
}

type EditRowProps = ComponentProps<typeof TableRow> & { onOpen: () => void };

/** Stammdaten row without a detail page: a click opens its edit dialog (the «Bearbeiten» of its menu). */
export function EditRow({ onOpen, className, onClick, ...props }: EditRowProps) {
  return (
    <TableRow
      className={cn("cursor-pointer", className)}
      onClick={(event) => {
        onClick?.(event);
        if (isRowClick(event)) onOpen();
      }}
      {...props}
    />
  );
}

export type RowAction = {
  label: string;
  onSelect: () => void;
  /** Shown in red after a separator, e.g. «Löschen». */
  destructive?: boolean;
  disabled?: boolean;
};

type RowActionsProps = {
  /** How the row is named for screen readers: «Aktionen für {label}». */
  label: string;
  actions: (RowAction | false | null | undefined)[];
};

/** The «…» menu that ends every Stammdaten row; destructive actions come last, after a separator. */
export function RowActions({ label, actions }: RowActionsProps) {
  const items = actions.filter((a): a is RowAction => Boolean(a));
  const regular = items.filter((a) => !a.destructive);
  const destructive = items.filter((a) => a.destructive);
  return (
    <DataTableCell className="w-0 py-1.5 text-right">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Aktionen für ${label}`}>
            <MoreHorizontalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {regular.map((action) => (
            <DropdownMenuItem key={action.label} disabled={action.disabled} onSelect={action.onSelect}>
              {action.label}
            </DropdownMenuItem>
          ))}
          {destructive.map((action, i) => (
            <Fragment key={action.label}>
              {i === 0 && regular.length ? <DropdownMenuSeparator /> : null}
              <DropdownMenuItem variant="destructive" disabled={action.disabled} onSelect={action.onSelect}>
                {action.label}
              </DropdownMenuItem>
            </Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </DataTableCell>
  );
}

/** Header of the menu column. */
export function RowActionsHead() {
  return (
    <DataTableHead className="w-0">
      <span className="sr-only">Aktionen</span>
    </DataTableHead>
  );
}
