import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Geräte slimmed: a Gerät is a type at a Standort with Interne Nr., Hersteller/Modell and
 * Li-Ionen. Moves, maintenance windows, rental, status and the inventory number are gone, as
 * are the Gerätetyp's Kategorie and Aktiv. All device tables were empty when this ran.
 */
export class SlimDevices1796290404984 implements MigrationInterface {
  name = 'SlimDevices1796290404984';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "device_move"`);
    await queryRunner.query(`DROP TABLE "maintenance_window"`);
    await queryRunner.query(
      `ALTER TABLE "device" DROP CONSTRAINT "FK_c52b0bf6565134088cf4f20b5f5"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device" DROP CONSTRAINT "CHK_1cf79f49f1fcfc7c7f692902ad"`,
    );
    await queryRunner.query(`ALTER TABLE "device_type" DROP COLUMN "category"`);
    await queryRunner.query(`DROP TYPE "public"."device_category"`);
    await queryRunner.query(`ALTER TABLE "device_type" DROP COLUMN "active"`);
    await queryRunner.query(
      `ALTER TABLE "device" DROP COLUMN "home_location_id"`,
    );
    await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "mobility"`);
    await queryRunner.query(`DROP TYPE "public"."device_mobility"`);
    await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "status"`);
    await queryRunner.query(`DROP TYPE "public"."device_status"`);
    await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "rental_from"`);
    await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "rental_until"`);
    await queryRunner.query(
      `ALTER TABLE "device" DROP CONSTRAINT "UQ_24001ef862b82c6972fc279008d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "device" DROP COLUMN "inventory_number"`,
    );
    await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "rental_vendor"`);
    await queryRunner.query(`ALTER TABLE "device" DROP COLUMN "notes"`);
    await queryRunner.query(
      `ALTER TABLE "device" ADD "location_id" uuid NOT NULL`,
    );
    await queryRunner.query(`ALTER TABLE "device" ADD "internal_number" text`);
    await queryRunner.query(`ALTER TABLE "device" ADD "model" text`);
    await queryRunner.query(
      `ALTER TABLE "device" ADD "lithium_ion" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "device" ADD CONSTRAINT "FK_133d3795779b0d900f862831801" FOREIGN KEY ("location_id") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(): Promise<void> {
    throw new Error(
      'SlimDevices cannot be reverted: moves and maintenance windows are gone.',
    );
  }
}
