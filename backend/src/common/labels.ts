import {
  ApprenticeStatus,
  CourseKind,
  EmploymentType,
  InstructorStatus,
  Language,
  RoomPurpose,
  Track,
  WeekdayRule,
} from '../database/enums.js';

/**
 * German labels of the enum values as the CSV files show them. Same wording
 * as `web/src/lib/labels.ts`, so a file reads like the screen it came from.
 */

export const LANGUAGE_LABELS: Record<Language, string> = {
  [Language.De]: 'Deutsch',
  [Language.Fr]: 'Französisch',
  [Language.It]: 'Italienisch',
};

export const TRACK_LABELS: Record<Track, string> = {
  [Track.Efz]: 'EFZ',
  [Track.Eba]: 'EBA',
};

export const ROOM_PURPOSE_LABELS: Record<RoomPurpose, string> = {
  [RoomPurpose.Theory]: 'Theorie',
  [RoomPurpose.Practice]: 'Praxis',
};

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = {
  [EmploymentType.Employee]: 'Angestellt',
  [EmploymentType.Freelancer]: 'Freelancer',
};

export const INSTRUCTOR_STATUS_LABELS: Record<InstructorStatus, string> = {
  [InstructorStatus.Active]: 'Aktiv',
  [InstructorStatus.Inactive]: 'Inaktiv',
};

export const COURSE_KIND_LABELS: Record<CourseKind, string> = {
  [CourseKind.Uk]: 'ÜK',
  [CourseKind.Adult]: 'Erwachsene',
  [CourseKind.Exam]: 'Prüfung',
};

export const WEEKDAY_RULE_LABELS: Record<WeekdayRule, string> = {
  [WeekdayRule.Weekdays]: 'Wochentage',
  [WeekdayRule.Saturday]: 'Samstag',
};

export const APPRENTICE_STATUS_LABELS: Record<ApprenticeStatus, string> = {
  [ApprenticeStatus.Active]: 'aktiv',
  [ApprenticeStatus.Finished]: 'abgeschlossen',
  [ApprenticeStatus.Dropped]: 'abgebrochen',
};
