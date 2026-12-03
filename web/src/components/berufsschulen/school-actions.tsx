"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { deleteVocationalSchool, updateVocationalSchool, type VocationalSchool } from "@/lib/api/vocational-schools";
import { SchoolDialog, type LocationOption } from "./school-dialog";

/**
 * «Bearbeiten», «Archivieren» / «Wiederherstellen» and «Löschen» in the detail header. Deleting is
 * offered only while nothing refers to the school: one with classes or learners is archived instead,
 * so its learners keep their school.
 */
export function SchoolActions({ school, locations }: { school: VocationalSchool; locations: LocationOption[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deletable = school.classes.length === 0 && school.apprenticeTotal === 0;

  async function setActive(active: boolean) {
    try {
      await updateVocationalSchool(school.id, { active });
      toast.success(active ? "Berufsschule wiederhergestellt" : "Berufsschule archiviert");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  async function handleDelete() {
    try {
      await deleteVocationalSchool(school.id);
      toast.success("Berufsschule gelöscht");
      router.push("/berufsschulen");
    } catch (error) {
      // 409 if classes or learners were added meanwhile: the API message names them.
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  return (
    <>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon data-icon="inline-start" />
        Bearbeiten
      </Button>
      {school.active ? (
        <Button variant="outline" onClick={() => setActive(false)}>
          <ArchiveIcon data-icon="inline-start" />
          Archivieren
        </Button>
      ) : (
        <Button variant="outline" onClick={() => setActive(true)}>
          <ArchiveRestoreIcon data-icon="inline-start" />
          Wiederherstellen
        </Button>
      )}
      {deletable ? (
        <Button variant="destructive" onClick={() => setDeleting(true)}>
          <Trash2Icon data-icon="inline-start" />
          Löschen
        </Button>
      ) : null}
      <SchoolDialog open={editing} onOpenChange={setEditing} locations={locations} school={school} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`«${school.name}» löschen?`}
        description="Die Berufsschule hat keine Klassen und keine Lernenden und wird dauerhaft gelöscht."
        onConfirm={handleDelete}
      />
    </>
  );
}
