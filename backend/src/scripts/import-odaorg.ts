import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { DataSource, type EntityManager, type ObjectLiteral } from 'typeorm';
import { Apprentice } from '../apprentices/apprentice.entity.js';
import { Enrollment } from '../apprentices/enrollment.entity.js';
import { SchoolClassDay } from '../apprentices/school-class-day.entity.js';
import { SchoolClass } from '../apprentices/school-class.entity.js';
import { VocationalSchool } from '../apprentices/vocational-school.entity.js';
import { Assignment } from '../courses/assignment.entity.js';
import { CourseDay } from '../courses/course-day.entity.js';
import { CourseType } from '../courses/course-type.entity.js';
import { Course } from '../courses/course.entity.js';
import { Cohort } from '../curriculum/cohort.entity.js';
import { CurriculumModule } from '../curriculum/curriculum-module.entity.js';
import { AuditEntry } from '../system/audit-entry.entity.js';
import { Setting } from '../system/setting.entity.js';
import { User } from '../users/user.entity.js';
import { buildDataSourceOptions } from '../database/database.options.js';
import {
  ApprenticeStatus,
  AssignmentRole,
  AssignmentStatus,
  CourseKind,
  CourseStatus,
  EmploymentType,
  EnrollmentChannel,
  EnrollmentStatus,
  InstructorStatus,
  Language,
  LocationKind,
  RoomKind,
  Track,
  WeekdayRule,
} from '../database/enums.js';
import { Instructor } from '../instructors/instructor.entity.js';
import { Location } from '../locations/location.entity.js';
import { Room } from '../locations/room.entity.js';

/**
 * Loads the JSON written by tools/odaorg-crawler into the database:
 * Standorte/Räume → locations/rooms, Kursvorlagen → course types (+ curriculum
 * modules for the üK of EFZ/EBA), Bildungsinstitutionen → vocational schools
 * with classes, Ausbildner → instructors,
 * Kursdurchführungen → courses with days, Raumplanung → assignments,
 * Teilnehmer → apprentices with enrollments. Feiertage are read but not stored.
 *
 * Wipes every domain table first (like the seed) but keeps users and
 * settings. Development only.
 *
 *   pnpm import:odaorg            wipe + import into the configured database
 *   pnpm import:odaorg --dry-run  build everything in memory, print counts, no database
 *   pnpm import:odaorg --active-since 2025-08-01  archive instructors without a booking or an OdAOrg course since then
 *                                                  (default: 1 August of the previous school year)
 *   ODAORG_OUT_DIR=…              where the crawler output lives (default tools/odaorg-crawler/out)
 */

// ----------------------------------------------------------------- input
type Rec = Record<string, unknown>;
interface Standort extends Rec {
  beschreibung?: string;
  id: string | null;
  standort: string;
  region?: string;
  status?: string;
}
interface Raum extends Rec {
  id: string | null;
  standort: string;
  raumname: string;
  anzahl_plaetze?: string;
  kindGuess?: string;
  stock?: string;
}
interface Bildungsgang extends Rec {
  id: string | null;
  kurzzeichen: string;
  berufsbezeichnung_bildungsgang: string;
}
interface Kursvorlage extends Rec {
  id: string | null;
  bildungsgangId: string;
  kursnummer: string;
  kurstitel: string;
  sprache: string;
  anzahl_halbtage: string;
  detail?: { form?: Record<string, string> } | null;
}
interface Schule extends Rec {
  id: string | null;
  institution: string;
  institutionzusatz?: string;
  ort?: string;
  klassen?: Rec[];
}
interface Institution extends Rec {
  id: string | null;
  institution: string;
  institutionzusatz?: string;
  ort?: string;
}
interface Person extends Rec {
  id: string | null;
  nachname: string;
  vorname: string;
  funktion?: string;
  detail?: {
    person?: Record<string, string>;
    account?: Record<string, string>;
    contact?: Record<string, string>;
    privateAddress?: Record<string, string>;
    /** Upcoming and past courses as table rows (strings, dates as dd.mm.yyyy). */
    kurse?: unknown;
    vergangeneKurse?: unknown;
  } | null;
}
interface Auslastung extends Rec {
  id: string | null;
  name: string;
  pensumPercent: number | null;
}
interface DayLine {
  date: string | null;
  start: string | null;
  end: string | null;
  rooms: string[];
  location: string | null;
}
interface Participant {
  persId: string | null;
  name: string;
  birthDate: string | null;
  school: string | null;
  schoolClass: string | null;
  schoolDays: string | null;
  company: string | null;
  track?: string | null;
  reserved?: boolean;
  byColumn: Record<string, string>;
}
interface Durchfuehrung {
  id: string | null;
  kursId: string | null;
  gruppeId: string | null;
  bildungsgangId: string | null;
  standortId: string | null;
  title: string;
  code: string;
  days: DayLine[];
  aufgeboten: { value: number; max: number } | null;
  teilnehmer: { value: number; max: number } | null;
  participants?: Participant[];
}
interface Booking {
  date: string | null;
  location: string;
  room: string;
  durchfId: string | null;
  instructors: { name: string; icon?: string | null }[];
  code: string | null;
}
const OUT_DIR =
  process.env.ODAORG_OUT_DIR ??
  path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    '../../../tools/odaorg-crawler/out',
  );

async function readRecords<T>(name: string): Promise<T[]> {
  try {
    const raw = JSON.parse(
      await fs.readFile(path.join(OUT_DIR, `${name}.json`), 'utf8'),
    ) as { records: T[] };
    return raw.records ?? [];
  } catch {
    console.warn(`  (no ${name}.json in ${OUT_DIR})`);
    return [];
  }
}

