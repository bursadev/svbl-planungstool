import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lernende keep only what the platform needs: name, AHV number, e-mail,
 * cohort, school, class and status. The track now comes from the cohort and
 * the language from the school. Lehrbetriebe and Berufsbildner leave the model.
 */
export class SlimApprentices1796251892709 implements MigrationInterface {
  name = 'SlimApprentices1796251892709';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" DROP CONSTRAINT "FK_0f49a555b6e5fe09cad43ae52ac"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP CONSTRAINT "FK_6a9013b45fcf11f67b047fed39c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP CONSTRAINT "FK_61e967c5e095ebd7737f8280b80"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP CONSTRAINT "FK_9615583ccf99d1b92bf83140795"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_eb66928f720885be4dd31be0e0"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user" DROP CONSTRAINT "UQ_0f49a555b6e5fe09cad43ae52ac"`,
    );
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "trainer_id"`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "birth_date"`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" DROP COLUMN "gender"`);
    await queryRunner.query(`DROP TYPE "public"."gender"`);
    await queryRunner.query(`ALTER TABLE "apprentice" DROP COLUMN "language"`);
    await queryRunner.query(`ALTER TABLE "apprentice" DROP COLUMN "track"`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "training_company_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "trainer_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "apprenticeship_start"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "apprenticeship_end"`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" DROP COLUMN "has_bm1"`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "import_batch_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "imported_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "external_id"`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" DROP COLUMN "phone"`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "address_line"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "postal_code"`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" DROP COLUMN "city"`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "native_language"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "profession_code"`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_30e83c6e9066532f7f56b25fc6" ON "apprentice"  ("last_name", "first_name") `,
    );
    await queryRunner.query(`DROP TABLE "trainer"`);
    await queryRunner.query(`DROP TABLE "training_company"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "training_company" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "address_line" text, "postal_code" text, "city" text, "email" text, "phone" text, "external_ref" text, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_b13539956c657ea2bc6dc227a8a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_46b88c72a72b244bdbcaf265ec" ON "training_company"  ("name", "postal_code") `,
    );
    await queryRunner.query(
      `CREATE TABLE "trainer" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "training_company_id" uuid NOT NULL, "first_name" text NOT NULL, "last_name" text NOT NULL, "email" text, "phone" text, CONSTRAINT "PK_8dfa741df6d52a0da8ad93f0c7e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ce2cdec7da2cbe6593e00ac502" ON "trainer"  ("email") `,
    );
    await queryRunner.query(
      `ALTER TABLE "trainer" ADD CONSTRAINT "FK_2e67e03c510922f36e5768096f6" FOREIGN KEY ("training_company_id") REFERENCES "training_company"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_30e83c6e9066532f7f56b25fc6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "profession_code" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "native_language" text`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "city" text`);
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "postal_code" text`);
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "address_line" text`);
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "phone" text`);
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "external_id" text`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "imported_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "import_batch_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "has_bm1" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "apprenticeship_end" date`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "apprenticeship_start" date`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "trainer_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "training_company_id" uuid`,
    );
    // The dropped values come back from where they are read now: cohort and school.
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "track" "public"."track"`,
    );
    await queryRunner.query(
      `UPDATE "apprentice" a SET "track" = c."track" FROM "cohort" c WHERE c."id" = a."cohort_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ALTER COLUMN "track" SET NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "language" "public"."language"`,
    );
    await queryRunner.query(
      `UPDATE "apprentice" a SET "language" = s."language" FROM "vocational_school" s WHERE s."id" = a."vocational_school_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ALTER COLUMN "language" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."gender" AS ENUM('m', 'f', 'other')`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "gender" "public"."gender"`,
    );
    // Birth dates are gone; the placeholder the import used stands in.
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "birth_date" date NOT NULL DEFAULT '2000-01-01'`,
    );
    await queryRunner.query(`ALTER TABLE "user" ADD "trainer_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "user" ADD CONSTRAINT "UQ_0f49a555b6e5fe09cad43ae52ac" UNIQUE ("trainer_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_eb66928f720885be4dd31be0e0" ON "apprentice" USING btree ("birth_date", "first_name", "last_name") `,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD CONSTRAINT "FK_9615583ccf99d1b92bf83140795" FOREIGN KEY ("import_batch_id") REFERENCES "import_batch"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD CONSTRAINT "FK_61e967c5e095ebd7737f8280b80" FOREIGN KEY ("trainer_id") REFERENCES "trainer"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD CONSTRAINT "FK_6a9013b45fcf11f67b047fed39c" FOREIGN KEY ("training_company_id") REFERENCES "training_company"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ALTER COLUMN "birth_date" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "user" ADD CONSTRAINT "FK_0f49a555b6e5fe09cad43ae52ac" FOREIGN KEY ("trainer_id") REFERENCES "trainer"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }
}
