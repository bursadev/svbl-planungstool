import type { Metadata } from "next";
import { PageHeader } from "@/components/shell/page-header";
import { ModulesSection } from "@/components/kurse/modules-section";
import { parseTrack } from "@/components/kurse/search-params";
import { TrackSwitch } from "@/components/kurse/track-switch";
import { listCourseTypes } from "@/lib/api/course-types";
import { listCurriculumModules } from "@/lib/api/curriculum";
import { serverApiFetch } from "@/lib/api/server";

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
      <PageHeader title="Bildungsplan" actions={<TrackSwitch track={track} />} />
      <ModulesSection track={track} modules={modules} courseTypes={courseTypes} />
    </>
  );
}
