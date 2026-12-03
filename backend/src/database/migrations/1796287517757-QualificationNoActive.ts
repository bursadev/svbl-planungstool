import { MigrationInterface, QueryRunner } from 'typeorm';

export class QualificationNoActive1796287517757 implements MigrationInterface {
  name = 'QualificationNoActive1796287517757';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "qualification" DROP COLUMN "active"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "qualification" ADD "active" boolean NOT NULL DEFAULT true`,
    );
  }
}
