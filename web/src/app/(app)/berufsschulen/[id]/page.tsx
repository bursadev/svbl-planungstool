import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { SchoolActions } from "@/components/berufsschulen/school-actions";
import { SchoolClassesPanel, UNKNOWN_START, type ClassGroup } from "@/components/berufsschulen/school-classes-panel";
import { SchoolHistory } from "@/components/berufsschulen/school-history";
import { ActiveBadge, MetaItem, MetaList, UrlTabs, type UrlTab } from "@/components/data";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { listLocations } from "@/lib/api/locations";
import { ApiError, serverApiFetch } from "@/lib/api/server";
import { getMe } from "@/lib/api/me";
import { getSchoolHistory, getVocationalSchool, type SchoolClass } from "@/lib/api/vocational-schools";
import { LANGUAGE_LABELS, formatSchoolYear } from "@/lib/format";
import { first, type SearchParams } from "@/lib/list-params";

type BerufsschuleDetailPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
};

/** One request per render: `generateMetadata` and the page share the result. */
const loadSchool = cache((id: string) => getVocationalSchool(id, serverApiFetch));

/** 404 for an unknown id, 400 for a malformed one: both are «Nicht gefunden» for the user. */
function isMissing(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

/** Lower case without accents, so «lof» finds «LÖF». */
function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/**
 * The classes grouped by start year (Lehrbeginn), newest first. A class takes the start year of its
 * learners' Jahrgang, EFZ and EBA alike; a class without learners has none yet and comes last.
 */
function groupByStartYear(classes: SchoolClass[]): ClassGroup[] {
  const groups = new Map<string, ClassGroup>();
  for (const schoolClass of classes) {
    const year = schoolClass.cohort?.startYear;
    const key = year === undefined ? UNKNOWN_START : String(year);
    const group = groups.get(key) ?? {
      key,
      label: year === undefined ? "Lehrbeginn unbekannt (ohne Lernende)" : `Lehrbeginn ${formatSchoolYear(year)}`,
      classes: [],
    };
    group.classes.push(schoolClass);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => {
    if (a.key === UNKNOWN_START) return 1;
    if (b.key === UNKNOWN_START) return -1;
    return Number(b.key) - Number(a.key);
  });
}

export async function generateMetadata({ params }: BerufsschuleDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const school = await loadSchool(id);
    return { title: school.name };
  } catch {
    return { title: "Berufsschule" };
  }
}

/**
 * `/berufsschulen/[id]`: what planning reads of the school (language, ÜK-Standort) and its classes,
 * searchable by code (`?q=`) and filterable by start year (`?startjahr=<year>|unbekannt`).
 */
export default async function BerufsschuleDetailPage({ params, searchParams }: BerufsschuleDetailPageProps) {
  const { id } = await params;
  const query = await searchParams;
  const [school, locations, me] = await Promise.all([
    loadSchool(id).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    }),
    listLocations(undefined, serverApiFetch),
    getMe(serverApiFetch),
  ]);
  if (!school) notFound();
  // Creating classes and the history are for the roles that may write.
  const canEdit = me.role === "planner" || me.role === "admin";
  const history = canEdit ? await getSchoolHistory(id, serverApiFetch) : [];
  // The ÜK-Standort picker only needs id, name and the ÜK flag.
  const locationOptions = locations.map(({ id: locationId, name, hostsUk }) => ({ id: locationId, name, hostsUk }));

  const allGroups = groupByStartYear(school.classes);
  const startYearOptions = allGroups.map((group) => ({
    value: group.key,
    label: group.key === UNKNOWN_START ? "Unbekannt" : formatSchoolYear(Number(group.key)),
  }));
  const search = normalize(first(query.q)?.trim() ?? "");
  const startYear = first(query.startjahr);
  const groups = allGroups
    .filter((group) => !startYear || group.key === startYear)
    .map((group) => ({
      ...group,
      classes: search ? group.classes.filter((c) => normalize(c.code).includes(search)) : group.classes,
    }))
    .filter((group) => group.classes.length > 0);

  const tabs: UrlTab[] = [
    {
      value: "klassen",
      label: (
        <>
          Klassen
          <span className="font-mono text-xs text-muted-foreground tabular-nums">{school.classes.length}</span>
        </>
      ),
      content: (
        <SchoolClassesPanel
          schoolId={school.id}
          groups={groups}
          total={school.classes.length}
          startYearOptions={startYearOptions}
          canEdit={canEdit}
        />
      ),
    },
  ];
  if (canEdit) {
    tabs.push({
      value: "verlauf",
      label: (
        <>
          Verlauf
          <span className="font-mono text-xs text-muted-foreground tabular-nums">{history.length}</span>
        </>
      ),
      content: <SchoolHistory entries={history} />,
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href="/berufsschulen"
          className="inline-flex w-fit items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-3.5" />
          Berufsschulen
        </Link>
        <PageHeader title={school.name} actions={<SchoolActions school={school} locations={locationOptions} />} />
      </div>

      <Card size="sm">
        <CardContent>
          <MetaList>
            <MetaItem label="Unterrichtssprache">{LANGUAGE_LABELS[school.language]}</MetaItem>
            <MetaItem label="ÜK-Standort">
              <Link href={`/standorte/${school.nearestLocation.id}`} className="hover:underline">
                {school.nearestLocation.name}
              </Link>
            </MetaItem>
            <MetaItem label="Lernende">
              <Link href={`/lernende?schule=${school.id}`} className="font-mono tabular-nums hover:underline">
                {school.apprenticeCount}
              </Link>
            </MetaItem>
            <MetaItem label="Status">
              <ActiveBadge active={school.active} />
            </MetaItem>
          </MetaList>
        </CardContent>
      </Card>

      <UrlTabs tabs={tabs} />
    </>
  );
}
