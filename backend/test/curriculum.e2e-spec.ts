import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { CourseType } from '../src/courses/course-type.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

// Test files run in parallel: this file prefixes its rows with E2EB.
describe('Curriculum (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let efz1: string;
  let efz2: string;
  let adult: string;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    const types = ds.getRepository(CourseType);
    const mk = (code: string, kind: 'uk' | 'adult' = 'uk') =>
      types.save({
        code,
        name: code,
        kind,
        durationDays: 2,
        languages: ['de'],
        maxParticipants: 12,
      });
    efz1 = (await mk('E2EB-1')).id;
    efz2 = (await mk('E2EB-2')).id;
    adult = (await mk('E2EB-4', 'adult')).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(
      `DELETE FROM "curriculum_module" WHERE course_type_id IN (SELECT id FROM "course_type" WHERE code LIKE 'E2EB-%')`,
    );
    await ds.query(`DELETE FROM "cohort" WHERE start_year = 2090`);
    await ds.query(`DELETE FROM "course_type" WHERE code LIKE 'E2EB-%'`);
    await ds.query(`DELETE FROM "location" WHERE code = 'E2EB-LOC'`);
  }

  it('builds a curriculum with prerequisites, cohorts and time windows', async () => {
    await api()
      .post('/curriculum-modules')
      .set(asInstructor)
      .send({ track: 'efz', courseTypeId: efz1, semester: 1, sequence: 101 })
      .expect(403);

    const m1 = await api()
      .post('/curriculum-modules')
      .set(asPlanner)
      .send({ track: 'efz', courseTypeId: efz1, semester: 1, sequence: 101 })
      .expect(201);
    expect(m1.body).toMatchObject({
      track: 'efz',
      semester: 1,
      sequence: 101,
      courseType: { code: 'E2EB-1' },
      prerequisites: [],
    });

    expect(m1.body).not.toHaveProperty('active');

    const notUk = await api()
      .post('/curriculum-modules')
      .set(asPlanner)
      .send({ track: 'efz', courseTypeId: adult, semester: 1, sequence: 102 })
      .expect(400);
    expect(notUk.body.message).toBe('Der Kurstyp ist kein ÜK.');

    const m2 = await api()
      .post('/curriculum-modules')
      .set(asPlanner)
      .send({
        track: 'efz',
        courseTypeId: efz2,
        semester: 2,
        sequence: 102,
        prerequisiteModuleIds: [m1.body.id],
      })
      .expect(201);
    expect(m2.body.prerequisites).toEqual([
      { id: m1.body.id, code: 'E2EB-1', name: 'E2EB-1' },
    ]);

    const selfRef = await api()
      .patch(`/curriculum-modules/${m2.body.id}`)
      .set(asPlanner)
      .send({ prerequisiteModuleIds: [m2.body.id] })
      .expect(400);
    expect(selfRef.body.message).toBe(
      'Ein Modul kann nicht sich selbst voraussetzen.',
    );

    const semester7 = await api()
      .patch(`/curriculum-modules/${m2.body.id}`)
      .set(asPlanner)
      .send({ semester: 7 })
      .expect(400);
    expect(semester7.body.errors).toEqual([
      { field: 'semester', message: 'Wert ausserhalb des Bereichs.' },
    ]);

    const efzModules = await api()
      .get('/curriculum-modules?track=efz')
      .set(asInstructor)
      .expect(200);
    expect(efzModules.body.map((m: { id: string }) => m.id)).toEqual(
      expect.arrayContaining([m1.body.id, m2.body.id]),
    );

    // The course type now reports its curriculum slot.
    const type = await api()
      .get(`/course-types/${efz1}`)
      .set(asInstructor)
      .expect(200);
    expect(type.body.curriculumModule).toMatchObject({
      id: m1.body.id,
      track: 'efz',
      semester: 1,
    });

    // Jahrgänge are read-only: they are created with the Lernende.
    await api().get('/cohorts').set(asInstructor).expect(200);
    await api()
      .post('/cohorts')
      .set(asPlanner)
      .send({ track: 'efz', startYear: 2090 })
      .expect(404);
    await api().get('/time-windows').set(asPlanner).expect(404);

    await api()
      .delete(`/curriculum-modules/${m2.body.id}`)
      .set(asPlanner)
      .expect(204);
    await api()
      .delete(`/curriculum-modules/${m1.body.id}`)
      .set(asPlanner)
      .expect(204);
  });
});
