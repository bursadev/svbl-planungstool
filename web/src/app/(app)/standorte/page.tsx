import type { Metadata } from "next";
import { ArchiveFilter, Pagination, ResetFilters, SearchInput } from "@/components/data";
import { PageHeader } from "@/components/shell/page-header";
import { CreateLocationButton } from "@/components/standorte/create-location-button";
import { LocationFiltersBar } from "@/components/standorte/filters-bar";
import { LocationsTable } from "@/components/standorte/locations-table";
import { listLocationsPage, type LocationFilters } from "@/lib/api/locations";
import { serverApiFetch } from "@/lib/api/server";
import { first, oneOf, readListParams, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Standorte" };

const SORTABLE = ["name", "code"] as const;

/** `/standorte`: the list with its filters, sorting and paging in the URL. Filters: `q`, `sprache`, `uek`, `archiv`. */
export default async function StandortePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const list = readListParams(params, SORTABLE);
  const uek = oneOf(params.uek, ["ja", "nein"]);
  const filters: Omit<LocationFilters, "page" | "pageSize" | "sort" | "dir"> = {
    q: first(params.q),
    languageRegion: oneOf(params.sprache, ["de", "fr", "it"]),
    hostsUk: uek === undefined ? undefined : uek === "ja",
    archive: list.archive,
  };
  const page = await listLocationsPage({ ...filters, ...list }, serverApiFetch);

  return (
    <>
      <PageHeader title="Standorte" actions={<CreateLocationButton />} />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Name, Code" className="w-72" />
          <LocationFiltersBar />
          <ArchiveFilter />
          <ResetFilters />
        </div>
        <LocationsTable locations={page.items} />
        <Pagination total={page.total} page={list.page} pageSize={list.pageSize} />
      </div>
    </>
  );
}
