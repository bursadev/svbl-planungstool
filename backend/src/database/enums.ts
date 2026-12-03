/**
 * Fixed value sets of the domain, each mapped to one PostgreSQL enum type.
 * The `enumName` used in the column decorators is the snake_case constant
 * next to each enum, so several tables can share one database type.
 * See docs/superpowers/specs/2026-10-01-data-model-design.md, section Enums.
 */

export enum Language {
  De = 'de',
  Fr = 'fr',
  It = 'it',
}
export const LANGUAGE_ENUM = 'language';

export enum Track {
  Efz = 'efz',
  Eba = 'eba',
}
export const TRACK_ENUM = 'track';

export enum UserRole {
  Planner = 'planner',
  Sales = 'sales',
  Management = 'management',
  Instructor = 'instructor',
  Admin = 'admin',
}
export const USER_ROLE_ENUM = 'user_role';

export enum UserStatus {
  Active = 'active',
  Disabled = 'disabled',
}
export const USER_STATUS_ENUM = 'user_status';

/** What a room can be used for; a room has one or both. */
export enum RoomPurpose {
  Theory = 'theory',
  Practice = 'practice',
}
export const ROOM_PURPOSE_ENUM = 'room_purpose';

export enum EmploymentType {
  Employee = 'employee',
  Freelancer = 'freelancer',
}
export const EMPLOYMENT_TYPE_ENUM = 'employment_type';

export enum InstructorStatus {
  Active = 'active',
  Inactive = 'inactive',
}
export const INSTRUCTOR_STATUS_ENUM = 'instructor_status';

export enum AvailabilityKind {
  Vacation = 'vacation',
  Training = 'training',
  Sick = 'sick',
  Other = 'other',
}
export const AVAILABILITY_KIND_ENUM = 'availability_kind';

export enum AvailabilityStatus {
  Requested = 'requested',
  Approved = 'approved',
  Rejected = 'rejected',
}
export const AVAILABILITY_STATUS_ENUM = 'availability_status';

export enum CourseKind {
  Uk = 'uk',
  Adult = 'adult',
  Exam = 'exam',
}
export const COURSE_KIND_ENUM = 'course_kind';

/**
 * `draft`: a course of an open planning run, with or without dates. `planned`: in the plan, may
 * still move. `confirmed`: takes place. Running and done are not states: they follow from the dates.
 */
export enum CourseStatus {
  Draft = 'draft',
  Planned = 'planned',
  Confirmed = 'confirmed',
  Cancelled = 'cancelled',
}
export const COURSE_STATUS_ENUM = 'course_status';

export enum AssignmentRole {
  Lead = 'lead',
  Assistant = 'assistant',
  Backup = 'backup',
}
export const ASSIGNMENT_ROLE_ENUM = 'assignment_role';

export enum AssignmentStatus {
  Proposed = 'proposed',
  Confirmed = 'confirmed',
  Declined = 'declined',
  Cancelled = 'cancelled',
}
export const ASSIGNMENT_STATUS_ENUM = 'assignment_status';

export enum ApprenticeStatus {
  Active = 'active',
  Finished = 'finished',
  Dropped = 'dropped',
}
export const APPRENTICE_STATUS_ENUM = 'apprentice_status';

export enum EnrollmentStatus {
  Registered = 'registered',
  Confirmed = 'confirmed',
  Attended = 'attended',
  NoShow = 'no_show',
  Cancelled = 'cancelled',
  Rescheduled = 'rescheduled',
}
export const ENROLLMENT_STATUS_ENUM = 'enrollment_status';

export enum EnrollmentChannel {
  Planner = 'planner',
  Import = 'import',
}
export const ENROLLMENT_CHANNEL_ENUM = 'enrollment_channel';

export enum AttendanceStatus {
  Present = 'present',
  Absent = 'absent',
  Excused = 'excused',
}
export const ATTENDANCE_STATUS_ENUM = 'attendance_status';

/**
 * The pipeline of a school year, in order: the schools' classes are in (`classes`), the courses
 * needed exist as drafts without dates (`demand`), they have dates, rooms and devices (`schedule`),
 * they have instructors (`staffing`), the plan is taken over (`committed`).
 */
export enum PlanningRunStage {
  Classes = 'classes',
  Demand = 'demand',
  Schedule = 'schedule',
  Staffing = 'staffing',
  Committed = 'committed',
}
export const PLANNING_RUN_STAGE_ENUM = 'planning_run_stage';

export enum PlanningRunStatus {
  Draft = 'draft',
  Committed = 'committed',
  Discarded = 'discarded',
}
export const PLANNING_RUN_STATUS_ENUM = 'planning_run_status';

export enum DemandSource {
  SchoolImport = 'school_import',
  SalesForecast = 'sales_forecast',
  Manual = 'manual',
}
export const DEMAND_SOURCE_ENUM = 'demand_source';

export enum DemandStatus {
  Open = 'open',
  Planned = 'planned',
  Dropped = 'dropped',
}
export const DEMAND_STATUS_ENUM = 'demand_status';

export enum AlertKind {
  CertificateExpiring = 'certificate_expiring',
  CertificateExpired = 'certificate_expired',
  ResourceBottleneck = 'resource_bottleneck',
  UnstaffedCourse = 'unstaffed_course',
  DeviceConflict = 'device_conflict',
  DuplicateApprentice = 'duplicate_apprentice',
  ImportError = 'import_error',
  MaintenanceRule = 'maintenance_rule',
}
export const ALERT_KIND_ENUM = 'alert_kind';

export enum AlertSeverity {
  Info = 'info',
  Warning = 'warning',
  Critical = 'critical',
}
export const ALERT_SEVERITY_ENUM = 'alert_severity';

export enum AlertStatus {
  Open = 'open',
  Acknowledged = 'acknowledged',
  Resolved = 'resolved',
}
export const ALERT_STATUS_ENUM = 'alert_status';

export enum ImportSource {
  PlanningExcel = 'planning_excel',
  SchoolExport = 'school_export',
  Manual = 'manual',
}
export const IMPORT_SOURCE_ENUM = 'import_source';

export enum ImportBatchStatus {
  Uploaded = 'uploaded',
  Previewed = 'previewed',
  Applied = 'applied',
  Failed = 'failed',
}
export const IMPORT_BATCH_STATUS_ENUM = 'import_batch_status';

export enum ValidationIssueStatus {
  Open = 'open',
  Merged = 'merged',
  Dismissed = 'dismissed',
}
export const VALIDATION_ISSUE_STATUS_ENUM = 'validation_issue_status';

/** Prüfstatus of a Stammdaten row: scraped and imported rows start unreviewed. */
export enum ReviewStatus {
  Unreviewed = 'unreviewed',
  Ok = 'ok',
  Flagged = 'flagged',
}
export const REVIEW_STATUS_ENUM = 'review_status';
