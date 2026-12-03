import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import { EMPLOYMENT_TYPE_LABELS, LANGUAGE_LABELS } from '../common/labels.js';
import { applyArchive, applySearch, type Page } from '../common/list-query.js';
import {
  AvailabilityKind,
  AvailabilitySource,
  AvailabilityStatus,
  UserRole,
} from '../database/enums.js';
import { Location } from '../locations/location.entity.js';
import { AuditEntry } from '../system/audit-entry.entity.js';
import { AuditService, snapshot } from '../system/audit.service.js';
import { Availability } from './availability.entity.js';
import type {
  CreateAvailabilityDto,
  UpdateAvailabilityDto,
} from './dto/availability.dto.js';
import type {
  CreateInstructorDto,
  ListInstructorsQuery,
  UpdateInstructorDto,
} from './dto/instructor.dto.js';
import { InstructorLocation } from './instructor-location.entity.js';
import { InstructorQualification } from './instructor-qualification.entity.js';
import { Instructor } from './instructor.entity.js';
import { Qualification } from './qualification.entity.js';

export type QualificationStatus = 'valid' | 'expiring' | 'expired';

/** Days before «gültig bis» from which a qualification counts as «läuft ab». */
export const EXPIRY_WARNING_DAYS = 60;

/** A qualification of an Ausbilder as the UI lists it, with its status for today. */
export interface InstructorQualificationView {
  /** The qualification's id. */
  id: string;
  name: string;
  validityYears: number | null;
  validUntil: string | null;
  status: QualificationStatus;
  daysLeft: number | null;
}

export interface InstructorRow {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  employmentType: Instructor['employmentType'];
  languages: Instructor['languages'];
  status: Instructor['status'];
  /** The 1st Einsatzstandort. */
  homeLocation: Pick<Location, 'id' | 'code' | 'name'>;
  /** Einsatzstandorte in order of preference; the first is `homeLocation`. */
  locations: Pick<Location, 'id' | 'code' | 'name'>[];
  qualifications: Pick<Qualification, 'id' | 'name'>[];
}

export interface InstructorDetail extends InstructorRow {
  qualifications: InstructorQualificationView[];
  availabilities: Availability[];
  createdAt: Date;
  updatedAt: Date;
}

/** What an entry of the Verlauf is about. */
export type InstructorHistoryKind =
  'instructor' | 'qualification' | 'absence' | 'assignment';

/** One changed field of a history entry, with the values as the UI shows them. */
export interface InstructorChange {
  label: string;
  before: string | null;
  after: string | null;
}

export interface InstructorHistoryEntry {
  id: string;
  kind: InstructorHistoryKind;
  action: string;
  occurredAt: Date;
  actor: string | null;
  summary: string;
  changes: InstructorChange[];
}

const HISTORY_KINDS: Record<string, InstructorHistoryKind> = {
  availability: 'absence',
  // Entries from before the qualifications: certificates.
  instructor_certificate: 'qualification',
  assignment: 'assignment',
};

/** Actions on an Ausbilder that change their qualifications (`replace_skills`: before them). */
const QUALIFICATION_ACTIONS = new Set([
  'set_qualification',
  'remove_qualification',
  'replace_skills',
]);

/** Sort keys of `GET /instructors` → query-builder paths (ties: by id). */
const SORTABLE: Record<string, string[]> = {
  name: ['i.lastName', 'i.firstName'],
  location: ['loc.name'],
  employmentType: ['i.employmentType'],
};

/** SQL over an Ausbilder's qualification `x` for each status today. */
const QUALIFICATION_STATUS_SQL: Record<QualificationStatus, string> = {
  valid: `(x.valid_until IS NULL OR x.valid_until >= CURRENT_DATE + ${EXPIRY_WARNING_DAYS})`,
  expiring: `x.valid_until >= CURRENT_DATE AND x.valid_until < CURRENT_DATE + ${EXPIRY_WARNING_DAYS}`,
  expired: 'x.valid_until < CURRENT_DATE',
};

