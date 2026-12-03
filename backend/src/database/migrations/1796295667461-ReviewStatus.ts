import { MigrationInterface, QueryRunner } from 'typeorm';

/** Prüfung of the Stammdaten: every existing row starts unreviewed. */
export class ReviewStatus1796295667461 implements MigrationInterface {
  name = 'ReviewStatus1796295667461';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."review_status" AS ENUM('unreviewed', 'ok', 'flagged')`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(`ALTER TABLE "location" ADD "review_note" text`);
    await queryRunner.query(
      `ALTER TABLE "location" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(`ALTER TABLE "device_type" ADD "review_note" text`);
    await queryRunner.query(
      `ALTER TABLE "device_type" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" ADD "review_note" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(`ALTER TABLE "course_type" ADD "review_note" text`);
    await queryRunner.query(
      `ALTER TABLE "course_type" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" ADD "review_note" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(`ALTER TABLE "instructor" ADD "review_note" text`);
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(`ALTER TABLE "course" ADD "review_note" text`);
    await queryRunner.query(
      `ALTER TABLE "course" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD "review_note" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" ADD "review_changed_by_user_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "review_status" "public"."review_status" NOT NULL DEFAULT 'unreviewed'`,
    );
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "review_note" text`);
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "review_changed_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" ADD "review_changed_by_user_id" uuid`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "vocational_school" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(`ALTER TABLE "course" DROP COLUMN "review_note"`);
    await queryRunner.query(`ALTER TABLE "course" DROP COLUMN "review_status"`);
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "curriculum_module" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_type" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "qualification" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type" DROP COLUMN "review_note"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device_type" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "review_changed_by_user_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "review_changed_at"`,
    );
    await queryRunner.query(`ALTER TABLE "location" DROP COLUMN "review_note"`);
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "review_status"`,
    );
    await queryRunner.query(`DROP TYPE "public"."review_status"`);
  }
}
