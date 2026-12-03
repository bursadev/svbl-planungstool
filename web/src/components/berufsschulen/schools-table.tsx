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
import type { VocationalSchool } from "@/lib/api/vocational-schools";
import { LANGUAGE_LABELS } from "@/lib/format";

const COLUMNS = 6;

/**
 * The `/berufsschulen` list; every row links to the detail page, where a school is archived or
 * (unused) deleted. No bulk actions.
 */
export function SchoolsTable({ schools }: { schools: VocationalSchool[] }) {
  return (
    <DataTable>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <SortableHead sortKey="name" defaultSort="name">
            Schule
          </SortableHead>
          <DataTableHead>Sprache</DataTableHead>
          <SortableHead sortKey="location" defaultSort="name">
            ÜK-Standort
          </SortableHead>
          <DataTableHead className="text-right">Klassen</DataTableHead>
          <DataTableHead className="text-right">Lernende</DataTableHead>
          <DataTableHead>Status</DataTableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {schools.length === 0 ? (
          <DataTableEmpty colSpan={COLUMNS}>Keine Berufsschulen gefunden.</DataTableEmpty>
        ) : (
          schools.map((school) => {
            const href = `/berufsschulen/${school.id}`;
            return (
              <LinkRow key={school.id} href={href}>
                <DataTableCell className="min-w-64 whitespace-normal">
                  <Link href={href} className="font-medium outline-none hover:underline focus-visible:underline">
                    {school.name}
                  </Link>
                </DataTableCell>
                <DataTableCell>{LANGUAGE_LABELS[school.language]}</DataTableCell>
                <DataTableCell>{school.nearestLocation.name}</DataTableCell>
                <DataTableCell className="text-right font-mono tabular-nums">{school.classes.length}</DataTableCell>
                <DataTableCell className="text-right font-mono tabular-nums">{school.apprenticeCount}</DataTableCell>
                <DataTableCell>
                  <ActiveBadge active={school.active} />
                </DataTableCell>
              </LinkRow>
            );
          })
        )}
      </TableBody>
    </DataTable>
  );
}
