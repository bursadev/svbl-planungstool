"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormDialog, applyApiErrors } from "@/components/form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setInstructorQualification, type InstructorQualification } from "@/lib/api/instructors";
import type { Qualification } from "@/lib/api/qualifications";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const schema = z.object({
  qualificationId: z.string().min(1, "Qualifikation wählen."),
  validUntil: z.string().refine((value) => value === "" || DATE.test(value), "Ungültiges Datum."),
});

type FormValues = z.infer<typeof schema>;

/** Today plus `years` as `YYYY-MM-DD`; empty for a qualification that does not expire. */
function yearsFromToday(years: number | null): string {
  if (years === null) return "";
  const today = new Date();
  return new Date(Date.UTC(today.getFullYear() + years, today.getMonth(), today.getDate())).toISOString().slice(0, 10);
}

type InstructorQualificationDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instructorId: string;
  /** Present to change «gültig bis», absent to add one. */
  held?: InstructorQualification;
  /** The catalogue; only active ones the Ausbilder does not hold yet are offered. */
  options: Qualification[];
};

/**
 * «Qualifikation hinzufügen» / «… bearbeiten»: which one and until when. Picking one with a
 * validity proposes today plus its years; an empty «gültig bis» means it does not expire.
 */
export function InstructorQualificationDialog({
  open,
  onOpenChange,
  instructorId,
  held,
  options,
}: InstructorQualificationDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { qualificationId: held?.id ?? "", validUntil: held?.validUntil ?? "" },
  });

  useEffect(() => {
    if (open) form.reset({ qualificationId: held?.id ?? "", validUntil: held?.validUntil ?? "" });
  }, [open, held, form]);

  async function onSubmit(values: FormValues) {
    try {
      await setInstructorQualification(instructorId, values.qualificationId, values.validUntil || null);
      toast.success("Qualifikation gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={held ? `«${held.name}» bearbeiten` : "Qualifikation hinzufügen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      {held ? null : (
        <FormField
          control={form.control}
          name="qualificationId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Qualifikation</FormLabel>
              <Select
                value={field.value}
                onValueChange={(id) => {
                  field.onChange(id);
                  const picked = options.find((q) => q.id === id);
                  form.setValue("validUntil", yearsFromToday(picked?.validityYears ?? null));
                }}
              >
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Qualifikation wählen" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {options.map((q) => (
                    <SelectItem key={q.id} value={q.id}>
                      {q.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={form.control}
        name="validUntil"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Gültig bis</FormLabel>
            <FormControl>
              <Input {...field} type="date" className="w-44 font-mono tabular-nums" />
            </FormControl>
            <FormDescription>Leer: unbefristet.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </FormDialog>
  );
}
