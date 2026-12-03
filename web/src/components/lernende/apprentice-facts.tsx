import Link from "next/link";
import { MetaItem, MetaList } from "@/components/data/meta";
import { StatusDot } from "@/components/data/status-dot";
import { Card, CardContent } from "@/components/ui/card";
import type { Apprentice } from "@/lib/api/apprentices";
import { formatDate } from "@/lib/format";
import { APPRENTICE_STATUS_LABELS } from "@/lib/labels";
import { APPRENTICE_STATUS_TONES } from "./labels";

const dash = <span className="text-muted-foreground">–</span>;

/** The Stammdaten of a Lernende/r as one row of labelled facts under the detail header. */
export function ApprenticeFacts({ apprentice }: { apprentice: Apprentice }) {
  const school = apprentice.vocationalSchool;

  return (
    <Card size="sm">
      <CardContent>
        <MetaList>
          <MetaItem label="Geburtsdatum">
            {apprentice.birthDate ? (
              <span className="font-mono tabular-nums">{formatDate(apprentice.birthDate)}</span>
            ) : (
              dash
            )}
          </MetaItem>
          <MetaItem label="AHV-Nummer">
            {apprentice.ahvNumber ? <span className="font-mono tabular-nums">{apprentice.ahvNumber}</span> : dash}
          </MetaItem>
          <MetaItem label="E-Mail">
            {apprentice.email ? (
              <a href={`mailto:${apprentice.email}`} className="hover:underline">
                {apprentice.email}
              </a>
            ) : (
              dash
            )}
          </MetaItem>
          <MetaItem label="Berufsschule">
            <Link href={`/berufsschulen/${school.id}`} className="hover:underline">
              {school.name}
            </Link>
          </MetaItem>
          <MetaItem label="Klasse">
            {apprentice.schoolClass ? <span className="font-mono">{apprentice.schoolClass.code}</span> : dash}
          </MetaItem>
          <MetaItem label="Jahrgang">{apprentice.cohort.label}</MetaItem>
          <MetaItem label="Status">
            <StatusDot
              tone={APPRENTICE_STATUS_TONES[apprentice.status]}
              label={APPRENTICE_STATUS_LABELS[apprentice.status]}
            />
          </MetaItem>
        </MetaList>
      </CardContent>
    </Card>
  );
}
