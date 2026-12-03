import { MigrationInterface, QueryRunner } from 'typeorm';

export class Absences1796287899466 implements MigrationInterface {
  name = 'Absences1796287899466';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // «Sperre» becomes «Andere»; «Verfügbar» was never used.
    await queryRunner.query(
      `DELETE FROM "availability" WHERE "kind" = 'available'`,
    );
    await queryRunner.query(`ALTER TABLE "availability" DROP COLUMN "source"`);
    await queryRunner.query(`DROP TYPE "public"."availability_source"`);
    await queryRunner.query(
      `ALTER TYPE "public"."availability_kind" RENAME TO "availability_kind_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."availability_kind" AS ENUM('vacation', 'training', 'sick', 'other')`,
    );
    await queryRunner.query(
      `ALTER TABLE "availability" ALTER COLUMN "kind" TYPE "public"."availability_kind" USING (CASE "kind"::"text" WHEN 'blocked' THEN 'other' ELSE "kind"::"text" END)::"public"."availability_kind"`,
    );
    await queryRunner.query(`DROP TYPE "public"."availability_kind_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."availability_kind_old" AS ENUM('vacation', 'training', 'sick', 'blocked', 'available')`,
    );
    await queryRunner.query(
      `ALTER TABLE "availability" ALTER COLUMN "kind" TYPE "public"."availability_kind_old" USING (CASE "kind"::"text" WHEN 'other' THEN 'blocked' ELSE "kind"::"text" END)::"public"."availability_kind_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."availability_kind"`);
    await queryRunner.query(
      `ALTER TYPE "public"."availability_kind_old" RENAME TO "availability_kind"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."availability_source" AS ENUM('manual', 'request', 'import')`,
    );
    await queryRunner.query(
      `ALTER TABLE "availability" ADD "source" "public"."availability_source" NOT NULL DEFAULT 'manual'`,
    );
  }
}
