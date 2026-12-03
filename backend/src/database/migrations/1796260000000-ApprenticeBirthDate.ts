import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lernende get a birth date: with the name it identifies a person in a
 * school's Excel file that has no AHV number or e-mail.
 */
export class ApprenticeBirthDate1796260000000 implements MigrationInterface {
  name = 'ApprenticeBirthDate1796260000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "apprentice" ADD "birth_date" date`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "apprentice" DROP COLUMN "birth_date"`,
    );
  }
}
