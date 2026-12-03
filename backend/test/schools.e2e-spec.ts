import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Apprentice } from '../src/apprentices/apprentice.entity.js';
import { Cohort } from '../src/curriculum/cohort.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

// Test files run in parallel: this file prefixes its rows with E2ES.
describe('Schools and apprentices (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let locationId: string;
  let cohortId: string;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    locationId = (
      await ds.getRepository(Location).save({
        code: 'E2ES-LOC',
        name: 'E2ES Ort',
        kind: 'training_centre',
        languageRegion: 'de',
      })
    ).id;
    cohortId = (
      await ds
        .getRepository(Cohort)
        .save({ track: 'efz', startYear: 2080, label: 'E2ES 2080 EFZ' })
    ).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(`DELETE FROM "apprentice" WHERE last_name LIKE 'E2ES%'`);
    // Classes first: a run that failed midway leaves some behind.
    await ds.query(
      `DELETE FROM "school_class" WHERE vocational_school_id IN (SELECT id FROM "vocational_school" WHERE name LIKE 'E2ES%')`,
    );
    await ds.query(`DELETE FROM "vocational_school" WHERE name LIKE 'E2ES%'`);
    await ds.query(`DELETE FROM "cohort" WHERE label LIKE 'E2ES%'`);
    await ds.query(`DELETE FROM "location" WHERE code = 'E2ES-LOC'`);
  }

  it('manages a school with classes and school days, and lists its apprentices', async () => {
    const schoolBody = {
      name: 'E2ES Berufsschule',
      language: 'de',
      nearestLocationId: locationId,
    };
    await api()
      .post('/vocational-schools')
      .set(asInstructor)
      .send(schoolBody)
      .expect(403);

    const school = await api()
      .post('/vocational-schools')
      .set(asPlanner)
      .send(schoolBody)
      .expect(201);
    const schoolId: string = school.body.id;
    expect(school.body).toMatchObject({
      name: 'E2ES Berufsschule',
      nearestLocation: { code: 'E2ES-LOC' },
      classes: [],
      apprenticeCount: 0,
      apprenticeTotal: 0,
      active: true,
    });
    // The name is unique.
    await api()
      .post('/vocational-schools')
      .set(asPlanner)
      .send(schoolBody)
      .expect(409);

    const cls = await api()
      .post(`/vocational-schools/${schoolId}/classes`)
      .set(asPlanner)
      .send({ code: 'LOG80a' })
      .expect(201);
    expect(cls.body).toMatchObject({
      code: 'LOG80a',
      cohort: null,
      days: [],
      apprenticeCount: 0,
    });
    await api()
      .post(`/vocational-schools/${schoolId}/classes`)
      .set(asPlanner)
      .send({ code: 'LOG80a' })
      .expect(409);

    const withDays = await api()
      .put(`/school-classes/${cls.body.id}/days`)
      .set(asPlanner)
      .send({
        schoolYearStart: 2080,
        days: [{ weekday: 4 }, { weekday: 2 }, { weekday: 2 }],
      })
      .expect(200);
    expect(withDays.body.days).toEqual([
      expect.objectContaining({ schoolYearStart: 2080, weekday: 2 }),
      expect.objectContaining({ schoolYearStart: 2080, weekday: 4 }),
    ]);

    const nextYear = await api()
      .put(`/school-classes/${cls.body.id}/days`)
      .set(asPlanner)
      .send({ schoolYearStart: 2081, days: [{ weekday: 1 }] })
      .expect(200);
    expect(nextYear.body.days).toHaveLength(3);

    const badWeekday = await api()
      .put(`/school-classes/${cls.body.id}/days`)
      .set(asPlanner)
      .send({ schoolYearStart: 2080, days: [{ weekday: 8 }] })
      .expect(400);
    expect(badWeekday.body.errors).toEqual([
      { field: 'days.0.weekday', message: 'Wert ausserhalb des Bereichs.' },
    ]);

    const apprentice = await ds.getRepository(Apprentice).save({
      firstName: 'Lea',
      lastName: 'E2ES Lernende',
      cohortId,
      vocationalSchoolId: schoolId,
      schoolClassId: cls.body.id,
      ahvNumber: '756.0000.0000.01',
    });

    const detail = await api()
      .get(`/vocational-schools/${schoolId}`)
      .set(asInstructor)
      .expect(200);
    expect(detail.body.apprenticeCount).toBe(1);
    expect(detail.body.classes[0]).toMatchObject({
      apprenticeCount: 1,
      // The Jahrgang of a class is the one of its learners.
      cohort: { id: cohortId, label: 'E2ES 2080 EFZ', startYear: 2080 },
    });

    const classDetail = await api()
      .get(`/school-classes/${cls.body.id}`)
      .set(asInstructor)
      .expect(200);
    expect(classDetail.body).toMatchObject({
      code: 'LOG80a',
      school: { id: schoolId, name: 'E2ES Berufsschule' },
      apprenticeTotal: 1,
    });

    const list = await api()
      .get(`/apprentices?vocationalSchoolId=${schoolId}&track=efz&q=lea`)
      .set(asInstructor)
      .expect(200);
    expect(list.body).toEqual([
      expect.objectContaining({
        id: apprentice.id,
        lastName: 'E2ES Lernende',
        cohort: { id: cohortId, label: 'E2ES 2080 EFZ' },
        schoolClass: { id: cls.body.id, code: 'LOG80a' },
        track: 'efz',
      }),
    ]);
    // Manual creation validates its input (covered in apprentices-tabular).
    await api().post('/apprentices').set(asPlanner).send({}).expect(400);

    const asPlannerDetail = await api()
      .get(`/apprentices/${apprentice.id}`)
      .set(asPlanner)
      .expect(200);
    expect(asPlannerDetail.body.ahvNumber).toBe('756.0000.0000.01');
    const asInstructorDetail = await api()
      .get(`/apprentices/${apprentice.id}`)
      .set(asInstructor)
      .expect(200);
    expect(asInstructorDetail.body.ahvNumber).toBeNull();

    const referenced = await api()
      .delete(`/school-classes/${cls.body.id}`)
      .set(asPlanner)
      .expect(409);
    expect(referenced.body.message).toBe(
      'Die Klasse hat noch 1 Lernende. Weisen Sie sie zuerst einer anderen Klasse zu.',
    );
    const schoolInUse = await api()
      .delete(`/vocational-schools/${schoolId}`)
      .set(asPlanner)
      .expect(409);
    expect(schoolInUse.body.message).toBe(
      'Die Berufsschule hat noch 1 Klassen und 1 Lernende. Archivieren Sie sie stattdessen.',
    );

    await ds.getRepository(Apprentice).delete(apprentice.id);
    await api()
      .delete(`/school-classes/${cls.body.id}`)
      .set(asPlanner)
      .expect(204);
    await api()
      .patch(`/vocational-schools/${schoolId}`)
      .set(asPlanner)
      .send({ active: false })
      .expect(200);
    await api()
      .delete(`/vocational-schools/${schoolId}`)
      .set(asPlanner)
      .expect(204);
    // Many sequential round trips to the remote database; 5 s is too tight.
  }, 15_000);
});
