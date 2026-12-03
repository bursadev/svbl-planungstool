import Link from "next/link";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead } from "@/components/data/data-table";
import { LinkRow } from "@/components/data/link-row";
import { SortableHead } from "@/components/data/sortable-head";
import { StatusDot } from "@/components/data/status-dot";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import type { ApprenticeRow } from "@/lib/api/apprentices";
import { APPRENTICE_STATUS_LABELS } from "@/lib/labels";
import { APPRENTICE_STATUS_TONES } from "./labels";
import { ReviewBadge, ReviewHead } from "@/components/review/review-badge";

const dash = <span className="text-muted-foreground">–</span>;

type ApprenticesTableProps = {
  apprentices: ApprenticeRow[];
  /** Column heads sort the list through `?sortierung=` (the paged `/lernende` list); off elsewhere. */
  sortable?: boolean;
  /** On a class page: the Berufsschule and Klasse columns would repeat the page title. */
  inClass?: boolean;
};

/** The Lernende list; every row links to the Lernende/r's detail page. */
export function ApprenticesTable({ apprentices, sortable = false, inClass = false }: ApprenticesTableProps) {
  const columns = inClass ? 4 : 6;
  const head = (sortKey: string, label: string) =>
    sortable ? (
      <SortableHead sortKey={sortKey} defaultSort="name">
        {label}
      </SortableHead>
    ) : (
      <DataTableHead>{label}</DataTableHead>
    );
  return (
    <DataTable fill={!inClass}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {head("name", "Name")}
          {head("cohort", "Jahrgang")}
          {inClass ? null : (
            <>
              {head("school", "Berufsschule")}
              <DataTableHead>Klasse</DataTableHead>
            </>
          )}
          <DataTableHead>Status</DataTableHead>
          <ReviewHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {apprentices.length === 0 ? (
          <DataTableEmpty colSpan={columns}>Keine Lernenden gefunden.</DataTableEmpty>
        ) : (
          apprentices.map((apprentice) => {
            const href = `/lernende/${apprentice.id}`;
            return (
              <LinkRow key={apprentice.id} href={href}>
                <DataTableCell className="max-w-xs">
                  <Link
                    href={href}
                    className="truncate font-medium outline-none hover:underline focus-visible:underline"
                  >
                    {apprentice.lastName}, {apprentice.firstName}
                  </Link>
                </DataTableCell>
                <DataTableCell>{apprentice.cohort.label}</DataTableCell>
                {inClass ? null : (
                  <>
                    {/* Full names run to 70 characters: wrap instead of cutting them off. */}
                    <DataTableCell className="min-w-56 whitespace-normal">
                      {apprentice.vocationalSchool.name}
                    </DataTableCell>
                    <DataTableCell className="font-mono">{apprentice.schoolClass?.code ?? dash}</DataTableCell>
                  </>
                )}
                <DataTableCell>
                  <StatusDot
                    tone={APPRENTICE_STATUS_TONES[apprentice.status]}
                    label={APPRENTICE_STATUS_LABELS[apprentice.status]}
                  />
                </DataTableCell>
                <DataTableCell>
                  <ReviewBadge type="apprentice" id={apprentice.id} review={apprentice.review} label={`${apprentice.lastName} ${apprentice.firstName}`} />
                </DataTableCell>
              </LinkRow>
            );
          })
        )}
      </TableBody>
    </DataTable>
  );
}
