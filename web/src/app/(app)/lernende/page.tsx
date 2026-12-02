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
import { CreateApprenticeButton } from "@/components/lernende/create-apprentice-button";
import { PageHeader } from "@/components/shell/page-header";
import {
  APPRENTICES_PATH,
  apprenticeQuery,
  listApprenticesPage,
  type ApprenticeFilters,
} from "@/lib/api/apprentices";
import { listCohorts } from "@/lib/api/curriculum";
import { getMe } from "@/lib/api/me";
import { serverApiFetch } from "@/lib/api/server";
import { listVocationalSchools } from "@/lib/api/vocational-schools";
import {
  first,
  hasFilters,
  readListParams,
  uuidParam,
  type SearchParams,
} from "@/lib/list-params";

export const metadata: Metadata = { title: "Lernende" };

const SORTABLE = ["name", "school", "cohort"] as const;

/** Learners have a status, not an archive flag: finished and dropped are the «archived» scope. */
const STATUS_LABELS = {
  active: "Aktiv",
  archived: "Abgeschlossen / abgebrochen",
  all: "Alle Status",
};

/**
 * `/lernende`: paged list with the filters in the URL (`?q=&schule=&klasse=&jahrgang=&archiv=`). The
 * Jahrgang is start year and Lehrgang in one («2025 EFZ»), as planning is organised. The Klasse filter
 * belongs to the chosen Berufsschule and only shows once one is chosen. Most Lernende come from the
 * school export; planners and admins can also enter one by hand. No CSV import and no bulk actions.
 */
export default async function LernendePage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const list = readListParams(params, SORTABLE);
  const filters: Omit<ApprenticeFilters, "page" | "pageSize" | "sort" | "dir"> =
    {
      q: first(params.q),
      vocationalSchoolId: uuidParam(params.schule),
      schoolClassId: uuidParam(params.schule)
        ? uuidParam(params.klasse)
        : undefined,
      cohortId: uuidParam(params.jahrgang),
      archive: list.archive,
    };
  const [page, schools, cohorts, me] = await Promise.all([
    listApprenticesPage({ ...filters, ...list }, serverApiFetch),
    listVocationalSchools(undefined, serverApiFetch),
    listCohorts(serverApiFetch),
    getMe(serverApiFetch),
  ]);
  const canCreate = me.role === "planner" || me.role === "admin";

  const school = schools.find(
    (candidate) => candidate.id === filters.vocationalSchoolId,
  );
  // Newest first, EFZ before EBA within a year.
  const cohortOptions = [...cohorts]
    .sort((a, b) => b.startYear - a.startYear || b.track.localeCompare(a.track))
    .map((cohort) => ({ value: cohort.id, label: cohort.label }));
  const schoolOptions = schools.map((candidate) => ({
    id: candidate.id,
    shortName: candidate.shortName,
    name: candidate.name,
    classes: candidate.classes.map((cls) => ({ id: cls.id, code: cls.code })),
  }));

  return (
    <>
      <PageHeader
        title="Lernende"
        actions={
          <>
            <CsvMenu
              basePath={APPRENTICES_PATH}
              plural="Lernende"
              filters={apprenticeQuery(filters)}
              filtered={hasFilters(params)}
              importable={false}
            />
            {canCreate ? (
              <CreateApprenticeButton
                schools={schoolOptions}
                cohorts={cohortOptions.map((option) => ({
                  id: option.value,
                  label: option.label,
                }))}
              />
            ) : null}
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput placeholder="Name, E-Mail, Klasse" className="w-64" />
          <UrlCombobox
            param="schule"
            label="Berufsschule"
            allLabel="Alle Berufsschulen"
            searchPlaceholder="Berufsschule suchen"
            options={schools.map((school) => ({
              value: school.id,
              label: school.shortName,
              keywords: [school.name],
            }))}
            resets={["klasse"]}
            className="w-64"
          />
          {school ? (
            <UrlCombobox
              param="klasse"
              label="Klasse"
              allLabel="Alle Klassen"
              searchPlaceholder="Klasse suchen"
              options={school.classes.map((cls) => ({
                value: cls.id,
                label: cls.code,
              }))}
              className="w-48"
            />
          ) : null}
          <UrlSelect
            param="jahrgang"
            label="Jahrgang"
            allLabel="Alle Jahrgänge"
            options={cohortOptions}
            className="w-44"
          />
          <ArchiveFilter
            label="Status"
            labels={STATUS_LABELS}
            className="w-60"
          />
          <ResetFilters />
        </div>
        <ApprenticesTable apprentices={page.items} sortable />
        <Pagination
          total={page.total}
          page={list.page}
          pageSize={list.pageSize}
        />
      </div>
    </>
  );
}
