"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { applyApiErrors } from "@/components/form/api-errors";
import { FormDialog } from "@/components/form/form-dialog";
import { SwitchRow } from "@/components/form/switch-row";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  createQualification,
  updateQualification,
  type CreateQualification,
  type Qualification,
} from "@/lib/api/qualifications";

/** Mirrors `CreateQualificationDto`: name required; validity 1–50 years or empty (does not expire). */
const schema = z.object({
  name: z.string().trim().min(1, "Pflichtfeld."),
  validityYears: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 50), "1 bis 50 Jahre oder leer."),
  active: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(qualification?: Qualification): FormValues {
  return {
    name: qualification?.name ?? "",
    validityYears: qualification?.validityYears?.toString() ?? "",
    active: qualification?.active ?? true,
  };
}

function toDto(values: FormValues): CreateQualification {
  return {
    name: values.name,
    validityYears: values.validityYears ? Number(values.validityYears) : null,
    active: values.active,
  };
}

type QualificationDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present for «Qualifikation bearbeiten», absent for «Qualifikation anlegen». */
  qualification?: Qualification;
};

export function QualificationDialog({ open, onOpenChange, qualification }: QualificationDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(qualification),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(qualification));
  }, [open, qualification, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (qualification) await updateQualification(qualification.id, toDto(values));
      else await createQualification(toDto(values));
      toast.success("Qualifikation gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={qualification ? "Qualifikation bearbeiten" : "Qualifikation anlegen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl>
              <Input {...field} autoComplete="off" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="validityYears"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Gültigkeit in Jahren</FormLabel>
            <FormControl>
              <Input {...field} inputMode="numeric" className="w-32" autoComplete="off" />
            </FormControl>
            <FormDescription>Leer: läuft nicht ab. Sonst Vorschlag für «gültig bis» beim Ausbilder.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      {qualification ? (
        <FormField
          control={form.control}
          name="active"
          render={({ field }) => <SwitchRow label="Aktiv" checked={field.value} onCheckedChange={field.onChange} />}
        />
      ) : null}
    </FormDialog>
  );
}
