import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gives every Lernende/r that has no creation entry yet an `import` audit
 * entry as the first event of its history: all of them came from an import
 * (or the demo seed) before manual creation existed. Same shape as
 * `auditView` in `apprentices.service.ts`; dated at the row's `created_at`.
 * Where a planner has corrected the row since, the values before the first
 * correction are what the import delivered, so they replace the current ones.
 */
const UNDO_LATER_CORRECTIONS = `
  UPDATE "audit_entry" i
  SET "after" = i."after" || (
    SELECT u."before" - 'name' - 'cohort'
    FROM "audit_entry" u
    WHERE u."entity_type" = 'apprentice' AND u."entity_id" = i."entity_id"
      AND u."action" = 'update' AND u."before" IS NOT NULL
    ORDER BY u."occurred_at"
    LIMIT 1
  )
  WHERE i."entity_type" = 'apprentice' AND i."action" = 'import'
    AND EXISTS (
      SELECT 1 FROM "audit_entry" u
      WHERE u."entity_type" = 'apprentice' AND u."entity_id" = i."entity_id"
        AND u."action" = 'update' AND u."before" IS NOT NULL
    )`;

export class ApprenticeImportHistory1796254000000 implements MigrationInterface {
  name = 'ApprenticeImportHistory1796254000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "audit_entry" ("actor_user_id", "occurred_at", "entity_type", "entity_id", "action", "before", "after", "summary")
      SELECT NULL, a."created_at", 'apprentice', a."id", 'import', NULL,
        jsonb_build_object(
          'name', a."first_name" || ' ' || a."last_name",
          'cohort', c."label",
          'ahvNumber', a."ahv_number",
          'email', a."email",
          'vocationalSchool', s."short_name",
          'schoolClass', k."code"
        ),
        'Lernende/r «' || a."first_name" || ' ' || a."last_name" || '» importiert'
      FROM "apprentice" a
      JOIN "cohort" c ON c."id" = a."cohort_id"
      JOIN "vocational_school" s ON s."id" = a."vocational_school_id"
      LEFT JOIN "school_class" k ON k."id" = a."school_class_id"
      WHERE NOT EXISTS (
        SELECT 1 FROM "audit_entry" e
        WHERE e."entity_type" = 'apprentice' AND e."entity_id" = a."id"
          AND e."action" IN ('create', 'import')
      )`);
    await queryRunner.query(UNDO_LATER_CORRECTIONS);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "audit_entry" WHERE "entity_type" = 'apprentice' AND "action" = 'import'`,
    );
  }
}
