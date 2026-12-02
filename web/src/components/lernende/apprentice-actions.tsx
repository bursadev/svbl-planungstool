"use client";

import { useState } from "react";
import { PencilIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Apprentice } from "@/lib/api/apprentices";
import { ApprenticeDialog, type SchoolOption } from "./apprentice-dialog";

/** «Bearbeiten» in the detail header; rendered for planners and admins only. */
export function ApprenticeActions({
  apprentice,
  schools,
}: {
  apprentice: Apprentice;
  schools: SchoolOption[];
}) {
  const [editing, setEditing] = useState(false);

  return (
    <>
      <Button variant="outline" onClick={() => setEditing(true)}>
        <PencilIcon data-icon="inline-start" />
        Bearbeiten
      </Button>
      <ApprenticeDialog
        open={editing}
        onOpenChange={setEditing}
        apprentice={apprentice}
        schools={schools}
      />
    </>
  );
}
