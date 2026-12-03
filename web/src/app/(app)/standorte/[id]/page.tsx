import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { ActiveBadge, MetaItem, MetaList, UrlTabs } from "@/components/data";
import { PageHeader } from "@/components/shell/page-header";
import { DevicesPanel } from "@/components/standorte/devices-panel";
import { LocationActions } from "@/components/standorte/location-actions";
import { RoomsPanel } from "@/components/standorte/rooms-panel";
import { UkBadge } from "@/components/standorte/uk-badge";
import { Card, CardContent } from "@/components/ui/card";
import { listDevicesAtLocation } from "@/lib/api/devices";
import { listDeviceTypes } from "@/lib/api/device-types";
import { getLocation, listLocations } from "@/lib/api/locations";
import { ApiError, serverApiFetch } from "@/lib/api/server";
import { LANGUAGE_LABELS } from "@/lib/labels";

type StandortPageProps = {
  params: Promise<{ id: string }>;
};

/** One request per render: `generateMetadata` and the page share the result. */
const loadLocation = cache((id: string) => getLocation(id, serverApiFetch));

/** 404 for an unknown id, 400 for a malformed one: both are «Nicht gefunden» for the user. */
function isMissing(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

export async function generateMetadata({ params }: StandortPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const location = await loadLocation(id);
    return { title: location.name };
  } catch {
    return { title: "Standort" };
  }
}

export default async function StandortPage({ params }: StandortPageProps) {
  const { id } = await params;
  const [location, devices, deviceTypes, locations] = await Promise.all([
    loadLocation(id).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    }),
    // The Geräte tab degrades to a message when the endpoint is unavailable.
    listDevicesAtLocation(id, serverApiFetch).catch(() => null),
    listDeviceTypes(serverApiFetch).catch(() => []),
    listLocations({}, serverApiFetch).catch(() => []),
  ]);
  if (!location) notFound();

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href="/standorte"
          className="inline-flex w-fit items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-3.5" />
          Standorte
        </Link>
        <PageHeader title={location.name} actions={<LocationActions location={location} />} />
      </div>

      <Card size="sm">
        <CardContent>
          <MetaList>
            <MetaItem label="Code">
              <span className="font-mono">{location.code}</span>
            </MetaItem>
            <MetaItem label="ÜK-Standort">{location.hostsUk ? <UkBadge /> : "nein"}</MetaItem>
            <MetaItem label="Sprachregion">{LANGUAGE_LABELS[location.languageRegion]}</MetaItem>
            <MetaItem label="Status">
              <ActiveBadge active={location.active} />
            </MetaItem>
          </MetaList>
        </CardContent>
      </Card>

      <UrlTabs
        tabs={[
          {
            value: "raeume",
            label: (
              <>
                Räume
                <span className="font-mono text-xs text-muted-foreground tabular-nums">{location.rooms.length}</span>
              </>
            ),
            content: <RoomsPanel locationId={location.id} rooms={location.rooms} />,
          },
          {
            value: "geraete",
            label: (
              <>
                Geräte
                {devices ? (
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">{devices.length}</span>
                ) : null}
              </>
            ),
            content: (
              <DevicesPanel
                locationId={location.id}
                devices={devices}
                deviceTypes={deviceTypes.map(({ id, code, name }) => ({ id, code, name }))}
                locations={locations.map(({ id, code, name }) => ({ id, code, name }))}
              />
            ),
          },
        ]}
      />
    </>
  );
}
