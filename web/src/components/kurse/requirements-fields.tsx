"use client";

import type { Qualification } from "@/lib/api/qualifications";
import type { DeviceType } from "@/lib/api/device-types";
import { PlusIcon, XIcon } from "lucide-react";
import { useFieldArray, type Control } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CourseType, Requirements } from "@/lib/api/course-types";
import { CheckboxList } from "@/components/data/checkbox-list";
import { NumberInput } from "@/components/data/number-input";

/** Picker lists for the «Anforderungen» tab; `null` when that catalogue could not be loaded. */
export type RequirementOptions = {
  qualifications: Qualification[] | null;
  deviceTypes: DeviceType[] | null;
};

const quantityMessage = "Ganze Zahl ab 1.";

/** Mirrors `ReplaceRequirementsDto`; a device type may only appear once (the backend keeps the last). */
export const requirementsSchema = z
  .object({
    qualificationIds: z.array(z.string()),
    devices: z.array(
      z.object({
        deviceTypeId: z.string().min(1, "Gerätetyp wählen."),
        quantity: z.number({ error: quantityMessage }).int(quantityMessage).min(1, quantityMessage),
      }),
    ),
  })
  .superRefine((values, ctx) => {
    const seen = new Set<string>();
    values.devices.forEach((device, index) => {
      if (!device.deviceTypeId) return;
      if (seen.has(device.deviceTypeId)) {
        ctx.addIssue({
          code: "custom",
          path: ["devices", index, "deviceTypeId"],
          message: "Gerätetyp ist bereits aufgeführt.",
        });
      }
      seen.add(device.deviceTypeId);
    });
  });

export function toRequirements(courseType?: CourseType): Requirements {
  return {
    qualificationIds: courseType?.requiredQualifications.map((q) => q.id) ?? [],
    devices:
      courseType?.requiredDevices.map((device) => ({
        deviceTypeId: device.deviceType.id,
        quantity: device.quantity,
      })) ?? [],
  };
}

/**
 * The «Anforderungen» tab of the Kurstyp dialog: Qualifikationen the Ausbilder needs and Gerätetypen
 * with quantity. Planning checks the quantity against the Geräte of that type at the course's Standort.
 */
export function RequirementsFields({
  control,
  options,
}: {
  control: Control<{ requirements: Requirements }>;
  options: RequirementOptions;
}) {
  const devices = useFieldArray({ control, name: "requirements.devices" });
  const qualificationOptions = options.qualifications?.map((q) => ({ value: q.id, label: q.name }));

  return (
    <>
      <FormField
        control={control}
        name="requirements.qualificationIds"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Qualifikationen</FormLabel>
            {qualificationOptions ? (
              <CheckboxList
                options={qualificationOptions}
                value={field.value}
                onChange={field.onChange}
                emptyText="Noch keine Qualifikationen im Katalog."
              />
            ) : (
              <UnavailableNote>Qualifikationen konnten nicht geladen werden.</UnavailableNote>
            )}
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Geräte</p>
        {options.deviceTypes === null ? (
          <UnavailableNote>Gerätetypen konnten nicht geladen werden.</UnavailableNote>
        ) : (
          <>
            {devices.fields.length > 0 ? (
              <div className="grid grid-cols-[1fr_96px_32px] gap-2 text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
                <span>Gerätetyp</span>
                <span>Anzahl</span>
                <span />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Keine Geräte erforderlich.</p>
            )}
            {devices.fields.map((row, index) => (
              <div key={row.id} className="grid grid-cols-[1fr_96px_32px] items-start gap-2">
                <FormField
                  control={control}
                  name={`requirements.devices.${index}.deviceTypeId`}
                  render={({ field }) => (
                    <FormItem>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger className="w-full" aria-label="Gerätetyp">
                            <SelectValue placeholder="Gerätetyp wählen" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {options.deviceTypes?.map((deviceType) => (
                            <SelectItem key={deviceType.id} value={deviceType.id}>
                              <span className="font-mono text-xs text-muted-foreground">{deviceType.code}</span>
                              {deviceType.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name={`requirements.devices.${index}.quantity`}
                  render={({ field: { value, onChange, ...field } }) => (
                    <FormItem>
                      <FormControl>
                        <NumberInput {...field} value={value} onChange={onChange} min={1} aria-label="Anzahl" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Gerät entfernen"
                  onClick={() => devices.remove(index)}
                >
                  <XIcon />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => devices.append({ deviceTypeId: "", quantity: 1 })}
            >
              <PlusIcon data-icon="inline-start" />
              Gerät hinzufügen
            </Button>
          </>
        )}
      </div>
    </>
  );
}

function UnavailableNote({ children }: { children: string }) {
  return (
    <p className="rounded-lg border border-dashed border-input px-2.5 py-2 text-sm text-muted-foreground">{children}</p>
  );
}
