import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Not, Repository } from 'typeorm';
import { Enrollment } from '../apprentices/enrollment.entity.js';
import type { AuthUser } from '../auth/clerk-auth.guard.js';
import {
  Assignment,
  type AssignmentCheckResult,
} from '../courses/assignment.entity.js';
import { CourseDay } from '../courses/course-day.entity.js';
import { Course } from '../courses/course.entity.js';
import {
  AssignmentRole,
  AssignmentStatus,
  CourseStatus,
  DemandSource,
  DemandStatus,
  EnrollmentChannel,
  EnrollmentStatus,
  Language,
  PlanningRunStage,
  PlanningRunStatus,
} from '../database/enums.js';
import { AuditService } from '../system/audit.service.js';
import { DemandApprentice } from './demand-apprentice.entity.js';
import { Demand } from './demand.entity.js';
import type { CreatePlanningRunDto } from './dto/planning-run.dto.js';
import {
  addDays,
  formatDate,
  formatSchoolYear,
  isoWeek,
  schoolYearStart,
} from './engine/calendar.js';
import {
  compareGroups,
  generateDemand,
  mergeGroups,
  sizeCourses,
  type DemandGroup,
} from './engine/demand.js';
import { toCourseToStaff } from './courses.service.js';
import {
  checkInstructor,
  rankCandidates,
  type CourseToStaff,
  type EngineContext,
} from './engine/check.js';
import {
  fixOptions,
  validateRun,
  type DraftCourse,
  type FixOption,
  type RunDrafts,
  type RunIssue,
} from './engine/fixes.js';
import { Ledger } from './engine/ledger.js';
import { proposeCourses } from './engine/propose.js';
import {
  DEFAULT_SCORING,
  SCORING_LABELS,
  mergeScoring,
  type ScoringConfig,
} from './engine/scoring.js';
import { searchCourse, type SearchResult } from './engine/search.js';
import { staffCourses } from './engine/staffing.js';
import type { PlanningSnapshot } from './engine/types.js';
import { checkReadiness } from './engine/readiness.js';
import type {
  DemandSummary,
  IsoDate,
  ReadinessReport,
} from './engine/types.js';
import { PlanningRun } from './planning-run.entity.js';
import { SCORING_SETTING, SnapshotService } from './snapshot.service.js';
import { Setting } from '../system/setting.entity.js';
import type { CoursePlanning } from '../courses/course.entity.js';

export interface PlanningRunCounts {
  demandGroups: number;
  apprentices: number;
  coursesNeeded: number;
  /** Draft courses of the run, with or without dates. */
  coursesDraft: number;
  /** Drafts with dates. */
  coursesProposed: number;
  /** Drafts the scheduling could not place (no dates, with a reason). */
  coursesUnplannable: number;
  coursesStaffed: number;
  unassignedApprentices: number;
}

export interface PlanningRunView {
  id: string;
  label: string;
  /** Calendar year the school year starts in (2027 for 2027/28). */
  schoolYear: number;
  periodStartsOn: IsoDate;
  periodEndsOn: IsoDate;
  stage: PlanningRun['stage'];
  status: PlanningRun['status'];
  readiness: ReadinessReport | null;
  demandSummary: DemandSummary | null;
  createdAt: Date;
  committedAt: Date | null;
  createdBy: string | null;
  counts: PlanningRunCounts;
}

/** One demand group of GET /planning-runs/:id/demand. */
export interface DemandView {
  id: string;
  cohort: { id: string; label: string };
  module: {
    id: string;
    code: string;
    name: string;
    semester: number;
    durationDays: number;
  };
  location: { id: string; code: string; name: string };
  language: Language;
  schoolWeekday: number | null;
  blockedWeekdays: number[];
  /** The module's semester, cut to the run's period. */
  window: { startsOn: IsoDate; endsOn: IsoDate };
  participantCount: number;
  memberCount: number;
  existingFreeSeats: number;
  coursesNeeded: number;
  note: string | null;
}

/** One draft course of GET /planning-runs/:id/courses. */
export interface RunCourseView {
  id: string;
  demandId: string | null;
  courseType: { id: string; code: string; name: string; durationDays: number };
  cohort: { id: string; label: string } | null;
  location: { id: string; code: string; name: string };
  language: Language;
  isoWeek: number | null;
  dates: IsoDate[];
  room: { id: string; name: string } | null;
  seats: number;
  booked: number;
  blockedWeekdays: number[];
  /** Why the course could not be placed; null for placed courses. */
  planningIssue: string | null;
  /** The slot's reasons («Raum T1 reserviert», «Schultag Mo ausgespart»). */
  reasons: string[];
  /** Total score of the chosen path, 0–100; null without dates. */
  score: number | null;
  /** Soft flags of the placement («kein freier Ausbilder in dieser Woche»). */
  warnings: string[];
  proposedInstructor: {
    assignmentId: string;
    id: string;
    firstName: string;
    lastName: string;
    score: number | null;
    why: string;
    candidateCount: number | null;
  } | null;
  staffingIssue: string | null;
}

/** The balance of the Übernahme stage. */
export interface CommitSummary {
  toCreate: number;
  withInstructor: number;
  withoutInstructor: number;
  unplannable: number;
  apprenticesPlaced: number;
  unassigned: number;
}

/** One Berufsschule in step 1 of a run: are its classes of the school year in? */
export interface RunSchoolView {
  id: string;
  name: string;
  location: { id: string; name: string } | null;
  /** Classes with active Lernende of the run's cohorts. */
  classes: number;
  /** Active Lernende of the run's cohorts. */
  apprentices: number;
  /** Of those, the ones starting in the run's school year (the new first year). */
  firstYear: number;
  /** Classes of the run's cohorts without school days. */
  classesWithoutDays: number;
  /** Lernende of the run's cohorts without a class. */
  withoutClass: number;
  lastImportAt: Date | null;
  /** `missing`: no first-year Lernende yet; `incomplete`: classes without school days or Lernende without class. */
  status: 'ok' | 'incomplete' | 'missing';
}

/** GET /planning/scoring: the weights in force, the defaults and the criteria's names. */
export interface ScoringView {
  config: ScoringConfig;
  defaults: ScoringConfig;
  labels: Record<string, string>;
}

function emptyPlanning(): CoursePlanning {
  return {
    score: null,
    parts: [],
    reasons: [],
    warnings: [],
    staffingIssue: null,
  };
}

/** The intake numbers above the list of runs. */
export interface PlanningOverview {
  activeApprentices: number;
  /** Active apprentices without an enrollment on a future course. */
  apprenticesWithoutFutureUk: number;
  /** ÜK courses in the next eight weeks without an instructor. */
  unstaffedCourses: number;
}

const MAX_PERIOD_DAYS = 366;