// --------------------------------------------------------------- helpers
const str = (v: unknown): string =>
  (v == null
    ? ''
    : typeof v === 'object'
      ? JSON.stringify(v)
      : String(v as string | number | boolean)
  ).trim();
const argValue = (flag: string): string | undefined => {
  const hit = process.argv.find((a) => a === flag || a.startsWith(`${flag}=`));
  if (!hit) return undefined;
  if (hit.includes('=')) return hit.slice(flag.length + 1);
  const next = process.argv[process.argv.indexOf(hit) + 1];
  return next && !next.startsWith('--') ? next : undefined;
};
const TODAY = new Date().toISOString().slice(0, 10);
const SCHOOL_YEAR =
  new Date().getMonth() >= 7
    ? new Date().getFullYear()
    : new Date().getFullYear() - 1;
/** Instructors without a room-plan booking or an OdAOrg course on/after this date are imported archived. */
const ACTIVE_SINCE = argValue('--active-since') ?? `${SCHOOL_YEAR - 1}-08-01`;

const LOCATION_CODES: Record<string, string> = {
  Rupperswil: 'RUP',
  Rümlang: 'RML',
  Gunzgen: 'GUN',
  Goldach: 'GOL',
  Zofingen: 'ZOF',
  Basel: 'BAS',
  Bern: 'BER',
  Muttenz: 'MUT',
  Kloten: 'KLO',
  Glattbrugg: 'GLA',
  Marly: 'MAR',
  Chavornay: 'CHA',
  Cornaux: 'COR',
  Giubiasco: 'GIU',
  Mezzovico: 'MEZ',
  Riazzino: 'RIA',
  Stabio: 'STA',
};
// Whole words only ("Professionale" must not count as Sion); `(?:^|[^\p{L}])` works before accented letters where \b does not.
const FR =
  /(?:^|[^\p{L}])(marly|chavornay|fribourg|cornaux|vaud|neuch\p{L}*|gen[eè]ve|lausanne|sion|ro externe|secteur|romand\p{L}*|formation|école|ecole|centre|cfc|afp|aigle|ardon|avenches|del[ée]mont|couvet|courtaman|lignon|meyrin|givisiez|granges-paccot|payerne|semsales|bienne|renens|v[ée]troz|yverdon|vevey|daillens|[ée]cl[ée]pens|bulle|jura|cejef|epcas|cpnv|epac|petit-lancy|poste|partenaires)(?!\p{L})/iu;
const IT =
  /(?:^|[^\p{L}])(giubiasco|mezzovico|riazzino|stabio|cadro|bellinzona|lugano|ticino|ti esterno|presso|scuola|centro|cpt|ssic|apf|afc|professionale|tecnico|tasis)(?!\p{L})/iu;
/** Course codes carry the language as a single letter before the location code: "3101 D RUP 26-2404", "BF F MAR 26-7012". */
const COURSE_LANG_RE = /(?:^|\s)([DFI])\s+[A-Z]{3}(?=\s|$|-)/;
const langOfName = (s: string): Language =>
  FR.test(s) ? Language.Fr : IT.test(s) ? Language.It : Language.De;
const langOfCode = (s: string): Language =>
  s === 'fr' ? Language.Fr : s === 'it' ? Language.It : Language.De;
const langOfCourseCode = (code: string): Language | null => {
  const m = COURSE_LANG_RE.exec(code);
  if (!m) return null;
  return m[1] === 'F' ? Language.Fr : m[1] === 'I' ? Language.It : Language.De;
};
const langOfWord = (s: string): Language | null =>
  /franz|fran[cç]ais/i.test(s)
    ? Language.Fr
    : /ital/i.test(s)
      ? Language.It
      : /deutsch|tedesco|allemand/i.test(s)
        ? Language.De
        : null;

/** "Nachname Vorname" (as OdAOrg lists persons) → parts. */
const splitName = (full: string): { lastName: string; firstName: string } => {
  const parts = str(full).split(/\s+/);
  return parts.length > 1
    ? { lastName: parts[0], firstName: parts.slice(1).join(' ') }
    : { lastName: parts[0] ?? '', firstName: '' };
};
const WEEKDAYS: Record<string, number> = {
  mo: 1,
  lu: 1,
  di: 2,
  ma: 2,
  mi: 3,
  me: 3,
  do: 4,
  je: 4,
  gi: 4,
  fr: 5,
  ve: 5,
  sa: 6,
  so: 7,
  dom: 7,
};
const weekdaysOf = (s: string): number[] => [
  ...new Set(
    str(s)
      .split(/[,/ ]+/)
      .map((d) => WEEKDAYS[d.toLowerCase().slice(0, 2)])
      .filter((n): n is number => Boolean(n)),
  ),
];
const trackOfText = (s: string): Track | null =>
  /\bEBA\b|\bAFP\b|\bCFP\b|LOGBA|EBA BiVo/i.test(s)
    ? Track.Eba
    : /\bEFZ\b|\bCFC\b|\bAFC\b|EFZ BiVo|LOG/i.test(s)
      ? Track.Efz
      : null;
