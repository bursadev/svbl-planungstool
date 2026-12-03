import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { CourseType } from '../src/courses/course-type.entity.js';
import { CurriculumModule } from '../src/curriculum/curriculum-module.entity.js';
import { asPlanner, createTestApp } from './create-app.js';

type Row = { id: string; code: string };

/** Search, filters and paging of GET /course-types; the CSV and bulk endpoints are gone. */
describe('Course types list (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let alpha: string;

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    const types = ds.getRepository(CourseType);
    alpha = (
      await types.save({
        code: 'E2E-KT-A',
        name: 'Älpli Grundkurs',
        kind: 'uk',
        durationDays: 2,
        languages: ['de', 'fr'],
        maxParticipants: 12,
      })
    ).id;
    await types.save({
      code: 'E2E-KT-B',
      name: 'Beta Stapler',
      kind: 'adult',
      durationDays: 1,
      languages: ['de'],
      maxParticipants: 8,
    });
    await ds.getRepository(CurriculumModule).save({
      track: 'efz',
      courseTypeId: alpha,
      semester: 1,
      sequence: 9901,
    });
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(
      `DELETE FROM "curriculum_module" WHERE course_type_id IN (SELECT id FROM "course_type" WHERE code LIKE 'E2E-KT-%')`,
    );
    await ds.query(`DELETE FROM "course_type" WHERE code LIKE 'E2E-KT-%'`);
  }

  const api = () => request(app.getHttpServer());
  const codes = async (query: string) =>
    (
      await api().get(`/course-types?${query}`).set(asPlanner).expect(200)
    ).body.map((t: Row) => t.code);

  it('searches ignoring accents and filters by kind, language and Bildungsplan track', async () => {
    expect(await codes('q=alpli%20e2e-kt')).toEqual(['E2E-KT-A']);
    expect(await codes('q=E2E-KT-&kind=adult')).toEqual(['E2E-KT-B']);
    expect(await codes('q=E2E-KT-&language=fr')).toEqual(['E2E-KT-A']);
    expect(await codes('q=E2E-KT-&track=efz')).toEqual(['E2E-KT-A']);
    expect(await codes('q=E2E-KT-&track=eba')).toEqual([]);
    expect(await codes('q=E2E-KT-&track=none')).toEqual(['E2E-KT-B']);
  });

  it('pages and sorts with X-Total-Count', async () => {
    const paged = await api()
      .get('/course-types?q=E2E-KT-&page=1&pageSize=1&sort=duration&dir=desc')
      .set(asPlanner)
      .expect(200);
    expect(paged.headers['x-total-count']).toBe('2');
    expect(paged.body.map((t: Row) => t.code)).toEqual(['E2E-KT-A']);
  });

  it('has no CSV or bulk endpoints any more', async () => {
    await api().get('/course-types/export.csv').set(asPlanner).expect(404);
    await api().post('/course-types/bulk').set(asPlanner).send({}).expect(404);
  });

  it('refuses to delete a type that is in the Bildungsplan', async () => {
    const res = await api()
      .delete(`/course-types/${alpha}`)
      .set(asPlanner)
      .expect(409);
    expect(res.body.message).toContain('wird noch verwendet');
  });
});
