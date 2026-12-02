"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Combobox, FormDialog, applyApiErrors } from "@/components/form";
import { FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { updateApprentice, type Apprentice, type UpdateApprentice } from "@/lib/api/apprentices";

/** What the pickers need of a Berufsschule; the page trims `VocationalSchool` to this. */
export type SchoolOption = {
  id: string;
  shortName: string;
  name: string;
  classes: { id: string; code: string }[];
};

/** Mirrors `UpdateApprenticeDto`: AHV number and e-mail optional but well-formed, the school required. */
const schema = z.object({
  ahvNumber: z
    .string()
    .trim()
    .refine((value) => value === "" || /^756\.\d{4}\.\d{4}\.\d{2}$/.test(value), "Format: 756.1234.5678.97"),
  email: z
    .string()
    .trim()
    .refine((value) => value === "" || z.email().safeParse(value).success, "Ungültige E-Mail-Adresse."),
  vocationalSchoolId: z.string().min(1, "Pflichtfeld."),
  schoolClassId: z.string(),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(apprentice: Apprentice): FormValues {
  return {
    ahvNumber: apprentice.ahvNumber ?? "",
    email: apprentice.email ?? "",
    vocationalSchoolId: apprentice.vocationalSchool.id,
    schoolClassId: apprentice.schoolClass?.id ?? "",
  };
}

/** Only what changed goes to the API, so the history lists exactly the corrected fields. */
function toDto(values: FormValues, initial: FormValues): UpdateApprentice {
  const dto: UpdateApprentice = {};
  if (values.ahvNumber !== initial.ahvNumber) dto.ahvNumber = values.ahvNumber || null;
  if (values.email !== initial.email) dto.email = values.email || null;
  const schoolChanged = values.vocationalSchoolId !== initial.vocationalSchoolId;
  if (schoolChanged) dto.vocationalSchoolId = values.vocationalSchoolId;
  if (schoolChanged || values.schoolClassId !== initial.schoolClassId) dto.schoolClassId = values.schoolClassId || null;
  return dto;
}

type ApprenticeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apprentice: Apprentice;
  schools: SchoolOption[];
};

/** «Lernende/n bearbeiten»: AHV number, e-mail, Berufsschule and the Klasse of that school. */
export function ApprenticeDialog({ open, onOpenChange, apprentice, schools }: ApprenticeDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(apprentice),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(apprentice));
  }, [open, apprentice, form]);

  const schoolId = useWatch({ control: form.control, name: "vocationalSchoolId" });
  const classes = schools.find((school) => school.id === schoolId)?.classes ?? [];

  async function onSubmit(values: FormValues) {
    const dto = toDto(values, toFormValues(apprentice));
    if (Object.keys(dto).length === 0) {
      onOpenChange(false);
      return;
    }
    try {
      await updateApprentice(apprentice.id, dto);
      toast.success("Lernende/r gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title="Lernende/n bearbeiten"
      description={`${apprentice.firstName} ${apprentice.lastName}. Name, Jahrgang und Status kommen aus dem Export der Berufsschule.`}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      <FormField
        control={form.control}
        name="ahvNumber"
        render={({ field }) => (
          <FormItem>
            <FormLabel>AHV-Nummer</FormLabel>
            <FormControl>
              <Input {...field} inputMode="numeric" autoComplete="off" placeholder="756.1234.5678.97" className="font-mono" />
            </FormControl>
            <FormDescription>13 Ziffern mit Punkten, wie auf der Versichertenkarte.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>E-Mail</FormLabel>
            <FormControl>
              <Input {...field} type="email" autoComplete="off" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="vocationalSchoolId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Berufsschule</FormLabel>
            <FormControl>
              <Combobox
                value={field.value}
                onChange={(next) => {
                  field.onChange(next);
                  // A class belongs to one school: a new school starts without one.
                  if (next !== field.value) form.setValue("schoolClassId", "", { shouldDirty: true });
                }}
                options={schools.map((school) => ({
                  value: school.id,
                  label: school.shortName,
                  keywords: [school.name],
                }))}
                placeholder="Berufsschule wählen"
                searchPlaceholder="Berufsschule suchen"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="schoolClassId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Klasse</FormLabel>
            <FormControl>
              <Combobox
                value={field.value}
                onChange={field.onChange}
                options={classes.map((cls) => ({ value: cls.id, label: cls.code }))}
                placeholder="Klasse wählen"
                searchPlaceholder="Klasse suchen"
                emptyText="Diese Berufsschule hat keine passende Klasse."
                clearLabel="Keine Klasse"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
    </FormDialog>
  );
}
