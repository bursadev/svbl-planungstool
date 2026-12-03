import Link from "next/link";
import {
  ActiveBadge,
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  LinkRow,
  SortableHead,
} from "@/components/data";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import type { Location } from "@/lib/api/locations";
import { LANGUAGE_LABELS } from "@/lib/labels";
import { UkBadge } from "./uk-badge";
import { ReviewBadge, ReviewHead } from "@/components/review/review-badge";

const COLUMNS = 5;

/** The `/standorte` list; every row links to the detail page. */
export function LocationsTable({ locations }: { locations: Location[] }) {
  return (
    <DataTable fill>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <SortableHead sortKey="name" defaultSort="name">
            Standort
          </SortableHead>
          <DataTableHead>Sprachregion</DataTableHead>
          <DataTableHead className="text-right">Räume</DataTableHead>
          <DataTableHead>Status</DataTableHead>
          <ReviewHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {locations.length === 0 ? (
          <DataTableEmpty colSpan={COLUMNS}>Keine Standorte gefunden.</DataTableEmpty>
        ) : (
          locations.map((location) => {
            const href = `/standorte/${location.id}`;
            return (
              <LinkRow key={location.id} href={href}>
                <DataTableCell className="max-w-md">
                  <div className="flex items-center gap-2">
                    <Link
                      href={href}
                      className="truncate font-medium outline-none hover:underline focus-visible:underline"
                    >
                      {location.name}
                    </Link>
                    {location.hostsUk ? <UkBadge /> : null}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">{location.code}</div>
                </DataTableCell>
                <DataTableCell>{LANGUAGE_LABELS[location.languageRegion]}</DataTableCell>
                <DataTableCell className="text-right font-mono tabular-nums">{location.rooms.length}</DataTableCell>
                <DataTableCell>
                  <ActiveBadge active={location.active} />
                </DataTableCell>
                <DataTableCell>
                  <ReviewBadge type="location" id={location.id} review={location.review} label={`${location.code} ${location.name}`} />
                </DataTableCell>
              </LinkRow>
            );
          })
        )}
      </TableBody>
    </DataTable>
  );
}
