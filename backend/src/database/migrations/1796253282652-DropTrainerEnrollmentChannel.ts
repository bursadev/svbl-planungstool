import { MigrationInterface, QueryRunner } from 'typeorm';

export class DropTrainerEnrollmentChannel1796253282652 implements MigrationInterface {
  name = 'DropTrainerEnrollmentChannel1796253282652';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "public"."enrollment_channel" RENAME TO "enrollment_channel_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."enrollment_channel" AS ENUM('planner', 'import')`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollment" ALTER COLUMN "enrolled_via" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollment" ALTER COLUMN "enrolled_via" TYPE "public"."enrollment_channel" USING "enrolled_via"::"text"::"public"."enrollment_channel"`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollment" ALTER COLUMN "enrolled_via" SET DEFAULT 'planner'`,
    );
    await queryRunner.query(`DROP TYPE "public"."enrollment_channel_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."enrollment_channel_old" AS ENUM('planner', 'trainer', 'import')`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollment" ALTER COLUMN "enrolled_via" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollment" ALTER COLUMN "enrolled_via" TYPE "public"."enrollment_channel_old" USING "enrolled_via"::"text"::"public"."enrollment_channel_old"`,
    );
    await queryRunner.query(
      `ALTER TABLE "enrollment" ALTER COLUMN "enrolled_via" SET DEFAULT 'planner'`,
    );
    await queryRunner.query(`DROP TYPE "public"."enrollment_channel"`);
    await queryRunner.query(
      `ALTER TYPE "public"."enrollment_channel_old" RENAME TO "enrollment_channel"`,
    );
  }
}
