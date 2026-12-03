"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormDialog, applyApiErrors } from "@/components/form";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { createCohort, updateCohort, type Cohort, type CreateCohort } from "@/lib/api/curriculum";
import { TRACK_LABELS, currentSchoolYearStart, schoolYearRange, type Track } from "@/lib/format";
import { SchoolYearSelect } from "@/components/data/school-year-select";

const yearMessage = "Jahr zwischen 2000 und 2100.";
const year = () => z.number({ error: yearMessage }).int(yearMessage).min(2000, yearMessage).max(2100, yearMessage);

/** Mirrors `CreateCohortDto`; the backend derives the label «2026/27 EFZ» from the first school year. */
const schema = z.object({
  track: z.enum(["efz", "eba"], { error: "Ungültiger Wert." }),
  startYear: year(),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(defaultTrack: Track, cohort?: Cohort): FormValues {
  return {
    track: cohort?.track ?? defaultTrack,
    startYear: cohort?.startYear ?? currentSchoolYearStart(),
  };
}

function toDto(values: FormValues): CreateCohort {
  return { track: values.track, startYear: values.startYear };
}

type CohortDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Lehrgang preselected for a new Jahrgang: the page's current switch. */
  defaultTrack: Track;
  /** Present for «Jahrgang bearbeiten», absent for «Jahrgang anlegen». */
  cohort?: Cohort;
};

export function CohortDialog({ open, onOpenChange, defaultTrack, cohort }: CohortDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(defaultTrack, cohort),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(defaultTrack, cohort));
  }, [open, defaultTrack, cohort, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (cohort) await updateCohort(cohort.id, toDto(values));
      else await createCohort(toDto(values));
      toast.success("Jahrgang gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      // 409 «Das Startjahr ist bereits vergeben.»: one Jahrgang per Lehrgang and year.
      if (error instanceof ApiError && error.status === 409) {
        form.setError("startYear", { type: "server", message: error.message }, { shouldFocus: true });
        return;
      }
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={cohort ? "Jahrgang bearbeiten" : "Jahrgang anlegen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormField
          control={form.control}
          name="track"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Lehrgang</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {Object.entries(TRACK_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="startYear"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Lehrbeginn</FormLabel>
              <FormControl>
                <SchoolYearSelect
                  value={field.value}
                  onChange={field.onChange}
                  years={schoolYearRange(4, 1, [field.value])}
                  className="w-full font-mono tabular-nums"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </FormDialog>
  );
}
