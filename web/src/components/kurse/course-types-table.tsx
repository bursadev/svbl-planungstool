"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead, SortableHead } from "@/components/data";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { deleteCourseType, type CourseType } from "@/lib/api/course-types";
import { KindBadge, TrackBadge } from "./course-badges";
import { CourseTypeDialog, type CourseTypeTab } from "./course-type-dialog";
import { formatDuration, formatModuleSlot } from "./labels";
import type { RequirementOptions } from "./requirements-fields";
import { ReviewBadge, ReviewHead } from "@/components/review/review-badge";

const COLUMNS = 8;

type CourseTypesTableProps = {
  courseTypes: CourseType[];
  options: RequirementOptions;
  emptyText: string;
};

/**
 * The Kataloge «Kurstypen» list: one compact row per Kurstyp, sortable by code, name and duration.
 * Edit and «Anforderungen» open the same dialog on its own tab; delete asks first.
 */
export function CourseTypesTable({ courseTypes, options, emptyText }: CourseTypesTableProps) {
  const router = useRouter();
  // Each dialog keeps its last target while closing, so its title does not flip mid-animation.
  const [editOpen, setEditOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<CourseType | undefined>();
  const [editTab, setEditTab] = useState<CourseTypeTab>("general");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CourseType | undefined>();

  function openEdit(courseType: CourseType, tab: CourseTypeTab = "general") {
    setEditTarget(courseType);
    setEditTab(tab);
    setEditOpen(true);
  }

  function openDelete(courseType: CourseType) {
    setDeleteTarget(courseType);
    setConfirmOpen(true);
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteCourseType(deleteTarget.id);
      toast.success("Kurstyp gelöscht");
      router.refresh();
    } catch (error) {
      // 409 while courses or a Bildungsplan module still use the type: the API names the reason.
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  return (
    <>
      <DataTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <SortableHead sortKey="code" defaultSort="code">
              Code
            </SortableHead>
            <SortableHead sortKey="name" defaultSort="code">
              Kurstyp
            </SortableHead>
            <SortableHead sortKey="duration" defaultSort="code">
              Dauer
            </SortableHead>
            <DataTableHead className="text-right">Max. Teilnehmende</DataTableHead>
            <DataTableHead>Sprachen</DataTableHead>
            <DataTableHead>Anforderungen</DataTableHead>
            <ReviewHead />
            <DataTableHead className="w-0">
              <span className="sr-only">Aktionen</span>
            </DataTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {courseTypes.length === 0 ? (
            <DataTableEmpty colSpan={COLUMNS}>{emptyText}</DataTableEmpty>
          ) : (
            courseTypes.map((courseType) => (
              <TableRow key={courseType.id}>
                <DataTableCell className="font-mono text-xs whitespace-nowrap">{courseType.code}</DataTableCell>
                <DataTableCell className="max-w-md">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(courseType)}
                      className="truncate text-start font-medium outline-none hover:underline focus-visible:underline"
                    >
                      {courseType.name}
                    </button>
                    <KindBadge kind={courseType.kind} />
                    {courseType.curriculumModule ? <TrackBadge track={courseType.curriculumModule.track} /> : null}
                  </div>
                  {courseType.curriculumModule ? (
                    <div className="truncate text-xs text-muted-foreground">
                      {formatModuleSlot(courseType.curriculumModule)}
                    </div>
                  ) : null}
                </DataTableCell>
                <DataTableCell className="whitespace-nowrap">{formatDuration(courseType)}</DataTableCell>
                <DataTableCell className="text-right font-mono tabular-nums">
                  {courseType.maxParticipants}
                </DataTableCell>
                <DataTableCell className="font-mono text-xs uppercase">{courseType.languages.join(" ")}</DataTableCell>
                <DataTableCell className="max-w-xs">
                  <Requirements courseType={courseType} />
                </DataTableCell>
                <DataTableCell>
                  <ReviewBadge type="course_type" id={courseType.id} review={courseType.review} label={`${courseType.code} ${courseType.name}`} />
                </DataTableCell>
                <DataTableCell className="py-1.5 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label={`Aktionen für ${courseType.code}`}>
                        <MoreHorizontalIcon />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onSelect={() => openEdit(courseType)}>Bearbeiten</DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => openEdit(courseType, "requirements")}>
                        Anforderungen
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onSelect={() => openDelete(courseType)}>
                        Löschen
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </DataTableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTable>

      <CourseTypeDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        courseType={editTarget}
        options={options}
        initialTab={editTab}
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={deleteTarget ? `Kurstyp «${deleteTarget.code} ${deleteTarget.name}» löschen?` : "Kurstyp löschen?"}
        description="Der Kurstyp wird dauerhaft gelöscht, samt seinen Anforderungen. Solange Kurse oder ein ÜK-Modul ihn verwenden, lehnt das System das Löschen ab."
        onConfirm={handleDelete}
      />
    </>
  );
}

/** Qualifications by name, then devices (`2× STA`) in mono; «–» without any. */
function Requirements({ courseType }: { courseType: CourseType }) {
  const { requiredQualifications, requiredDevices } = courseType;
  if (!requiredQualifications.length && !requiredDevices.length) {
    return <span className="text-muted-foreground">–</span>;
  }
  const names = requiredQualifications.map((q) => q.name).join(", ");
  const codes = requiredDevices.map((device) => `${device.quantity}× ${device.deviceType.code}`);
  return (
    <>
      {names ? (
        <div className="truncate" title={names}>
          {names}
        </div>
      ) : null}
      {codes.length ? (
        <div className="truncate font-mono text-xs text-muted-foreground" title={codes.join(", ")}>
          {codes.join(", ")}
        </div>
      ) : null}
    </>
  );
}
