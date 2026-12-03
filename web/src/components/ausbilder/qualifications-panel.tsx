"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead, StatusDot } from "@/components/data";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { removeInstructorQualification, type InstructorQualification } from "@/lib/api/instructors";
import type { Qualification } from "@/lib/api/qualifications";
import { formatDate } from "@/lib/format";
import { InstructorQualificationDialog } from "./instructor-qualification-dialog";
import { QUALIFICATION_STATUS_TONES, qualificationStatusLabel } from "./labels";

const COLUMNS = 4;

type QualificationsPanelProps = {
  instructorId: string;
  qualifications: InstructorQualification[];
  /** The whole catalogue, for «Qualifikation hinzufügen». */
  catalog: Qualification[];
};

/** Tab «Qualifikationen» of an Ausbilder: what they hold, until when, and its status today. */
export function QualificationsPanel({ instructorId, qualifications, catalog }: QualificationsPanelProps) {
  const router = useRouter();
  // The dialogs keep their last target while closing, so the title does not flip mid-animation.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<InstructorQualification | undefined>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<InstructorQualification | undefined>();

  const held = new Set(qualifications.map((q) => q.id));
  const addable = catalog.filter((q) => q.active && !held.has(q.id));

  async function handleRemove() {
    if (!removeTarget) return;
    try {
      await removeInstructorQualification(instructorId, removeTarget.id);
      toast.success("Qualifikation entfernt");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">Was der Ausbilder für Kurs- und Gerätetypen mitbringt.</p>
        <Button
          variant="outline"
          size="sm"
          disabled={addable.length === 0}
          onClick={() => {
            setEditTarget(undefined);
            setDialogOpen(true);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Qualifikation hinzufügen
        </Button>
      </div>

      <DataTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <DataTableHead>Qualifikation</DataTableHead>
            <DataTableHead>Gültig bis</DataTableHead>
            <DataTableHead>Status</DataTableHead>
            <DataTableHead className="w-0">
              <span className="sr-only">Aktionen</span>
            </DataTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {qualifications.length === 0 ? (
            <DataTableEmpty colSpan={COLUMNS}>Noch keine Qualifikationen erfasst.</DataTableEmpty>
          ) : (
            qualifications.map((qualification) => (
              <TableRow key={qualification.id}>
                <DataTableCell className="font-medium whitespace-normal">{qualification.name}</DataTableCell>
                <DataTableCell className="font-mono tabular-nums">
                  {qualification.validUntil ? (
                    formatDate(qualification.validUntil)
                  ) : (
                    <span className="font-sans text-muted-foreground">unbefristet</span>
                  )}
                </DataTableCell>
                <DataTableCell>
                  <StatusDot
                    tone={QUALIFICATION_STATUS_TONES[qualification.status]}
                    label={qualificationStatusLabel(qualification)}
                  />
                </DataTableCell>
                <DataTableCell className="py-1.5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setEditTarget(qualification);
                        setDialogOpen(true);
                      }}
                    >
                      Bearbeiten
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        setRemoveTarget(qualification);
                        setConfirmOpen(true);
                      }}
                    >
                      Entfernen
                    </Button>
                  </div>
                </DataTableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTable>

      <InstructorQualificationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        instructorId={instructorId}
        held={editTarget}
        options={addable}
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={removeTarget ? `«${removeTarget.name}» entfernen?` : "Qualifikation entfernen?"}
        description="Der Ausbilder verliert diese Qualifikation; Kurse, die sie verlangen, kann die Planung ihm nicht mehr zuteilen."
        confirmLabel="Entfernen"
        onConfirm={handleRemove}
      />
    </div>
  );
}
