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
import { createDevice, updateDevice, type CreateDevice, type DeviceRow } from "@/lib/api/devices";

export type Option = { id: string; code: string; name: string };

/** Mirrors `CreateDeviceDto`: type and Standort required, the rest optional. */
const schema = z.object({
  deviceTypeId: z.string().min(1, "Pflichtfeld."),
  locationId: z.string().min(1, "Pflichtfeld."),
  internalNumber: z.string().trim(),
  model: z.string().trim(),
  lithiumIon: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

function toFormValues(locationId: string, device?: DeviceRow): FormValues {
  return {
    deviceTypeId: device?.deviceType.id ?? "",
    locationId: device?.location.id ?? locationId,
    internalNumber: device?.internalNumber ?? "",
    model: device?.model ?? "",
    lithiumIon: device?.lithiumIon ?? false,
  };
}

function toDto(values: FormValues): CreateDevice {
  return {
    deviceTypeId: values.deviceTypeId,
    locationId: values.locationId,
    internalNumber: values.internalNumber || null,
    model: values.model || null,
    lithiumIon: values.lithiumIon,
  };
}

type DeviceDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  locationId: string;
  deviceTypes: Option[];
  locations: Option[];
  /** Present for «Gerät bearbeiten», absent for «Gerät hinzufügen». */
  device?: DeviceRow;
};

/** Create and edit share this dialog; changing the Standort moves the Gerät there. */
export function DeviceDialog({ open, onOpenChange, locationId, deviceTypes, locations, device }: DeviceDialogProps) {
  const router = useRouter();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(locationId, device),
  });

  useEffect(() => {
    if (open) form.reset(toFormValues(locationId, device));
  }, [open, locationId, device, form]);

  async function onSubmit(values: FormValues) {
    try {
      if (device) await updateDevice(device.id, toDto(values));
      else await createDevice(toDto(values));
      toast.success(values.locationId === locationId ? "Gerät gespeichert" : "Gerät verschoben");
      onOpenChange(false);
      router.refresh();
    } catch (error) {
      applyApiErrors(form, error);
    }
  }

  return (
    <FormDialog
      title={device ? "Gerät bearbeiten" : "Gerät hinzufügen"}
      open={open}
      onOpenChange={onOpenChange}
      form={form}
      onSubmit={onSubmit}
    >
      <FormField
        control={form.control}
        name="deviceTypeId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Gerätetyp</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Gerätetyp wählen" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {deviceTypes.map((type) => (
                  <SelectItem key={type.id} value={type.id}>
                    <span className="font-mono">{type.code}</span> {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-[1fr_2fr] gap-3">
        <FormField
          control={form.control}
          name="internalNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Interne Nr.</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="off" placeholder="optional" className="font-mono" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="model"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Hersteller / Modell</FormLabel>
              <FormControl>
                <Input {...field} autoComplete="off" placeholder="optional" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={form.control}
        name="lithiumIon"
        render={({ field }) => (
          <SwitchRow label="Li-Ionen-Akku" checked={field.value} onCheckedChange={field.onChange} />
        )}
      />

      {device ? (
        <FormField
          control={form.control}
          name="locationId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Standort</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {locations.map((location) => (
                    <SelectItem key={location.id} value={location.id}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
    </FormDialog>
  );
}
