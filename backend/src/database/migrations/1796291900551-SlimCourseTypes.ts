import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * French and Italian ÜK Kurstypen that duplicate a German Bildungsplan type («CI 1.2 CFC» is
 * «üK 1.2 EFZ»), confirmed one by one on 2026-12-03. Their courses and Bedarf move to the
 * German type; the duplicate is then unused and deleted below.
 */
const MERGE: [from: string, into: string][] = [
  ['CI 1.1 AFP', 'üK 1.1 EBA'],
  ['CI 1.1 CFC', 'üK 1.1 EFZ'],
  ['CI 1.2 AFP', 'üK 1.2 EBA'],
  ['CI 1.2 CFC', 'üK 1.2 EFZ'],
  ['CI 1.3 AFP', 'üK 1.3 EBA'],
  ['CI 1.3 CFC', 'üK 1.3 EFZ'],
  ['CI 1.4 AFP', 'üK 1.4 EBA'],
  ['CI 1.4 CFC', 'üK 1.4 EFZ'],
  ['CI 2.0 AFC', 'üK 2.0 EFZ'],
  ['CI 2.0 AFP', 'üK 2.0 EBA'],
  ['CI 2.0 CFC', 'üK 2.0 EFZ'],
  ['CI 4.1 AFP', 'üK 4.1 EBA'],
  ['CI 4.1 CFC', 'üK 4.1 EFZ'],
  ['CI 4.3 AFP', 'üK 4.3 EBA'],
  ['CI 4.3 CFC', 'üK 4.3 EFZ'],
  ['CI 5.1.D CFC', 'üK 5.1.D EFZ'],
  ['CI 5.1.L CFC', 'üK 5.1.L EFZ'],
  ['CI 5.2.D CFC', 'üK 5.2.D EFZ'],
  ['CI 5.3.D CFC', 'üK 5.3.D EFZ'],
  ['CI 5.4.D CFC', 'üK 5.4.D EFZ'],
  ['CI 6.1.D CFC', 'üK 6.1.D EFZ'],
  ['CI 6.1.L CFC', 'üK 6.1.L EFZ'],
  ['CI 6.2.D CFC', 'üK 6.2.D EFZ'],
  ['CI 6.2.L CFC', 'üK 6.2.L EFZ'],
  ['CI 6.3.D CFC', 'üK 6.3.D EFZ'],
  ['CI 6.4.D CFC', 'üK 6.4.D EFZ'],
  ['CI 6.R3 CFC', 'üK 6.R3 EFZ'],
  ['CI 6.R4 AFC', 'üK 6.R4 EFZ'],
  ['CI 6.R4 CFC', 'üK 6.R4 EFZ'],
  ['CI 5.Pont-roulant CFC', 'üK 5.Kran EFZ'],
  ['CI 5.GRU AFC', 'üK 5.Kran EFZ'],
  ['Start-up AFP [EBA BiVo2024]', 'Start-up EBA [EBA BiVo2024]'],
];

/**
 * Kurstypen and Bildungsplan slimmed:
 * - the 32 language duplicates are merged into the German Bildungsplan types;
 * - every Bildungsplan type is offered in de, fr and it;
 * - Kurstypen without a course, a Bildungsplan module or Bedarf are deleted;
 * - dropped: the Kurstyp's Lehrgang, Wochentagsregel, Beschreibung, Veröffentlicht and Aktiv,
 *   the module's Aktiv, and the Jahrgang's expected end year.
 * Backup of the old rows and course links: 2026-12-03-kurstypen.jsonl (outside the repo).
 */
export class SlimCourseTypes1796291900551 implements MigrationInterface {
  name = 'SlimCourseTypes1796291900551';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [from, into] of MERGE) {
      const [source] = await queryRunner.query(
        `SELECT id FROM "course_type" WHERE code = $1`,
        [from],
      );
      const [target] = await queryRunner.query(
        `SELECT id FROM "course_type" WHERE code = $1`,
        [into],
      );
      if (!source || !target) continue;
      for (const table of ['course', 'demand']) {
        await queryRunner.query(
          `UPDATE "${table}" SET course_type_id = $2 WHERE course_type_id = $1`,
          [source.id, target.id],
        );
      }
    }
    await queryRunner.query(
      `UPDATE "course_type" SET languages = '{de,fr,it}' WHERE id IN (SELECT course_type_id FROM "curriculum_module")`,
    );
    await queryRunner.query(
      `DELETE FROM "course_type" t
       WHERE NOT EXISTS (SELECT 1 FROM "course" c WHERE c.course_type_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM "curriculum_module" m WHERE m.course_type_id = t.id)
         AND NOT EXISTS (SELECT 1 FROM "demand" d WHERE d.course_type_id = t.id)`,
    );

    await queryRunner.query(
      `ALTER TABLE "cohort" DROP COLUMN "expected_end_year"`,
    );
    await queryRunner.query(`ALTER TABLE "course_type" DROP COLUMN "track"`);
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "weekday_rule"`,
    );
    await queryRunner.query(`DROP TYPE "public"."weekday_rule"`);
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "published"`,
    );
    await queryRunner.query(`ALTER TABLE "course_type" DROP COLUMN "active"`);
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "description"`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" DROP COLUMN "active"`,
    );
  }

  public async down(): Promise<void> {
    throw new Error(
      'SlimCourseTypes cannot be reverted: merged and deleted Kurstypen are only in the backup.',
    );
  }
}