@Injectable()
export class InstructorsService {
  constructor(
    @InjectRepository(Instructor)
    private readonly instructors: Repository<Instructor>,
    @InjectRepository(InstructorQualification)
    private readonly instructorQualifications: Repository<InstructorQualification>,
    @InjectRepository(Availability)
    private readonly availabilities: Repository<Availability>,
    @InjectRepository(Qualification)
    private readonly qualifications: Repository<Qualification>,
    @InjectRepository(Location)
    private readonly locations: Repository<Location>,
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  // --- Instructors --------------------------------------------------------

  /**
   * Instructors with Einsatzstandorte and qualifications, filtered and (with `page`)
   * paged; the total goes into `X-Total-Count`. `q` matches name, e-mail,
   * phone and home location, word by word and ignoring accents.
   * Archived means `status = inactive`.
   */
  async list(query: ListInstructorsQuery = {}): Promise<Page<InstructorRow>> {
    const qb = this.instructors
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.homeLocation', 'loc')
      .leftJoinAndSelect('i.extraLocations', 'xl')
      .leftJoinAndSelect('xl.location', 'xloc')
      .leftJoinAndSelect('i.qualifications', 'iq')
      .leftJoinAndSelect('iq.qualification', 'qual');
    applySearch(
      qb,
      ['i.firstName', 'i.lastName', 'i.email', 'i.phone', 'loc.name'],
      query.q,
    );
    applyArchive(qb, query.archive, `i.status = 'active'`);
    if (query.language) {
      qb.andWhere(':language = ANY(i.languages)', { language: query.language });
    }
    if (query.locationId) {
      // Any Einsatzstandort, not only the Heimstandort.
      qb.andWhere(
        '(i.homeLocationId = :locationId OR EXISTS (SELECT 1 FROM instructor_location x WHERE x.instructor_id = i.id AND x.location_id = :locationId))',
        { locationId: query.locationId },
      );
    }
    if (query.employmentType) {
      qb.andWhere('i.employmentType = :employmentType', {
        employmentType: query.employmentType,
      });
    }
    if (query.status) {
      qb.andWhere('i.status = :status', { status: query.status });
    }
    if (query.qualificationId || query.qualificationStatus) {
      // One qualification has to match both, which and its status.
      const conditions = ['x.instructor_id = i.id'];
      if (query.qualificationId) {
        conditions.push('x.qualification_id = :qualificationId');
      }
      if (query.qualificationStatus) {
        conditions.push(QUALIFICATION_STATUS_SQL[query.qualificationStatus]);
      }
      qb.andWhere(
        `EXISTS (SELECT 1 FROM instructor_qualification x WHERE ${conditions.join(' AND ')})`,
        { qualificationId: query.qualificationId },
      );
    }

    // Like `pageOf`, but the name sorts by last and then first name.
    const key = query.sort && SORTABLE[query.sort] ? query.sort : 'name';
    const dir = query.dir === 'desc' ? 'DESC' : 'ASC';
    const [firstPath, ...morePaths] = SORTABLE[key];
    qb.orderBy(firstPath, dir, 'NULLS LAST');
    for (const path of morePaths) qb.addOrderBy(path, dir, 'NULLS LAST');
    qb.addOrderBy('i.id', 'ASC');
    if (query.page) {
      const size = query.pageSize ?? 50;
      qb.skip((query.page - 1) * size).take(size);
    }
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map((i) => this.toRow(i)), total };
  }

  async get(id: string): Promise<InstructorDetail> {
    const instructor = await this.load(id);
    return this.toDetail(instructor);
  }

