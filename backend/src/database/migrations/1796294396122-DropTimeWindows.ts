import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Zeitfenster are dropped (none were recorded): a run plans each module in its semester. The demand
 * keeps that window itself (`window_starts_on`, `window_ends_on`) instead of a time window reference.
 * Demand is empty when this runs (runs were reset); `down` recreates the empty table.
 */
export class DropTimeWindows1796294396122 implements MigrationInterface {
  name = 'DropTimeWindows1796294396122';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "demand" DROP CONSTRAINT "FK_8afbd7480c2c64f0e881b399abb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" DROP CONSTRAINT "FK_416a37c25b7f21999e7ec7c40d5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "demand" DROP COLUMN "time_window_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" DROP COLUMN "time_window_id"`,
    );
    await queryRunner.query(`DROP TABLE "time_window"`);
    await queryRunner.query(`DELETE FROM "demand"`);
    await queryRunner.query(
      `ALTER TABLE "demand" ADD "window_starts_on" date NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "demand" ADD "window_ends_on" date NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "demand" DROP COLUMN "window_ends_on"`,
    );
    await queryRunner.query(
      `ALTER TABLE "demand" DROP COLUMN "window_starts_on"`,
    );
    await queryRunner.query(
      `CREATE TABLE "time_window" (
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "curriculum_module_id" uuid NOT NULL,
        "cohort_id" uuid NOT NULL,
        "starts_on" date NOT NULL,
        "ends_on" date NOT NULL,
        "location_id" uuid,
        "note" text,
        CONSTRAINT "CHK_d507b64930613a3122f887dbcb" CHECK (starts_on <= ends_on),
        CONSTRAINT "PK_09af65fadeceae4eefc8341ea88" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_ed7867aac912f9031e5230fdb3" ON "time_window" ("curriculum_module_id", "cohort_id") WHERE location_id IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_613491639a8b977511ed87fae7" ON "time_window" ("curriculum_module_id", "cohort_id", "location_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "time_window" ADD CONSTRAINT "FK_685405987295232162f20c881d9" FOREIGN KEY ("curriculum_module_id") REFERENCES "curriculum_module"("id") ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE "time_window" ADD CONSTRAINT "FK_2fc4388c3d3ce548231aaf72f65" FOREIGN KEY ("cohort_id") REFERENCES "cohort"("id") ON DELETE RESTRICT`,
    );
    await queryRunner.query(
      `ALTER TABLE "time_window" ADD CONSTRAINT "FK_4ddb8bf3ae915ecefaab9af77fd" FOREIGN KEY ("location_id") REFERENCES "location"("id") ON DELETE RESTRICT`,
    );
    await queryRunner.query(`ALTER TABLE "course" ADD "time_window_id" uuid`);
    await queryRunner.query(`ALTER TABLE "demand" ADD "time_window_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "course" ADD CONSTRAINT "FK_416a37c25b7f21999e7ec7c40d5" FOREIGN KEY ("time_window_id") REFERENCES "time_window"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "demand" ADD CONSTRAINT "FK_8afbd7480c2c64f0e881b399abb" FOREIGN KEY ("time_window_id") REFERENCES "time_window"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }
}
