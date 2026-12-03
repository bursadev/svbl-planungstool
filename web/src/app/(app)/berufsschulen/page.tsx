import type { Metadata } from "next";
import { CreateSchoolButton } from "@/components/berufsschulen/create-school-button";
import { SchoolFiltersBar } from "@/components/berufsschulen/filters-bar";
import { SchoolsTable } from "@/components/berufsschulen/schools-table";
import { ArchiveFilter, ResetFilters, SearchInput } from "@/components/data";
import { PageHeader } from "@/components/shell/page-header";
import { listLocations } from "@/lib/api/locations";
import { serverApiFetch } from "@/lib/api/server";
import { listVocationalSchools, type VocationalSchoolFilters } from "@/lib/api/vocational-schools";
import { first, readListParams, uuidParam, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Berufsschulen" };

const SORTABLE = ["name", "location"] as const;

/**
 * `/berufsschulen`: schools with their classes, rendered on the server with the signed-in user's
 * token. About 30 schools, so no paging. Filters in the URL: `q`, `standort`, `archiv`; «Berufsschule
 * anlegen» sits at the end of the filter row.
 */
export default async function BerufsschulenPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const list = readListParams(params, SORTABLE);
  const filters: Omit<VocationalSchoolFilters, "page" | "pageSize" | "sort" | "dir"> = {
    q: first(params.q),
    nearestLocationId: uuidParam(params.standort),
    archive: list.archive,
  };

  const [schools, locations] = await Promise.all([
    listVocationalSchools({ ...filters, sort: list.sort, dir: list.dir }, serverApiFetch),
    listLocations(undefined, serverApiFetch),
  ]);
  // The ÜK-Standort picker only needs id, name and the ÜK flag; rooms stay on the server.
  const locationOptions = locations.map(({ id, name, hostsUk }) => ({
    id,
    name,
    hostsUk,
  }));
  const ukLocations = locationOptions.filter((location) => location.hostsUk);

  return (
    <>
      <PageHeader title="Berufsschulen" />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Name oder ÜK-Standort" className="w-72" />
          <SchoolFiltersBar locations={ukLocations} />
          <ArchiveFilter />
          <ResetFilters />
          <div className="ms-auto">
            <CreateSchoolButton locations={locationOptions} />
          </div>
        </div>
        <SchoolsTable schools={schools} />
      </div>
    </>
  );
}
