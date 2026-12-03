"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import { FileUpIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/form";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead } from "@/components/data/data-table";
import { LinkRow } from "@/components/data/link-row";
import { ResetFilters } from "@/components/data/reset-filters";
import { SearchInput } from "@/components/data/search-input";
import { SectionHeader } from "@/components/data/section-header";
import { UrlSelect, type UrlSelectOption } from "@/components/data/url-select";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api/request";
import { deleteEmptySchoolClasses, type SchoolClass } from "@/lib/api/vocational-schools";
import { ApprenticeImportDialog } from "./apprentice-import-dialog";
import { formatClassDays } from "./labels";
import { SchoolClassDialog } from "./school-class-dialog";

/** Value of the Jahrgang filter for classes without learners (old classes from the import). */
export const WITHOUT_LEARNERS = "ohne";

/** Classes of one Jahrgang, or of none. */
export type ClassGroup = { key: string; label: string; classes: SchoolClass[] };

type SchoolClassesPanelProps = {
  schoolId: string;
  /** The classes left after the URL filters, grouped by Jahrgang (newest first, «Ohne Lernende» last). */
  groups: ClassGroup[];
  /** Number of classes of the school before filtering. */
  total: number;
  /** Jahrgang filter options, including «Ohne Lernende». */
  cohortOptions: UrlSelectOption[];
  /** Planners and admins: import, create and clean up. */
  canEdit: boolean;
  /** All Jahrgänge, newest first, for the import. */
  cohorts: { id: string; label: string }[];
  /** Classes of the school without any Lernende. */
  emptyCount: number;
};

/**
 * Section «Klassen» of a Berufsschule: search by code, filter by Jahrgang, grouped by Jahrgang.
 * Every row opens the class page (school days, learners, edit and delete live there).
 */
export function SchoolClassesPanel({
  schoolId,
  groups,
  total,
  cohortOptions,
  canEdit,
  cohorts,
  emptyCount,
}: SchoolClassesPanelProps) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [importing, setImporting] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  async function deleteEmpty() {
    try {
      const { deleted } = await deleteEmptySchoolClasses(schoolId);
      toast.success(`${deleted} Klassen ohne Lernende gelöscht`);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  const shown = groups.reduce((sum, group) => sum + group.classes.length, 0);

  return (
    <section className="flex flex-col gap-3">
      <SectionHeader
        title="Klassen"
        count={total}
        actions={
          canEdit ? (
            <>
              {emptyCount > 0 ? (
                <Button variant="ghost" size="sm" onClick={() => setCleaning(true)}>
                  <Trash2Icon data-icon="inline-start" />
                  Klassen ohne Lernende löschen
                  <span className="font-mono tabular-nums">{emptyCount}</span>
                </Button>
              ) : null}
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
          param="jahrgang"
          label="Jahrgang"
          allLabel="Alle Jahrgänge"
          options={cohortOptions}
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
      <ConfirmDialog
        open={cleaning}
        onOpenChange={setCleaning}
        title={`${emptyCount} Klassen ohne Lernende löschen?`}
        description="Klassen, denen keine Lernenden zugeordnet sind (auch keine ausgetretenen), werden mit ihren Schultagen dauerhaft gelöscht. Der Verlauf hält jede gelöschte Klasse fest."
        confirmLabel="Löschen"
        onConfirm={deleteEmpty}
      />
    </section>
  );
}
