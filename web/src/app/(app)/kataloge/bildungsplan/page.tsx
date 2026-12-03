import type { Metadata } from "next";
import { ModulesSection } from "@/components/kurse/modules-section";
import { parseTrack } from "@/components/kurse/search-params";
import { TrackSwitch } from "@/components/kurse/track-switch";
import { listCourseTypes } from "@/lib/api/course-types";
import { listCurriculumModules } from "@/lib/api/curriculum";
import { serverApiFetch } from "@/lib/api/server";
import { TRACK_LABELS } from "@/lib/format";

export const metadata: Metadata = { title: "Bildungsplan" };

type BildungsplanPageProps = {
  searchParams: Promise<{ lehrgang?: string | string[] }>;
};

/** `/kataloge/bildungsplan`: the ÜK-Module of `?lehrgang=efz|eba` (default EFZ), each in its semester. */
export default async function BildungsplanPage({ searchParams }: BildungsplanPageProps) {
  const params = await searchParams;
  const track = parseTrack(params.lehrgang) ?? "efz";

  const [modules, courseTypes] = await Promise.all([
    listCurriculumModules(track, serverApiFetch),
    // The module dialog offers the free ÜK types.
    listCourseTypes(serverApiFetch),
  ]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <TrackSwitch track={track} />
        <p className="text-sm text-muted-foreground">
          Bildungsplan {TRACK_LABELS[track]}: die ÜK-Module, jedes in seinem Semester. Ein Planungslauf plant sie im
          Semester des Jahrgangs.
        </p>
      </div>
      <ModulesSection track={track} modules={modules} courseTypes={courseTypes} />
    </>
  );
}
