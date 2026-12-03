"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDaysIcon, FileUpIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { cohortKey } from "@/lib/format";
import { deleteSchoolClass, type SchoolClassDetail } from "@/lib/api/vocational-schools";
import { ApprenticeDialog } from "@/components/lernende/apprentice-dialog";
import { ApprenticeImportDialog } from "./apprentice-import-dialog";
import { SchoolClassDialog } from "./school-class-dialog";
import { SchoolDaysDialog } from "./school-days-dialog";

/**
 * «Schultage», «Bearbeiten», «Lernende/n erfassen», «Lernende importieren» and «Löschen» in the class header. Deleting is offered only for a class
 * without learners; learners move to another class through their own edit dialog.
 */
export function ClassActions({ schoolClass }: { schoolClass: SchoolClassDetail }) {
  // The class's Jahrgang is preselected for import and new Lernende.
  const defaultCohort = schoolClass.cohort ? cohortKey(schoolClass.cohort) : undefined;
  const router = useRouter();
  const [importing, setImporting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editingDays, setEditingDays] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    try {
      await deleteSchoolClass(schoolClass.id);
      toast.success("Klasse gelöscht");
      router.push(`/berufsschulen/${schoolClass.school.id}`);
    } catch (error) {
      // 409 if learners were added meanwhile: the API message says how many.
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setEditingDays(true)}>
        <CalendarDaysIcon data-icon="inline-start" />
        Schultage
      </Button>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon data-icon="inline-start" />
        Bearbeiten
      </Button>
      <Button variant="outline" onClick={() => setAdding(true)}>
        <PlusIcon data-icon="inline-start" />
        Lernende/n erfassen
      </Button>
      <Button onClick={() => setImporting(true)}>
        <FileUpIcon data-icon="inline-start" />
        Lernende importieren
      </Button>
      {schoolClass.apprenticeTotal === 0 ? (
        <Button variant="destructive" onClick={() => setDeleting(true)}>
          <Trash2Icon data-icon="inline-start" />
          Löschen
        </Button>
      ) : null}
      <ApprenticeImportDialog
        open={importing}
        onOpenChange={setImporting}
        defaultCohort={defaultCohort}
        schoolClass={{ id: schoolClass.id, code: schoolClass.code }}
      />
      <ApprenticeDialog
        open={adding}
        onOpenChange={setAdding}
        schools={[]}
        defaultCohort={defaultCohort}
        fixedClass={{
          schoolId: schoolClass.school.id,
          schoolName: schoolClass.school.name,
          classId: schoolClass.id,
          code: schoolClass.code,
        }}
      />
      <SchoolDaysDialog open={editingDays} onOpenChange={setEditingDays} schoolClass={schoolClass} />
      <SchoolClassDialog
        open={editing}
        onOpenChange={setEditing}
        schoolId={schoolClass.school.id}
        schoolClass={schoolClass}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Klasse «${schoolClass.code}» löschen?`}
        description="Die Klasse hat keine Lernenden. Sie wird mit ihren Schultagen dauerhaft gelöscht."
        onConfirm={handleDelete}
      />
    </>
  );
}
