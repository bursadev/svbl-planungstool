import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The planning pipeline per school year: courses are drafts until taken over (`draft` replaces
 * `demand`; `open`, `running` and `done` go, the last two follow from the dates), a course keeps
 * only the fields it needs (`notes` becomes `label`, the OdAOrg designation; `created_by_user_id`
 * goes, the audit trail has it; `planning` holds the search result), and a run starts with the
 * classes of the schools (`classes`) and schedules before it staffs (`schedule` replaces `courses`).
 */
export class PlanningPipeline1796300000000 implements MigrationInterface {
  name = 'PlanningPipeline1796300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."course_status" RENAME TO "course_status_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."course_status" AS ENUM('draft', 'planned', 'confirmed', 'cancelled')`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ALTER COLUMN "status" TYPE "public"."course_status" USING (
         CASE "status"::text
           WHEN 'demand' THEN 'draft'
           WHEN 'open' THEN 'planned'
           WHEN 'running' THEN 'confirmed'
           WHEN 'done' THEN 'confirmed'
           ELSE "status"::text
         END)::"public"."course_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ALTER COLUMN "status" SET DEFAULT 'planned'`,
    );
    await queryRunner.query(`DROP TYPE "public"."course_status_old"`);

    await queryRunner.query(
      `ALTER TABLE "course" DROP CONSTRAINT IF EXISTS "FK_9714e38e051106dd07d2d82fdd6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" DROP COLUMN "created_by_user_id" CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" RENAME COLUMN "notes" TO "label"`,
    );
    await queryRunner.query(`ALTER TABLE "course" ADD "planning" jsonb`);

    await queryRunner.query(
      `ALTER TYPE "public"."planning_run_stage" RENAME TO "planning_run_stage_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."planning_run_stage" AS ENUM('classes', 'demand', 'schedule', 'staffing', 'committed')`,
    );
    await queryRunner.query(
      `ALTER TABLE "planning_run" ALTER COLUMN "stage" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "planning_run" ALTER COLUMN "stage" TYPE "public"."planning_run_stage" USING (
         CASE "stage"::text WHEN 'courses' THEN 'schedule' ELSE "stage"::text END)::"public"."planning_run_stage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "planning_run" ALTER COLUMN "stage" SET DEFAULT 'classes'`,
    );
    await queryRunner.query(`DROP TYPE "public"."planning_run_stage_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."planning_run_stage" RENAME TO "planning_run_stage_new"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."planning_run_stage" AS ENUM('demand', 'courses', 'staffing', 'committed')`,
    );
    await queryRunner.query(
      `ALTER TABLE "planning_run" ALTER COLUMN "stage" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "planning_run" ALTER COLUMN "stage" TYPE "public"."planning_run_stage" USING (
         CASE "stage"::text WHEN 'schedule' THEN 'courses' WHEN 'classes' THEN 'demand' ELSE "stage"::text END)::"public"."planning_run_stage"`,
    );
    await queryRunner.query(
      `ALTER TABLE "planning_run" ALTER COLUMN "stage" SET DEFAULT 'demand'`,
    );
    await queryRunner.query(`DROP TYPE "public"."planning_run_stage_new"`);

    await queryRunner.query(`ALTER TABLE "course" DROP COLUMN "planning"`);
    await queryRunner.query(
      `ALTER TABLE "course" RENAME COLUMN "label" TO "notes"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ADD "created_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ADD CONSTRAINT "FK_9714e38e051106dd07d2d82fdd6" FOREIGN KEY ("created_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );

    await queryRunner.query(
      `ALTER TYPE "public"."course_status" RENAME TO "course_status_new"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."course_status" AS ENUM('demand', 'planned', 'open', 'confirmed', 'running', 'done', 'cancelled')`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ALTER COLUMN "status" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ALTER COLUMN "status" TYPE "public"."course_status" USING (
         CASE "status"::text WHEN 'draft' THEN 'demand' ELSE "status"::text END)::"public"."course_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ALTER COLUMN "status" SET DEFAULT 'planned'`,
    );
    await queryRunner.query(`DROP TYPE "public"."course_status_new"`);
  }
}
