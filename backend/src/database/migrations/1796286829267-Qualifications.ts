import { MigrationInterface, QueryRunner } from 'typeorm';

export class Qualifications1796286829267 implements MigrationInterface {
  name = 'Qualifications1796286829267';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP CONSTRAINT "FK_e9b3f4ce3b9aa0717141a236e94"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP CONSTRAINT "FK_34423a62c4529fb1319b2659196"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP CONSTRAINT "CHK_f6298f8b9afdc63f2147a91af0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP CONSTRAINT "UQ_9b98ac9e6505fb3b5bedd84d23d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP CONSTRAINT "UQ_ea768a3735c0b9178b7317b77e0"`,
    );
    await queryRunner.query(
      `CREATE TABLE "qualification" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "validity_years" smallint, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_3a471b7e503015cf6efe9519004" UNIQUE ("name"), CONSTRAINT "PK_c8244868552c4364a5264440a66" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "course_type_qualification" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "course_type_id" uuid NOT NULL, "qualification_id" uuid NOT NULL, CONSTRAINT "PK_fcfd2bbf4f99e5d1f910c2be2fa" PRIMARY KEY ("course_type_id", "qualification_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "instructor_qualification" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "instructor_id" uuid NOT NULL, "qualification_id" uuid NOT NULL, "valid_until" date, CONSTRAINT "PK_031ddeb2a5c03cd6f9ed6925ac5" PRIMARY KEY ("instructor_id", "qualification_id"))`,
    );
    // Skills and certificate types become qualifications (same ids), their links follow.
    await queryRunner.query(
      `INSERT INTO "qualification" ("id", "created_at", "updated_at", "name", "active") SELECT "id", "created_at", "updated_at", "name", "active" FROM "skill"`,
    );
    await queryRunner.query(
      `INSERT INTO "qualification" ("id", "created_at", "updated_at", "name", "validity_years", "active") SELECT "id", "created_at", "updated_at", "name", "validity_years", "active" FROM "certificate_type" ON CONFLICT ("name") DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO "instructor_qualification" ("instructor_id", "qualification_id", "created_at", "updated_at") SELECT "instructor_id", "skill_id", "created_at", "updated_at" FROM "instructor_skill"`,
    );
    await queryRunner.query(
      `INSERT INTO "instructor_qualification" ("instructor_id", "qualification_id", "valid_until") SELECT DISTINCT ON ("instructor_id", "certificate_type_id") "instructor_id", "certificate_type_id", "valid_until" FROM "instructor_certificate" WHERE "certificate_type_id" IN (SELECT "id" FROM "qualification") ORDER BY "instructor_id", "certificate_type_id", "valid_until" DESC NULLS FIRST ON CONFLICT DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO "course_type_qualification" ("course_type_id", "qualification_id") SELECT "course_type_id", "skill_id" FROM "course_type_skill" UNION SELECT "course_type_id", "certificate_type_id" FROM "course_type_certificate" WHERE "certificate_type_id" IN (SELECT "id" FROM "qualification")`,
    );
    // Device type links had no rows; the new column is NOT NULL.
    await queryRunner.query(`DELETE FROM "device_type_qualification"`);
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP COLUMN "certificate_type_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" DROP COLUMN "skill_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" ADD "qualification_id" uuid NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" ADD CONSTRAINT "UQ_5580808a18474cf270153c0644b" UNIQUE ("device_type_id", "qualification_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type_qualification" ADD CONSTRAINT "FK_6f563436f068fa763662f2ab19b" FOREIGN KEY ("course_type_id") REFERENCES "course_type"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type_qualification" ADD CONSTRAINT "FK_202e1c46723b39140d0ef4810d4" FOREIGN KEY ("qualification_id") REFERENCES "qualification"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor_qualification" ADD CONSTRAINT "FK_5f65ad205f31a48037f6a7fb035" FOREIGN KEY ("instructor_id") REFERENCES "instructor"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor_qualification" ADD CONSTRAINT "FK_3a92598a00f4b1f236787a7ebf7" FOREIGN KEY ("qualification_id") REFERENCES "qualification"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type_qualification" ADD CONSTRAINT "FK_f6d50785bc217a9f3dbbc1f8707" FOREIGN KEY ("qualification_id") REFERENCES "qualification"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`DROP TABLE "instructor_certificate"`);
    await queryRunner.query(`DROP TABLE "course_type_certificate"`);
    await queryRunner.query(
      `DROP TABLE "certificate_type_maintenance_course_type"`,
    );
    await queryRunner.query(`DROP TABLE "certificate_type"`);
    await queryRunner.query(`DROP TABLE "instructor_skill"`);
    await queryRunner.query(`DROP TABLE "course_type_skill"`);
    await queryRunner.query(`DROP TABLE "skill"`);
  }

  public async down(): Promise<void> {
    // The skill and certificate tables are gone; restore them from the backup taken before.
    throw new Error('Qualifications cannot be reverted.');
  }
}
