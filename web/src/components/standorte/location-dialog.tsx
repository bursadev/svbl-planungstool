"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { FormDialog, SwitchRow, applyApiErrors } from "@/components/form";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { createLocation, updateLocation, type CreateLocation, type Location } from "@/lib/api/locations";
import { LANGUAGE_LABELS } from "@/lib/labels";

/** Mirrors `CreateLocationDto`: code and name required. */
const schema = z.object({
  code: z.string().trim().min(1, "Pflichtfeld."),
  name: z.string().trim().min(1, "Pflichtfeld."),
  languageRegion: z.enum(["de", "fr", "it"], { error: "Ungültiger Wert." }),
  hostsUk: z.boolean(),
  active: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(location?: Location): FormValues {
  return {
    code: location?.code ?? "",
    name: location?.name ?? "",
    languageRegion: location?.languageRegion ?? "de",
    hostsUk: location?.hostsUk ?? false,
    active: location?.active ?? true,
  };
}

function toDto(values: FormValues): CreateLocation {
  return values;
}

type LocationDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present for «Standort bearbeiten», absent for «Standort anlegen». */
  location?: Location;
};

/** Create and edit share this dialog; field errors from the API land under the fields. */
export function LocationDialog({ open, onOpenChange, location }: LocationDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(location),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(location));
  }, [open, location, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (location) await updateLocation(location.id, toDto(values));
      else await createLocation(toDto(values));
      toast.success("Standort gespeichert");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={location ? "Standort bearbeiten" : "Standort anlegen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <FormField
          control={form.control}
          name="code"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Code</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="off" className="font-mono" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="languageRegion"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Sprachregion</FormLabel>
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
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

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
        name="hostsUk"
        render={({ field }) => <SwitchRow label="ÜK-Standort" checked={field.value} onCheckedChange={field.onChange} />}
      />

      {location ? (
        <FormField
          control={form.control}
          name="active"
          render={({ field }) => <SwitchRow label="Aktiv" checked={field.value} onCheckedChange={field.onChange} />}
        />
      ) : null}
    </FormDialog>
  );
}
