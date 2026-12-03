import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";

/** One row of `GET /devices`: a Gerät at a Standort. */
export type DeviceRow = {
  id: string;
  deviceType: { id: string; code: string; name: string };
  location: { id: string; code: string; name: string };
  /** «Interne Nr.», e.g. «5» or «S1». */
  internalNumber: string | null;
  /** «Hersteller / Modell». */
  model: string | null;
  lithiumIon: boolean;
};

export type CreateDevice = {
  deviceTypeId: string;
  locationId: string;
  internalNumber?: string | null;
  model?: string | null;
  lithiumIon?: boolean;
};

export type UpdateDevice = Partial<CreateDevice>;

/**
 * Geräte at a Standort, sorted by type code and number. Defaults to the browser client; Server
 * Components pass `serverApiFetch` from `@/lib/api/server`.
 */
export function listDevicesAtLocation(locationId: string, fetcher: ApiFetcher = apiFetch): Promise<DeviceRow[]> {
  return fetcher<DeviceRow[]>(withQuery("/devices", { locationId }));
}

export function createDevice(dto: CreateDevice, fetcher: ApiFetcher = apiFetch): Promise<DeviceRow> {
  return fetcher<DeviceRow>("/devices", { method: "POST", body: dto });
}

export function updateDevice(id: string, dto: UpdateDevice, fetcher: ApiFetcher = apiFetch): Promise<DeviceRow> {
  return fetcher<DeviceRow>(`/devices/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

export function deleteDevice(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/devices/${encodeURIComponent(id)}`, { method: "DELETE" });
}