const startYearOfClass = (code: string, ausbildungsjahr?: string): number => {
  const four = code.match(/20(\d\d)/);
  if (four) return 2000 + Number(four[1]);
  // "LOG17A", "LOA 25-27 B", "32 LON 23-25 A", "LOGA32 18A": the first two-digit number that can be
  // a start year; a range yields its first year and the Art. 32/33 markers fall outside the range.
  const maxYear = SCHOOL_YEAR - 2000 + 1;
  for (const m of code.matchAll(/(?<!\d)(\d\d)(?!\d)/g)) {
    const n = Number(m[1]);
    if (n >= 15 && n <= maxYear) return 2000 + n;
  }
  const aj = Number(ausbildungsjahr);
  return aj >= 1 && aj <= 4 ? SCHOOL_YEAR - (aj - 1) : SCHOOL_YEAR;
};
const kindOfProgramme = (kurz: string): CourseKind =>
  /^(EFZ|EBA|GB|FBT)/.test(kurz)
    ? CourseKind.Uk
    : /^(NPR|QUSPM|MBP|MBF|MHFP|APF|EMDF|EPS|BPD)/.test(kurz)
      ? CourseKind.Exam
      : CourseKind.Adult;
const moduleNumber = (kursnummer: string): number[] =>
  (kursnummer.match(/\d+(?:\.\d+)*/)?.[0] ?? '99').split('.').map(Number);

// ----------------------------------------------------------------- plan
interface Plan {
  locations: Partial<Location>[];
  rooms: (Partial<Room> & { _loc: string })[];
  courseTypes: (Partial<CourseType> & { _odaorg: string })[];
  modules: (Partial<CurriculumModule> & { _ct: string })[];
  cohorts: Partial<Cohort>[];
  schools: (Partial<VocationalSchool> & { _key: string; _loc: Language })[];
  classes: (Partial<SchoolClass> & { _school: string; _days: number[] })[];
  instructors: (Partial<Instructor> & { _key: string; _loc: string | null })[];
  courses: (Partial<Course> & {
    _odaorg: string;
    _ct: string;
    _loc: string;
    _days: (Partial<CourseDay> & {
      _loc: string | null;
      _room: string | null;
    })[];
  })[];
  assignments: {
    _course: string;
    _instructor: string;
    _date: string | null;
    role: AssignmentRole;
  }[];
  apprentices: (Partial<Apprentice> & {
    _key: string;
    _cohort: string;
    _school: string;
    _class: string | null;
  })[];
  enrollments: {
    _course: string;
    _apprentice: string;
    status: EnrollmentStatus;
  }[];
  issues: Map<string, number>;
}

function issue(plan: Plan, what: string): void {
  plan.issues.set(what, (plan.issues.get(what) ?? 0) + 1);
}

