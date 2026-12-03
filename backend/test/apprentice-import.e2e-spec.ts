import { INestApplication } from '@nestjs/common';
import ExcelJS from 'exceljs';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Apprentice } from '../src/apprentices/apprentice.entity.js';
import { SchoolClass } from '../src/apprentices/school-class.entity.js';
import { VocationalSchool } from '../src/apprentices/vocational-school.entity.js';
import { Cohort } from '../src/curriculum/cohort.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

// Test files run in parallel: this file prefixes its rows with E2EM.
// Valid AHV numbers (check digit per EAN-13).
const AHV_A = '756.1234.5678.97';
const AHV_B = '756.9217.0769.85';

type Row = (string | Date | null)[];
const HEADER = ['Nachname', 'Vorname', 'Geburtsdatum', 'AHV-Nummer', 'E-Mail'];

async function xlsx(rows: Row[], header = HEADER): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Lernende');
  sheet.addRow(header);
  for (const row of rows) sheet.addRow(row);
  return Buffer.from(await workbook.xlsx.writeBuffer()).toString('base64');
}

describe('Lernende import from the schools’ Excel files (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let schoolId: string;
  let classA: SchoolClass;
  let classB: SchoolClass;
  let cohortId: string;
  const efz = { track: 'efz', startYear: 2081 } as const;
  // Not created beforehand: writing the import creates it.
  const eba = { track: 'eba', startYear: 2081 } as const;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    const location = await ds.getRepository(Location).save({
      code: 'E2EM-LOC',
      name: 'E2EM Ort',
      languageRegion: 'de',
    });
    schoolId = (
      await ds.getRepository(VocationalSchool).save({
        name: 'E2EM Berufsschule',
        language: 'de',
        nearestLocationId: location.id,
      })
    ).id;
    classA = await ds
      .getRepository(SchoolClass)
      .save({ vocationalSchoolId: schoolId, code: 'E2EM 1a' });
    classB = await ds
      .getRepository(SchoolClass)
      .save({ vocationalSchoolId: schoolId, code: 'E2EM 2a' });
    cohortId = (
      await ds.getRepository(Cohort).save({ ...efz, label: '2081/82 EFZ' })
    ).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(`DELETE FROM "apprentice" WHERE last_name LIKE 'E2EM%'`);
    await ds.query(
      `DELETE FROM "school_class" WHERE vocational_school_id IN (SELECT id FROM "vocational_school" WHERE name LIKE 'E2EM%')`,
    );
    await ds.query(`DELETE FROM "vocational_school" WHERE name LIKE 'E2EM%'`);
    await ds.query(`DELETE FROM "cohort" WHERE start_year = 2081`);
    await ds.query(`DELETE FROM "location" WHERE code = 'E2EM-LOC'`);
  }

  const importFile = (
    cls: SchoolClass,
    file: string,
    dryRun: boolean,
    cohort: { track: 'efz' | 'eba'; startYear: number } = efz,
  ) =>
    api()
      .post(`/school-classes/${cls.id}/apprentices/import?dryRun=${dryRun}`)
      .set(asPlanner)
      .send({ file, fileName: 'klasse.xlsx', ...cohort });

  it('serves the Excel template for a class, without a class column', async () => {
    const res = await api()
      .get('/apprentices/import-template.xlsx?klasse=LOF26a')
      .set(asPlanner)
      .buffer(true)
      .parse((r, done) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => done(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-disposition']).toContain(
      'lernende-LOF26a.xlsx',
    );
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as ArrayBuffer);
    const sheet = workbook.getWorksheet('Lernende')!;
    expect(sheet.getRow(1).values).toEqual([undefined, ...HEADER]);
    expect(workbook.getWorksheet('Anleitung')!.getCell('A1').value).toBe(
      'Lernende der Klasse LOF26a für SVBL',
    );
  });

  it('creates, then recognises Lernende by AHV number, e-mail and name with birth date', async () => {
    const first = await xlsx([
      ['E2EM Ahv', 'Anna', null, '7561234567897', null],
      ['E2EM Mail', 'Ben', null, null, 'ben@e2em.test'],
      ['E2EM Geburt', 'Cleo', new Date(Date.UTC(2009, 4, 17)), null, null],
    ]);
    await api()
      .post(`/school-classes/${classA.id}/apprentices/import`)
      .set(asInstructor)
      .send({ file: first, fileName: 'a.xlsx', ...efz })
      .expect(403);

    const check = await importFile(classA, first, true).expect(200);
    expect(check.body).toMatchObject({
      written: false,
      total: 3,
      created: 3,
      errors: [],
    });
    expect(
      await ds.getRepository(Apprentice).countBy({ lastName: 'E2EM Ahv' }),
    ).toBe(0);

    const run = await importFile(classA, first, false).expect(200);
    expect(run.body).toMatchObject({ written: true, created: 3 });
    const anna = await ds
      .getRepository(Apprentice)
      .findOneByOrFail({ lastName: 'E2EM Ahv' });
    // Digits without dots come back formatted; school and class come from the class.
    expect(anna).toMatchObject({
      ahvNumber: AHV_A,
      cohortId,
      vocationalSchoolId: schoolId,
      schoolClassId: classA.id,
    });
    expect(
      (
        await ds
          .getRepository(Apprentice)
          .findOneByOrFail({ lastName: 'E2EM Geburt' })
      ).birthDate,
    ).toBe('2009-05-17');

    // The import is the first entry of each history and appears in the school's.
    const history = await api()
      .get(`/apprentices/${anna.id}/history`)
      .set(asPlanner)
      .expect(200);
    expect(history.body).toHaveLength(1);
    expect(history.body[0]).toMatchObject({ kind: 'imported' });
    const schoolHistory = await api()
      .get(`/vocational-schools/${schoolId}/history`)
      .set(asPlanner)
      .expect(200);
    expect(schoolHistory.body[0]).toMatchObject({
      kind: 'import',
      summary: expect.stringContaining('Klasse «E2EM 1a»'),
    });

    // Same file again: nothing to do.
    const again = await importFile(classA, first, false).expect(200);
    expect(again.body).toMatchObject({
      written: false,
      created: 0,
      updated: 0,
      unchanged: 3,
    });

    // Next year's file for another class, with a new e-mail and the Jahrgang of the dialog.
    const second = await xlsx([
      ['E2EM Ahv', 'Anna', null, AHV_A, 'anna@e2em.test'],
      ['E2EM Mail', 'Ben', null, null, 'BEN@e2em.test'],
      ['E2EM Geburt', 'Cleo', '17.05.2009', AHV_B, null],
    ]);
    const update = await importFile(classB, second, false, eba).expect(200);
    expect(update.body).toMatchObject({
      written: true,
      created: 0,
      updated: 3,
    });
    expect(update.body.rows.map((r: { match: string }) => r.match)).toEqual([
      'ahv',
      'email',
      'birthDate',
    ]);
    expect(update.body.rows[0].changes).toEqual(
      expect.arrayContaining([
        'E-Mail: – → anna@e2em.test',
        'Klasse: E2EM 1a → E2EM 2a',
      ]),
    );
    const ben = await ds
      .getRepository(Apprentice)
      .findOneByOrFail({ lastName: 'E2EM Mail' });
    const created = await ds.getRepository(Cohort).findOneByOrFail(eba);
    expect(created.label).toBe('2081/82 EBA');
    expect(ben).toMatchObject({
      cohortId: created.id,
      schoolClassId: classB.id,
    });
    expect(
      (
        await ds
          .getRepository(Apprentice)
          .findOneByOrFail({ lastName: 'E2EM Geburt' })
      ).ahvNumber,
    ).toBe(AHV_B);
  });

  it('finds Lernende imported without birth date by name within the school', async () => {
    const old = await ds.getRepository(Apprentice).save({
      firstName: 'Dora',
      lastName: 'E2EM Alt',
      cohortId,
      vocationalSchoolId: schoolId,
      schoolClassId: classA.id,
    });
    const file = await xlsx([['E2EM Alt', 'Dora', '01.02.2010', null, null]]);
    const res = await importFile(classA, file, false).expect(200);
    expect(res.body).toMatchObject({ updated: 1, created: 0 });
    expect(res.body.rows[0]).toMatchObject({
      match: 'name',
      changes: ['Geburtsdatum: – → 01.02.2010'],
    });
    expect(
      (await ds.getRepository(Apprentice).findOneByOrFail({ id: old.id }))
        .birthDate,
    ).toBe('2010-02-01');
  });

  it('writes nothing while a row has an error', async () => {
    const file = await xlsx(
      [
        ['E2EM Fehler', 'Eva', null, null, null, ''],
        ['E2EM Fehler', 'Finn', null, '756.1234.5678.90', null, ''],
        ['E2EM Fehler', 'Gil', '31.02.2010', null, null, ''],
        ['E2EM Fehler', 'Hana', null, null, 'x@e2em.test', 'E2EM 1a'],
        ['E2EM Fehler', 'Ivo', null, null, 'X@e2em.test', ''],
        ['E2EM Fehler', 'Jan', null, null, 'jan@e2em.test', 'E2EM 9z'],
      ],
      [...HEADER, 'Klasse'],
    );
    const res = await importFile(classA, file, false).expect(200);
    expect(res.body.written).toBe(false);
    expect(res.body.errors).toEqual([
      expect.objectContaining({ line: 2, column: null }),
      expect.objectContaining({
        line: 3,
        column: 'AHV-Nummer',
        message: expect.stringContaining('Prüfziffer'),
      }),
      expect.objectContaining({ line: 4, column: 'Geburtsdatum' }),
      // A class column is allowed, but it has to name this class.
      expect.objectContaining({ line: 7, column: 'Klasse' }),
      expect.objectContaining({
        line: 6,
        column: 'E-Mail',
        message: 'Steht schon in Zeile 5.',
      }),
    ]);
    expect(
      await ds.getRepository(Apprentice).countBy({ lastName: 'E2EM Fehler' }),
    ).toBe(0);
  });

  it('reads CSV files too', async () => {
    const csv = Buffer.from(
      'Nachname;Vorname;E-Mail\nE2EM Csv;Ola;ola@e2em.test\n',
    ).toString('base64');
    const res = await importFile(classA, csv, true).expect(200);
    expect(res.body).toMatchObject({ created: 1, errors: [] });
  });
});
