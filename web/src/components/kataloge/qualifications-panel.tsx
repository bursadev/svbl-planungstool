"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import {
  DataTable,
  DataTableCell,
  DataTableEmpty,
  DataTableHead,
  EditRow,
  RowActions,
  RowActionsHead,
} from "@/components/data";
import { ConfirmDialog } from "@/components/form/confirm-dialog";
import { Button } from "@/components/ui/button";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api/client";
import { deleteQualification, type Qualification } from "@/lib/api/qualifications";
import { CatalogToolbar } from "./catalog-toolbar";
import { QualificationDialog } from "./qualification-dialog";
import { ReviewBadge, ReviewHead } from "@/components/review/review-badge";

const COLUMNS = 4;

type QualificationsPanelProps = {
  qualifications: Qualification[];
  filtered: boolean;
};

/**
 * Tab «Qualifikationen»: what an Ausbilder must hold for a Kurstyp or Gerätetyp. Search, per-row
 * edit and delete (refused while in use).
 */
export function QualificationsPanel({ qualifications, filtered }: QualificationsPanelProps) {
  const router = useRouter();
  // The dialogs keep their last target while closing, so the title does not flip mid-animation.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Qualification | undefined>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Qualification | undefined>();

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteQualification(deleteTarget.id);
      toast.success("Qualifikation gelöscht");
      router.refresh();
    } catch (error) {
      // 409 while an Ausbilder, Kurstyp or Gerätetyp uses it: the API names the reason.
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <CatalogToolbar searchPlaceholder="Name" archive={false}>
        <Button
          onClick={() => {
            setEditTarget(undefined);
            setDialogOpen(true);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Qualifikation anlegen
        </Button>
      </CatalogToolbar>

      <DataTable fill>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <DataTableHead>Name</DataTableHead>
            <DataTableHead>Gültigkeit</DataTableHead>
            <ReviewHead />
            <RowActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {qualifications.length === 0 ? (
            <DataTableEmpty colSpan={COLUMNS}>
              {filtered ? "Keine Qualifikationen gefunden." : "Noch keine Qualifikationen erfasst."}
            </DataTableEmpty>
          ) : (
            qualifications.map((qualification) => (
              <EditRow
                key={qualification.id}
                onOpen={() => {
                  setEditTarget(qualification);
                  setDialogOpen(true);
                }}
              >
                <DataTableCell className="font-medium whitespace-normal">{qualification.name}</DataTableCell>
                <DataTableCell>
                  {qualification.validityYears === null ? (
                    <span className="text-muted-foreground">unbefristet</span>
                  ) : (
                    `${qualification.validityYears} ${qualification.validityYears === 1 ? "Jahr" : "Jahre"}`
                  )}
                </DataTableCell>
                <DataTableCell>
                  <ReviewBadge
                    type="qualification"
                    id={qualification.id}
                    review={qualification.review}
                    label={qualification.name}
                  />
                </DataTableCell>
                <RowActions
                  label={qualification.name}
                  actions={[
                    {
                      label: "Bearbeiten",
                      onSelect: () => {
                        setEditTarget(qualification);
                        setDialogOpen(true);
                      },
                    },
                    {
                      label: "Löschen",
                      destructive: true,
                      onSelect: () => {
                        setDeleteTarget(qualification);
                        setConfirmOpen(true);
                      },
                    },
                  ]}
                />
              </EditRow>
            ))
          )}
        </TableBody>
      </DataTable>

      <QualificationDialog open={dialogOpen} onOpenChange={setDialogOpen} qualification={editTarget} />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={deleteTarget ? `Qualifikation «${deleteTarget.name}» löschen?` : "Qualifikation löschen?"}
        description="Die Qualifikation wird dauerhaft gelöscht. Solange Ausbilder, Kurstypen oder Gerätetypen sie verwenden, wird das Löschen abgelehnt."
        onConfirm={handleDelete}
      />
    </div>
  );
}
