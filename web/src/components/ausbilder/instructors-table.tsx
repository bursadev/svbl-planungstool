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
import { InitialsAvatar } from "@/components/data/initials-avatar";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import type { InstructorRow } from "@/lib/api/instructors";
import { EMPLOYMENT_TYPE_LABELS } from "@/lib/labels";
import { LanguageBadges } from "./language-badges";
import { QualificationChips } from "./qualification-chip";
import { ReviewBadge, ReviewHead } from "@/components/review/review-badge";

const COLUMNS = 7;

/** The `/ausbilder` list (archived = inactive); every row links to the Ausbilder's detail page. No bulk actions. */
export function InstructorsTable({ instructors }: { instructors: InstructorRow[] }) {
  return (
    <DataTable fill>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <SortableHead sortKey="name" defaultSort="name">
            Name
          </SortableHead>
          <SortableHead sortKey="employmentType" defaultSort="name">
            Anstellung
          </SortableHead>
          <SortableHead sortKey="location" defaultSort="name">
            Standort
          </SortableHead>
          <DataTableHead>Sprachen</DataTableHead>
          <DataTableHead>Qualifikationen</DataTableHead>
          <DataTableHead>Status</DataTableHead>
          <ReviewHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {instructors.length === 0 ? (
          <DataTableEmpty colSpan={COLUMNS}>Keine Ausbilder gefunden.</DataTableEmpty>
        ) : (
          instructors.map((instructor) => {
            const href = `/ausbilder/${instructor.id}`;
            const name = `${instructor.firstName} ${instructor.lastName}`;
            return (
              <LinkRow key={instructor.id} href={href}>
                <DataTableCell className="max-w-xs">
                  <div className="flex items-center gap-2.5">
                    <InitialsAvatar name={name} />
                    <div className="min-w-0">
                      <Link
                        href={href}
                        className="block truncate font-medium outline-none hover:underline focus-visible:underline"
                      >
                        {name}
                      </Link>
                      {instructor.email ? (
                        <div className="truncate text-xs text-muted-foreground">{instructor.email}</div>
                      ) : null}
                    </div>
                  </div>
                </DataTableCell>
                <DataTableCell>{EMPLOYMENT_TYPE_LABELS[instructor.employmentType]}</DataTableCell>
                <DataTableCell className="max-w-48 truncate">
                  {instructor.homeLocation.name}
                  {instructor.locations.length > 1 ? (
                    <span
                      className="ms-1.5 font-mono text-xs text-muted-foreground tabular-nums"
                      title={instructor.locations
                        .slice(1)
                        .map((location) => location.name)
                        .join(", ")}
                    >
                      +{instructor.locations.length - 1}
                    </span>
                  ) : null}
                </DataTableCell>
                <DataTableCell>
                  <LanguageBadges languages={instructor.languages} />
                </DataTableCell>
                <DataTableCell className="max-w-md">
                  <QualificationChips qualifications={instructor.qualifications} />
                </DataTableCell>
                <DataTableCell>
                  <ActiveBadge active={instructor.status === "active"} />
                </DataTableCell>
                <DataTableCell>
                  <ReviewBadge type="instructor" id={instructor.id} review={instructor.review} label={`${instructor.lastName} ${instructor.firstName}`} />
                </DataTableCell>
              </LinkRow>
            );
          })
        )}
      </TableBody>
    </DataTable>
  );
}
