import type { Metadata } from "next";
import { DeviceTypesPanel } from "@/components/kataloge/device-types-panel";
import { listDeviceTypesPage } from "@/lib/api/device-types";
import { listQualifications } from "@/lib/api/qualifications";
import { serverApiFetch } from "@/lib/api/server";
import { first, hasFilters, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Gerätetypen" };

/** `/kataloge/geraetetypen`: the Gerätetypen, searched on the server (`?q=`); not paged. */
export default async function GeraetetypenPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const filters = { q: first(params.q) };
  const [deviceTypes, qualifications] = await Promise.all([
    listDeviceTypesPage(filters, serverApiFetch),
    // The Gerätetyp dialog picks from every qualification, independent of the search.
    listQualifications(serverApiFetch),
  ]);
  return (
    <DeviceTypesPanel
      types={deviceTypes.items}
      qualifications={qualifications}
      filters={filters}
      filtered={hasFilters(params)}
    />
  );
}
