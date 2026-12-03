import { MigrationInterface, QueryRunner } from 'typeorm';

export class SlimLocations1796288866940 implements MigrationInterface {
  name = 'SlimLocations1796288866940';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Kundenstandorte nothing points at go (their rooms with them); those with courses stay as plain Standorte.
    await queryRunner.query(`
            DELETE FROM "location" l
            WHERE l."kind" = 'customer_site'
              AND NOT EXISTS (SELECT 1 FROM "course" WHERE "location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "course_day" WHERE "location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "course_day" d JOIN "room" r ON r."id" = d."room_id" WHERE r."location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "instructor" WHERE "home_location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "instructor_location" WHERE "location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "vocational_school" WHERE "nearest_location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "demand" WHERE "location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "device" WHERE "home_location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "device_move" WHERE "from_location_id" = l."id" OR "to_location_id" = l."id")
              AND NOT EXISTS (SELECT 1 FROM "time_window" WHERE "location_id" = l."id")
        `);
    await queryRunner.query(`DROP TABLE "location_distance"`);
    await queryRunner.query(`ALTER TABLE "location" DROP COLUMN "kind"`);
    await queryRunner.query(`DROP TYPE "public"."location_kind"`);
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "parallel_course_capacity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "address_line"`,
    );
    await queryRunner.query(`ALTER TABLE "location" DROP COLUMN "postal_code"`);
    await queryRunner.query(`ALTER TABLE "location" DROP COLUMN "city"`);
    await queryRunner.query(`ALTER TABLE "location" DROP COLUMN "canton"`);
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "contact_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "contact_email"`,
    );
    await queryRunner.query(
      `ALTER TABLE "location" DROP COLUMN "contact_phone"`,
    );
  }

  public async down(): Promise<void> {
    throw new Error('SlimLocations cannot be reverted.');
  }
}
