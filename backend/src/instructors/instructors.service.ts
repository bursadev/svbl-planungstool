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
import { CertificateType } from './certificate-type.entity.js';
import type {
  CreateAvailabilityDto,
  UpdateAvailabilityDto,
} from './dto/availability.dto.js';
import type {
  CreateInstructorCertificateDto,
  UpdateInstructorCertificateDto,
} from './dto/instructor-certificate.dto.js';
import type {
  CreateInstructorDto,
  ListInstructorsQuery,
  UpdateInstructorDto,
} from './dto/instructor.dto.js';
import { InstructorCertificate } from './instructor-certificate.entity.js';
import { InstructorLocation } from './instructor-location.entity.js';
import { InstructorSkill } from './instructor-skill.entity.js';
import { Instructor } from './instructor.entity.js';
import { Skill } from './skill.entity.js';

export type CertificateStatus = 'valid' | 'expiring' | 'expired';

/** A certificate as the UI lists it: with its type and the derived status for today. */
export interface InstructorCertificateView {
  id: string;
  certificateType: Pick<
    CertificateType,
    'id' | 'code' | 'name' | 'issuer' | 'warningLeadDays'
  >;
  issuedOn: string;
  validUntil: string | null;
  documentUrl: string | null;
  notes: string | null;
  status: CertificateStatus;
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
  skills: Pick<Skill, 'id' | 'name'>[];
}

export interface InstructorDetail extends InstructorRow {
  certificates: InstructorCertificateView[];
  availabilities: Availability[];
  createdAt: Date;
  updatedAt: Date;
}

/** What an entry of the Verlauf is about. */
export type InstructorHistoryKind =
  'instructor' | 'skills' | 'certificate' | 'absence' | 'assignment';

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
  instructor_certificate: 'certificate',
  assignment: 'assignment',
};

/** Sort keys of `GET /instructors` → query-builder paths (ties: by id). */
const SORTABLE: Record<string, string[]> = {
  name: ['i.lastName', 'i.firstName'],
  location: ['loc.name'],
  employmentType: ['i.employmentType'],
};

/** SQL over certificate `c` and its type `t` for each certificate state today. */
const CERTIFICATE_STATUS_SQL: Record<CertificateStatus, string> = {
  valid:
    '(c.valid_until IS NULL OR c.valid_until >= CURRENT_DATE + t.warning_lead_days)',
  expiring:
    'c.valid_until >= CURRENT_DATE AND c.valid_until < CURRENT_DATE + t.warning_lead_days',
  expired: 'c.valid_until < CURRENT_DATE',
};

@Injectable()
export class InstructorsService {
  constructor(
    @InjectRepository(Instructor)
    private readonly instructors: Repository<Instructor>,
    @InjectRepository(InstructorSkill)
    private readonly instructorSkills: Repository<InstructorSkill>,
    @InjectRepository(InstructorCertificate)
    private readonly certificates: Repository<InstructorCertificate>,
    @InjectRepository(Availability)
    private readonly availabilities: Repository<Availability>,
    @InjectRepository(Skill) private readonly skills: Repository<Skill>,
    @InjectRepository(CertificateType)
    private readonly certificateTypes: Repository<CertificateType>,
    @InjectRepository(Location)
    private readonly locations: Repository<Location>,
    private readonly ds: DataSource,
    private readonly audit: AuditService,
  ) {}

  // --- Instructors --------------------------------------------------------