export async function buildPlan(): Promise<Plan> {
  const [
    standorte,
    raeume,
    bildungsgaenge,
    kursvorlagen,
    schulen,
    _institutionen,
    personen,
    auslastung,
    durchfuehrungen,
    bookings,
  ] = await Promise.all([
    readRecords<Standort>('standorte'),
    readRecords<Raum>('raeume'),
    readRecords<Bildungsgang>('bildungsgaenge'),
    readRecords<Kursvorlage>('kursvorlagen'),
    readRecords<Schule>('schulen'),
    readRecords<Institution>('institutionen'),
    readRecords<Person>('personen'),
    readRecords<Auslastung>('ausbildnerauslastung'),
    readRecords<Durchfuehrung>('kursdurchfuehrungen'),
    readRecords<Booking>('raumplanung'),
  ]);
  const plan: Plan = {
    locations: [],
    rooms: [],
    courseTypes: [],
    modules: [],
    cohorts: [],
    schools: [],
    classes: [],
    instructors: [],
    courses: [],
    assignments: [],
    apprentices: [],
    enrollments: [],
    issues: new Map(),
  };

  // --- locations -----------------------------------------------------------
  const programmeOf = new Map(
    bildungsgaenge.map((b) => [str(b.id), str(b.kurzzeichen)]),
  );
  // Language of a Standort or school: the language letter of the course codes held there, or
  // attended by its apprentices, beats guessing from the name.
  type Votes = Map<string, Map<Language, number>>;
  const vote = (m: Votes, key: string, lang: Language | null): void => {
    if (!key || !lang) return;
    const c = m.get(key) ?? new Map<Language, number>();
    c.set(lang, (c.get(lang) ?? 0) + 1);
    m.set(key, c);
  };
  const winner = (m: Votes, key: string): Language | null => {
    const c = m.get(key);
    return c ? [...c.entries()].sort((a, b) => b[1] - a[1])[0][0] : null;
  };
  const standortVotes: Votes = new Map();
  const schoolVotes: Votes = new Map();
  for (const d of durchfuehrungen) {
    const lang = langOfCourseCode(str(d.code));
    vote(standortVotes, str(d.standortId), lang);
    for (const p of d.participants ?? [])
      if (p.school) vote(schoolVotes, p.school.toLowerCase(), lang);
  }
  const ukStandorte = new Set(
    durchfuehrungen
      .filter(
        (d) =>
          kindOfProgramme(programmeOf.get(str(d.bildungsgangId)) ?? '') ===
          CourseKind.Uk,
      )
      .map((d) => str(d.standortId)),
  );
  const concurrent = new Map<string, number>();
  {
    const perDay = new Map<string, Set<string>>();
    for (const b of bookings) {
      if (!b.date || !b.durchfId) continue;
      const k = `${b.location}|${b.date}`;
      if (!perDay.has(k)) perDay.set(k, new Set());
      perDay.get(k)!.add(b.durchfId);
    }
    for (const [k, set] of perDay) {
      const loc = k.split('|')[0];
      concurrent.set(loc, Math.max(concurrent.get(loc) ?? 0, set.size));
    }
  }
  const usedCodes = new Set<string>();
  const standortById = new Map<string, string>();
  for (const s of standorte) {
    const name = str(s.standort);
    if (!name) continue;
    let code =
      LOCATION_CODES[name] ??
      name
        .replace(/[^A-Za-zÀ-ž]/g, '')
        .slice(0, 3)
        .toUpperCase()
        .padEnd(3, 'X');
    for (let n = 2; usedCodes.has(code); n++) code = `${code.slice(0, 3)}${n}`;
    usedCodes.add(code);
    if (s.id) standortById.set(s.id, name);
    // Post premises, customer sites and company addresses are customer sites; ONLINE / Zeiterfassung /
    // Medien are OdAOrg bookkeeping rows, kept but inactive so they stay out of the planning lists.
    const customerSite =
      /^(post|poste)\b|^centre (colis|courrier)|^secteur|extern|bei firma|externe|esterno|presso|konsag/i.test(
        name,
      ) || /\b(AG|SA|GmbH|Firma)\b/.test(str(s.beschreibung));
    const bookkeeping = /online|zeiterfassung|medien/i.test(name);
    if (bookkeeping) issue(plan, 'bookkeeping Standort imported inactive');
    plan.locations.push({
      code,
      name,
      kind: customerSite
        ? LocationKind.CustomerSite
        : LocationKind.TrainingCentre,
      languageRegion: winner(standortVotes, str(s.id)) ?? langOfName(name),
      hostsUk: ukStandorte.has(str(s.id)),
      parallelCourseCapacity: Math.max(1, concurrent.get(name) ?? 1),
      active: str(s.status) !== 'Inaktiv' && !bookkeeping,
    });
  }
  const locationNames = new Set(plan.locations.map((l) => l.name!));
  const roomKeys = new Set<string>();
  for (const r of raeume) {
    const loc = str(r.standort);
    const name = str(r.raumname);
    if (!loc || !name || !locationNames.has(loc)) {
      issue(plan, 'room without known Standort');
      continue;
    }
    const key = `${loc}|${name}`;
    if (roomKeys.has(key)) continue;
    roomKeys.add(key);
    const seats = Number(r.anzahl_plaetze);
    plan.rooms.push({
      _loc: loc,
      name,
      kind:
        r.kindGuess === 'practice_hall'
          ? RoomKind.PracticeHall
          : r.kindGuess === 'outdoor'
            ? RoomKind.Outdoor
            : RoomKind.Theory,
      capacity: seats > 0 ? seats : null,
      active: true,
    });
  }

  // --- course types + curriculum modules -----------------------------------
  const capacityByKurs = new Map<string, number>();
  for (const d of durchfuehrungen)
    if (d.kursId && d.teilnehmer?.max)
      capacityByKurs.set(
        d.kursId,
        Math.max(capacityByKurs.get(d.kursId) ?? 0, d.teilnehmer.max),
      );
  const ctCodes = new Set<string>();
  const ctByKurs = new Map<string, Partial<CourseType> & { _odaorg: string }>();
  for (const k of kursvorlagen) {
    if (!k.id) continue;
    const kurz = programmeOf.get(str(k.bildungsgangId)) ?? '';
    const kind = kindOfProgramme(kurz);
    let code = str(k.kursnummer) || `ODA-${k.id}`;
    if (ctCodes.has(code)) code = `${code} [${kurz}]`;
    if (ctCodes.has(code)) code = `${code} #${k.id}`;
    ctCodes.add(code);
    const halbtage = Number(k.anzahl_halbtage) || 0;
    const form = k.detail?.form ?? {};
    const ct = {
      _odaorg: k.id,
      code,
      name: str(k.kurstitel) || code,
      kind,
      track: kind === CourseKind.Uk ? trackOfText(kurz) : null,
      durationDays: Math.max(1, Math.ceil(halbtage / 2)),
      maySpanWeeks: halbtage > 10,
      weekdayRule: /samstag|samedi|sabato/i.test(str(k.kurstitel))
        ? WeekdayRule.Saturday
        : WeekdayRule.Weekdays,
      languages: [langOfCode(str(k.sprache))],
      minParticipants: null,
      maxParticipants: capacityByKurs.get(k.id) ?? 12,
      description: str(form.inhalt) || null,
      published: false,
      active: !/inaktiv/i.test(str(form.status)),
    };
    plan.courseTypes.push(ct);
    ctByKurs.set(k.id, ct);
  }
  for (const track of [Track.Efz, Track.Eba]) {
    const kurz = track === Track.Efz ? 'EFZ BiVo2024' : 'EBA BiVo2024';
    const de = kursvorlagen
      .filter(
        (k) =>
          k.id &&
          programmeOf.get(str(k.bildungsgangId)) === kurz &&
          str(k.sprache) === 'de',
      )
      .sort((a, b) => {
        const x = moduleNumber(str(a.kursnummer));
        const y = moduleNumber(str(b.kursnummer));
        for (let i = 0; i < 3; i++)
          if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
        return 0;
      });
    de.forEach((k, i) => {
      const sem =
        Number(k.detail?.form?.semester) ||
        Math.min(6, moduleNumber(str(k.kursnummer))[0] || 1);
      plan.modules.push({
        _ct: k.id!,
        track,
        semester: sem,
        sequence: i + 1,
        active: true,
      });
    });
  }

  // --- schools and classes -------------------------------------------------
  const schoolKeys = new Set<string>();
  const addSchool = (name: string, city: string | null): string => {
    const key = name.toLowerCase();
    if (!schoolKeys.has(key)) {
      schoolKeys.add(key);
      const lang =
        winner(schoolVotes, key) ?? langOfName(`${name} ${city ?? ''}`);
      plan.schools.push({
        _key: key,
        _loc: lang,
        name,
        language: lang,
        active: true,
      });
    }
    return key;
  };
  const classKeys = new Set<string>();
  const addClass = (
    schoolKey: string,
    code: string,
    days: number[],
  ): string => {
    const key = `${schoolKey}|${code}`;
    if (!classKeys.has(key)) {
      classKeys.add(key);
      plan.classes.push({
        _school: schoolKey,
        _days: days,
        code,
      });
    }
    return key;
  };
  for (const s of schulen) {
    const name = [str(s.institution), str(s.institutionzusatz)]
      .filter(Boolean)
      .join(' ');
    if (!name) continue;
    const key = addSchool(name, str(s.ort) || null);
    for (const k of s.klassen ?? []) {
      const code = str(k.klasse);
      if (code) addClass(key, code, weekdaysOf(str(k.schultage)));
    }
  }
  const schoolKeyFor = (name: string | null): string | null => {
    if (!name) return null;
    const n = name.toLowerCase();
    if (schoolKeys.has(n)) return n;
    const hit = [...schoolKeys].find((k) => k.startsWith(n) || n.startsWith(k));
    return hit ?? addSchool(name, null);
  };

  // --- instructors ---------------------------------------------------------
  const pensum = new Map<string, number>();
  for (const a of auslastung)
    if (a.id && a.pensumPercent) pensum.set(a.id, a.pensumPercent);
  const bookingLoc = new Map<string, Map<string, number>>();
  for (const b of bookings)
    for (const i of b.instructors) {
      const m = bookingLoc.get(i.name) ?? new Map<string, number>();
      m.set(b.location, (m.get(b.location) ?? 0) + 1);
      bookingLoc.set(i.name, m);
    }
  const majorityLoc = (name: string): string | null => {
    const m = bookingLoc.get(name);
    if (!m) return null;
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
  };
  // Archive rule: a person stays active with a booking in the crawled room plan or an OdAOrg course
  // (taught or attended) on/after ACTIVE_SINCE; everyone else is imported archived (inactive).
  const lastCourseDate = (detail: Person['detail']): string | null => {
    const dates: string[] = [];
    const scan = (v: unknown): void => {
      if (typeof v === 'string')
        for (const m of v.matchAll(/(\d{2})\.(\d{2})\.(\d{4})/g))
          dates.push(`${m[3]}-${m[2]}-${m[1]}`);
      else if (Array.isArray(v)) v.forEach(scan);
    };
    scan(detail?.kurse);
    scan(detail?.vergangeneKurse);
    return dates.length ? dates.sort().at(-1)! : null;
  };
  const recentlyActive = (full: string, detail: Person['detail']): boolean =>
    bookingLoc.has(full) || (lastCourseDate(detail) ?? '') >= ACTIVE_SINCE;
  const instructorKeys = new Map<string, string>(); // "Nachname Vorname" → key
  // OdAOrg keeps unnamed planning slots as persons: the function "Ausbildner_neutral"
  // ("Zofingen üK4 Ausbildner 1", "Fribourg La Poste Formateur 2"), and a few numbered names
  // under "Ausbildner" ("Marly Formateur 1", "Post Respekt2"). They are not instructors:
  // neither the person nor the room-plan bookings that name it are imported.
  const isPlaceholder = (
    funktion: string,
    nachname: string,
    vorname: string,
  ): boolean =>
    funktion.startsWith('Ausbildner_neutral') ||
    /\d$/.test(nachname) ||
    /\d$/.test(vorname);
  const placeholderNames = new Set<string>();
  const seenPersons = new Set<string>();
  for (const p of personen) {
    if (!p.id || !p.nachname || seenPersons.has(p.id)) continue; // a person with several functions is listed once per function
    seenPersons.add(p.id);
    const key = `oda:${p.id}`;
    const full = `${str(p.nachname)} ${str(p.vorname)}`.trim();
    if (isPlaceholder(str(p.funktion), str(p.nachname), str(p.vorname))) {
      placeholderNames.add(full);
      issue(plan, 'placeholder person (unnamed slot) skipped');
      continue;
    }
    instructorKeys.set(full, key);
    const d = p.detail ?? {};
    const contact = d.contact ?? {};
    const pct = pensum.get(p.id) ?? null;
    const region = str(contact.Region);
    const loc =
      majorityLoc(full) ??
      (/romand|west|french/i.test(region)
        ? 'Marly'
        : /tessin|ticino|ital/i.test(region)
          ? 'Giubiasco'
          : null);
    const lang =
      langOfWord(str(contact.Korrespondenzsprache)) ??
      (loc ? langOfName(loc) : Language.De);
    const archived =
      /inaktiv/i.test(str(d.person?.Status)) || !recentlyActive(full, p.detail);
    if (archived && !/inaktiv/i.test(str(d.person?.Status)))
      issue(
        plan,
        `instructor archived (no booking or course since ${ACTIVE_SINCE})`,
      );
    plan.instructors.push({
      _key: key,
      _loc: loc,
      firstName: str(p.vorname) || '-',
      lastName: str(p.nachname),
      email:
        str(d.account?.['E-Mail']) ||
        str(contact['E-Mail Geschäft']) ||
        str(contact['E-Mail Privat']) ||
        null,
      phone:
        str(contact['Telefonnummer Mobil']) ||
        str(contact['Telefonnummer Geschäft']) ||
        null,
      employmentType: pct ? EmploymentType.Employee : EmploymentType.Freelancer,
      languages: [lang],
      weeklyHours: pct ? ((42 * pct) / 100).toFixed(2) : null,
      status: archived ? InstructorStatus.Inactive : InstructorStatus.Active,
      externalRef: p.id,
      preferences: { notes: str(p.funktion) || undefined },
    });
  }
  const instructorKeyFor = (name: string): string | null => {
    if (placeholderNames.has(name)) return null;
    const hit = instructorKeys.get(name);
    if (hit) return hit;
    const key = `name:${name.toLowerCase()}`;
    instructorKeys.set(name, key);
    const { lastName, firstName } = splitName(name);
    plan.instructors.push({
      _key: key,
      _loc: majorityLoc(name),
      firstName: firstName || '-',
      lastName,
      employmentType: EmploymentType.Freelancer,
      languages: [langOfName(majorityLoc(name) ?? '')],
      status: InstructorStatus.Active,
      externalRef: null,
      preferences: {
        notes:
          'Nur in der Raumplanung erfasst (ohne Ausbildner-Funktion in OdAOrg)',
      },
    });
    issue(plan, 'instructor known only from Raumplanung');
    return key;
  };

  // --- cohorts, courses, days, enrollments, apprentices --------------------
  const cohortKeys = new Set<string>();
  const addCohort = (track: Track, startYear: number): string => {
    const key = `${track}|${startYear}`;
    if (!cohortKeys.has(key)) {
      cohortKeys.add(key);
      plan.cohorts.push({
        track,
        startYear,
        label: `${startYear} ${track.toUpperCase()}`,
        expectedEndYear: startYear + (track === Track.Efz ? 3 : 2),
      });
    }
    return key;
  };
  const apprenticeKeys = new Set<string>();
  const enrollmentKeys = new Set<string>();
  const courseByOdaorg = new Set<string>();
  for (const d of durchfuehrungen) {
    if (!d.id || !d.kursId) {
      issue(plan, 'course instance without id/template');
      continue;
    }
    const ct = ctByKurs.get(d.kursId);
    if (!ct) {
      issue(plan, 'course instance with unknown template');
      continue;
    }
    const days = [
      ...new Map(
        d.days.filter((x) => x.date).map((x) => [x.date!, x]),
      ).values(),
    ].sort((a, b) => a.date!.localeCompare(b.date!));
    if (!days.length) {
      issue(plan, 'course instance without dated days');
      continue;
    }
    const locName =
      (d.standortId && standortById.get(d.standortId)) ||
      days.find((x) => x.location && locationNames.has(x.location))?.location;
    if (!locName) {
      issue(plan, 'course instance without known Standort');
      continue;
    }
    const first = days[0].date!;
    const last = days[days.length - 1].date!;
    const cancelled = /gelöscht|annul|abgesagt|storn/i.test(
      `${d.title} ${d.code}`,
    );
    const status = cancelled
      ? CourseStatus.Cancelled
      : last < TODAY
        ? CourseStatus.Done
        : first <= TODAY
          ? CourseStatus.Running
          : (d.aufgeboten?.value ?? 0) > 0 || (d.teilnehmer?.value ?? 0) > 0
            ? CourseStatus.Confirmed
            : CourseStatus.Planned;
    courseByOdaorg.add(d.id);
    plan.courses.push({
      _odaorg: d.id,
      _ct: d.kursId,
      _loc: locName,
      language: ct.languages![0],
      capacity: d.teilnehmer?.max || ct.maxParticipants!,
      status,
      published: false,
      externalRef: d.id,
      notes: `${d.code}${d.gruppeId ? ` · Gruppe ${d.gruppeId}` : ''}`,
      _days: days.map((x, i) => ({
        heldOn: x.date!,
        startsAt: x.start ?? '08:00',
        endsAt: x.end ?? '17:00',
        sequence: i + 1,
        _loc:
          x.location && locationNames.has(x.location) ? x.location : locName,
        _room: x.rooms[0] ?? null,
      })),
    });
    const track = ct.track ?? null;
    for (const p of d.participants ?? []) {
      if (!p.persId) {
        issue(plan, 'participant without person id');
        continue;
      }
      if (p.reserved) {
        issue(plan, 'seat reservation (no person) skipped');
        continue;
      }
      const col = p.byColumn ?? {};
      const flagged = (k: string): boolean => /x|✓|ja|1|yes/i.test(str(col[k]));
      const estatus = flagged('abgeschlossen')
        ? EnrollmentStatus.Attended
        : flagged('bestaetigt') || flagged('aufgeboten')
          ? EnrollmentStatus.Confirmed
          : EnrollmentStatus.Registered;
      if (ct.kind !== CourseKind.Uk) {
        // Adults in Weiterbildung / exam courses are not managed here (no Kunden module); the
        // course itself stays, as it blocks instructors and rooms.
        issue(plan, 'adult / exam participant skipped (no Kunden module)');
        continue;
      }
      const aKey = `oda:${p.persId}`;
      if (!apprenticeKeys.has(aKey)) {
        apprenticeKeys.add(aKey);
        const { lastName, firstName } = splitName(p.name);
        const schoolKey =
          schoolKeyFor(p.school) ??
          addSchool('Unbekannte Berufsfachschule', null);
        const classCode = str(p.schoolClass);
        const aTrack =
          trackOfText(classCode) ??
          trackOfText(p.track ?? '') ??
          track ??
          Track.Efz;
        const startYear = startYearOfClass(classCode);
        const classKey = classCode
          ? addClass(schoolKey, classCode, weekdaysOf(str(p.schoolDays)))
          : null;
        // EFZ lasts three years, EBA two; the apprenticeship ends on 31 July of the last year.
        const endDate = `${startYear + (aTrack === Track.Efz ? 3 : 2)}-07-31`;
        if (endDate < TODAY)
          issue(plan, 'apprentice imported as finished (apprenticeship over)');
        plan.apprentices.push({
          _key: aKey,
          _cohort: addCohort(aTrack, startYear),
          _school: schoolKey,
          _class: classKey,
          firstName: firstName || '-',
          lastName,
          status:
            endDate < TODAY
              ? ApprenticeStatus.Finished
              : ApprenticeStatus.Active,
        });
      }
      const eKey = `${d.id}|${aKey}`;
      if (enrollmentKeys.has(eKey)) continue;
      enrollmentKeys.add(eKey);
      plan.enrollments.push({
        _course: d.id,
        _apprentice: aKey,
        status: estatus,
      });
    }
  }

  // --- assignments from the room plan --------------------------------------
  const assignmentKeys = new Set<string>();
  for (const b of bookings) {
    if (!b.durchfId || !courseByOdaorg.has(b.durchfId)) {
      if (b.durchfId)
        issue(plan, 'booking for a course instance outside the crawled window');
      continue;
    }
    // Only entries rendered as a person (eye icon) count; the room plan shows no other names.
    const named = b.instructors.filter((i) => i.icon);
    named.forEach((i, idx) => {
      const key = instructorKeyFor(i.name);
      if (!key) {
        issue(plan, 'booking of a placeholder slot skipped');
        return;
      }
      const aKey = `${b.durchfId}|${key}|${b.date}`;
      if (assignmentKeys.has(aKey)) return;
      assignmentKeys.add(aKey);
      plan.assignments.push({
        _course: b.durchfId!,
        _instructor: key,
        _date: b.date,
        role: idx === 0 ? AssignmentRole.Lead : AssignmentRole.Assistant,
      });
    });
  }

  return plan;
}

