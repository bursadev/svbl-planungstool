import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { InstructorQualification } from '../src/instructors/instructor-qualification.entity.js';
import { Instructor } from '../src/instructors/instructor.entity.js';
import { Qualification } from '../src/instructors/qualification.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asPlanner, createTestApp } from './create-app.js';

/**
 * Search, filters, sorting, paging and archive scope of /instructors; no CSV
 * export, import or bulk actions. Rows are prefixed E2E-AUS.
 */
describe('Instructors list (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let staplerId: string;
  let kranId: string;
  let ida: string;
  let luc: string;

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    const location = await ds.getRepository(Location).save({
      code: 'E2E-AUS-LOC',
      name: 'E2E-AUS Zürich Ort',
      kind: 'training_centre',
      languageRegion: 'de',
    });
    staplerId = (
      await ds
        .getRepository(Qualification)
        .save({ name: 'E2E-AUS Stapler', validityYears: 2 })
    ).id;
    kranId = (
      await ds.getRepository(Qualification).save({ name: 'E2E-AUS Kran' })
    ).id;
    const repo = ds.getRepository(Instructor);
    ida = (
      await repo.save({
        firstName: 'Ida',
        lastName: 'E2E-AUS Älpli',
        email: 'ida@e2e-aus.test',
        employmentType: 'employee',
        homeLocationId: location.id,
        languages: ['de', 'fr'],
      } as Partial<Instructor>)
    ).id;
    luc = (
      await repo.save({
        firstName: 'Luc',
        lastName: 'E2E-AUS Beta',
        employmentType: 'freelancer',
        homeLocationId: location.id,
        languages: ['fr'],
      } as Partial<Instructor>)
    ).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(`DELETE FROM "instructor" WHERE last_name LIKE 'E2E-AUS%'`);
    await ds.query(`DELETE FROM "qualification" WHERE name LIKE 'E2E-AUS %'`);
    await ds.query(`DELETE FROM "location" WHERE code = 'E2E-AUS-LOC'`);
  }

  const api = () => request(app.getHttpServer());
  const lastNames = (body: { lastName: string }[]) =>
    body.map((i) => i.lastName);

  it('has no CSV export, import or bulk actions', async () => {
    // The fixed paths are gone, so they reach `:id`, which wants a UUID.
    for (const path of ['export.csv', 'import-template.csv']) {
      await api().get(`/instructors/${path}`).set(asPlanner).expect(404);
    }
    await api()
      .post('/instructors/bulk')
      .set(asPlanner)
      .send({ action: 'archive', ids: [ida] })
      .expect(404);
    await api()
      .post('/instructors/import')
      .set(asPlanner)
      .send({ csv: 'x' })
      .expect(404);
  });

  it('searches word by word ignoring accents, sorts and pages with X-Total-Count', async () => {
    const res = await api()
      .get('/instructors?q=alpli%20ida')
      .set(asPlanner)
      .expect(200);
    expect(lastNames(res.body)).toEqual(['E2E-AUS Älpli']);
    const byLocation = await api()
      .get('/instructors?q=zurich%20ort')
      .set(asPlanner)
      .expect(200);
    expect(lastNames(byLocation.body).sort()).toEqual(
      ['E2E-AUS Beta', 'E2E-AUS Älpli'].sort(),
    );

    const paged = await api()
      .get('/instructors?q=E2E-AUS&page=1&pageSize=1&sort=name&dir=desc')
      .set(asPlanner)
      .expect(200);
    expect(paged.headers['x-total-count']).toBe('2');
    expect(lastNames(paged.body)).toEqual(['E2E-AUS Älpli']);
    const byEmployment = await api()
      .get('/instructors?q=E2E-AUS&sort=employmentType&dir=desc')
      .set(asPlanner)
      .expect(200);
    expect(lastNames(byEmployment.body)).toEqual([
      'E2E-AUS Beta',
      'E2E-AUS Älpli',
    ]);
  });

  it('filters by qualification and its status', async () => {
    const soon = new Date(Date.now() + 10 * 864e5).toISOString().slice(0, 10);
    await ds.getRepository(InstructorQualification).save([
      { instructorId: ida, qualificationId: staplerId, validUntil: soon },
      { instructorId: ida, qualificationId: kranId, validUntil: '2020-01-01' },
      { instructorId: luc, qualificationId: kranId, validUntil: null },
    ]);
    const query = async (params: string) =>
      lastNames(
        (
          await api()
            .get(`/instructors?q=E2E-AUS&${params}`)
            .set(asPlanner)
            .expect(200)
        ).body,
      ).sort();

    expect(await query(`qualificationId=${staplerId}`)).toEqual([
      'E2E-AUS Älpli',
    ]);
    expect((await query(`qualificationId=${kranId}`)).length).toBe(2);
    expect(await query('qualificationStatus=expiring')).toEqual([
      'E2E-AUS Älpli',
    ]);
    expect(await query('qualificationStatus=expired')).toEqual([
      'E2E-AUS Älpli',
    ]);
    expect(await query('qualificationStatus=valid')).toEqual(['E2E-AUS Beta']);
    // Both together have to match the same qualification.
    expect(
      await query(`qualificationId=${staplerId}&qualificationStatus=expiring`),
    ).toEqual(['E2E-AUS Älpli']);
    expect(
      await query(`qualificationId=${kranId}&qualificationStatus=expiring`),
    ).toEqual([]);
    expect(
      await query(`qualificationId=${kranId}&qualificationStatus=valid`),
    ).toEqual(['E2E-AUS Beta']);

    await api()
      .get('/instructors?qualificationStatus=soon')
      .set(asPlanner)
      .expect(400);
  });

  it('filters by archive scope', async () => {
    await api()
      .patch(`/instructors/${luc}`)
      .set(asPlanner)
      .send({ status: 'inactive' })
      .expect(200);
    const active = await api()
      .get('/instructors?q=E2E-AUS&archive=active')
      .set(asPlanner)
      .expect(200);
    expect(lastNames(active.body)).toEqual(['E2E-AUS Älpli']);
    const archived = await api()
      .get('/instructors?q=E2E-AUS&archive=archived')
      .set(asPlanner)
      .expect(200);
    expect(lastNames(archived.body)).toEqual(['E2E-AUS Beta']);
    // Without `archive` every row is listed (dropdowns elsewhere).
    const all = await api()
      .get('/instructors?q=E2E-AUS')
      .set(asPlanner)
      .expect(200);
    expect(all.body).toHaveLength(2);
  });
});