/**
 * The name of a run without one: «Schuljahr 2026/27» for 1.8.–31.7., «Herbstsemester 2026/27» or
 * «Frühlingssemester 2026/27» for a semester, else the dates of the sliding window,
 * «Planung 1.12.2026 – 30.11.2027».
 */
function defaultLabel(startsOn: IsoDate, endsOn: IsoDate): string {
  const year = schoolYearStart(startsOn);
  const schoolYear = formatSchoolYear(year);
  if (startsOn === `${year}-08-01` && endsOn === `${year + 1}-07-31`) {
    return `Schuljahr ${schoolYear}`;
  }
  if (startsOn === `${year}-08-01` && endsOn === `${year + 1}-01-31`) {
    return `Herbstsemester ${schoolYear}`;
  }
  if (startsOn === `${year + 1}-02-01` && endsOn === `${year + 1}-07-31`) {
    return `Frühlingssemester ${schoolYear}`;
  }
  return `Planung ${formatDate(startsOn)} – ${formatDate(endsOn)}`;
}

interface CountRow {
  run_id: string;
  demand_groups: string;
  apprentices: string;
  courses_needed: string;
  courses_draft: string;
  courses_proposed: string;
  courses_unplannable: string;
  courses_staffed: string;
  unassigned: string;
}