// ---------------------------------------------------------------- persist
async function persist(em: EntityManager, plan: Plan): Promise<void> {
  const save = async <T extends ObjectLiteral>(
    cls: new () => T,
    rows: Partial<T>[],
  ): Promise<T[]> => {
    const out: T[] = [];
    for (let i = 0; i < rows.length; i += 500) {
      const chunk = rows.slice(i, i + 500).map((r) => em.create(cls, r as T));
      out.push(...(await em.save(chunk)));
    }
    return out;
  };
  const strip = <T extends object>(o: T): T =>
    Object.fromEntries(
      Object.entries(o).filter(([k]) => !k.startsWith('_')),
    ) as T;

  const locations = await save(Location, plan.locations);
  const locByName = new Map(locations.map((l) => [l.name, l]));
  const rooms = await save(
    Room,
    plan.rooms.map((r) => ({
      ...strip(r),
      locationId: locByName.get(r._loc)!.id,
    })),
  );
  const roomByKey = new Map(
    rooms.map((r) => [
      `${locations.find((l) => l.id === r.locationId)!.name}|${r.name}`,
      r,
    ]),
  );

  const courseTypes = await save(CourseType, plan.courseTypes.map(strip));
  const ctByOdaorg = new Map(
    plan.courseTypes.map((c, i) => [c._odaorg, courseTypes[i]]),
  );
  await save(
    CurriculumModule,
    plan.modules.map((m) => ({
      ...strip(m),
      courseTypeId: ctByOdaorg.get(m._ct)!.id,
    })),
  );

  const cohorts = await save(Cohort, plan.cohorts);
  const cohortByKey = new Map(
    cohorts.map((c) => [`${c.track}|${c.startYear}`, c]),
  );

  const defaultLoc = (lang: Language): Location =>
    locByName.get(
      lang === Language.Fr
        ? 'Marly'
        : lang === Language.It
          ? 'Giubiasco'
          : 'Rupperswil',
    ) ?? locations[0];
  const schools = await save(
    VocationalSchool,
    plan.schools.map((s) => ({
      ...strip(s),
      nearestLocationId: defaultLoc(s._loc).id,
    })),
  );
  const schoolByKey = new Map(plan.schools.map((s, i) => [s._key, schools[i]]));
  const classes = await save(
    SchoolClass,
    plan.classes.map((c) => ({
      ...strip(c),
      vocationalSchoolId: schoolByKey.get(c._school)!.id,
    })),
  );
  const classByKey = new Map(
    plan.classes.map((c, i) => [`${c._school}|${c.code}`, classes[i]]),
  );
  await save(
    SchoolClassDay,
    plan.classes.flatMap((c, i) =>
      c._days.map((weekday) => ({
        schoolClassId: classes[i].id,
        schoolYearStart: SCHOOL_YEAR,
        weekday,
      })),
    ),
  );

  const instructors = await save(
    Instructor,
    plan.instructors.map((i) => ({
      ...strip(i),
      homeLocationId:
        i._loc && locByName.get(i._loc)
          ? locByName.get(i._loc)!.id
          : defaultLoc(i.languages![0]).id,
    })),
  );
  const instructorByKey = new Map(
    plan.instructors.map((i, idx) => [i._key, instructors[idx]]),
  );

  const courses = await save(
    Course,
    plan.courses.map((c) => ({
      ...strip(c),
      courseTypeId: ctByOdaorg.get(c._ct)!.id,
      locationId: locByName.get(c._loc)!.id,
    })),
  );
  const courseByOdaorg = new Map(
    plan.courses.map((c, i) => [c._odaorg, courses[i]]),
  );
  const days = await save(
    CourseDay,
    plan.courses.flatMap((c, i) =>
      c._days.map((d) => ({
        ...strip(d),
        courseId: courses[i].id,
        locationId: d._loc ? (locByName.get(d._loc)?.id ?? null) : null,
        roomId:
          d._loc && d._room
            ? (roomByKey.get(`${d._loc}|${d._room}`)?.id ?? null)
            : null,
      })),
    ),
  );
  const dayByCourseDate = new Map(
    days.map((d) => [`${d.courseId}|${d.heldOn}`, d]),
  );

  const seenAssignments = new Set<string>();
  await save(
    Assignment,
    plan.assignments.flatMap((a) => {
      const course = courseByOdaorg.get(a._course)!;
      const courseDayId = a._date
        ? (dayByCourseDate.get(`${course.id}|${a._date}`)?.id ?? null)
        : null;
      const instructorId = instructorByKey.get(a._instructor)!.id;
      const key = `${course.id}|${instructorId}|${courseDayId}`;
      if (seenAssignments.has(key)) return [];
      seenAssignments.add(key);
      return [
        {
          courseId: course.id,
          courseDayId,
          instructorId,
          role: a.role,
          status: AssignmentStatus.Confirmed,
        },
      ];
    }),
  );

  const apprentices = await save(
    Apprentice,
    plan.apprentices.map((a) => ({
      ...strip(a),
      cohortId: cohortByKey.get(a._cohort)!.id,
      vocationalSchoolId: schoolByKey.get(a._school)!.id,
      schoolClassId: a._class ? (classByKey.get(a._class)?.id ?? null) : null,
    })),
  );
  const apprenticeByKey = new Map(
    plan.apprentices.map((a, i) => [a._key, apprentices[i]]),
  );
  // The import is the first event of every Lernende/r's history (same shape as
  // `auditView` in apprentices.service.ts).
  const cohortById = new Map([...cohortByKey.values()].map((c) => [c.id, c]));
  const schoolById = new Map([...schoolByKey.values()].map((s) => [s.id, s]));
  const classById = new Map([...classByKey.values()].map((c) => [c.id, c]));
  await save(
    AuditEntry,
    apprentices.map((a) => ({
      actorUserId: null,
      entityType: 'apprentice',
      entityId: a.id,
      action: 'import',
      before: null,
      after: {
        name: `${a.firstName} ${a.lastName}`,
        cohort: cohortById.get(a.cohortId)?.label ?? null,
        ahvNumber: a.ahvNumber ?? null,
        email: a.email ?? null,
        vocationalSchool: schoolById.get(a.vocationalSchoolId)?.name ?? null,
        schoolClass: a.schoolClassId
          ? (classById.get(a.schoolClassId)?.code ?? null)
          : null,
      },
      summary: `Lernende/r «${a.firstName} ${a.lastName}» importiert`,
    })),
  );
  await save(
    Enrollment,
    plan.enrollments.map((e) => ({
      courseId: courseByOdaorg.get(e._course)!.id,
      apprenticeId: apprenticeByKey.get(e._apprentice)!.id,
      status: e.status,
      enrolledVia: EnrollmentChannel.Import,
    })),
  );
}

