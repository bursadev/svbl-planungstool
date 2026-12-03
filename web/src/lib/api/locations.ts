import { apiFetch } from "./client";
import { withQuery } from "./query";
import type { ApiFetcher } from "./request";
import { fetchPage, type ListPageParams, type Page } from "./tabular";
import type { Language } from "../format";
import type { Review } from "./reviews";

/** What a room can be used for; a room has one or both. */
export type RoomPurpose = "theory" | "practice";

export type Room = {
  id: string;
  locationId: string;
  name: string;
  /** «Geeignet für», at least one. */
  purposes: RoomPurpose[];
  capacity: number | null;
  active: boolean;
};

/** `GET /locations` and `GET /locations/:id`; both include the rooms sorted by name. */
export type Location = {
  /** Prüfung of the row; the badge opens the review dialog. */
  review: Review;
  id: string;
  code: string;
  name: string;
  languageRegion: Language;
  hostsUk: boolean;
  active: boolean;
  rooms: Room[];
  createdAt: string;
  updatedAt: string;
};

export type CreateLocation = {
  code: string;
  name: string;
  languageRegion: Language;
  hostsUk?: boolean;
  active?: boolean;
};

export type UpdateLocation = Partial<CreateLocation>;

export type CreateRoom = {
  name: string;
  /** «Geeignet für», at least one. */
  purposes: RoomPurpose[];
  capacity?: number | null;
  active?: boolean;
};

export type UpdateRoom = Partial<CreateRoom>;

/** Filters of `GET /locations`; `q` matches code and name. */
export type LocationFilters = ListPageParams & {
  q?: string;
  languageRegion?: Language;
  hostsUk?: boolean;
};

export const LOCATIONS_PATH = "/locations";

/** The filters as API query parameters. */
export function locationQuery(filters: LocationFilters = {}): Record<string, string | number | undefined> {
  const { hostsUk, ...rest } = filters;
  return { ...rest, hostsUk: hostsUk === undefined ? undefined : String(hostsUk) };
}

/**
 * Standorte sorted by name, all of them unless `page` is set. Defaults to the browser client;
 * Server Components pass `serverApiFetch` from `@/lib/api/server`.
 */
export function listLocations(filters: LocationFilters = {}, fetcher: ApiFetcher = apiFetch): Promise<Location[]> {
  return fetcher<Location[]>(withQuery(LOCATIONS_PATH, locationQuery(filters)));
}

/** One page of Standorte with the total number of matches. */
export function listLocationsPage(filters: LocationFilters, fetcher: ApiFetcher = apiFetch): Promise<Page<Location>> {
  return fetchPage<Location>(withQuery(LOCATIONS_PATH, locationQuery(filters)), fetcher);
}

/** One Standort with its rooms; throws `ApiError` 404 when it does not exist. */
export function getLocation(id: string, fetcher: ApiFetcher = apiFetch): Promise<Location> {
  return fetcher<Location>(`/locations/${encodeURIComponent(id)}`);
}

export function createLocation(dto: CreateLocation, fetcher: ApiFetcher = apiFetch): Promise<Location> {
  return fetcher<Location>("/locations", { method: "POST", body: dto });
}

export function updateLocation(id: string, dto: UpdateLocation, fetcher: ApiFetcher = apiFetch): Promise<Location> {
  return fetcher<Location>(`/locations/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

/** Hard delete; the backend answers 409 with a message while the Standort is still referenced. */
export function deleteLocation(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/locations/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function createRoom(locationId: string, dto: CreateRoom, fetcher: ApiFetcher = apiFetch): Promise<Room> {
  return fetcher<Room>(`/locations/${encodeURIComponent(locationId)}/rooms`, { method: "POST", body: dto });
}

export function updateRoom(id: string, dto: UpdateRoom, fetcher: ApiFetcher = apiFetch): Promise<Room> {
  return fetcher<Room>(`/rooms/${encodeURIComponent(id)}`, { method: "PATCH", body: dto });
}

export function deleteRoom(id: string, fetcher: ApiFetcher = apiFetch): Promise<void> {
  return fetcher<void>(`/rooms/${encodeURIComponent(id)}`, { method: "DELETE" });
}