@Injectable()
export class PlanningRunsService {
  constructor(
    @InjectRepository(PlanningRun)
    private readonly runs: Repository<PlanningRun>,
    @InjectRepository(Course) private readonly courses: Repository<Course>,
    @InjectRepository(Demand) private readonly demands: Repository<Demand>,
    private readonly ds: DataSource,
    private readonly snapshots: SnapshotService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<PlanningRunView[]> {
    const runs = await this.runs.find({
      relations: { createdByUser: true },
      order: { createdAt: 'DESC' },
    });
    const counts = await this.countsFor(runs.map((r) => r.id));
    return runs.map((run) => toView(run, counts.get(run.id)));
  }

  async get(id: string): Promise<PlanningRunView> {
    const run = await this.load(id);
    const counts = await this.countsFor([id]);
    return toView(run, counts.get(id));
  }

  /** Creates a draft run and stores the readiness check of its period. */
  async create(
    dto: CreatePlanningRunDto,
    actor: AuthUser,
  ): Promise<PlanningRunView> {
    // A run plans a school year (1 August to 31 July); a free period stays possible for trials.
    const periodStartsOn = dto.schoolYear
      ? `${dto.schoolYear}-08-01`
      : dto.periodStartsOn;
    const periodEndsOn = dto.schoolYear
      ? `${dto.schoolYear + 1}-07-31`
      : dto.periodEndsOn;
    if (!periodStartsOn || !periodEndsOn) {
      throw new BadRequestException('Schuljahr oder Periode angeben.');
    }
    if (periodEndsOn < periodStartsOn) {
      throw new BadRequestException('Das Enddatum liegt vor dem Startdatum.');
    }
    if (addDays(periodStartsOn, MAX_PERIOD_DAYS) < periodEndsOn) {
      throw new BadRequestException('Eine Periode dauert höchstens ein Jahr.');
    }
    const duplicate = await this.runs.findOneBy({
      periodStartsOn,
      periodEndsOn,
      status: Not(PlanningRunStatus.Discarded),
    });
    if (duplicate) {
      throw new ConflictException(
        `Für diese Periode existiert bereits der Planungslauf «${duplicate.label}».`,
      );
    }
    const snapshot = await this.snapshots.load({
      from: periodStartsOn,
      to: periodEndsOn,
    });
    const readiness = checkReadiness(snapshot, {
      startsOn: periodStartsOn,
      endsOn: periodEndsOn,
    });
    const run = this.runs.create({
      label: dto.label?.trim() || defaultLabel(periodStartsOn, periodEndsOn),
      periodStartsOn,
      periodEndsOn,
      stage: PlanningRunStage.Classes,
      createdByUserId: actor.dbUserId,
      readiness,
    });
    await this.runs.save(run);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'planning_run',
      entityId: run.id,
      action: 'create',
      after: {
        label: run.label,
        periodStartsOn: run.periodStartsOn,
        periodEndsOn: run.periodEndsOn,
      },
      summary: `hat Planungslauf «${run.label}» angelegt`,
    });
    return this.get(run.id);
  }

  /** Deletes the run with its drafts: courses first (their FK is RESTRICT), then the run (demand and enrollments cascade). */
  async discard(id: string, actor: AuthUser): Promise<void> {
    const run = await this.load(id);
    if (run.status === PlanningRunStatus.Committed) {
      throw new ConflictException(
        'Ein übernommener Planungslauf kann nicht mehr verworfen werden.',
      );
    }
    await this.ds.transaction(async (em) => {
      await em.delete(Course, { planningRunId: id });
      await em.delete(PlanningRun, { id });
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'planning_run',
      entityId: id,
      action: 'delete',
      before: {
        label: run.label,
        periodStartsOn: run.periodStartsOn,
        periodEndsOn: run.periodEndsOn,
      },
      summary: `hat Planungslauf «${run.label}» verworfen`,
    });
  }

  async overview(
    today: IsoDate = new Date().toISOString().slice(0, 10),
  ): Promise<PlanningOverview> {
    const [[active], [withoutUk], [unstaffed]] = await Promise.all([
      this.ds.query(
        `SELECT COUNT(*)::int AS n FROM apprentice WHERE status = 'active'`,
      ) as Promise<{ n: number }[]>,
      this.ds.query(
        `SELECT COUNT(*)::int AS n FROM apprentice a
         WHERE a.status = 'active' AND NOT EXISTS (
           SELECT 1 FROM enrollment e JOIN course c ON c.id = e.course_id
           WHERE e.apprentice_id = a.id AND e.status IN ('registered', 'confirmed') AND c.status NOT IN ('cancelled', 'draft')
             AND (SELECT MIN(d.held_on) FROM course_day d WHERE d.course_id = c.id) >= $1)`,
        [today],
      ) as Promise<{ n: number }[]>,
      this.ds.query(
        `SELECT COUNT(*)::int AS n FROM course c JOIN course_type ct ON ct.id = c.course_type_id
         WHERE ct.kind = 'uk' AND c.status IN ('planned', 'confirmed')
           AND (SELECT MIN(d.held_on) FROM course_day d WHERE d.course_id = c.id) BETWEEN $1 AND $2
           AND NOT EXISTS (SELECT 1 FROM assignment a WHERE a.course_id = c.id AND a.status IN ('proposed', 'confirmed'))`,
        [today, addDays(today, 56)],
      ) as Promise<{ n: number }[]>,
    ]);
    return {
      activeApprentices: active.n,
      apprenticesWithoutFutureUk: withoutUk.n,
      unstaffedCourses: unstaffed.n,
    };
  }

  // --- Stage 1: demand ------------------------------------------------------

  /**
   * Replaces the run's demand (and every later draft) with the groups the
   * engine derives from the cohorts, the curriculum and the school days.
   */
  async generateDemand(id: string, actor: AuthUser): Promise<DemandView[]> {
    const run = await this.loadDraft(id);
    const period = { startsOn: run.periodStartsOn, endsOn: run.periodEndsOn };
    // Earlier drafts of this run go first, so the snapshot does not count them as coverage.
    await this.ds.transaction(async (em) => {
      await em.delete(Course, { planningRunId: id });
      await em.delete(Enrollment, { planningRunId: id });
      await em.delete(Demand, { planningRunId: id });
    });
    const snapshot = await this.snapshots.load({
      from: period.startsOn,
      to: period.endsOn,
    });
    const result = generateDemand(snapshot, period);
    const groups = mergeGroups(result.groups, snapshot);
    // The classes may have changed since the run was created: the data check is taken again.
    const readiness = checkReadiness(snapshot, period);
    const summary: DemandSummary = {
      generatedAt: new Date().toISOString(),
      catchUps: result.catchUps,
      skippedVariantModules: result.skippedVariantModules,
      apprenticesWithoutClass: result.apprenticesWithoutClass,
    };
    await this.ds.transaction(async (em) => {
      await em.delete(Course, { planningRunId: id });
      await em.delete(Enrollment, { planningRunId: id });
      await em.delete(Demand, { planningRunId: id });
      for (const group of groups) {
        const demand = em.create(Demand, {
          planningRunId: id,
          cohortId: group.cohortId,
          curriculumModuleId: group.moduleId,
          courseTypeId: group.courseTypeId,
          windowStartsOn: group.window.startsOn,
          windowEndsOn: group.window.endsOn,
          locationId: group.locationId,
          language: group.language,
          schoolWeekday: group.blockedWeekdays[0] ?? null,
          blockedWeekdays: group.blockedWeekdays,
          participantCount: group.participantCount,
          coursesNeeded: group.coursesNeeded,
          existingFreeSeats: group.existingFreeSeats,
          source: DemandSource.SchoolImport,
          status: DemandStatus.Open,
          note: group.notes.join(' · ') || null,
        });
        await em.save(demand);
        if (group.memberIds.length) {
          await em.insert(
            DemandApprentice,
            group.memberIds.map((apprenticeId) => ({
              demandId: demand.id,
              apprenticeId,
            })),
          );
        }
        // The courses the group needs, as drafts without dates: scheduling fills them in.
        if (group.sizes.length) {
          await em.insert(
            Course,
            group.sizes.map((seats) => ({
              courseTypeId: group.courseTypeId,
              locationId: group.locationId,
              language: group.language,
              cohortId: group.cohortId || null,
              demandId: demand.id,
              planningRunId: id,
              capacity: seats,
              status: CourseStatus.Draft,
            })),
          );
        }
      }
      await em.update(
        PlanningRun,
        { id },
        { stage: PlanningRunStage.Demand, demandSummary: summary, readiness },
      );
    });
    const coursesNeeded = groups.reduce((n, g) => n + g.coursesNeeded, 0);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'planning_run',
      entityId: id,
      action: 'demand',
      after: { groups: groups.length, coursesNeeded, ...summary },
      summary: `hat den Bedarf für Planungslauf «${run.label}» erzeugt (${groups.length} Gruppen, ${coursesNeeded} Kurse)`,
    });
    return this.listDemand(id);
  }

  async listDemand(id: string): Promise<DemandView[]> {
    await this.load(id);
    const demands = await this.demands.find({
      where: { planningRunId: id },
      relations: {
        cohort: true,
        curriculumModule: { courseType: true },
        location: true,
      },
    });
    const members: { demand_id: string; n: string }[] = demands.length
      ? await this.ds.query(
          `SELECT demand_id, COUNT(*) AS n FROM demand_apprentice WHERE demand_id = ANY($1) GROUP BY demand_id`,
          [demands.map((d) => d.id)],
        )
      : [];
    const memberCount = new Map(members.map((m) => [m.demand_id, Number(m.n)]));
    return demands
      .map((d) => ({
        id: d.id,
        cohort: { id: d.cohort!.id, label: d.cohort!.label },
        module: {
          id: d.curriculumModule!.id,
          code: d.curriculumModule!.courseType.code,
          name: d.curriculumModule!.courseType.name,
          semester: d.curriculumModule!.semester,
          durationDays: d.curriculumModule!.courseType.durationDays,
        },
        location: {
          id: d.location.id,
          code: d.location.code,
          name: d.location.name,
        },
        language: d.language,
        schoolWeekday: d.schoolWeekday,
        blockedWeekdays: d.blockedWeekdays,
        window: { startsOn: d.windowStartsOn, endsOn: d.windowEndsOn },
        participantCount: d.participantCount,
        memberCount: memberCount.get(d.id) ?? 0,
        existingFreeSeats: d.existingFreeSeats,
        coursesNeeded: d.coursesNeeded,
        note: d.note,
      }))
      .sort(
        (a, b) =>
          a.cohort.label.localeCompare(b.cohort.label) ||
          a.module.semester - b.module.semester ||
          a.module.code.localeCompare(b.module.code) ||
          a.location.code.localeCompare(b.location.code) ||
          a.language.localeCompare(b.language) ||
          a.blockedWeekdays
            .join('+')
            .localeCompare(b.blockedWeekdays.join('+')),
      );
  }

  // --- Stage 2: courses and dates ---------------------------------------------

  /**
   * Replaces the run's draft courses: every demand group gets its courses
   * placed by the engine (dates, room), the members are packed into them
   * (or into existing courses with free seats) as draft enrollments.
   */
  /**
   * Step 3: gives the run's draft courses their dates and rooms. Every draft is searched
   * most-constrained-first (`searchCourse`); a course without a feasible date keeps its place in
   * the plan as a draft with the reason (`planningIssue`), so the planner can fix it and go on.
   * Then the Lernende are packed into the placed courses.
   */
  async schedule(id: string, actor: AuthUser): Promise<RunCourseView[]> {
    const run = await this.loadDraft(id);
    const [demands, drafts] = await Promise.all([
      this.demands.find({
        where: { planningRunId: id },
        relations: { members: true },
      }),
      this.courses.find({ where: { planningRunId: id } }),
    ]);
    if (demands.length === 0)
      throw new ConflictException('Zuerst den Bedarf berechnen.');
    if (drafts.length === 0)
      throw new ConflictException(
        'Der Bedarf enthält keine Kurse: alle Lernenden sind bereits in bestehenden Kursen.',
      );
    const period = { startsOn: run.periodStartsOn, endsOn: run.periodEndsOn };
    // Earlier placements of this run go first, so the snapshot does not see them.
    await this.ds.transaction(async (em) => {
      await em.delete(Enrollment, { planningRunId: id });
      await em.delete(CourseDay, { courseId: In(drafts.map((c) => c.id)) });
      await em.delete(Assignment, {
        courseId: In(drafts.map((c) => c.id)),
        status: AssignmentStatus.Proposed,
      });
    });
    const snapshot = await this.snapshots.load({
      from: period.startsOn,
      to: period.endsOn,
    });
    const draftsOfDemand = new Map<string, Course[]>();
    // Largest first, as the sizing lists them; the id only breaks ties.
    for (const c of [...drafts].sort(
      (x, y) => y.capacity - x.capacity || x.id.localeCompare(y.id),
    )) {
      const key = c.demandId ?? '';
      draftsOfDemand.set(key, [...(draftsOfDemand.get(key) ?? []), c]);
    }
    // The sizes come from the drafts, so courses added or removed in step 2 are planned as they stand.
    const groups = groupsOf(demands, snapshot).map((g) => ({
      ...g,
      sizes: (draftsOfDemand.get(g.key) ?? []).map((c) => c.capacity),
    }));
    const ctx = {
      snapshot,
      ledger: Ledger.fromSnapshot(snapshot),
      today: snapshot.asOf,
    };
    const soonest = addDays(snapshot.asOf, 7);
    const result = proposeCourses(groups, ctx, {
      notBefore: soonest > period.startsOn ? soonest : period.startsOn,
    });
    await this.ds.transaction(async (em) => {
      const idOf = new Map<string, string>();
      for (const c of result.courses) {
        // `<demand id>#<n>`: the n-th draft of the demand.
        const index = Number(c.key.slice(c.key.lastIndexOf('#') + 1)) - 1;
        const course = draftsOfDemand.get(c.demandKey)?.[index];
        if (!course) continue;
        idOf.set(c.key, course.id);
        const planning: CoursePlanning = {
          score: c.score ?? null,
          parts: (c.parts ?? []).map((p) => ({
            level: p.level,
            label: p.label,
            weight: p.weight,
            value: p.value,
          })),
          reasons: c.reasons,
          warnings: c.warnings ?? [],
          staffingIssue: null,
        };
        await em.update(
          Course,
          { id: course.id },
          { planningIssue: c.issue, planning },
        );
        if (c.dates.length) {
          await em.insert(
            CourseDay,
            c.dates.map((heldOn, i) => ({
              courseId: course.id,
              heldOn,
              startsAt: '08:15',
              endsAt: '16:45',
              sequence: i + 1,
              roomId: c.roomId,
            })),
          );
        }
      }
      const enrollments = result.placements
        .map((p) => ({
          courseId: p.courseKey ? idOf.get(p.courseKey) : p.existingCourseId,
          apprenticeId: p.apprenticeId,
          status: EnrollmentStatus.Registered,
          enrolledVia: EnrollmentChannel.Planner,
          enrolledByUserId: actor.dbUserId,
          planningRunId: id,
        }))
        .filter((e): e is typeof e & { courseId: string } => !!e.courseId);
      for (let i = 0; i < enrollments.length; i += 500) {
        await em.insert(Enrollment, enrollments.slice(i, i + 500));
      }
      await em.update(
        PlanningRun,
        { id },
        { stage: PlanningRunStage.Schedule },
      );
    });
    const placed = result.courses.filter((c) => c.issue === null).length;
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'planning_run',
      entityId: id,
      action: 'schedule',
      after: {
        courses: result.courses.length,
        placed,
        unplannable: result.courses.length - placed,
        placements: result.placements.length,
        unassigned: result.unassigned.length,
      },
      summary: `hat für Planungslauf «${run.label}» ${placed} von ${result.courses.length} Kursen terminiert (${result.courses.length - placed} ohne Termin, ${result.unassigned.length} Lernende ohne Platz)`,
    });
    return this.listRunCourses(id);
  }

  /**
   * The search tree of one draft course against the plan as it stands (without the course's own
   * booking): which dates, rooms and instructors were scored how, which were dropped and which a
   * hard rule cut. Read-only; the planner uses it to understand and tune the weights.
   */
  async searchTree(
    id: string,
    courseId: string,
  ): Promise<Omit<SearchResult, 'slots'>> {
    const run = await this.load(id);
    const course = await this.courses.findOne({
      where: { id: courseId, planningRunId: id },
      relations: { demand: true },
    });
    if (!course) throw new NotFoundException('Kurs nicht gefunden.');
    if (!course.demand) {
      throw new ConflictException('Der Kurs gehört zu keinem Bedarf.');
    }
    const snapshot = await this.snapshots.load(
      { from: run.periodStartsOn, to: run.periodEndsOn },
      { includeApprentices: false },
    );
    const ctx = {
      snapshot,
      ledger: Ledger.fromSnapshot(snapshot, { exclude: new Set([courseId]) }),
      today: snapshot.asOf,
    };
    const siblings: { monday: string }[] = await this.ds.query(
      `SELECT DISTINCT date_trunc('week', MIN(d.held_on))::date::text AS monday
       FROM course c JOIN course_day d ON d.course_id = c.id
       WHERE c.demand_id = $1 AND c.id <> $2 GROUP BY c.id`,
      [course.demandId, courseId],
    );
    const soonest = addDays(snapshot.asOf, 7);
    const { slots: _slots, ...result } = searchCourse(
      {
        courseId,
        courseTypeId: course.courseTypeId,
        locationId: course.locationId,
        language: course.language,
        seats: course.capacity,
        blockedWeekdays: new Set(course.demand.blockedWeekdays),
        window: {
          startsOn: course.demand.windowStartsOn,
          endsOn: course.demand.windowEndsOn,
        },
        notBefore: soonest > run.periodStartsOn ? soonest : run.periodStartsOn,
        groupKey: course.demandId ?? '',
        cohortId: course.cohortId,
      },
      ctx,
      { trace: true, groupWeeks: new Set(siblings.map((r) => r.monday)) },
    );
    return result;
  }

  async listRunCourses(id: string): Promise<RunCourseView[]> {
    await this.load(id);
    const courses = await this.courses.find({
      where: { planningRunId: id },
      relations: {
        courseType: true,
        location: true,
        cohort: true,
        days: { room: true },
        assignments: { instructor: true },
        demand: { curriculumModule: true },
      },
    });
    const booked: { course_id: string; n: string }[] = courses.length
      ? await this.ds.query(
          `SELECT course_id, COUNT(*) AS n FROM enrollment
           WHERE course_id = ANY($1) AND status IN ('registered', 'confirmed') GROUP BY course_id`,
          [courses.map((c) => c.id)],
        )
      : [];
    const bookedOf = new Map(booked.map((b) => [b.course_id, Number(b.n)]));
    return courses
      .map((c): RunCourseView => {
        const days = [...c.days].sort((a, b) =>
          a.heldOn.localeCompare(b.heldOn),
        );
        const planning = c.planning ?? emptyPlanning();
        const assignment = c.assignments.find(
          (a) =>
            a.status === AssignmentStatus.Proposed ||
            a.status === AssignmentStatus.Confirmed,
        );
        return {
          id: c.id,
          demandId: c.demandId,
          courseType: {
            id: c.courseType.id,
            code: c.courseType.code,
            name: c.courseType.name,
            durationDays: c.courseType.durationDays,
          },
          cohort: c.cohort ? { id: c.cohort.id, label: c.cohort.label } : null,
          location: {
            id: c.location.id,
            code: c.location.code,
            name: c.location.name,
          },
          language: c.language,
          isoWeek: days.length ? isoWeek(days[0].heldOn).week : null,
          dates: days.map((d) => d.heldOn),
          room: days[0]?.room
            ? { id: days[0].room.id, name: days[0].room.name }
            : null,
          seats: c.capacity,
          booked: bookedOf.get(c.id) ?? 0,
          blockedWeekdays: c.demand?.blockedWeekdays ?? [],
          planningIssue: c.planningIssue,
          reasons: planning.reasons,
          score: planning.score,
          warnings: planning.warnings,
          proposedInstructor: assignment
            ? {
                assignmentId: assignment.id,
                id: assignment.instructor.id,
                firstName: assignment.instructor.firstName,
                lastName: assignment.instructor.lastName,
                score: assignment.score,
                why: whyOf(assignment.checkResult),
                candidateCount: candidateCountOf(assignment.note),
              }
            : null,
          staffingIssue: planning.staffingIssue,
        };
      })
      .sort(
        (a, b) =>
          (a.cohort?.label ?? '').localeCompare(b.cohort?.label ?? '') ||
          a.courseType.code.localeCompare(b.courseType.code) ||
          a.location.code.localeCompare(b.location.code) ||
          (a.dates[0] ?? '9999').localeCompare(b.dates[0] ?? '9999') ||
          a.id.localeCompare(b.id),
      );
  }

  // --- Step 1: the classes of the schools -----------------------------------------

  /**
   * Every active Berufsschule with what the run needs from it: the Lernende and classes of the
   * cohorts in training during the run's school year, and whether the new first year is in.
   * The planner imports the missing classes on this list and goes on when it looks complete;
   * nothing blocks the next step.
   */
  async schoolsOf(id: string): Promise<RunSchoolView[]> {
    const run = await this.load(id);
    const year = schoolYearStart(run.periodStartsOn);
    const rows: {
      id: string;
      name: string;
      location_id: string | null;
      location_name: string | null;
      classes: string;
      apprentices: string;
      first_year: string;
      classes_without_days: string;
      without_class: string;
      last_import_at: Date | null;
    }[] = await this.ds.query(
      `WITH scope AS (
         SELECT a.id, a.vocational_school_id, a.school_class_id, c.start_year
         FROM apprentice a JOIN cohort c ON c.id = a.cohort_id
         WHERE a.status = 'active'
           AND c.start_year <= $1
           AND c.start_year >= $1 - (CASE WHEN c.track = 'efz' THEN 2 ELSE 1 END)
       )
       SELECT s.id, s.name, l.id AS location_id, l.name AS location_name,
              COUNT(DISTINCT sc.school_class_id) AS classes,
              COUNT(sc.id) AS apprentices,
              COUNT(sc.id) FILTER (WHERE sc.start_year = $1) AS first_year,
              COUNT(DISTINCT sc.school_class_id) FILTER (WHERE sc.school_class_id IS NOT NULL AND NOT EXISTS (
                SELECT 1 FROM school_class_day d WHERE d.school_class_id = sc.school_class_id)) AS classes_without_days,
              COUNT(sc.id) FILTER (WHERE sc.school_class_id IS NULL) AS without_class,
              (SELECT MAX(e.occurred_at) FROM audit_entry e
                WHERE e.entity_type = 'vocational_school' AND e.entity_id = s.id
                  AND e.action = 'import_apprentices') AS last_import_at
       FROM vocational_school s
       LEFT JOIN location l ON l.id = s.nearest_location_id
       LEFT JOIN scope sc ON sc.vocational_school_id = s.id
       WHERE s.active
       GROUP BY s.id, l.id
       ORDER BY s.name`,
      [year],
    );
    return rows.map((r) => {
      const firstYear = Number(r.first_year);
      const classesWithoutDays = Number(r.classes_without_days);
      const withoutClass = Number(r.without_class);
      return {
        id: r.id,
        name: r.name,
        location: r.location_id
          ? { id: r.location_id, name: r.location_name ?? '' }
          : null,
        classes: Number(r.classes),
        apprentices: Number(r.apprentices),
        firstYear,
        classesWithoutDays,
        withoutClass,
        lastImportAt: r.last_import_at,
        status:
          firstYear === 0
            ? 'missing'
            : classesWithoutDays > 0 || withoutClass > 0
              ? 'incomplete'
              : 'ok',
      };
    });
  }

  // --- The weights of the search ----------------------------------------------------

  async scoring(): Promise<ScoringView> {
    const setting = await this.ds
      .getRepository(Setting)
      .findOneBy({ key: SCORING_SETTING });
    return {
      config: mergeScoring(setting?.value),
      defaults: DEFAULT_SCORING,
      labels: SCORING_LABELS,
    };
  }

  /** Stores the weights (cleaned through `mergeScoring`); the next step of any run uses them. */
  async updateScoring(
    config: Record<string, unknown>,
    actor: AuthUser,
  ): Promise<ScoringView> {
    const settings = this.ds.getRepository(Setting);
    const before = await settings.findOneBy({ key: SCORING_SETTING });
    const value = mergeScoring(config);
    const previous = before ? { value: before.value } : undefined;
    const setting = before ?? settings.create({ key: SCORING_SETTING });
    setting.value = value;
    setting.updatedByUserId = actor.dbUserId;
    const saved = await settings.save(setting);
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'setting',
      entityId: saved.id,
      action: 'update',
      before: previous,
      after: { value },
      summary: 'hat die Gewichte der Planung geändert',
    });
    return this.scoring();
  }

  // --- Stage 3: instructors ----------------------------------------------------

  /**
   * Replaces the proposed assignments of the run's draft courses with the
   * engine's staffing (most constrained first, 2-swap improvement). Courses
   * nobody can teach keep the reason (`planning.staffingIssue`) and stay in the plan unstaffed.
   */
  async staffRun(id: string, actor: AuthUser): Promise<RunCourseView[]> {
    const run = await this.loadDraft(id);
    const drafts = await this.courses.find({
      where: { planningRunId: id },
      relations: {
        courseType: true,
        location: true,
        days: true,
        assignments: true,
      },
    });
    if (drafts.length === 0)
      throw new ConflictException('Zuerst die Kurse terminieren.');
    if (drafts.every((c) => c.days.length === 0))
      throw new ConflictException(
        'Noch kein Kurs hat einen Termin: zuerst die Kurse terminieren.',
      );
    const draftIds = drafts.map((c) => c.id);
    await this.ds.transaction(async (em) => {
      await em
        .createQueryBuilder()
        .delete()
        .from(Assignment)
        .where('course_id = ANY(:ids) AND status = :status', {
          ids: draftIds,
          status: AssignmentStatus.Proposed,
        })
        .execute();
      for (const course of drafts) {
        course.assignments = course.assignments.filter(
          (a) => a.status !== AssignmentStatus.Proposed,
        );
        if (course.planning?.staffingIssue) {
          course.planning = { ...course.planning, staffingIssue: null };
          await em.update(
            Course,
            { id: course.id },
            { planning: course.planning },
          );
        }
      }
    });
    const snapshot = await this.snapshots.load(
      { from: run.periodStartsOn, to: run.periodEndsOn },
      { includeApprentices: false },
    );
    const ctx = {
      snapshot,
      ledger: Ledger.fromSnapshot(snapshot),
      today: snapshot.asOf,
    };
    const placed = drafts
      .filter((c) => c.days.length > 0)
      .sort((a, b) => a.id.localeCompare(b.id));
    const result = staffCourses(placed.map(toCourseToStaff), ctx);
    await this.ds.transaction(async (em) => {
      for (const s of result.staffed) {
        await em.insert(Assignment, {
          courseId: s.courseId,
          instructorId: s.instructorId,
          role: AssignmentRole.Lead,
          status: AssignmentStatus.Proposed,
          checkResult: s.result,
          score: s.result.score,
          note: `${s.candidateCount} machbare Kandidaten`,
        });
      }
      for (const u of result.unstaffed) {
        const course = placed.find((c) => c.id === u.courseId)!;
        await em.update(
          Course,
          { id: u.courseId },
          {
            planning: {
              ...(course.planning ?? emptyPlanning()),
              staffingIssue: u.reason,
            },
          },
        );
      }
      await em.update(
        PlanningRun,
        { id },
        { stage: PlanningRunStage.Staffing },
      );
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'planning_run',
      entityId: id,
      action: 'staffing',
      after: {
        staffed: result.staffed.length,
        unstaffed: result.unstaffed.length,
      },
      summary: `hat für Planungslauf «${run.label}» ${result.staffed.length} Kurse besetzt (${result.unstaffed.length} ohne machbaren Ausbilder)`,
    });
    return this.listRunCourses(id);
  }

  // --- Stage 4: validate, fix, commit --------------------------------------------

  async listIssues(id: string): Promise<RunIssue[]> {
    const run = await this.load(id);
    const { ctx, drafts } = await this.draftsOf(run);
    return validateRun(drafts, ctx);
  }

  /** The options for the issue of one draft course; empty when the course has none. */
  async fixOptionsFor(id: string, courseId: string): Promise<FixOption[]> {
    const run = await this.load(id);
    const { ctx, drafts } = await this.draftsOf(run);
    const issue = validateRun(drafts, ctx).find(
      (i) => i.courseKey === courseId,
    );
    if (!issue) return [];
    return fixOptions(issue, drafts, ctx, {
      startsOn: run.periodStartsOn,
      endsOn: run.periodEndsOn,
    });
  }

  /**
   * Applies one option: new dates and room (and location, language) for the
   * course, or two blocks of the same course, always with the instructor the
   * option found or the best one the check finds afterwards.
   */
  async applyFix(
    id: string,
    courseId: string,
    optionIndex: number,
    actor: AuthUser,
  ): Promise<RunCourseView[]> {
    const run = await this.loadDraft(id);
    const { ctx, drafts } = await this.draftsOf(run);
    const course = drafts.courses.find((c) => c.key === courseId);
    if (!course) throw new NotFoundException('Kurs nicht gefunden.');
    const issue = validateRun(drafts, ctx).find(
      (i) => i.courseKey === courseId,
    );
    if (!issue)
      throw new ConflictException(
        'Dieser Kurs hat kein Problem, das zu lösen wäre.',
      );
    const options = fixOptions(issue, drafts, ctx, {
      startsOn: run.periodStartsOn,
      endsOn: run.periodEndsOn,
    });
    const option = options[optionIndex];
    if (!option) throw new BadRequestException('Ungültige Option.');
    if (!option.patch) {
      throw new ConflictException(
        'Diese Option ist nur ein Hinweis und wird ausserhalb des Tools umgesetzt.',
      );
    }
    const patch = option.patch;
    const days =
      patch.kind === 'split'
        ? patch.parts.flatMap((p) =>
            p.dates.map((heldOn) => ({ heldOn, roomId: p.roomId })),
          )
        : patch.kind === 'move'
          ? patch.dates.map((heldOn) => ({ heldOn, roomId: patch.roomId }))
          : course.dates.map((heldOn) => ({ heldOn, roomId: course.roomId }));
    days.sort((a, b) => a.heldOn.localeCompare(b.heldOn));
    const locationId =
      patch.kind === 'move' ? patch.locationId : course.locationId;
    const language =
      patch.kind === 'move' && patch.language
        ? patch.language
        : course.language;
    const target: CourseToStaff = {
      id: course.key,
      courseTypeId: course.courseTypeId,
      locationId,
      language,
      cohortId: course.cohortId || null,
      dates: days.map((d) => d.heldOn),
    };
    // The ledger must not see the course's old slot while the instructor is checked.
    ctx.ledger.releaseCourse(course.key);
    const wanted =
      patch.kind === 'assign'
        ? patch.instructorId
        : patch.kind === 'move'
          ? patch.instructorId
          : undefined;
    const wantedInstructor = wanted
      ? ctx.snapshot.instructors.get(wanted)
      : undefined;
    const candidate = wantedInstructor
      ? {
          instructor: wantedInstructor,
          result: checkInstructor(target, wantedInstructor, ctx),
        }
      : rankCandidates(target, ctx, { limit: 1 })[0];
    await this.ds.transaction(async (em) => {
      if (patch.kind !== 'assign') {
        await em.update(
          Course,
          { id: courseId },
          {
            locationId,
            language,
            planningIssue: null,
            planning: { ...emptyPlanning(), reasons: [option.title] },
          },
        );
        await em.delete(CourseDay, { courseId });
        await em.insert(
          CourseDay,
          days.map((d, i) => ({
            courseId,
            heldOn: d.heldOn,
            startsAt: '08:15',
            endsAt: '16:45',
            sequence: i + 1,
            roomId: d.roomId,
          })),
        );
      }
      await em.delete(Assignment, {
        courseId,
        status: AssignmentStatus.Proposed,
      });
      if (candidate) {
        await em.insert(Assignment, {
          courseId,
          instructorId: candidate.instructor.id,
          role: AssignmentRole.Lead,
          status: AssignmentStatus.Proposed,
          checkResult: candidate.result,
          score: candidate.result.score,
          note: option.title,
        });
      } else {
        await em.update(
          Course,
          { id: courseId },
          {
            planning: {
              ...emptyPlanning(),
              reasons: [option.title],
              staffingIssue:
                'kein Ausbilder erfüllt die harten Regeln für den neuen Termin',
            },
          },
        );
      }
    });
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'course',
      entityId: courseId,
      action: 'fix',
      after: { option: option.title, patch },
      summary: `hat im Planungslauf «${run.label}» Vorschlag «${option.title}» übernommen`,
    });
    return this.listRunCourses(id);
  }

  async summary(id: string): Promise<CommitSummary> {
    await this.load(id);
    const [row]: {
      to_create: string;
      with_instructor: string;
      unplannable: string;
      placed: string;
      unassigned: string;
    }[] = await this.ds.query(
      `SELECT
         (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = $1
            AND EXISTS (SELECT 1 FROM course_day d WHERE d.course_id = c.id)) AS to_create,
         (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = $1
            AND EXISTS (SELECT 1 FROM course_day d WHERE d.course_id = c.id)
            AND EXISTS (SELECT 1 FROM assignment a WHERE a.course_id = c.id AND a.status IN ('proposed', 'confirmed'))) AS with_instructor,
         (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = $1
            AND NOT EXISTS (SELECT 1 FROM course_day d WHERE d.course_id = c.id)) AS unplannable,
         (SELECT COUNT(DISTINCT e.apprentice_id) FROM enrollment e WHERE e.planning_run_id = $1) AS placed,
         (SELECT COUNT(DISTINCT da.apprentice_id) FROM demand d JOIN demand_apprentice da ON da.demand_id = d.id
            WHERE d.planning_run_id = $1
              AND NOT EXISTS (SELECT 1 FROM enrollment e WHERE e.planning_run_id = $1 AND e.apprentice_id = da.apprentice_id)) AS unassigned`,
      [id],
    );
    const toCreate = Number(row.to_create);
    const withInstructor = Number(row.with_instructor);
    return {
      toCreate,
      withInstructor,
      withoutInstructor: toCreate - withInstructor,
      unplannable: Number(row.unplannable),
      apprenticesPlaced: Number(row.placed),
      unassigned: Number(row.unassigned),
    };
  }

  /**
   * One transaction: drafts with dates become planned courses, the demand is planned, the run is
   * committed. Drafts without dates are not lost: they stay drafts (Kurse, status «Entwurf») for
   * the planner to schedule by hand. Assignments stay proposed until the planner confirms them.
   */
  async commit(
    id: string,
    actor: AuthUser,
  ): Promise<{ created: number; withInstructor: number; dropped: number }> {
    const run = await this.load(id);
    if (run.status === PlanningRunStatus.Committed) {
      throw new ConflictException('Der Planungslauf wurde bereits übernommen.');
    }
    if (run.status !== PlanningRunStatus.Draft)
      throw new ConflictException('Der Planungslauf ist verworfen.');
    const drafts = await this.courses.find({
      where: { planningRunId: id },
      relations: {
        courseType: true,
        location: true,
        days: true,
        assignments: true,
      },
    });
    const placed = drafts.filter((c) => c.days.length > 0);
    if (placed.length === 0)
      throw new ConflictException('Keine planbaren Kurse zum Übernehmen.');
    const dropped = drafts.filter((c) => c.days.length === 0);
    const withInstructor = placed.filter((c) =>
      c.assignments.some(
        (a) =>
          a.status === AssignmentStatus.Proposed ||
          a.status === AssignmentStatus.Confirmed,
      ),
    ).length;
    await this.ds.transaction(async (em) => {
      await em.update(
        Course,
        { id: In(placed.map((c) => c.id)) },
        { status: CourseStatus.Planned },
      );
      await em.update(
        Demand,
        { planningRunId: id },
        { status: DemandStatus.Planned },
      );
      await em.update(
        PlanningRun,
        { id },
        {
          status: PlanningRunStatus.Committed,
          stage: PlanningRunStage.Committed,
          committedAt: new Date(),
        },
      );
    });
    for (const course of placed) {
      const first = [...course.days].sort((a, b) =>
        a.heldOn.localeCompare(b.heldOn),
      )[0];
      await this.audit.record({
        actorUserId: actor.dbUserId,
        entityType: 'course',
        entityId: course.id,
        action: 'create',
        after: { status: CourseStatus.Planned, planningRunId: id },
        summary: `hat Kurs ${course.courseType.code} ${course.location.name} KW ${isoWeek(first.heldOn).week} aus Planungslauf «${run.label}» angelegt`,
      });
    }
    await this.audit.record({
      actorUserId: actor.dbUserId,
      entityType: 'planning_run',
      entityId: id,
      action: 'commit',
      after: {
        created: placed.length,
        withInstructor,
        dropped: dropped.length,
      },
      summary: `hat Planungslauf «${run.label}» übernommen (${placed.length} Kurse, ${withInstructor} mit Ausbilder, ${dropped.length} bleiben Entwurf ohne Termin)`,
    });
    return { created: placed.length, withInstructor, dropped: dropped.length };
  }

  /** The run's drafts as the validation sees them, with a context whose ledger holds the whole plan. */
  private async draftsOf(
    run: PlanningRun,
  ): Promise<{ ctx: EngineContext; drafts: RunDrafts }> {
    const period = { startsOn: run.periodStartsOn, endsOn: run.periodEndsOn };
    const snapshot = await this.snapshots.load(
      { from: period.startsOn, to: period.endsOn },
      { includeApprentices: false },
    );
    const ctx: EngineContext = {
      snapshot,
      ledger: Ledger.fromSnapshot(snapshot),
      today: snapshot.asOf,
    };
    const [demands, courses, enrolled] = await Promise.all([
      this.demands.find({
        where: { planningRunId: run.id },
        relations: { members: true },
      }),
      this.courses.find({
        where: { planningRunId: run.id },
        relations: { days: true, assignments: true },
      }),
      this.ds.query(
        `SELECT course_id, apprentice_id FROM enrollment WHERE planning_run_id = $1`,
        [run.id],
      ) as Promise<{ course_id: string; apprentice_id: string }[]>,
    ]);
    const groups = groupsOf(demands, snapshot);
    const memberOf = new Map<string, string[]>();
    for (const e of enrolled)
      memberOf.set(e.course_id, [
        ...(memberOf.get(e.course_id) ?? []),
        e.apprentice_id,
      ]);
    const placedIds = new Set(enrolled.map((e) => e.apprentice_id));
    const draftCourses: DraftCourse[] = courses
      .sort((a, b) => a.id.localeCompare(b.id))
      .map((c) => {
        const days = [...c.days].sort((a, b) =>
          a.heldOn.localeCompare(b.heldOn),
        );
        const planning = c.planning ?? emptyPlanning();
        const assignment = c.assignments.find(
          (a) =>
            a.status === AssignmentStatus.Proposed ||
            a.status === AssignmentStatus.Confirmed,
        );
        return {
          key: c.id,
          demandKey: c.demandId ?? '',
          courseTypeId: c.courseTypeId,
          locationId: c.locationId,
          language: c.language,
          cohortId: c.cohortId ?? '',
          seats: c.capacity,
          dates: days.map((d) => d.heldOn),
          roomId: days[0]?.roomId ?? null,
          memberIds: memberOf.get(c.id) ?? [],
          issue: c.planningIssue,
          reasons: planning.reasons,
          instructorId: assignment?.instructorId ?? null,
          staffingIssue: planning.staffingIssue,
        };
      });
    const unassigned = groups.flatMap((g) => {
      const own = draftCourses.filter((c) => c.demandKey === g.key);
      const allUnplannable =
        own.length > 0 && own.every((c) => c.issue !== null);
      return g.memberIds
        .filter((id) => !placedIds.has(id))
        .map((apprenticeId) => ({
          apprenticeId,
          demandKey: g.key,
          reason: allUnplannable
            ? `Kurs nicht planbar: ${own[0].issue}`
            : 'kein Platz mehr in den Kursen der Gruppe',
        }));
    });
    return { ctx, drafts: { courses: draftCourses, groups, unassigned } };
  }

  /** The run, or 409 when it is no longer a draft. */
  async loadDraft(id: string): Promise<PlanningRun> {
    const run = await this.load(id);
    if (run.status !== PlanningRunStatus.Draft) {
      throw new ConflictException(
        'Der Planungslauf ist bereits übernommen oder verworfen.',
      );
    }
    return run;
  }

  async load(id: string): Promise<PlanningRun> {
    const run = await this.runs.findOne({
      where: { id },
      relations: { createdByUser: true },
    });
    if (!run) throw new NotFoundException('Planungslauf nicht gefunden.');
    return run;
  }

  private async countsFor(
    ids: string[],
  ): Promise<Map<string, PlanningRunCounts>> {
    if (ids.length === 0) return new Map();
    const rows: CountRow[] = await this.ds.query(
      `SELECT r.id AS run_id,
              (SELECT COUNT(*) FROM demand d WHERE d.planning_run_id = r.id) AS demand_groups,
              (SELECT COUNT(DISTINCT da.apprentice_id) FROM demand d JOIN demand_apprentice da ON da.demand_id = d.id
                WHERE d.planning_run_id = r.id) AS apprentices,
              (SELECT COALESCE(SUM(d.courses_needed), 0) FROM demand d WHERE d.planning_run_id = r.id) AS courses_needed,
              (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = r.id
                AND EXISTS (SELECT 1 FROM course_day cd WHERE cd.course_id = c.id)) AS courses_proposed,
              (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = r.id) AS courses_draft,
              (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = r.id AND c.planning_issue IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM course_day cd WHERE cd.course_id = c.id)) AS courses_unplannable,
              (SELECT COUNT(*) FROM course c WHERE c.planning_run_id = r.id
                AND EXISTS (SELECT 1 FROM assignment a WHERE a.course_id = c.id AND a.status IN ('proposed', 'confirmed'))) AS courses_staffed,
              (SELECT COUNT(DISTINCT da.apprentice_id) FROM demand d JOIN demand_apprentice da ON da.demand_id = d.id
                WHERE d.planning_run_id = r.id
                  AND EXISTS (SELECT 1 FROM course c JOIN course_day cd ON cd.course_id = c.id WHERE c.planning_run_id = r.id)
                  AND NOT EXISTS (SELECT 1 FROM enrollment e WHERE e.planning_run_id = r.id AND e.apprentice_id = da.apprentice_id)) AS unassigned
       FROM planning_run r WHERE r.id = ANY($1)`,
      [ids],
    );
    return new Map(
      rows.map((row) => [
        row.run_id,
        {
          demandGroups: Number(row.demand_groups),
          apprentices: Number(row.apprentices),
          coursesNeeded: Number(row.courses_needed),
          coursesDraft: Number(row.courses_draft),
          coursesProposed: Number(row.courses_proposed),
          coursesUnplannable: Number(row.courses_unplannable),
          coursesStaffed: Number(row.courses_staffed),
          unassignedApprentices: Number(row.unassigned),
        },
      ]),
    );
  }
}

