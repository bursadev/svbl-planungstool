import { Injectable, NotFoundException } from '@nestjs/common';
import { isEmail } from 'class-validator';
import { DataSource, type EntityManager } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { CellError, normalizeKey } from '../common/tabular.js';
import { Cohort } from '../curriculum/cohort.entity.js';
import { ensureCohort } from '../curriculum/cohorts.js';
import { cohortLabel } from '../planning/engine/calendar.js';
import { AuditEntry } from '../system/audit-entry.entity.js';
import { Apprentice } from './apprentice.entity.js';
import {
  parseAhv,
  parseBirthDate,
  readSheet,
  SHEET_COLUMNS,
  type SheetField,
  type SheetRow,
} from './apprentice-sheet.js';
import { auditView } from './apprentices.service.js';
import type { ImportApprenticesDto } from './dto/apprentice.dto.js';
import { SchoolClass } from './school-class.entity.js';
import { VocationalSchool } from './vocational-school.entity.js';

/** How a row found the Lernende/r it updates; null for a new one. */
export type ApprenticeMatch = 'ahv' | 'email' | 'birthDate' | 'name';

export interface ApprenticeImportRow {
  line: number;
  action: 'create' | 'update' | 'unchanged';
  /** «Muster, Anna». */
  label: string;
  match: ApprenticeMatch | null;
  /** Of an update: «Klasse: LOF25a → LOF26a». */
  changes: string[];
}

/** What `POST /school-classes/:id/apprentices/import` answers, for the check and the real run. */
export interface ApprenticeImportReport {
  dryRun: boolean;
  /** True when the rows were written (no errors and not a dry run). */
  written: boolean;
  total: number;
  created: number;
  updated: number;
  unchanged: number;
  errors: { line: number; column: string | null; message: string }[];
  moreErrors: number;
  rows: ApprenticeImportRow[];
}

const MAX_ERRORS = 200;
const HEADER = Object.fromEntries(
  SHEET_COLUMNS.map((c) => [c.field, c.header]),
) as Record<SheetField, string>;

interface ParsedRow {
  line: number;
  lastName: string;
  firstName: string;
  birthDate: string | null;
  ahvNumber: string | null;
  email: string | null;
}

interface PlannedRow {
  row: ParsedRow;
  existing: Apprentice | null;
  match: ApprenticeMatch | null;
}