function report(plan: Plan): void {
  const counts: [string, number][] = [
    ['locations', plan.locations.length],
    ['rooms', plan.rooms.length],
    ['course types', plan.courseTypes.length],
    ['curriculum modules', plan.modules.length],
    ['cohorts', plan.cohorts.length],
    ['vocational schools', plan.schools.length],
    ['school classes', plan.classes.length],
    ['instructors', plan.instructors.length],
    ['courses', plan.courses.length],
    ['course days', plan.courses.reduce((n, c) => n + c._days.length, 0)],
    ['assignments', plan.assignments.length],
    ['apprentices', plan.apprentices.length],
    ['enrollments', plan.enrollments.length],
  ];
  for (const [name, n] of counts)
    console.log(`  ${name.padEnd(20)} ${String(n).padStart(7)}`);
  if (plan.issues.size) {
    console.log('  skipped / noted:');
    for (const [what, n] of [...plan.issues].sort((a, b) => b[1] - a[1]))
      console.log(`    ${String(n).padStart(6)}  ${what}`);
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  console.log(`Reading crawler output from ${OUT_DIR}`);
  const plan = await buildPlan();
  console.log('Import plan:');
  report(plan);
  if (dryRun) return;
  const options = buildDataSourceOptions();
  const target =
    'url' in options && options.url
      ? new URL(options.url).host
      : `${(options as { host?: string }).host}:${(options as { port?: number }).port}`;
  console.log(`\nWiping and importing into ${target} …`);
  const ds = new DataSource(options);
  await ds.initialize();
  await ds.runMigrations();
  await ds.transaction(async (em) => {
    // Users (Clerk accounts) and settings survive the wipe; TRUNCATE … CASCADE would take them along.
    const users = await em.find(User);
    const settings = await em.find(Setting);
    const tables = ds.entityMetadatas.map((m) => `"${m.tableName}"`);
    await em.query(`TRUNCATE TABLE ${tables.join(', ')} CASCADE`);
    await em.save(Setting, settings);
    for (const u of users) Object.assign(u, { instructorId: null });
    await em.save(User, users);
    console.log(
      `  kept ${users.length} user(s) and ${settings.length} setting(s)`,
    );
    await persist(em, plan);
  });
  const counts = await Promise.all(
    ds.entityMetadatas.map(
      async (m) =>
        [m.tableName, await ds.getRepository(m.target).count()] as const,
    ),
  );
  console.log('Rows in the database:');
  for (const [table, n] of counts.filter(([, n]) => n > 0))
    console.log(`  ${table.padEnd(34)} ${String(n).padStart(7)}`);
  await ds.destroy();
}

await main();