const EMPTY_COUNTS: PlanningRunCounts = {
  demandGroups: 0,
  apprentices: 0,
  coursesNeeded: 0,
  coursesDraft: 0,
  coursesProposed: 0,
  coursesUnplannable: 0,
  coursesStaffed: 0,
  unassignedApprentices: 0,
};

function toView(
  run: PlanningRun,
  counts: PlanningRunCounts | undefined,
): PlanningRunView {
  return {
    id: run.id,
    label: run.label,
    schoolYear: schoolYearStart(run.periodStartsOn),
    periodStartsOn: run.periodStartsOn,
    periodEndsOn: run.periodEndsOn,
    stage: run.stage,
    status: run.status,
    readiness: run.readiness,
    demandSummary: run.demandSummary,
    createdAt: run.createdAt,
    committedAt: run.committedAt,
    createdBy: run.createdByUser?.displayName ?? null,
    counts: counts ?? EMPTY_COUNTS,
  };
}

/** The first two positive soft reasons without their «(+n)» suffix. */
function whyOf(result: AssignmentCheckResult | null): string {
  if (!result) return '';
  return result.soft
    .filter((s) => s.delta > 0)
    .slice(0, 2)
    .map((s) => s.text.replace(/\s\(.*\)$/, ''))
    .join(' · ');
}