  /**
   * Instructors with home location and skills, filtered and (with `page`)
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
      .leftJoinAndSelect('i.skills', 'is')
      .leftJoinAndSelect('is.skill', 'skill');
    applySearch(
      qb,
      ['i.firstName', 'i.lastName', 'i.email', 'i.phone', 'loc.name'],
      query.q,
    );
    applyArchive(qb, query.archive, `i.status = 'active'`);
    if (query.skillId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM instructor_skill x WHERE x.instructor_id = i.id AND x.skill_id = :skillId)',
        { skillId: query.skillId },
      );
    }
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
    if (query.certificateTypeId || query.certificateStatus) {
      // One certificate has to match both, type and state.
      const conditions = ['c.instructor_id = i.id'];
      if (query.certificateTypeId) {
        conditions.push('c.certificate_type_id = :certificateTypeId');
      }
      if (query.certificateStatus) {
        conditions.push(CERTIFICATE_STATUS_SQL[query.certificateStatus]);
      }
      qb.andWhere(
        `EXISTS (SELECT 1 FROM instructor_certificate c JOIN certificate_type t ON t.id = c.certificate_type_id WHERE ${conditions.join(' AND ')})`,
        { certificateTypeId: query.certificateTypeId },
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
   * their skills, certificates and absences (also the ones they request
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
      const kind: InstructorHistoryKind =
        e.action === 'replace_skills'
          ? 'skills'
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

  async replaceSkills(
    id: string,
    skillIds: string[],
    actor: AuthUser,
  ): Promise<InstructorDetail> {
    const instructor = await this.load(id);
    const ids = [...new Set(skillIds)];
    const found = ids.length ? await this.skills.findBy({ id: In(ids) }) : [];
    if (found.length !== ids.length) {
      throw new BadRequestException('Unbekannter Skill.');
    }
    await this.ds.transaction(async (em) => {
      await em.delete(InstructorSkill, { instructorId: id });
      if (ids.length) {
        await em.insert(
          InstructorSkill,
          ids.map((skillId) => ({ instructorId: id, skillId })),
        );
      }
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor',
      entityId: id,
      action: 'replace_skills',
      before: { skillIds: instructor.skills.map((s) => s.skillId) },
      after: { skillIds: ids },
      summary: `hat die Skills von «${fullName(instructor)}» auf ${found.map((s) => s.name).join(', ') || 'keine'} gesetzt`,
    });
    return this.get(id);
  }

  // --- Certificates -------------------------------------------------------

  async addCertificate(
    instructorId: string,
    dto: CreateInstructorCertificateDto,
    actor: AuthUser,
  ): Promise<InstructorCertificateView> {
    const instructor = await this.load(instructorId);
    const type = await this.certificateTypes.findOneBy({
      id: dto.certificateTypeId,
    });
    if (!type) throw new BadRequestException('Unbekannter Zertifikatstyp.');
    const certificate = this.certificates.create({
      instructorId,
      certificateTypeId: type.id,
      issuedOn: dto.issuedOn,
      validUntil:
        dto.validUntil === undefined
          ? addYears(dto.issuedOn, type.validityYears)
          : dto.validUntil,
      documentUrl: dto.documentUrl ?? null,
      notes: dto.notes ?? null,
    });
    await this.certificates.save(certificate);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor_certificate',
      entityId: certificate.id,
      action: 'create',
      after: snapshot(certificate),
      summary: `hat Zertifikat «${type.name}» für «${fullName(instructor)}» erfasst`,
    });
    certificate.certificateType = type;
    return toCertificateView(certificate);
  }

  async updateCertificate(
    id: string,
    dto: UpdateInstructorCertificateDto,
    actor: AuthUser,
  ): Promise<InstructorCertificateView> {
    const certificate = await this.certificates.findOne({
      where: { id },
      relations: { certificateType: true },
    });
    if (!certificate) throw new NotFoundException('Zertifikat nicht gefunden.');
    if (
      dto.certificateTypeId &&
      dto.certificateTypeId !== certificate.certificateTypeId
    ) {
      const type = await this.certificateTypes.findOneBy({
        id: dto.certificateTypeId,
      });
      if (!type) throw new BadRequestException('Unbekannter Zertifikatstyp.');
      certificate.certificateType = type;
    }
    const before = snapshot(certificate);
    this.certificates.merge(certificate, dto);
    await this.certificates.save(certificate);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor_certificate',
      entityId: id,
      action: 'update',
      before,
      after: snapshot(certificate),
      summary: `hat Zertifikat «${certificate.certificateType.name}» geändert`,
    });
    return toCertificateView(certificate);
  }

  async removeCertificate(id: string, actor: AuthUser): Promise<void> {
    const certificate = await this.certificates.findOne({
      where: { id },
      relations: { certificateType: true },
    });
    if (!certificate) throw new NotFoundException('Zertifikat nicht gefunden.');
    await this.certificates.delete(id);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'instructor_certificate',
      entityId: id,
      action: 'delete',
      before: snapshot(certificate),
      summary: `hat Zertifikat «${certificate.certificateType.name}» gelöscht`,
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
        skills: { skill: true },
        certificates: { certificateType: true },
        availabilities: true,
      },
      order: {
        skills: { skill: { name: 'ASC' } },
        certificates: { validUntil: 'ASC' },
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
      skills: (i.skills ?? [])
        .map((s) => ({ id: s.skill.id, name: s.skill.name }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  private toDetail(i: Instructor): InstructorDetail {
    return {
      ...this.toRow(i),
      certificates: (i.certificates ?? []).map(toCertificateView),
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

/** `issuedOn` plus the type's validity; null when the type does not expire. */
export function addYears(
  issuedOn: string,
  years: number | null,
): string | null {
  if (years === null) return null;
  const [y, m, d] = issuedOn.split('-').map(Number);
  // Date.UTC normalises 29 February in a non-leap year to 1 March.
  return new Date(Date.UTC(y + years, m - 1, d)).toISOString().slice(0, 10);
}

/** Status for today from `validUntil` and the type's warning lead time. */
export function certificateStatus(
  validUntil: string | null,
  warningLeadDays: number,
  today = new Date(),
): { status: CertificateStatus; daysLeft: number | null } {
  if (validUntil === null) return { status: 'valid', daysLeft: null };
  const until = Date.parse(validUntil);
  const start = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const daysLeft = Math.floor((until - start) / 864e5);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft < warningLeadDays) return { status: 'expiring', daysLeft };
  return { status: 'valid', daysLeft };
}

function toCertificateView(
  c: InstructorCertificate,
): InstructorCertificateView {
  const t = c.certificateType;
  return {
    id: c.id,
    certificateType: {
      id: t.id,
      code: t.code,
      name: t.name,
      issuer: t.issuer,
      warningLeadDays: t.warningLeadDays,
    },
    issuedOn: c.issuedOn,
    validUntil: c.validUntil,
    documentUrl: c.documentUrl,
    notes: c.notes,
    ...certificateStatus(c.validUntil, t.warningLeadDays),
  };
}
