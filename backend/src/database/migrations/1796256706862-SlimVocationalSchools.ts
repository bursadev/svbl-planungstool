import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Slims Berufsschulen to what the platform needs (decided 2026-12-03, see
 * docs/data-model/fields-berufsschulen.md): a school keeps name, language,
 * ÜK-Standort and status; a class keeps its code; a school day loses the
 * evening flag; school holidays go (the planning run never read them).
 *
 * The name becomes unique: it replaces the short name as the CSV key.
 * `down` restores the columns; short name = name, a class's track and start
 * year come from its learners' Jahrgang (else EFZ / the current year).
 * Dropped values and holidays are not restored.
 */
export class SlimVocationalSchools1796256706862 implements MigrationInterface {
  name = 'SlimVocationalSchools1796256706862';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "school_holiday"`);
    await queryRunner.query(
      `ALTER TABLE "school_class_day" DROP COLUMN "evening"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" DROP CONSTRAINT "UQ_18bc9a3a4e376b2afc107a05b93"`,
    );
    for (const column of [
      'short_name',
      'address_line',
      'postal_code',
      'city',
      'canton',
      'contact_name',
      'contact_email',
      'contact_phone',
      'import_mapping',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "vocational_school" DROP COLUMN "${column}"`,
      );
    }
    // `track` stays as a type: the cohort and curriculum still use it.
    await queryRunner.query(`ALTER TABLE "school_class" DROP COLUMN "track"`);
    await queryRunner.query(
      `ALTER TABLE "school_class" DROP COLUMN "start_year"`,
    );
    await queryRunner.query(`ALTER TABLE "school_class" DROP COLUMN "active"`);
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD CONSTRAINT "UQ_ced2be9fbb45c0ead5e1892fe72" UNIQUE ("name")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "vocational_school" DROP CONSTRAINT "UQ_ced2be9fbb45c0ead5e1892fe72"`,
    );
    await queryRunner.query(
      `ALTER TABLE "school_class" ADD "active" boolean NOT NULL DEFAULT true`,
    );
    await queryRunner.query(
      `ALTER TABLE "school_class" ADD "start_year" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "school_class" ADD "track" "public"."track"`,
    );
    await queryRunner.query(`
      UPDATE "school_class" k SET "track" = x."track", "start_year" = x."start_year"
      FROM (
        SELECT DISTINCT ON (a."school_class_id") a."school_class_id", c."track", c."start_year"
        FROM "apprentice" a JOIN "cohort" c ON c."id" = a."cohort_id"
        WHERE a."school_class_id" IS NOT NULL
        GROUP BY a."school_class_id", c."track", c."start_year"
        ORDER BY a."school_class_id", count(*) DESC
      ) x
      WHERE x."school_class_id" = k."id"`);
    await queryRunner.query(
      `UPDATE "school_class" SET "track" = 'efz' WHERE "track" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "school_class" SET "start_year" = extract(year from now()) WHERE "start_year" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "school_class" ALTER COLUMN "track" SET NOT NULL, ALTER COLUMN "start_year" SET NOT NULL`,
    );
    for (const column of [
      'canton',
      'city',
      'postal_code',
      'address_line',
      'contact_phone',
      'contact_email',
      'contact_name',
    ]) {
      await queryRunner.query(
        `ALTER TABLE "vocational_school" ADD "${column}" text`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD "import_mapping" jsonb`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD "short_name" text`,
    );
    await queryRunner.query(
      `UPDATE "vocational_school" SET "short_name" = "name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ALTER COLUMN "short_name" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD CONSTRAINT "UQ_18bc9a3a4e376b2afc107a05b93" UNIQUE ("short_name")`,
    );
    await queryRunner.query(
      `ALTER TABLE "school_class_day" ADD "evening" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE TABLE "school_holiday" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "vocational_school_id" uuid NOT NULL, "starts_on" date NOT NULL, "ends_on" date NOT NULL, "name" text, CONSTRAINT "CHK_43ca98b3bcadab3abb32eb62c0" CHECK ("starts_on" <= "ends_on"), CONSTRAINT "PK_24ee188a3277b43501e941b92f7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "school_holiday" ADD CONSTRAINT "FK_63cf5aac685005939520e8b075a" FOREIGN KEY ("vocational_school_id") REFERENCES "vocational_school"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }
}