/** `assignment.note` of the staffing stage reads «n machbare Kandidaten». */
function candidateCountOf(note: string | null): number | null {
  const match = note ? /^(\d+) machbare/.exec(note) : null;
  return match ? Number(match[1]) : null;
}

/** Demand rows back into the engine's groups, sorted like the demand list. */
function groupsOf(
  demands: Demand[],
  snapshot: PlanningSnapshot,
): DemandGroup[] {
  return demands
    .map((d): DemandGroup => {
      const type = snapshot.courseTypes.get(d.courseTypeId);
      return {
        key: d.id,
        cohortId: d.cohortId ?? '',
        moduleId: d.curriculumModuleId ?? '',
        courseTypeId: d.courseTypeId,
        window: { startsOn: d.windowStartsOn, endsOn: d.windowEndsOn },
        locationId: d.locationId,
        language: d.language,
        blockedWeekdays: d.blockedWeekdays,
        memberIds: d.members.map((m) => m.apprenticeId).sort(),
        classIds: [],
        existingFreeSeats: d.existingFreeSeats,
        participantCount: d.participantCount,
        coursesNeeded: d.coursesNeeded,
        sizes: sizeCourses(
          d.participantCount,
          type?.maxParticipants ?? 12,
          type?.minParticipants ?? null,
        ),
        notes: [],
      };
    })
    .sort((a, b) => compareGroups(snapshot, a, b));
}