  async create(
    dto: CreateInstructorDto,
    actor: AuthUser,
  ): Promise<InstructorDetail> {
    await this.assertLocations(dto.locationIds);
    const { locationIds, ...columns } = dto;
    const instructor = await this.ds.transaction(async (em) => {
      const saved = await em.save(
        em.create(Instructor, { ...columns, homeLocationId: locationIds[0] }),
      );
      await writeExtraLocations(em, saved.id, locationIds);
      return saved;
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor',
      entityId: instructor.id,
      action: 'create',
      after: { ...snapshot(instructor), locationIds },
      summary: `hat Ausbilder «${fullName(instructor)}» angelegt`,
    });
    return this.get(instructor.id);
  }

  async update(
    id: string,
    dto: UpdateInstructorDto,
    actor: AuthUser,
  ): Promise<InstructorDetail> {
    const instructor = await this.load(id);
    if (dto.locationIds) await this.assertLocations(dto.locationIds);
    const before = {
      ...snapshot(instructor),
      locationIds: locationIdsOf(instructor),
    };
    const { locationIds, ...columns } = dto;
    this.instructors.merge(instructor, columns);
    if (locationIds) instructor.homeLocationId = locationIds[0];
    await this.ds.transaction(async (em) => {
      // Not `save(instructor)`: the loaded relations would be written back too.
      await em.update(Instructor, id, {
        ...columns,
        homeLocationId: instructor.homeLocationId,
      });
      if (locationIds) await writeExtraLocations(em, id, locationIds);
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor',
      entityId: id,
      action: 'update',
      before,
      after: {
        ...snapshot(instructor),
        locationIds: locationIds ?? before.locationIds,
      },
      summary: `hat Ausbilder «${fullName(instructor)}» geändert`,
    });
    return this.get(id);
  }

