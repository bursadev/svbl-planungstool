import { MetaItem, MetaList } from "@/components/data/meta";
import { Card, CardContent } from "@/components/ui/card";
import type { Apprentice } from "@/lib/api/apprentices";

const dash = <span className="text-muted-foreground">–</span>;

/** Tab «Stammdaten»: the read-only fields of a Lernende/r, in a labelled grid. */
export function ApprenticeStammdaten({ apprentice }: { apprentice: Apprentice }) {
  return (
    <Card size="sm">
      <CardContent>
        <MetaList className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
          <MetaItem label="AHV-Nummer">
            {apprentice.ahvNumber ? <span className="font-mono tabular-nums">{apprentice.ahvNumber}</span> : dash}
          </MetaItem>
          <MetaItem label="E-Mail">
            {apprentice.email ? (
              <a href={`mailto:${apprentice.email}`} className="text-accent hover:underline">
                {apprentice.email}
              </a>
            ) : (
              dash
            )}
          </MetaItem>
          <MetaItem label="Berufsschule">
            {apprentice.vocationalSchool.name}
            <span className="text-muted-foreground"> · {apprentice.vocationalSchool.shortName}</span>
          </MetaItem>
          <MetaItem label="Klasse">
            {apprentice.schoolClass ? <span className="font-mono">{apprentice.schoolClass.code}</span> : dash}
          </MetaItem>
        </MetaList>
      </CardContent>
    </Card>
  );
}
