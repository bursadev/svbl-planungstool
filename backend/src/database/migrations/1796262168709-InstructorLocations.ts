import { MigrationInterface, QueryRunner } from 'typeorm';

export class InstructorLocations1796262168709 implements MigrationInterface {
  name = 'InstructorLocations1796262168709';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "instructor_location" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "instructor_id" uuid NOT NULL, "location_id" uuid NOT NULL, "position" smallint NOT NULL, CONSTRAINT "PK_7d0d879aa47a5639e44137cbf8f" PRIMARY KEY ("instructor_id", "location_id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor_location" ADD CONSTRAINT "FK_07054a10fba48fbe0374217b138" FOREIGN KEY ("instructor_id") REFERENCES "instructor"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor_location" ADD CONSTRAINT "FK_f9e29369ca4dba4095ceab15a3a" FOREIGN KEY ("location_id") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "instructor_location" DROP CONSTRAINT "FK_f9e29369ca4dba4095ceab15a3a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "instructor_location" DROP CONSTRAINT "FK_07054a10fba48fbe0374217b138"`,
    );
    await queryRunner.query(`DROP TABLE "instructor_location"`);
  }
}
