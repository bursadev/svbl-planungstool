import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * A room's single Art becomes «Geeignet für» (Theorie, Praxis or both). Theorieraum → Theorie;
 * Praxishalle and Aussenfläche → Praxis.
 */
export class RoomPurposes1796289500000 implements MigrationInterface {
  name = 'RoomPurposes1796289500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."room_purpose" AS ENUM('theory', 'practice')`,
    );
    await queryRunner.query(
      `ALTER TABLE "room" ADD "purposes" "public"."room_purpose" array`,
    );
    await queryRunner.query(
      `UPDATE "room" SET "purposes" = CASE "kind" WHEN 'theory' THEN ARRAY['theory']::"public"."room_purpose"[] ELSE ARRAY['practice']::"public"."room_purpose"[] END`,
    );
    await queryRunner.query(
      `ALTER TABLE "room" ALTER COLUMN "purposes" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "room" DROP COLUMN "kind"`);
    await queryRunner.query(`DROP TYPE "public"."room_kind"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."room_kind" AS ENUM('theory', 'practice_hall', 'outdoor')`,
    );
    await queryRunner.query(
      `ALTER TABLE "room" ADD "kind" "public"."room_kind"`,
    );
    await queryRunner.query(
      `UPDATE "room" SET "kind" = CASE WHEN 'practice' = ANY("purposes") THEN 'practice_hall'::"public"."room_kind" ELSE 'theory'::"public"."room_kind" END`,
    );
    await queryRunner.query(
      `ALTER TABLE "room" ALTER COLUMN "kind" SET NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "room" DROP COLUMN "purposes"`);
    await queryRunner.query(`DROP TYPE "public"."room_purpose"`);
  }
}
