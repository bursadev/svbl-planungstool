import type { Metadata } from "next";
import { CreateInstructorButton } from "@/components/ausbilder/create-instructor-button";
import { FiltersBar } from "@/components/ausbilder/filters-bar";
import { InstructorsTable } from "@/components/ausbilder/instructors-table";
import { toLocationOptions } from "@/components/ausbilder/options";
import { ArchiveFilter, Pagination, ResetFilters, SearchInput } from "@/components/data";
import { PageHeader } from "@/components/shell/page-header";
import { listInstructorsPage, type InstructorFilters } from "@/lib/api/instructors";
import { listLocations } from "@/lib/api/locations";
import { serverApiFetch } from "@/lib/api/server";
import { listQualifications } from "@/lib/api/qualifications";
import { first, oneOf, readListParams, uuidParam, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Ausbilder" };

const SORTABLE = ["name", "location", "employmentType"] as const;

/** `?gueltigkeit=` values and their API counterparts. */
const VALIDITY_PARAMS = {
  gueltig: "valid",
  laeuft_ab: "expiring",
  abgelaufen: "expired",
} as const;

type ValidityParam = keyof typeof VALIDITY_PARAMS;

/**
 * `/ausbilder`: the list with its filters, sorting and paging in the URL, rendered on the server
 * with the signed-in user's token. Filters: `q`, `qualifikation`, `gueltigkeit`, `sprache`,
 * `standort`, `anstellung`, `archiv` (archived = inactive). «Ausbilder anlegen» sits at the
 * end of the filter row; no CSV and no bulk actions.
 */
export default async function AusbilderPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const list = readListParams(params, SORTABLE);
  const validity = oneOf(params.gueltigkeit, Object.keys(VALIDITY_PARAMS) as ValidityParam[]);
  const filters: Omit<InstructorFilters, "page" | "pageSize" | "sort" | "dir"> = {
    q: first(params.q),
    language: oneOf(params.sprache, ["de", "fr", "it"]),
    locationId: uuidParam(params.standort),
    employmentType: oneOf(params.anstellung, ["employee", "freelancer"]),
    qualificationId: uuidParam(params.qualifikation),
    qualificationStatus: validity && VALIDITY_PARAMS[validity],
    archive: list.archive,
  };

  const [page, qualifications, locations] = await Promise.all([
    listInstructorsPage({ ...filters, ...list }, serverApiFetch),
    // The qualification filter degrades to «Alle» when the catalogue is unavailable.
    listQualifications(serverApiFetch).catch(() => []),
    listLocations(undefined, serverApiFetch),
  ]);
  const locationOptions = toLocationOptions(locations);

  return (
    <>
      <PageHeader title="Ausbilder" />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Name, E-Mail, Telefon, Standort" className="w-72" />
          <FiltersBar
            qualifications={qualifications.filter((q) => q.active).map(({ id, name }) => ({ id, name }))}
            locations={locationOptions}
          />
          <ArchiveFilter />
          <ResetFilters />
          <div className="ms-auto">
            <CreateInstructorButton locations={locationOptions} />
          </div>
        </div>
        <InstructorsTable instructors={page.items} />
        <Pagination total={page.total} page={list.page} pageSize={list.pageSize} />
      </div>
    </>
  );
}
