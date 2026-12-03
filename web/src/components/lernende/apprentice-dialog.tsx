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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  createApprentice,
  updateApprentice,
  type Apprentice,
  type CreateApprentice,
  type UpdateApprentice,
} from "@/lib/api/apprentices";

/** What the pickers need of a Berufsschule; the page trims `VocationalSchool` to this. */
export type SchoolOption = {
  id: string;
  name: string;
  classes: { id: string; code: string }[];
};

/** A Jahrgang to pick when creating: «2025 EFZ». */
export type CohortOption = { id: string; label: string };

/**
 * Mirrors `CreateApprenticeDto` / `UpdateApprenticeDto`: name, Jahrgang and school required, AHV
 * number and e-mail optional but well-formed. When editing, name and Jahrgang are not shown and
 * keep the apprentice's values.
 */
const schema = z.object({
  firstName: z.string().trim().min(1, "Pflichtfeld."),
  lastName: z.string().trim().min(1, "Pflichtfeld."),
  cohortId: z.string().min(1, "Pflichtfeld."),
  /** `YYYY-MM-DD` from the date input, or empty. */
  birthDate: z.string().refine((value) => value === "" || value < new Date().toISOString().slice(0, 10), {
    message: "Das Datum liegt in der Zukunft.",
  }),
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

/** On a class page: a new Lernende/r goes into this class and its school. */
export type FixedClass = { schoolId: string; schoolName: string; classId: string; code: string };

function toFormValues(apprentice?: Apprentice, fixedClass?: FixedClass): FormValues {
  if (!apprentice && fixedClass) {
    return {
      ...toFormValues(),
      vocationalSchoolId: fixedClass.schoolId,
      schoolClassId: fixedClass.classId,
    };
  }
  return {
    firstName: apprentice?.firstName ?? "",
    lastName: apprentice?.lastName ?? "",
    cohortId: apprentice?.cohort.id ?? "",
    birthDate: apprentice?.birthDate ?? "",
    ahvNumber: apprentice?.ahvNumber ?? "",
    email: apprentice?.email ?? "",
    vocationalSchoolId: apprentice?.vocationalSchool.id ?? "",
    schoolClassId: apprentice?.schoolClass?.id ?? "",
  };
}

function toCreateDto(values: FormValues): CreateApprentice {
  return {
    firstName: values.firstName,
    lastName: values.lastName,
    cohortId: values.cohortId,
    vocationalSchoolId: values.vocationalSchoolId,
    schoolClassId: values.schoolClassId || null,
    ahvNumber: values.ahvNumber || null,
    email: values.email || null,
    birthDate: values.birthDate || null,
  };
}

/** Only what changed goes to the API, so the history lists exactly the corrected fields. */
function toUpdateDto(values: FormValues, initial: FormValues): UpdateApprentice {
  const dto: UpdateApprentice = {};
  if (values.ahvNumber !== initial.ahvNumber) dto.ahvNumber = values.ahvNumber || null;
  if (values.email !== initial.email) dto.email = values.email || null;
  if (values.birthDate !== initial.birthDate) dto.birthDate = values.birthDate || null;
  const schoolChanged = values.vocationalSchoolId !== initial.vocationalSchoolId;
  if (schoolChanged) dto.vocationalSchoolId = values.vocationalSchoolId;
  if (schoolChanged || values.schoolClassId !== initial.schoolClassId) dto.schoolClassId = values.schoolClassId || null;
  return dto;
}

type ApprenticeDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present for «Lernende/n bearbeiten», absent for «Lernende/n erfassen». */
  apprentice?: Apprentice;
  schools: SchoolOption[];
  /** The Jahrgänge to pick from; only used when creating. */
  cohorts?: CohortOption[];
  /** Creating on a class page: school and class are set and not shown. */
  fixedClass?: FixedClass;
  /** Preselected Jahrgang when creating, e.g. the class's. */
  defaultCohortId?: string;
};

/**
 * Create and edit share this dialog. Creating asks for name and Jahrgang as well and then opens
 * the new Lernende/r; editing corrects birth date, AHV number, e-mail, Berufsschule and Klasse.
 */
export function ApprenticeDialog({
  open,
  onOpenChange,
  apprentice,
  schools,
  cohorts = [],
  fixedClass,
  defaultCohortId,
}: ApprenticeDialogProps) {
  const router = useRouter();
  const initial = (): FormValues => {
    const values = toFormValues(apprentice, fixedClass);
    return apprentice || !defaultCohortId ? values : { ...values, cohortId: defaultCohortId };
  };
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: initial(),
  });

  useEffect(() => {
    if (open) form.reset(initial());
    // Only on opening: `initial` reads the props listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, apprentice, fixedClass, defaultCohortId, form]);

  const schoolId = useWatch({
    control: form.control,
    name: "vocationalSchoolId",
  });
  const classes = schools.find((school) => school.id === schoolId)?.classes ?? [];

  async function onSubmit(values: FormValues) {
    try {
      if (!apprentice) {
        const created = await createApprentice(toCreateDto(values));
        toast.success("Lernende/r erfasst");
        onOpenChange(false);
        // On a class page the new row shows in the class's list.
        if (fixedClass) router.refresh();
        else router.push(`/lernende/${created.id}`);
        return;
      }
      const dto = toUpdateDto(values, toFormValues(apprentice));
      if (Object.keys(dto).length > 0) {
        await updateApprentice(apprentice.id, dto);
        toast.success("Lernende/r gespeichert");
        router.refresh();
      }
      onOpenChange(false);
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={apprentice ? "Lernende/n bearbeiten" : "Lernende/n erfassen"}
      description={
        apprentice
          ? `${apprentice.firstName} ${apprentice.lastName} · ${apprentice.cohort.label}`
          : fixedClass
            ? `In die Klasse ${fixedClass.code} · ${fixedClass.schoolName}`
            : "Für Lernende, die nicht über den Export der Berufsschule kommen."
      }
      submitLabel={apprentice ? "Speichern" : "Erfassen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      {apprentice ? null : (
        <>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="firstName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Vorname</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="lastName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Nachname</FormLabel>
                  <FormControl>
                    <Input {...field} autoComplete="off" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="cohortId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Jahrgang</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Jahrgang wählen" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {cohorts.map((cohort) => (
                      <SelectItem key={cohort.id} value={cohort.id}>
                        {cohort.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
      <FormField
        control={form.control}
        name="birthDate"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Geburtsdatum</FormLabel>
            <FormControl>
              <Input {...field} type="date" className="w-44 font-mono tabular-nums" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="ahvNumber"
        render={({ field }) => (
          <FormItem>
            <FormLabel>AHV-Nummer</FormLabel>
            <FormControl>
              <Input
                {...field}
                inputMode="numeric"
                autoComplete="off"
                placeholder="756.1234.5678.97"
                className="font-mono"
              />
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

      {fixedClass && !apprentice ? null : (
        <>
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
                      label: school.name,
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
                    options={classes.map((cls) => ({
                      value: cls.id,
                      label: cls.code,
                    }))}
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
        </>
      )}
    </FormDialog>
  );
}
