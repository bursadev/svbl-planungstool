"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { FileUpIcon, PlusIcon } from "lucide-react";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead } from "@/components/data/data-table";
import { LinkRow } from "@/components/data/link-row";
import { ResetFilters } from "@/components/data/reset-filters";
import { SearchInput } from "@/components/data/search-input";
import { SectionHeader } from "@/components/data/section-header";
import { UrlSelect, type UrlSelectOption } from "@/components/data/url-select";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import type { SchoolClass } from "@/lib/api/vocational-schools";
import { ApprenticeImportDialog } from "./apprentice-import-dialog";
import { formatClassDays } from "./labels";
import { SchoolClassDialog } from "./school-class-dialog";

/** Value of the start-year filter for classes whose start year is not known (no Lernende yet). */
export const UNKNOWN_START = "unbekannt";

/** Classes of one start year (Lehrbeginn), or of an unknown one. */
export type ClassGroup = { key: string; label: string; classes: SchoolClass[] };

type SchoolClassesPanelProps = {
  schoolId: string;
  /** The classes left after the URL filters, grouped by start year (newest first, unknown last). */
  groups: ClassGroup[];
  /** Number of classes of the school before filtering. */
  total: number;
  /** Start-year filter options, including «unbekannt». */
  startYearOptions: UrlSelectOption[];
  /** Planners and admins: import and create. */
  canEdit: boolean;
  /** All Jahrgänge, newest first, for the import. */
  cohorts: { id: string; label: string }[];
};

/**
 * Section «Klassen» of a Berufsschule: search by code, filter and grouped by start year (Lehrbeginn).
 * Every row opens the class page (school days, learners, edit and delete live there).
 */
export function SchoolClassesPanel({
  schoolId,
  groups,
  total,
  startYearOptions,
  canEdit,
  cohorts,
}: SchoolClassesPanelProps) {
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);

  const shown = groups.reduce((sum, group) => sum + group.classes.length, 0);

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="Klassen"
        count={total}
        actions={
          canEdit ? (
            <>
              <Button variant="outline" size="sm" onClick={() => setCreating(true)}>
                <PlusIcon data-icon="inline-start" />
                Klasse anlegen
              </Button>
              <Button size="sm" onClick={() => setImporting(true)}>
                <FileUpIcon data-icon="inline-start" />
                Lernende importieren
              </Button>
            </>
          ) : null
        }
      />
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput placeholder="Klasse suchen" className="w-56" />
        <UrlSelect
          param="startjahr"
          label="Lehrbeginn"
          allLabel="Alle Startjahre"
          options={startYearOptions}
          className="w-48"
        />
        <ResetFilters />
      </div>

      <DataTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <DataTableHead>Klasse</DataTableHead>
            <DataTableHead>Schultage</DataTableHead>
            <DataTableHead className="text-right">Lernende</DataTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown === 0 ? (
            <DataTableEmpty colSpan={3}>
              {total === 0 ? "Noch keine Klassen erfasst." : "Keine Klassen gefunden."}
            </DataTableEmpty>
          ) : (
            groups.map((group) => (
              <Fragment key={group.key}>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableCell colSpan={3} className="py-1.5 text-xs font-medium text-muted-foreground">
                    {group.label}
                    <span className="ms-2 font-mono tabular-nums">{group.classes.length}</span>
                  </TableCell>
                </TableRow>
                {group.classes.map((schoolClass) => {
                  const href = `/berufsschulen/${schoolId}/klassen/${schoolClass.id}`;
                  const dayLines = formatClassDays(schoolClass.days);
                  return (
                    <LinkRow key={schoolClass.id} href={href}>
                      <DataTableCell>
                        <Link
                          href={href}
                          className="font-mono font-medium outline-none hover:underline focus-visible:underline"
                        >
                          {schoolClass.code}
                        </Link>
                      </DataTableCell>
                      <DataTableCell className="whitespace-normal">
                        {dayLines.length === 0 ? (
                          <span className="text-muted-foreground">keine</span>
                        ) : (
                          dayLines.map((line) => <div key={line}>{line}</div>)
                        )}
                      </DataTableCell>
                      <DataTableCell className="text-right font-mono tabular-nums">
                        {schoolClass.apprenticeCount}
                      </DataTableCell>
                    </LinkRow>
                  );
                })}
              </Fragment>
            ))
          )}
        </TableBody>
      </DataTable>

      <SchoolClassDialog open={creating} onOpenChange={setCreating} schoolId={schoolId} />
      <ApprenticeImportDialog open={importing} onOpenChange={setImporting} schoolId={schoolId} cohorts={cohorts} />
    </section>
  );
}
