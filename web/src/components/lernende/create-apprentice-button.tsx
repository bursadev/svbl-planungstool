"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ApprenticeDialog,
  type CohortOption,
  type SchoolOption,
} from "./apprentice-dialog";

/** «Lernende/n erfassen» in the list header; opens the create dialog. */
export function CreateApprenticeButton({
  schools,
  cohorts,
}: {
  schools: SchoolOption[];
  cohorts: CohortOption[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        Lernende/n erfassen
      </Button>
      <ApprenticeDialog
        open={open}
        onOpenChange={setOpen}
        schools={schools}
        cohorts={cohorts}
      />
    </>
  );
}
