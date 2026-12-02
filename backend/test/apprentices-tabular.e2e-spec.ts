import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Apprentice } from '../src/apprentices/apprentice.entity.js';
import { SchoolClass } from '../src/apprentices/school-class.entity.js';
import { VocationalSchool } from '../src/apprentices/vocational-school.entity.js';
import { parseCsv } from '../src/common/csv.js';
import { Cohort } from '../src/curriculum/cohort.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

/**
 * Export, archive scope (by status), search, filters, sorting and paging of
 * /apprentices; export only, so no template, import or bulk. Rows are
 * prefixed E2E-BS-L.
 */
describe('Apprentices CSV export and list (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let schoolId: string;
  let cohortId: string;

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    const location = await ds.getRepository(Location).save({
      code: 'E2E-BS-LLOC',
      name: 'E2E-BS-L Zentrum',
      kind: 'training_centre',
      languageRegion: 'de',
    });
    const school = await ds.getRepository(VocationalSchool).save({
      name: 'E2E-BS-L Schule',
      shortName: 'E2E-BS-LS',
      language: 'de',
      nearestLocationId: location.id,
    });
    schoolId = school.id;
    const cohort = await ds
      .getRepository(Cohort)
      .save({ track: 'efz', startYear: 2084, label: 'E2E-BS-L 2084 EFZ' });
    cohortId = cohort.id;
    const cls = await ds.getRepository(SchoolClass).save({
      vocationalSchoolId: school.id,
      code: 'E2E-BS-LK1',
      track: 'efz',
      startYear: 2084,
    });
    const base = {
      cohortId: cohort.id,
      vocationalSchoolId: school.id,
    } as const;
    await ds.getRepository(Apprentice).save([
      {
        ...base,
        firstName: 'Zoë',
        lastName: 'E2E-BS-L Ackermann',
        email: 'zoe@example.ch',
        schoolClassId: cls.id,
        ahvNumber: '756.9999.0000.01',
      },
      {
        ...base,
        firstName: 'Anna',
        lastName: 'E2E-BS-L Ackermann',
      },
      { ...base, firstName: 'Luc', lastName: 'E2E-BS-L Blanc' },
      {
        ...base,
        firstName: 'Max',
        lastName: 'E2E-BS-L Fertig',
        status: 'finished',
      },
      {
        ...base,
        firstName: 'Mia',
        lastName: 'E2E-BS-L Weg',
        status: 'dropped',
      },
    ] as never);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(
      `DELETE FROM "audit_entry" WHERE entity_type = 'apprentice' AND summary LIKE '%E2E-BS-L%'`,
    );
    await ds.query(`DELETE FROM "apprentice" WHERE last_name LIKE 'E2E-BS-L%'`);
    await ds.query(`DELETE FROM "school_class" WHERE code LIKE 'E2E-BS-L%'`);
    await ds.query(
      `DELETE FROM "vocational_school" WHERE short_name LIKE 'E2E-BS-L%'`,
    );
    await ds.query(`DELETE FROM "cohort" WHERE label LIKE 'E2E-BS-L%'`);
    await ds.query(`DELETE FROM "location" WHERE code LIKE 'E2E-BS-L%'`);
  }

  const api = () => request(app.getHttpServer());
  const names = (body: { firstName: string }[]) => body.map((a) => a.firstName);

  it('maps the archive scope onto the status; without it all rows come back', async () => {
    const all = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}`)
      .set(asInstructor)
      .expect(200);
    expect(all.body).toHaveLength(5);
    const active = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&archive=active`)
      .set(asInstructor)
      .expect(200);
    expect(names(active.body).sort()).toEqual(['Anna', 'Luc', 'Zoë']);
    const archived = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&archive=archived`)
      .set(asInstructor)
      .expect(200);
    expect(names(archived.body).sort()).toEqual(['Max', 'Mia']);
  });

  it('searches name, e-mail and class ignoring accents, and filters by the track of the cohort', async () => {
    for (const q of ['zoe', 'zoe@example', 'E2E-BS-LK1']) {
      const res = await api()
        .get(`/apprentices?q=${encodeURIComponent(q)}`)
        .set(asInstructor)
        .expect(200);
      expect(names(res.body)).toEqual(['Zoë']);
    }
    const efz = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&track=efz&q=luc`)
      .set(asInstructor)
      .expect(200);
    expect(names(efz.body)).toEqual(['Luc']);
    expect(efz.body[0].track).toBe('efz');
    const year = await api()
      .get(`/apprentices?cohortId=${cohortId}&archive=active`)
      .set(asInstructor)
      .expect(200);
    expect(names(year.body).sort()).toEqual(['Anna', 'Luc', 'Zoë']);
    const zoe = year.body.find(
      (a: { firstName: string }) => a.firstName === 'Zoë',
    );
    const inClass = await api()
      .get(`/apprentices?schoolClassId=${zoe.schoolClass.id}`)
      .set(asInstructor)
      .expect(200);
    expect(names(inClass.body)).toEqual(['Zoë']);
    const eba = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&track=eba`)
      .set(asInstructor)
      .expect(200);
    expect(eba.body).toEqual([]);
  });

  it('sorts by last then first name and pages with X-Total-Count', async () => {
    const first = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&page=1&pageSize=2`)
      .set(asInstructor)
      .expect(200);
    expect(first.headers['x-total-count']).toBe('5');
    expect(names(first.body)).toEqual(['Anna', 'Zoë']);
    const second = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&page=2&pageSize=2`)
      .set(asInstructor)
      .expect(200);
    expect(names(second.body)).toEqual(['Luc', 'Max']);
    const desc = await api()
      .get(
        `/apprentices?vocationalSchoolId=${schoolId}&sort=name&dir=desc&page=1&pageSize=1`,
      )
      .set(asInstructor)
      .expect(200);
    expect(names(desc.body)).toEqual(['Mia']);
  });

  it('exports the filtered rows without the AHV number and has no import', async () => {
    const res = await api()
      .get(
        `/apprentices/export.csv?vocationalSchoolId=${schoolId}&archive=active`,
      )
      .set(asPlanner)
      .expect(200);
    expect(res.headers['content-disposition']).toMatch(
      /lernende-\d{4}-\d{2}-\d{2}\.csv/,
    );
    expect(res.text).not.toContain('756.9999');
    const [header, ...rows] = parseCsv(res.text);
    expect(header).not.toContain('AHV-Nummer');
    expect(header).toHaveLength(8);
    expect(rows).toHaveLength(3);
    const zoe = Object.fromEntries(
      header.map((h, i) => [h, rows.find((r) => r.includes('Zoë'))![i]]),
    );
    expect(zoe).toMatchObject({
      Nachname: 'E2E-BS-L Ackermann',
      'E-Mail': 'zoe@example.ch',
      Lehrgang: 'EFZ',
      Jahrgang: 'E2E-BS-L 2084 EFZ',
      Berufsschule: 'E2E-BS-LS',
      Klasse: 'E2E-BS-LK1',
      Status: 'aktiv',
    });

    await api()
      .get('/apprentices/import-template.csv')
      .set(asPlanner)
      .expect(404);
    await api()
      .post('/apprentices/import')
      .set(asPlanner)
      .send({ csv: 'x' })
      .expect(404);
    await api().post('/apprentices/bulk').set(asPlanner).send({}).expect(404);
  });

  it('lets planners correct AHV number, e-mail, school and class, and lists the changes', async () => {
    const list = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&q=anna`)
      .set(asPlanner)
      .expect(200);
    const anna = list.body[0];
    const zoe = (
      await api()
        .get(`/apprentices?vocationalSchoolId=${schoolId}&q=zoe`)
        .set(asPlanner)
        .expect(200)
    ).body[0];
    const path = `/apprentices/${anna.id}`;

    await api()
      .patch(path)
      .set(asInstructor)
      .send({ email: 'a@b.ch' })
      .expect(403);
    await api().get(`${path}/history`).set(asInstructor).expect(403);
    const invalid = await api()
      .patch(path)
      .set(asPlanner)
      .send({ ahvNumber: '123', email: 'no-mail' })
      .expect(400);
    expect(invalid.body.errors).toEqual([
      { field: 'ahvNumber', message: 'Ungültiges Format.' },
      { field: 'email', message: 'Ungültige E-Mail-Adresse.' },
    ]);
    // Zoë already carries this number.
    await api()
      .patch(path)
      .set(asPlanner)
      .send({ ahvNumber: '756.9999.0000.01' })
      .expect(409);

    const updated = await api()
      .patch(path)
      .set(asPlanner)
      .send({
        ahvNumber: '756.9999.0000.02',
        email: 'anna@example.ch',
        schoolClassId: zoe.schoolClass.id,
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      ahvNumber: '756.9999.0000.02',
      email: 'anna@example.ch',
      schoolClass: { code: 'E2E-BS-LK1' },
    });
    // Saving the same values again is not a change.
    await api()
      .patch(path)
      .set(asPlanner)
      .send({ email: 'anna@example.ch' })
      .expect(200);

    // A class of another school is refused; moving school clears the class.
    const other = await ds.getRepository(VocationalSchool).save({
      name: 'E2E-BS-L Andere Schule',
      shortName: 'E2E-BS-LS2',
      language: 'fr',
      nearestLocationId: (
        await ds
          .getRepository(VocationalSchool)
          .findOneByOrFail({ id: schoolId })
      ).nearestLocationId,
    } as never);
    const otherId = (other as unknown as { id: string }).id;
    await api()
      .patch(path)
      .set(asPlanner)
      .send({ vocationalSchoolId: otherId, schoolClassId: zoe.schoolClass.id })
      .expect(400);
    const moved = await api()
      .patch(path)
      .set(asPlanner)
      .send({ vocationalSchoolId: otherId, email: null })
      .expect(200);
    expect(moved.body).toMatchObject({
      email: null,
      vocationalSchool: { shortName: 'E2E-BS-LS2' },
      schoolClass: null,
    });

    const history = await api()
      .get(`${path}/history`)
      .set(asPlanner)
      .expect(200);
    expect(history.body).toHaveLength(2);
    expect(history.body[0].changes).toEqual([
      { label: 'E-Mail', before: 'anna@example.ch', after: null },
      { label: 'Berufsschule', before: 'E2E-BS-LS', after: 'E2E-BS-LS2' },
      { label: 'Klasse', before: 'E2E-BS-LK1', after: null },
    ]);
    expect(history.body[1]).toMatchObject({
      summary: 'hat Lernende/n «Anna E2E-BS-L Ackermann» geändert',
      changes: [
        { label: 'AHV-Nummer', before: null, after: '756.9999.0000.02' },
        { label: 'E-Mail', before: null, after: 'anna@example.ch' },
        { label: 'Klasse', before: null, after: 'E2E-BS-LK1' },
      ],
    });
  });

  it('lets planners create a Lernende/r and starts its history with the creation', async () => {
    const zoe = (
      await api()
        .get(`/apprentices?vocationalSchoolId=${schoolId}&q=zoe`)
        .set(asPlanner)
        .expect(200)
    ).body[0];
    const base = {
      firstName: 'Nina',
      lastName: 'E2E-BS-L Neu',
      cohortId,
      vocationalSchoolId: schoolId,
    };
    await api().post('/apprentices').set(asInstructor).send(base).expect(403);
    const missing = await api()
      .post('/apprentices')
      .set(asPlanner)
      .send({ ...base, firstName: '', cohortId: undefined })
      .expect(400);
    expect(missing.body.errors.map((e: { field: string }) => e.field)).toEqual(
      expect.arrayContaining(['firstName', 'cohortId']),
    );

    const created = await api()
      .post('/apprentices')
      .set(asPlanner)
      .send({
        ...base,
        email: 'nina@example.ch',
        schoolClassId: zoe.schoolClass.id,
      })
      .expect(201);
    expect(created.body).toMatchObject({
      firstName: 'Nina',
      status: 'active',
      track: 'efz',
      email: 'nina@example.ch',
      schoolClass: { code: 'E2E-BS-LK1' },
    });

    const history = await api()
      .get(`/apprentices/${created.body.id}/history`)
      .set(asPlanner)
      .expect(200);
    expect(history.body).toEqual([
      expect.objectContaining({
        kind: 'created',
        summary: 'hat Lernende/n «Nina E2E-BS-L Neu» angelegt',
        changes: [
          { label: 'Name', before: null, after: 'Nina E2E-BS-L Neu' },
          { label: 'Jahrgang', before: null, after: 'E2E-BS-L 2084 EFZ' },
          { label: 'E-Mail', before: null, after: 'nina@example.ch' },
          { label: 'Berufsschule', before: null, after: 'E2E-BS-LS' },
          { label: 'Klasse', before: null, after: 'E2E-BS-LK1' },
        ],
      }),
    ]);
  });
});
