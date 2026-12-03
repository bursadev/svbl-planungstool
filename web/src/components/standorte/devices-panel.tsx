"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { DataTable, DataTableCell, DataTableEmpty, DataTableHead } from "@/components/data";
import { ConfirmDialog } from "@/components/form";
import { Button } from "@/components/ui/button";
import { TableBody, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError } from "@/lib/api";
import { deleteDevice, type DeviceRow } from "@/lib/api/devices";
import { DeviceDialog, type Option } from "./device-dialog";

const COLUMNS = 5;

type DevicesPanelProps = {
  locationId: string;
  /** `null` when the API failed. */
  devices: DeviceRow[] | null;
  deviceTypes: Option[];
  locations: Option[];
};

/** «GG 5» for titles and confirmations; the model when there is no number. */
function deviceLabel(device: DeviceRow): string {
  return [device.deviceType.code, device.internalNumber ?? device.model].filter(Boolean).join(" ");
}

/** Tab «Geräte»: the Geräte at this Standort, a count per type, per-row edit and delete, «Gerät hinzufügen». */
export function DevicesPanel({ locationId, devices, deviceTypes, locations }: DevicesPanelProps) {
  const router = useRouter();
  // The dialogs keep their last target while closing, so the title does not flip mid-animation.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<DeviceRow | undefined>();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeviceRow | undefined>();

  if (devices === null) {
    return <p className="py-3 text-sm text-muted-foreground">Geräte konnten nicht geladen werden.</p>;
  }

  const perType = new Map<string, number>();
  for (const device of devices) perType.set(device.deviceType.code, (perType.get(device.deviceType.code) ?? 0) + 1);

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await deleteDevice(deleteTarget.id);
      toast.success("Gerät gelöscht");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Unerwarteter Fehler.");
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {devices.length} {devices.length === 1 ? "Gerät" : "Geräte"}
          {[...perType].map(([code, count]) => (
            <span key={code}>
              {" · "}
              <span className="font-mono tabular-nums">
                {count} × {code}
              </span>
            </span>
          ))}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setEditTarget(undefined);
            setDialogOpen(true);
          }}
          disabled={deviceTypes.length === 0}
          title={deviceTypes.length === 0 ? "Zuerst einen Gerätetyp unter Kataloge anlegen." : undefined}
        >
          <PlusIcon data-icon="inline-start" />
          Gerät hinzufügen
        </Button>
      </div>

      <DataTable>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <DataTableHead>Gerätetyp</DataTableHead>
            <DataTableHead>Interne Nr.</DataTableHead>
            <DataTableHead>Hersteller / Modell</DataTableHead>
            <DataTableHead>Akku</DataTableHead>
            <DataTableHead className="w-0">
              <span className="sr-only">Aktionen</span>
            </DataTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {devices.length === 0 ? (
            <DataTableEmpty colSpan={COLUMNS}>Noch keine Geräte erfasst.</DataTableEmpty>
          ) : (
            devices.map((device) => (
              <TableRow key={device.id}>
                <DataTableCell>
                  <span className="font-mono font-medium">{device.deviceType.code}</span>{" "}
                  <span className="text-muted-foreground">{device.deviceType.name}</span>
                </DataTableCell>
                <DataTableCell className="font-mono tabular-nums">
                  {device.internalNumber ?? <span className="text-muted-foreground">–</span>}
                </DataTableCell>
                <DataTableCell>{device.model ?? <span className="text-muted-foreground">–</span>}</DataTableCell>
                <DataTableCell>
                  {device.lithiumIon ? "Li-Ionen" : <span className="text-muted-foreground">–</span>}
                </DataTableCell>
                <DataTableCell className="py-1.5 text-right">
                  <div className="flex justify-end gap-1">
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        setEditTarget(device);
                        setDialogOpen(true);
                      }}
                    >
                      Bearbeiten
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      className="text-destructive hover:text-destructive"
                      onClick={() => {
                        setDeleteTarget(device);
                        setConfirmOpen(true);
                      }}
                    >
                      Löschen
                    </Button>
                  </div>
                </DataTableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTable>

      <DeviceDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        locationId={locationId}
        deviceTypes={deviceTypes}
        locations={locations}
        device={editTarget}
      />
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={deleteTarget ? `Gerät «${deviceLabel(deleteTarget)}» löschen?` : "Gerät löschen?"}
        description="Das Gerät wird dauerhaft gelöscht."
        onConfirm={handleDelete}
      />
    </div>
  );
}
