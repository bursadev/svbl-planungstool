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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Location } from "@/lib/api/locations";
import {
  createVocationalSchool,
  updateVocationalSchool,
  type CreateVocationalSchool,
  type VocationalSchool,
} from "@/lib/api/vocational-schools";
import { LANGUAGE_LABELS } from "@/lib/format";

/** What the ÜK-Standort picker needs of a Standort; the page trims `Location` to this. */
export type LocationOption = Pick<Location, "id" | "name" | "hostsUk">;

/** Mirrors `CreateVocationalSchoolDto`: name, language and ÜK-Standort required. */
const schema = z.object({
  name: z.string().trim().min(1, "Pflichtfeld."),
  language: z.enum(["de", "fr", "it"], { error: "Ungültiger Wert." }),
  nearestLocationId: z.string().min(1, "Pflichtfeld."),
  active: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(school?: VocationalSchool): FormValues {
  return {
    name: school?.name ?? "",
    language: school?.language ?? "de",
    nearestLocationId: school?.nearestLocation.id ?? "",
    active: school?.active ?? true,
  };
}

function toDto(values: FormValues): CreateVocationalSchool {
  return values;
}

/** ÜK-Standorte only (every Standort when none is flagged), plus the school's current one. */
function locationOptions(
  locations: LocationOption[],
  current?: VocationalSchool["nearestLocation"],
): { id: string; name: string }[] {
  const hosts = locations.filter((location) => location.hostsUk);
  const base = hosts.length > 0 ? hosts : locations;
  if (!current || base.some((location) => location.id === current.id)) return base;
  return [...base, current];
}

type SchoolDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locations: LocationOption[];
  /** Present for «Berufsschule bearbeiten», absent for «Berufsschule anlegen». */
  school?: VocationalSchool;
};

/** Create and edit share this dialog; field errors from the API land under the fields. */
export function SchoolDialog({ open, onOpenChange, locations, school }: SchoolDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(school),
  });
  const options = locationOptions(locations, school?.nearestLocation);

  useEffect(() => {
    if (open) form.reset(toFormValues(school));
  }, [open, school, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (school) await updateVocationalSchool(school.id, toDto(values));
      else await createVocationalSchool(toDto(values));
      toast.success("Berufsschule gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={school ? "Berufsschule bearbeiten" : "Berufsschule anlegen"}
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
        name="language"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Unterrichtssprache</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {Object.entries(LANGUAGE_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormDescription>Die Lernenden der Schule besuchen ihre ÜK in dieser Sprache.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="nearestLocationId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>ÜK-Standort</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Standort wählen" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {options.map((location) => (
                  <SelectItem key={location.id} value={location.id}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormDescription>Hier planen wir die ÜK der Lernenden dieser Schule.</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      {school ? (
        <FormField
          control={form.control}
          name="active"
          render={({ field }) => <SwitchRow label="Aktiv" checked={field.value} onCheckedChange={field.onChange} />}
        />
      ) : null}
    </FormDialog>
  );
}