/** Name key: lower case, single spaces, accents kept (they tell people apart). */
function nameKey(lastName: string, firstName: string): string {
  return `${normalizeKey(lastName)}|${normalizeKey(firstName)}`;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

/**
 * Imports the Lernende of one class from the Excel file SVBL hands out
 * (`apprentice-sheet.ts`): one file per class, all of one Jahrgang (picked
 * when importing). A row updates the Lernende/r it matches, by AHV number,
 * else e-mail, else name and birth date; learners imported before birth
 * dates existed are also found by name within the school. Every other row
 * creates a Lernende/r in the class. A matched Lernende/r moves into the
 * class (and its school). Lernende missing from the file are left as they
 * are. Like the CSV import, a file with a single error writes nothing.
 */
@Injectable()
export class ApprenticeImportService {
  constructor(private readonly ds: DataSource) {}

  async run(
    classId: string,
    dto: ImportApprenticesDto,
    options: { dryRun: boolean; actor: AuthUser },
  ): Promise<ApprenticeImportReport> {
    const manager = this.ds.manager;
    const cls = await manager.findOne(SchoolClass, {
      where: { id: classId },
      relations: { vocationalSchool: true },
    });
    if (!cls) throw new NotFoundException('Klasse nicht gefunden.');
    const school = cls.vocationalSchool;
    // The Jahrgang is only created when the import is written; the check compares by label.
    const cohort =
      (await manager.findOneBy(Cohort, {
        track: dto.track,
        startYear: dto.startYear,
      })) ??
      manager.create(Cohort, {
        track: dto.track,
        startYear: dto.startYear,
        label: cohortLabel(dto.track, dto.startYear),
      });

    const report: ApprenticeImportReport = {
      dryRun: options.dryRun,
      written: false,
      total: 0,
      created: 0,
      updated: 0,
      unchanged: 0,
      errors: [],
      moreErrors: 0,
      rows: [],
    };
    const addError = (line: number, column: string | null, message: string) => {
      if (report.errors.length < MAX_ERRORS)
        report.errors.push({ line, column, message });
      else report.moreErrors += 1;
    };

    let sheet;
    try {
      sheet = await readSheet(Buffer.from(dto.file, 'base64'));
    } catch (err) {
      if (!(err instanceof CellError)) throw err;
      addError(1, null, err.message);
      return report;
    }
    if (!sheet.rows.length) {
      addError(
        sheet.headerLine + 1,
        null,
        'Die Datei enthält keine Lernenden.',
      );
      return report;
    }
    report.total = sheet.rows.length;

    const parsed = sheet.rows
      .map((row) => this.parseRow(row, cls, addError))
      .filter((row): row is ParsedRow => row !== null);

    const planned = await this.plan(manager, parsed, school, addError);
    if (report.errors.length || report.moreErrors) return report;

    for (const p of planned) {
      if (!p.existing) {
        report.created += 1;
        report.rows.push({
          line: p.row.line,
          action: 'create',
          label: `${p.row.lastName}, ${p.row.firstName}`,
          match: null,
          changes: [],
        });
        continue;
      }
      const before = auditView(p.existing);
      const after = auditView({
        ...this.columns(p.row, p.existing),
        cohort,
        vocationalSchool: school,
        schoolClass: cls,
      });
      const changes = CHANGE_LABELS.filter(
        ([key]) => before[key] !== after[key],
      ).map(
        ([key, text]) =>
          `${text}: ${before[key] ?? '–'} → ${after[key] ?? '–'}`,
      );
      const action = changes.length ? 'update' : 'unchanged';
      report[action === 'update' ? 'updated' : 'unchanged'] += 1;
      report.rows.push({
        line: p.row.line,
        action,
        label: `${p.existing.lastName}, ${p.existing.firstName}`,
        match: p.match,
        changes,
      });
    }
    if (options.dryRun || report.created + report.updated === 0) return report;

    await this.write(
      planned,
      report,
      { school, cohort, cls },
      dto.fileName,
      options.actor,
    );
    report.written = true;
    return report;
  }

  private parseRow(
    row: SheetRow,
    cls: SchoolClass,
    addError: (line: number, column: string | null, message: string) => void,
  ): ParsedRow | null {
    const v = row.values;
    let ok = true;
    const field = <T>(
      name: SheetField,
      parse: (raw: string) => T,
    ): T | null => {
      const raw = v[name];
      if (!raw) return null;
      try {
        return parse(raw);
      } catch (err) {
        if (!(err instanceof CellError)) throw err;
        addError(row.line, HEADER[name], err.message);
        ok = false;
        return null;
      }
    };
    for (const name of ['lastName', 'firstName'] as const) {
      if (!v[name]) {
        addError(row.line, HEADER[name], 'Pflichtfeld.');
        ok = false;
      }
    }
    const ahvNumber = field('ahvNumber', parseAhv);
    const birthDate = field('birthDate', parseBirthDate);
    const email = field('email', (raw) => {
      if (!isEmail(raw)) throw new CellError('Ungültige E-Mail-Adresse.');
      return raw;
    });
    // The template has no class column; a school that adds one must name this class.
    const classCode = v.classCode;
    if (classCode && normalizeKey(classCode) !== normalizeKey(cls.code)) {
      addError(
        row.line,
        HEADER.classCode,
        `Die Zeile gehört zur Klasse «${classCode}»; importiert wird Klasse «${cls.code}».`,
      );
      ok = false;
    }
    if (ok && !ahvNumber && !email && !birthDate) {
      addError(
        row.line,
        null,
        'AHV-Nummer, E-Mail oder Geburtsdatum angeben, damit die Person wiedererkannt wird.',
      );
      ok = false;
    }
    if (!ok) return null;
    return {
      line: row.line,
      lastName: v.lastName!.replace(/\s+/g, ' '),
      firstName: v.firstName!.replace(/\s+/g, ' '),
      birthDate,
      ahvNumber,
      email,
    };
  }

  /** Finds the Lernende/r of every row; reports rows that match ambiguously or twice. */
  private async plan(
    manager: EntityManager,
    rows: ParsedRow[],
    school: VocationalSchool,
    addError: (line: number, column: string | null, message: string) => void,
  ): Promise<PlannedRow[]> {
    const all = await manager.find(Apprentice, {
      relations: { cohort: true, vocationalSchool: true, schoolClass: true },
    });
    const byAhv = new Map<string, Apprentice>();
    const byEmail = new Map<string, Apprentice[]>();
    const byNameBirth = new Map<string, Apprentice[]>();
    const byNameAtSchool = new Map<string, Apprentice[]>();
    for (const a of all) {
      if (a.ahvNumber) byAhv.set(a.ahvNumber, a);
      if (a.email) push(byEmail, a.email.toLowerCase(), a);
      const name = nameKey(a.lastName, a.firstName);
      if (a.birthDate) push(byNameBirth, `${name}|${a.birthDate}`, a);
      else if (a.vocationalSchoolId === school.id)
        push(byNameAtSchool, name, a);
    }

    const matchedAt = new Map<string, number>();
    const inFile = {
      ahv: new Map<string, number>(),
      email: new Map<string, number>(),
    };
    const planned: PlannedRow[] = [];

    for (const row of rows) {
      const fail = (column: string | null, message: string) =>
        addError(row.line, column, message);
      // The same AHV number or e-mail twice in the file is a typo or a copied line.
      const twice = (
        key: 'ahv' | 'email',
        value: string | null,
        column: string,
      ): boolean => {
        if (!value) return false;
        const normalized = value.toLowerCase();
        const first = inFile[key].get(normalized);
        if (first) {
          fail(column, `Steht schon in Zeile ${first}.`);
          return true;
        }
        inFile[key].set(normalized, row.line);
        return false;
      };
      if (
        twice('ahv', row.ahvNumber, HEADER.ahvNumber) ||
        twice('email', row.email, HEADER.email)
      ) {
        continue;
      }

      const name = nameKey(row.lastName, row.firstName);
      const tries: [ApprenticeMatch, string, Apprentice[]][] = [
        [
          'ahv',
          HEADER.ahvNumber,
          row.ahvNumber
            ? [byAhv.get(row.ahvNumber)].filter((a): a is Apprentice => !!a)
            : [],
        ],
        [
          'email',
          HEADER.email,
          row.email ? (byEmail.get(row.email.toLowerCase()) ?? []) : [],
        ],
        [
          'birthDate',
          HEADER.birthDate,
          row.birthDate
            ? (byNameBirth.get(`${name}|${row.birthDate}`) ?? [])
            : [],
        ],
        ['name', HEADER.lastName, byNameAtSchool.get(name) ?? []],
      ];
      let existing: Apprentice | null = null;
      let match: ApprenticeMatch | null = null;
      let failed = false;
      for (const [kind, column, found] of tries) {
        // A candidate whose AHV number differs is somebody else.
        const candidates = found.filter(
          (a) =>
            !row.ahvNumber || !a.ahvNumber || a.ahvNumber === row.ahvNumber,
        );
        if (candidates.length > 1) {
          fail(
            column,
            `Passt auf ${candidates.length} Lernende (${candidates.map((a) => `${a.firstName} ${a.lastName}`).join(', ')}). Bitte die AHV-Nummer angeben.`,
          );
          failed = true;
          break;
        }
        if (candidates.length === 1) {
          existing = candidates[0];
          match = kind;
          break;
        }
      }
      if (failed) continue;
      if (existing) {
        const first = matchedAt.get(existing.id);
        if (first) {
          fail(null, `Gleiche Person wie in Zeile ${first}.`);
          continue;
        }
        matchedAt.set(existing.id, row.line);
      }
      planned.push({ row, existing, match });
    }
    return planned;
  }

  /** The column values a row sets; empty cells keep what is there. */
  private columns(row: ParsedRow, existing: Apprentice | null) {
    return {
      lastName: row.lastName,
      firstName: row.firstName,
      ahvNumber: row.ahvNumber ?? existing?.ahvNumber ?? null,
      email: row.email ?? existing?.email ?? null,
      birthDate: row.birthDate ?? existing?.birthDate ?? null,
    };
  }

  private async write(
    planned: PlannedRow[],
    report: ApprenticeImportReport,
    ctx: { school: VocationalSchool; cohort: Cohort; cls: SchoolClass },
    fileName: string,
    actor: AuthUser,
  ): Promise<void> {
    const actorUserId = actor.dbUserId;
    const file = fileName.trim() || 'Datei';
    await this.ds.transaction(async (em) => {
      const cohort = await ensureCohort(
        em,
        ctx.cohort.track,
        ctx.cohort.startYear,
      );
      const audits: Partial<AuditEntry>[] = [];
      const changed = new Set(
        report.rows.filter((r) => r.action !== 'unchanged').map((r) => r.line),
      );
      for (const p of planned) {
        if (!changed.has(p.row.line)) continue;
        const cls = ctx.cls;
        const values = {
          ...this.columns(p.row, p.existing),
          cohortId: cohort.id,
          vocationalSchoolId: ctx.school.id,
          schoolClassId: cls.id,
        };
        const view = auditView({
          ...values,
          cohort,
          vocationalSchool: ctx.school,
          schoolClass: cls,
        });
        if (!p.existing) {
          const created = await em.save(em.create(Apprentice, values));
          audits.push({
            actorUserId,
            entityType: 'apprentice',
            entityId: created.id,
            action: 'import',
            after: view,
            summary: `hat Lernende/n «${created.firstName} ${created.lastName}» per Import aus «${file}» angelegt`,
          });
        } else {
          const before = auditView(p.existing);
          await em.update(Apprentice, p.existing.id, values);
          audits.push({
            actorUserId,
            entityType: 'apprentice',
            entityId: p.existing.id,
            action: 'update',
            before,
            after: view,
            summary: `hat Lernende/n «${values.firstName} ${values.lastName}» per Import aus «${file}» geändert`,
          });
        }
      }

      audits.push({
        actorUserId,
        entityType: 'vocational_school',
        entityId: ctx.school.id,
        action: 'import_apprentices',
        before: null,
        after: {
          file,
          cohort: ctx.cohort.label,
          created: report.created,
          updated: report.updated,
          unchanged: report.unchanged,
          schoolClass: ctx.cls.code,
        },
        summary: `hat Lernende der Klasse «${ctx.cls.code}» aus «${file}» importiert (${ctx.cohort.label}): ${report.created} neu, ${report.updated} geändert, ${report.unchanged} unverändert`,
      });
      for (let i = 0; i < audits.length; i += 500) {
        await em.insert(AuditEntry, audits.slice(i, i + 500) as never);
      }
    });
  }
}

/** The audited fields a preview lists as changes. */
const CHANGE_LABELS = [
  ['name', 'Name'],
  ['birthDate', 'Geburtsdatum'],
  ['cohort', 'Jahrgang'],
  ['ahvNumber', 'AHV-Nummer'],
  ['email', 'E-Mail'],
  ['vocationalSchool', 'Berufsschule'],
  ['schoolClass', 'Klasse'],
] as const;
