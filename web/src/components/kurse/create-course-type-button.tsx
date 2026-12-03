"use client";

import { useState } from "react";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourseTypeDialog } from "./course-type-dialog";
import type { RequirementOptions } from "./requirements-fields";

/** «Kurstyp anlegen»; opens the create dialog. */
export function CreateCourseTypeButton({ options }: { options: RequirementOptions }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <PlusIcon data-icon="inline-start" />
        Kurstyp anlegen
      </Button>
      <CourseTypeDialog open={open} onOpenChange={setOpen} options={options} />
    </>
  );
}
