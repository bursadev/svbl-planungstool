import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Jahrgänge and planning runs name the school year, «2026/27», instead of the calendar year:
 * - Jahrgang «2026 EFZ» → «2026/27 EFZ» (the label is derived, so every row is rewritten);
 * - run «Herbstsemester 2026» → «Herbstsemester 2026/27», «Frühlingssemester 2027» →
 *   «Frühlingssemester 2026/27»; only runs that still carry the default label.
 */
export class SchoolYearCohortLabels1796292739817 implements MigrationInterface {
  name = 'SchoolYearCohortLabels1796292739817';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "cohort"
       SET label = start_year || '/' || right((start_year + 1)::text, 2) || ' ' || upper(track::text)`,
    );
    await queryRunner.query(
      `UPDATE "planning_run"
       SET label = 'Herbstsemester ' || substr(label, 16) || '/' || right((substr(label, 16)::int + 1)::text, 2)
       WHERE label ~ '^Herbstsemester \\d{4}$'`,
    );
    await queryRunner.query(
      `UPDATE "planning_run"
       SET label = 'Frühlingssemester ' || (substr(label, 19)::int - 1) || '/' || right(substr(label, 19), 2)
       WHERE label ~ '^Frühlingssemester \\d{4}$'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "cohort" SET label = start_year || ' ' || upper(track::text)`,
    );
    await queryRunner.query(
      `UPDATE "planning_run" SET label = 'Herbstsemester ' || substr(label, 16, 4)
       WHERE label ~ '^Herbstsemester \\d{4}/\\d{2}$'`,
    );
    await queryRunner.query(
      `UPDATE "planning_run" SET label = 'Frühlingssemester ' || (substr(label, 19, 4)::int + 1)
       WHERE label ~ '^Frühlingssemester \\d{4}/\\d{2}$'`,
    );
  }
}
