import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { VocationalSchool } from '../src/apprentices/vocational-school.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asPlanner, createTestApp } from './create-app.js';

/**
 * Search, filters, sorting and archive scope of /vocational-schools; no CSV
 * export, import or bulk actions. Rows are prefixed E2E-BS-S.
 */
describe('Vocational schools list (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let locationId: string;
  const ids: string[] = [];

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    locationId = (
      await ds.getRepository(Location).save({
        code: 'E2E-BS-SLOC',
        name: 'E2E-BS-S Zentrum',
        kind: 'training_centre',
        languageRegion: 'de',
      })
    ).id;
    for (const [name, language] of [
      ['E2E-BS-S Älpli Schule', 'de'],
      ['E2E-BS-S Beta', 'it'],
    ] as const) {
      const school = await ds.getRepository(VocationalSchool).save({
        name,
        language: language as VocationalSchool['language'],
        nearestLocationId: locationId,
      });
      ids.push(school.id);
    }
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(
      `DELETE FROM "vocational_school" WHERE name LIKE 'E2E-BS-S%'`,
    );
    await ds.query(`DELETE FROM "location" WHERE code LIKE 'E2E-BS-S%'`);
  }

  const api = () => request(app.getHttpServer());
  const names = (body: { name: string }[]) => body.map((s) => s.name);

  it('has no CSV export, import or bulk actions', async () => {
    // The fixed paths are gone, so they reach `:id`, which wants a UUID.
    for (const path of ['export.csv', 'import-template.csv']) {
      await api().get(`/vocational-schools/${path}`).set(asPlanner).expect(404);
    }
    await api()
      .post('/vocational-schools/bulk')
      .set(asPlanner)
      .send({ action: 'delete', ids })
      .expect(404);
    await api()
      .post('/vocational-schools/import')
      .set(asPlanner)
      .send({ csv: 'x' })
      .expect(404);
  });

  it('searches ignoring accents and filters by language and ÜK-Standort', async () => {
    const res = await api()
      .get('/vocational-schools?q=alpli%20schule')
      .set(asPlanner)
      .expect(200);
    expect(names(res.body)).toEqual(['E2E-BS-S Älpli Schule']);
    expect(res.headers['x-total-count']).toBe('1');

    const italian = await api()
      .get(
        `/vocational-schools?q=E2E-BS-S&language=it&nearestLocationId=${locationId}`,
      )
      .set(asPlanner)
      .expect(200);
    expect(names(italian.body)).toEqual(['E2E-BS-S Beta']);

    const asc = await api()
      .get('/vocational-schools?q=E2E-BS-S&sort=name')
      .set(asPlanner)
      .expect(200);
    const desc = await api()
      .get('/vocational-schools?q=E2E-BS-S&sort=name&dir=desc')
      .set(asPlanner)
      .expect(200);
    expect(names(asc.body)).toHaveLength(2);
    expect(names(desc.body)).toEqual(names(asc.body).reverse());
  });

  it('filters by archive scope', async () => {
    await api()
      .patch(`/vocational-schools/${ids[0]}`)
      .set(asPlanner)
      .send({ active: false })
      .expect(200);
    const active = await api()
      .get('/vocational-schools?q=E2E-BS-S&archive=active')
      .set(asPlanner)
      .expect(200);
    expect(names(active.body)).toEqual(['E2E-BS-S Beta']);
    const archived = await api()
      .get('/vocational-schools?q=E2E-BS-S&archive=archived')
      .set(asPlanner)
      .expect(200);
    expect(names(archived.body)).toEqual(['E2E-BS-S Älpli Schule']);
    const all = await api()
      .get('/vocational-schools?q=E2E-BS-S&archive=all')
      .set(asPlanner)
      .expect(200);
    expect(all.body).toHaveLength(2);
  });
});
