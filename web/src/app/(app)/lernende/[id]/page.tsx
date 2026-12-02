import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { UrlTabs, type UrlTab } from "@/components/data/url-tabs";
import { ApprenticeActions } from "@/components/lernende/apprentice-actions";
import { ApprenticeFacts } from "@/components/lernende/apprentice-facts";
import { ApprenticeHistory } from "@/components/lernende/apprentice-history";
import { PageHeader } from "@/components/shell/page-header";
import { PlaceholderCard } from "@/components/shell/placeholder-card";
import { getApprentice, getApprenticeHistory } from "@/lib/api/apprentices";
import { getMe } from "@/lib/api/me";
import { ApiError, serverApiFetch } from "@/lib/api/server";
import { listVocationalSchools } from "@/lib/api/vocational-schools";

type LernendePageProps = {
  params: Promise<{ id: string }>;
};

/** One request per render: `generateMetadata` and the page share the result. */
const loadApprentice = cache((id: string) => getApprentice(id, serverApiFetch));

/** 404 for an unknown id, 400 for a malformed one: both are «Nicht gefunden» for the user. */
function isMissing(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 400)
  );
}

export async function generateMetadata({
  params,
}: LernendePageProps): Promise<Metadata> {
  const { id } = await params;
  try {
    const apprentice = await loadApprentice(id);
    return { title: `${apprentice.firstName} ${apprentice.lastName}` };
  } catch {
    return { title: "Lernende/r" };
  }
}

/**
 * `/lernende/[id]`: the Stammdaten as facts under the header, then the tabs. Planners and admins
 * can correct AHV number, e-mail, school and class, and see those corrections under «Verlauf».
 */
export default async function LernendeDetailPage({
  params,
}: LernendePageProps) {
  const { id } = await params;
  const [apprentice, me] = await Promise.all([
    loadApprentice(id).catch((error: unknown) => {
      if (isMissing(error)) return null;
      throw error;
    }),
    getMe(serverApiFetch),
  ]);
  if (!apprentice) notFound();

  // The edit dialog and the history (it contains the AHV number) are for the roles that may write.
  const canEdit = me.role === "planner" || me.role === "admin";
  const [schools, history] = canEdit
    ? await Promise.all([
        listVocationalSchools(undefined, serverApiFetch),
        getApprenticeHistory(id, serverApiFetch),
      ])
    : [[], []];
  const schoolOptions = schools.map((school) => ({
    id: school.id,
    shortName: school.shortName,
    name: school.name,
    classes: school.classes.map((cls) => ({ id: cls.id, code: cls.code })),
  }));

  const tabs: UrlTab[] = [
    {
      value: "bildungsplan",
      label: "Bildungsplan",
      content: <PlaceholderCard>Kommt mit dem Import.</PlaceholderCard>,
    },
    {
      value: "kursteilnahmen",
      label: "Kursteilnahmen",
      content: <PlaceholderCard>Kommt mit dem Zeitplan.</PlaceholderCard>,
    },
  ];
  if (canEdit) {
    tabs.push({
      value: "verlauf",
      label: (
        <>
          Verlauf
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {history.length}
          </span>
        </>
      ),
      content: <ApprenticeHistory entries={history} />,
    });
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href="/lernende"
          className="inline-flex w-fit items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-3.5" />
          Lernende
        </Link>
        <PageHeader
          title={`${apprentice.firstName} ${apprentice.lastName}`}
          actions={
            canEdit ? (
              <ApprenticeActions
                apprentice={apprentice}
                schools={schoolOptions}
              />
            ) : null
          }
        />
      </div>

      <ApprenticeFacts apprentice={apprentice} />

      <UrlTabs tabs={tabs} />
    </>
  );
}
