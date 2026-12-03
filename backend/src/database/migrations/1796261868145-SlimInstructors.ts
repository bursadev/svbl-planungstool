import { MigrationInterface, QueryRunner } from 'typeorm';

export class SlimInstructors1796261868145 implements MigrationInterface {
  name = 'SlimInstructors1796261868145';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "weekly_hours"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "overtime_cap_hours"`,
    );
    await queryRunner.query(`ALTER TABLE "instructor" DROP COLUMN "cost_rate"`);
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "max_travel_minutes"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "preferences"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "external_ref"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "instructor" ADD "external_ref" text`);
    await queryRunner.query(`ALTER TABLE "instructor" ADD "preferences" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "max_travel_minutes" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "cost_rate" numeric(8,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "overtime_cap_hours" numeric(6,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "weekly_hours" numeric(5,2)`,
    );
  }
}
