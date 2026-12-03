import type { Metadata } from "next";
import { Pagination, ResetFilters, SearchInput } from "@/components/data";
import { CourseTypeFilters } from "@/components/kurse/course-type-filters";
import { CourseTypesTable } from "@/components/kurse/course-types-table";
import { CreateCourseTypeButton } from "@/components/kurse/create-course-type-button";
import { parseKind, parseTrackFilter } from "@/components/kurse/search-params";
import { listCourseTypesPage, type CourseTypeFilters as Filters } from "@/lib/api/course-types";
import { listDeviceTypes } from "@/lib/api/device-types";
import { serverApiFetch } from "@/lib/api/server";
import { listQualifications } from "@/lib/api/qualifications";
import { first, hasFilters, oneOf, readListParams, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Kurstypen" };

const SORTABLE = ["code", "name", "duration"] as const;

/**
 * `/kataloge/kurstypen`: the Kurstypen as a paged table, filtered on the server. Filters in the URL:
 * `q`, `art`, `lehrgang` (Bildungsplan `efz`, `eba` or `keiner`), `sprache`; plus paging and sorting.
 */
export default async function KurstypenPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const list = readListParams(params, SORTABLE);
  const filters: Omit<Filters, "page" | "pageSize" | "sort" | "dir"> = {
    q: first(params.q),
    kind: parseKind(params.art),
    track: parseTrackFilter(params.lehrgang),
    language: oneOf(params.sprache, ["de", "fr", "it"]),
  };
  const filtered = hasFilters(params);

  const [page, qualifications, deviceTypes] = await Promise.all([
    // No archive scope: Kurstypen are deleted, not archived.
    listCourseTypesPage(
      { ...filters, page: list.page, pageSize: list.pageSize, sort: list.sort, dir: list.dir },
      serverApiFetch,
    ),
    // Pickers of the dialog's «Anforderungen» tab; it says so when one is unavailable.
    listQualifications(serverApiFetch).catch(() => null),
    listDeviceTypes(serverApiFetch).catch(() => null),
  ]);

  const options = { qualifications, deviceTypes };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput placeholder="Code, Name" className="w-72" />
        <CourseTypeFilters />
        <ResetFilters />
        <div className="ms-auto">
          <CreateCourseTypeButton options={options} />
        </div>
      </div>
      <CourseTypesTable
        courseTypes={page.items}
        options={options}
        emptyText={filtered ? "Keine Kurstypen für diese Filter." : "Noch keine Kurstypen erfasst."}
      />
      <Pagination total={page.total} page={list.page} pageSize={list.pageSize} />
    </>
  );
}
