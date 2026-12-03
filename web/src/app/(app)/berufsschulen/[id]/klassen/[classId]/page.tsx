import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "lucide-react";
import { ClassActions } from "@/components/berufsschulen/class-actions";
import { formatClassDays } from "@/components/berufsschulen/labels";
import { MetaItem, MetaList, SectionHeader } from "@/components/data";
import { ApprenticesTable } from "@/components/lernende/apprentices-table";
import { PageHeader } from "@/components/shell/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { listApprentices } from "@/lib/api/apprentices";
import { listCohorts } from "@/lib/api/curriculum";
import { getMe } from "@/lib/api/me";
import { ApiError, serverApiFetch } from "@/lib/api/server";
import { getSchoolClass } from "@/lib/api/vocational-schools";

type KlassePageProps = {
  params: Promise<{ id: string; classId: string }>;
};

const loadClass = cache((id: string) => getSchoolClass(id, serverApiFetch));

function isMissing(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 404 || error.status === 400);
}

export async function generateMetadata({ params }: KlassePageProps): Promise<Metadata> {
  const { classId } = await params;
  try {
    const schoolClass = await loadClass(classId);
    return { title: `${schoolClass.code} · ${schoolClass.school.name}` };
  } catch {
    return { title: "Klasse" };
  }
}

/**
 * `/berufsschulen/[id]/klassen/[classId]`: one class with its school days (what planning reads)
 * and its learners, each linking to their Lernende page.
 */
export default async function KlassePage({ params }: KlassePageProps) {
  const { id, classId } = await params;
  const schoolClass = await loadClass(classId).catch((error: unknown) => {
    if (isMissing(error)) return null;
    throw error;
  });
  // A class id under the wrong school is a wrong URL, not a different page.
  if (!schoolClass || schoolClass.school.id !== id) notFound();
  const [learners, me] = await Promise.all([
    listApprentices({ schoolClassId: schoolClass.id, archive: "all" }, serverApiFetch),
    getMe(serverApiFetch),
  ]);
  // Import, edit and delete are for the roles that may write.
  const canEdit = me.role === "planner" || me.role === "admin";
  const cohorts = canEdit ? await listCohorts(serverApiFetch) : [];
  const dayLines = formatClassDays(schoolClass.days);

  return (
    <>
      <div className="flex flex-col gap-1">
        <Link
          href={`/berufsschulen/${schoolClass.school.id}`}
          className="inline-flex w-fit items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon aria-hidden className="size-3.5" />
          {schoolClass.school.name}
        </Link>
        <PageHeader
          title={`Klasse ${schoolClass.code}`}
          actions={
            canEdit ? (
              <ClassActions schoolClass={schoolClass} cohorts={cohorts.map((c) => ({ id: c.id, label: c.label }))} />
            ) : null
          }
        />
      </div>

      <Card size="sm">
        <CardContent>
          <MetaList>
            <MetaItem label="Jahrgang">
              {schoolClass.cohort?.label ?? <span className="text-muted-foreground">–</span>}
            </MetaItem>
            <MetaItem label="Schultage">
              {dayLines.length === 0 ? (
                <span className="text-muted-foreground">keine erfasst</span>
              ) : (
                dayLines.map((line) => <div key={line}>{line}</div>)
              )}
            </MetaItem>
            <MetaItem label="Lernende aktiv">
              <span className="font-mono tabular-nums">{schoolClass.apprenticeCount}</span>
            </MetaItem>
          </MetaList>
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3">
        <SectionHeader title="Lernende" count={learners.length} />
        <ApprenticesTable apprentices={learners} inClass />
      </section>
    </>
  );
}
