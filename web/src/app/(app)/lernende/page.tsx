import type { Metadata } from "next";
import {
  ArchiveFilter,
  CsvMenu,
  Pagination,
  ResetFilters,
  SearchInput,
  UrlCombobox,
  UrlSelect,
} from "@/components/data";
import { ApprenticesTable } from "@/components/lernende/apprentices-table";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import {
  APPRENTICES_PATH,
  apprenticeQuery,
  listApprenticesPage,
  type ApprenticeFilters,
} from "@/lib/api/apprentices";
import { listCohorts } from "@/lib/api/curriculum";
import { serverApiFetch } from "@/lib/api/server";
import { listVocationalSchools } from "@/lib/api/vocational-schools";
import { TRACK_LABELS } from "@/lib/labels";
import { first, hasFilters, oneOf, readListParams, uuidParam, type SearchParams } from "@/lib/list-params";

export const metadata: Metadata = { title: "Lernende" };

/** A four-digit year from the URL, else undefined. */
function yearParam(value: string | string[] | undefined): number | undefined {
  const text = first(value);
  return text && /^\d{4}$/.test(text) ? Number(text) : undefined;
}

const SORTABLE = ["name", "school", "cohort"] as const;

/** Learners have a status, not an archive flag: finished and dropped are the «archived» scope. */
const STATUS_LABELS = { active: "Aktiv", archived: "Abgeschlossen / abgebrochen", all: "Alle Status" };

const TRACK_OPTIONS = Object.entries(TRACK_LABELS).map(([value, label]) => ({ value, label }));

/**
 * `/lernende`: read-only, paged list with the filters in the URL (`?q=&schule=&klasse=&lehrjahr=
 * &lehrgang=&archiv=`). Lehrjahr (start year) and Lehrgang (EFZ / EBA) are independent; the Klasse filter
 * belongs to the chosen Berufsschule and only shows once one is chosen. Export only: the school export is the source, so no import and no bulk
 * actions. «Archiviert» are the finished and dropped Lernende.
 */
export default async function LernendePage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const list = readListParams(params, SORTABLE);
  const filters: Omit<ApprenticeFilters, "page" | "pageSize" | "sort" | "dir"> = {
    q: first(params.q),
    vocationalSchoolId: uuidParam(params.schule),
    schoolClassId: uuidParam(params.schule) ? uuidParam(params.klasse) : undefined,
    startYear: yearParam(params.lehrjahr),
    track: oneOf(params.lehrgang, ["efz", "eba"]),
    archive: list.archive,
  };
  const [page, schools, cohorts] = await Promise.all([
    listApprenticesPage({ ...filters, ...list }, serverApiFetch),
    listVocationalSchools(undefined, serverApiFetch),
    listCohorts(serverApiFetch),
  ]);

  const school = schools.find((candidate) => candidate.id === filters.vocationalSchoolId);
  // Newest first; one entry per year even though EFZ and EBA are separate Jahrgänge.
  const startYears = [...new Set(cohorts.map((cohort) => cohort.startYear))].sort((a, b) => b - a);

  return (
    <>
      <PageHeader
        title="Lernende"
        actions={
          <CsvMenu
            basePath={APPRENTICES_PATH}
            plural="Lernende"
            filters={apprenticeQuery(filters)}
            filtered={hasFilters(params)}
            importable={false}
          />
        }
      />
      <Card size="sm">
        <CardContent className="text-muted-foreground">
          Lernende kommen aus dem Export der Berufsschule und werden hier weder angelegt noch gelöscht. AHV-Nummer,
          E-Mail, Berufsschule und Klasse lassen sich auf der Detailseite korrigieren.
        </CardContent>
      </Card>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Name, E-Mail, Klasse" className="w-64" />
          <UrlCombobox
            param="schule"
            label="Berufsschule"
            allLabel="Alle Berufsschulen"
            searchPlaceholder="Berufsschule suchen"
            options={schools.map((school) => ({ value: school.id, label: school.shortName, keywords: [school.name] }))}
            resets={["klasse"]}
            className="w-64"
          />
          {school ? (
            <UrlCombobox
              param="klasse"
              label="Klasse"
              allLabel="Alle Klassen"
              searchPlaceholder="Klasse suchen"
              options={school.classes.map((cls) => ({ value: cls.id, label: cls.code }))}
              className="w-48"
            />
          ) : null}
          <UrlSelect
            param="lehrjahr"
            label="Lehrjahr"
            allLabel="Alle Lehrjahre"
            options={startYears.map((year) => ({ value: String(year), label: `Start ${year}` }))}
            className="w-40"
          />
          <UrlSelect
            param="lehrgang"
            label="Lehrgang"
            allLabel="Alle Lehrgänge"
            options={TRACK_OPTIONS}
            className="w-40"
          />
          <ArchiveFilter label="Status" labels={STATUS_LABELS} className="w-60" />
          <ResetFilters />
        </div>
        <ApprenticesTable apprentices={page.items} sortable />
        <Pagination total={page.total} page={list.page} pageSize={list.pageSize} />
      </div>
    </>
  );
}