  async remove(id: string, actor: AuthUser): Promise<void> {
    const instructor = await this.load(id);
    await this.instructors.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor',
      entityId: id,
      action: 'delete',
      before: snapshot(instructor),
      summary: `hat Ausbilder «${fullName(instructor)}» gelöscht`,
    });
  }

  /**
   * Tab «Verlauf», newest first: changes to the Ausbilder (field by field),
   * their qualifications and absences (also the ones they request
   * themselves) and their assignments to courses.
   */
  async history(id: string): Promise<InstructorHistoryEntry[]> {
    if (!(await this.instructors.existsBy({ id }))) {
      throw new NotFoundException('Ausbilder nicht gefunden.');
    }
    const entries = await this.ds
      .getRepository(AuditEntry)
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.actorUser', 'actor')
      .where(
        `(e.entityType = 'instructor' AND e.entityId = :id)
         OR (e.entityType IN ('availability', 'instructor_certificate', 'assignment') AND (
           e.before ->> 'instructorId' = :idText OR e.after ->> 'instructorId' = :idText))`,
        { id, idText: id },
      )
      .orderBy('e.occurredAt', 'DESC')
      .addOrderBy('e.id', 'DESC')
      .limit(500)
      .getMany();
    const locations = new Map(
      (await this.locations.find({ select: { id: true, name: true } })).map(
        (l) => [l.id, l.name],
      ),
    );
    return entries.map((e) => {
      const kind: InstructorHistoryKind = QUALIFICATION_ACTIONS.has(e.action)
        ? 'qualification'
        : (HISTORY_KINDS[e.entityType] ?? 'instructor');
      return {
        id: e.id,
        kind,
        action: e.action,
        occurredAt: e.occurredAt,
        actor: e.actorUser?.displayName ?? null,
        summary: e.summary,
        changes: kind === 'instructor' ? instructorChanges(e, locations) : [],
      };
    });
  }

  /**
   * Adds a qualification to an Ausbilder or changes its «gültig bis».
   * Absent `validUntil` on a new one: today plus the qualification's
   * validity years (or none).
   */
  async setQualification(
    id: string,
    qualificationId: string,
    validUntil: string | null | undefined,
    actor: AuthUser,
  ): Promise<InstructorDetail> {
    const instructor = await this.load(id);
    const qualification = await this.qualifications.findOneBy({
      id: qualificationId,
    });
    if (!qualification) {
      throw new BadRequestException('Unbekannte Qualifikation.');
    }
    const held = instructor.qualifications.find(
      (q) => q.qualificationId === qualificationId,
    );
    const until =
      validUntil !== undefined
        ? validUntil
        : held
          ? held.validUntil
          : yearsFromToday(qualification.validityYears);
    await this.instructorQualifications.save({
      instructorId: id,
      qualificationId,
      validUntil: until,
    });
    const untilText = until ? `gültig bis ${formatDate(until)}` : 'unbefristet';
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor',
      entityId: id,
      action: 'set_qualification',
      before: held
        ? { qualificationId, validUntil: held.validUntil }
        : undefined,
      after: { qualificationId, validUntil: until },
      summary: held
        ? `hat Qualifikation «${qualification.name}» von «${fullName(instructor)}» geändert (${untilText})`
        : `hat «${fullName(instructor)}» die Qualifikation «${qualification.name}» gegeben (${untilText})`,
    });
    return this.get(id);
  }

  async removeQualification(
    id: string,
    qualificationId: string,
    actor: AuthUser,
  ): Promise<void> {
    const instructor = await this.load(id);
    const held = instructor.qualifications.find(
      (q) => q.qualificationId === qualificationId,
    );
    if (!held) throw new NotFoundException('Qualifikation nicht gefunden.');
    await this.instructorQualifications.delete({
      instructorId: id,
      qualificationId,
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor',
      entityId: id,
      action: 'remove_qualification',
      before: { qualificationId, validUntil: held.validUntil },
      summary: `hat «${fullName(instructor)}» die Qualifikation «${held.qualification.name}» entfernt`,
    });
  }

  // --- Availabilities -----------------------------------------------------

  async addAvailability(
    instructorId: string,
    dto: CreateAvailabilityDto,
    actor: AuthUser,
  ): Promise<Availability> {
    const instructor = await this.load(instructorId);
    assertPeriod(dto.startsOn, dto.endsOn);
    const requested = actor.role === UserRole.Instructor;
    const availability = this.availabilities.create({
      instructorId,
      startsOn: dto.startsOn,
      endsOn: dto.endsOn,
      kind: dto.kind,
      status:
        !requested && dto.status
          ? dto.status
          : dto.kind === AvailabilityKind.Vacation
            ? AvailabilityStatus.Requested
            : AvailabilityStatus.Approved,
      source: requested
        ? AvailabilitySource.Request
        : AvailabilitySource.Manual,
      requestedByUserId: actor.dbUserId,
      note: dto.note ?? null,
    });
    await this.availabilities.save(availability);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'availability',
      entityId: availability.id,
      action: 'create',
      after: snapshot(availability),
      summary: `hat ${kindLabel(dto.kind)} ${dto.startsOn} bis ${dto.endsOn} für «${fullName(instructor)}» erfasst`,
    });
    return availability;
  }

  async updateAvailability(
    id: string,
    dto: UpdateAvailabilityDto,
    actor: AuthUser,
  ): Promise<Availability> {
    const availability = await this.loadAvailability(id);
    const before = snapshot(availability);
    this.availabilities.merge(availability, dto);
    assertPeriod(availability.startsOn, availability.endsOn);
    await this.availabilities.save(availability);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'availability',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(availability),
      summary: `hat ${kindLabel(availability.kind)} ${availability.startsOn} bis ${availability.endsOn} geändert`,
    });
    return availability;
  }

  async removeAvailability(id: string, actor: AuthUser): Promise<void> {
    const availability = await this.loadAvailability(id);
    await this.availabilities.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'availability',
      entityId: id,
      action: 'delete',
      before: snapshot(availability),
      summary: `hat ${kindLabel(availability.kind)} ${availability.startsOn} bis ${availability.endsOn} gelöscht`,
    });
  }

  decideAvailability(
    id: string,
    decision: 'approve' | 'reject',
    actor: AuthUser,
  ): Promise<Availability> {
    return this.decide(id, decision, actor);
  }

  private async decide(
    id: string,
    decision: 'approve' | 'reject',
    actor: AuthUser,
  ): Promise<Availability> {
    const availability = await this.loadAvailability(id);
    if (availability.status !== AvailabilityStatus.Requested) {
      throw new ConflictException('Der Antrag ist bereits entschieden.');
    }
    const before = snapshot(availability);
    availability.status =
      decision === 'approve'
        ? AvailabilityStatus.Approved
        : AvailabilityStatus.Rejected;
    availability.decidedByUserId = actor.dbUserId;
    availability.decidedAt = new Date();
    await this.availabilities.save(availability);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'availability',
      entityId: id,
      action: decision,
      before,
      after: snapshot(availability),
      summary: `hat ${kindLabel(availability.kind)} ${availability.startsOn} bis ${availability.endsOn} ${decision === 'approve' ? 'genehmigt' : 'abgelehnt'}`,
    });
    return availability;
  }

  // --- Helpers ------------------------------------------------------------

  private async load(id: string): Promise<Instructor> {
    const instructor = await this.instructors.findOne({
      where: { id },
      relations: {
        homeLocation: true,
        extraLocations: { location: true },
        qualifications: { qualification: true },
        availabilities: true,
      },
      order: {
        qualifications: { qualification: { name: 'ASC' } },
        availabilities: { startsOn: 'DESC' },
      },
    });
    if (!instructor) throw new NotFoundException('Ausbilder nicht gefunden.');
    return instructor;
  }

  private async loadAvailability(id: string): Promise<Availability> {
    const availability = await this.availabilities.findOneBy({ id });
    if (!availability) throw new NotFoundException('Absenz nicht gefunden.');
    return availability;
  }

  private async assertLocations(ids: string[]): Promise<void> {
    if ((await this.locations.countBy({ id: In(ids) })) !== ids.length) {
      throw new BadRequestException('Unbekannter Standort.');
    }
  }

  private toRow(i: Instructor): InstructorRow {
    return {
      id: i.id,
      firstName: i.firstName,
      lastName: i.lastName,
      email: i.email,
      phone: i.phone,
      employmentType: i.employmentType,
      languages: i.languages,
      status: i.status,
      homeLocation: {
        id: i.homeLocation.id,
        code: i.homeLocation.code,
        name: i.homeLocation.name,
      },
      locations: [
        i.homeLocation,
        ...[...(i.extraLocations ?? [])]
          .sort((a, b) => a.position - b.position)
          .map((x) => x.location),
      ].map((l) => ({ id: l.id, code: l.code, name: l.name })),
      qualifications: (i.qualifications ?? [])
        .map((q) => ({ id: q.qualification.id, name: q.qualification.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  private toDetail(i: Instructor): InstructorDetail {
    return {
      ...this.toRow(i),
      qualifications: (i.qualifications ?? [])
        .map((q) => ({
          id: q.qualification.id,
          name: q.qualification.name,
          validityYears: q.qualification.validityYears,
          validUntil: q.validUntil,
          ...qualificationStatus(q.validUntil),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      availabilities: i.availabilities ?? [],
      createdAt: i.createdAt,
      updatedAt: i.updatedAt,
    };
  }
}

/** The fields of an Ausbilder the Verlauf lists, as the UI names and shows them. */
const HISTORY_FIELDS: [
  string,
  (v: Record<string, unknown>, locations: Map<string, string>) => string | null,
][] = [
  [
    'Name',
    (v) =>
      typeof v.firstName === 'string'
        ? `${v.firstName} ${text(v.lastName) ?? ''}`.trim()
        : null,
  ],
  ['E-Mail', (v) => text(v.email)],
  ['Telefon', (v) => text(v.phone)],
  [
    'Anstellung',
    (v) =>
      EMPLOYMENT_TYPE_LABELS[
        v.employmentType as keyof typeof EMPLOYMENT_TYPE_LABELS
      ] ?? null,
  ],
  [
    'Einsatzstandorte',
    (v, locations) => {
      // Entries written before the list existed only have the Heimstandort.
      const ids = Array.isArray(v.locationIds)
        ? (v.locationIds as string[])
        : typeof v.homeLocationId === 'string'
          ? [v.homeLocationId]
          : [];
      return ids.length
        ? ids.map((l) => locations.get(l) ?? '?').join(', ')
        : null;
    },
  ],
  [
    'Sprachen',
    (v) =>
      Array.isArray(v.languages) && v.languages.length
        ? (v.languages as (keyof typeof LANGUAGE_LABELS)[])
            .map((l) => LANGUAGE_LABELS[l] ?? l)
            .join(', ')
        : null,
  ],
  [
    'Status',
    (v) =>
      v.status === 'active'
        ? 'Aktiv'
        : v.status === 'inactive'
          ? 'Archiviert'
          : null,
  ],
];

/** A creation lists what it started with, a change what changed. */
function instructorChanges(
  e: AuditEntry,
  locations: Map<string, string>,
): InstructorChange[] {
  const before = e.before ?? {};
  const after = e.after ?? {};
  const changes = HISTORY_FIELDS.map(([label, read]) => ({
    label,
    before: e.before ? read(before, locations) : null,
    after: e.after ? read(after, locations) : null,
  }));
  if (e.action === 'create') return changes.filter((c) => c.after !== null);
  if (e.action === 'delete') return [];
  return changes.filter((c) => c.before !== c.after);
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

/** Einsatzstandorte in order: the Heimstandort, then the further ones. */
function locationIdsOf(i: Instructor): string[] {
  return [
    i.homeLocationId,
    ...[...(i.extraLocations ?? [])]
      .sort((a, b) => a.position - b.position)
      .map((x) => x.locationId),
  ];
}

/** Replaces the further Einsatzstandorte (all but the first of `locationIds`). */
async function writeExtraLocations(
  em: EntityManager,
  instructorId: string,
  locationIds: string[],
): Promise<void> {
  await em.delete(InstructorLocation, { instructorId });
  const extra = locationIds.slice(1);
  if (extra.length) {
    await em.insert(
      InstructorLocation,
      extra.map((locationId, i) => ({
        instructorId,
        locationId,
        position: i + 2,
      })),
    );
  }
}

export function fullName(
  i: Pick<Instructor, 'firstName' | 'lastName'>,
): string {
  return `${i.firstName} ${i.lastName}`;
}

function kindLabel(kind: AvailabilityKind): string {
  const labels: Record<AvailabilityKind, string> = {
    vacation: 'Ferien',
    training: 'Weiterbildung',
    sick: 'Krankheit',
    blocked: 'Sperre',
    available: 'Verfügbarkeit',
  };
  return labels[kind];
}

function assertPeriod(startsOn: string, endsOn: string): void {
  if (startsOn > endsOn) {
    throw new BadRequestException('Das Enddatum liegt vor dem Startdatum.');
  }
}

/** Status for today from `validUntil`: «läuft ab» within the warning lead. */
export function qualificationStatus(
  validUntil: string | null,
  today = new Date(),
): { status: QualificationStatus; daysLeft: number | null } {
  if (validUntil === null) return { status: 'valid', daysLeft: null };
  const until = Date.parse(validUntil);
  const start = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const daysLeft = Math.floor((until - start) / 864e5);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft < EXPIRY_WARNING_DAYS) return { status: 'expiring', daysLeft };
  return { status: 'valid', daysLeft };
}

/** Today plus `years`, as `YYYY-MM-DD`; null for null. */
export function yearsFromToday(
  years: number | null,
  today = new Date(),
): string | null {
  if (years === null) return null;
  // Date.UTC normalises 29 February in a non-leap year to 1 March.
  return new Date(
    Date.UTC(
      today.getUTCFullYear() + years,
      today.getUTCMonth(),
      today.getUTCDate(),
    ),
  )
    .toISOString()
    .slice(0, 10);
}

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}
