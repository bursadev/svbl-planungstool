import type { EngineContext } from './check.js';
import type { IsoDate } from './types.js';

export interface DeviceCheckItem {
  deviceTypeId: string;
  name: string;
  needed: number;
  total: number;
  reserved: number;
  free: number;
  ok: boolean;
}

/**
 * Per required device type: the Geräte at the location minus the ledger's
 * reservations, on the worst of the course days.
 */
export function deviceCheck(
  course: { courseTypeId: string; locationId: string; dates: IsoDate[] },
  ctx: EngineContext,
): DeviceCheckItem[] {
  const type = ctx.snapshot.courseTypes.get(course.courseTypeId);
  if (!type) return [];
  const devices = [...ctx.snapshot.devices.values()];
  return type.requiredDevices.map(({ deviceTypeId, quantity }) => {
    const name =
      ctx.snapshot.deviceTypes.get(deviceTypeId)?.name ?? deviceTypeId;
    const total = devices.filter(
      (d) =>
        d.deviceTypeId === deviceTypeId && d.locationId === course.locationId,
    ).length;
    let worst: DeviceCheckItem | null = null;
    for (const date of course.dates) {
      const reserved = ctx.ledger.deviceUse(
        course.locationId,
        deviceTypeId,
        date,
      );
      const free = total - reserved;
      const item: DeviceCheckItem = {
        deviceTypeId,
        name,
        needed: quantity,
        total,
        reserved,
        free,
        ok: free >= quantity,
      };
      if (worst === null || item.free < worst.free) worst = item;
    }
    return (
      worst ?? {
        deviceTypeId,
        name,
        needed: quantity,
        total,
        reserved: 0,
        free: 0,
        ok: false,
      }
    );
  });
}
