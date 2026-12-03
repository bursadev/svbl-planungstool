"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDaysIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { deleteSchoolClass, type SchoolClassDetail } from "@/lib/api/vocational-schools";
import { SchoolClassDialog } from "./school-class-dialog";
import { SchoolDaysDialog } from "./school-days-dialog";

/**
 * «Schultage», «Bearbeiten» and «Löschen» in the class header. Deleting is offered only for a class
 * without learners; learners move to another class through their own edit dialog.
 */
export function ClassActions({ schoolClass }: { schoolClass: SchoolClassDetail }) {
  const router = useRouter();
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
      {schoolClass.apprenticeTotal === 0 ? (
        <Button variant="destructive" onClick={() => setDeleting(true)}>
          <Trash2Icon data-icon="inline-start" />
          Löschen
        </Button>
      ) : null}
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
