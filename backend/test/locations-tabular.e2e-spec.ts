import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Language } from '../src/database/enums.js';
import { Location } from '../src/locations/location.entity.js';
import { asPlanner, createTestApp } from './create-app.js';

/** Search, sorting, paging, filters and archive scope of GET /locations; CSV and bulk are gone. */
describe('Locations list (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    await ds.getRepository(Location).save([
      {
        code: 'E2E-TAB-A',
        name: 'Älpli',
        languageRegion: Language.De,
        hostsUk: true,
      },
      {
        code: 'E2E-TAB-B',
        name: 'Beta',
        languageRegion: Language.Fr,
        hostsUk: false,
      },
    ]);
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(`DELETE FROM "location" WHERE code LIKE 'E2E-TAB-%'`);
  }

  const api = () => request(app.getHttpServer());
  const codes = (body: { code: string }[]) => body.map((l) => l.code);

  it('searches code and name word by word ignoring accents and pages with X-Total-Count', async () => {
    const res = await api()
      .get('/locations?q=alpli%20e2e-tab')
      .set(asPlanner)
      .expect(200);
    expect(codes(res.body)).toEqual(['E2E-TAB-A']);

    // Umlauts sort like the alphabet, not after «Z» (the database collation is byte order).
    const byName = await api()
      .get('/locations?q=E2E-TAB&sort=name')
      .set(asPlanner)
      .expect(200);
    expect(byName.body.map((l: { name: string }) => l.name)).toEqual([
      'Älpli',
      'Beta',
    ]);

    const paged = await api()
      .get('/locations?q=E2E-TAB&page=1&pageSize=1&sort=code&dir=desc')
      .set(asPlanner)
      .expect(200);
    expect(paged.headers['x-total-count']).toBe('2');
    expect(codes(paged.body)).toEqual(['E2E-TAB-B']);
  });

  it('filters by language region and ÜK', async () => {
    const fr = await api()
      .get('/locations?q=E2E-TAB&languageRegion=fr')
      .set(asPlanner)
      .expect(200);
    expect(codes(fr.body)).toEqual(['E2E-TAB-B']);

    const uk = await api()
      .get('/locations?q=E2E-TAB&hostsUk=true')
      .set(asPlanner)
      .expect(200);
    expect(codes(uk.body)).toEqual(['E2E-TAB-A']);
  });

  it('filters by archive scope', async () => {
    const [a] = await ds.query(
      `SELECT id FROM location WHERE code = 'E2E-TAB-A'`,
    );
    await api()
      .patch(`/locations/${a.id}`)
      .set(asPlanner)
      .send({ active: false })
      .expect(200);

    const active = await api()
      .get('/locations?q=E2E-TAB&archive=active')
      .set(asPlanner)
      .expect(200);
    expect(codes(active.body)).toEqual(['E2E-TAB-B']);
    const archived = await api()
      .get('/locations?q=E2E-TAB&archive=archived')
      .set(asPlanner)
      .expect(200);
    expect(codes(archived.body)).toEqual(['E2E-TAB-A']);
    const all = await api()
      .get('/locations?q=E2E-TAB&archive=all&sort=code')
      .set(asPlanner)
      .expect(200);
    expect(codes(all.body)).toEqual(['E2E-TAB-A', 'E2E-TAB-B']);
  });

  it('no longer serves CSV, import or bulk endpoints', async () => {
    // `:id` takes a UUID, so the former CSV paths fall through to it and miss.
    for (const path of [
      '/locations/export.csv',
      '/locations/import-template.csv',
      '/locations/cantons',
    ]) {
      await api().get(path).set(asPlanner).expect(404);
    }
    await api()
      .post('/locations/import?dryRun=true')
      .set(asPlanner)
      .send({ csv: 'Code;Name' })
      .expect(404);
    await api()
      .post('/locations/bulk')
      .set(asPlanner)
      .send({ action: 'archive', ids: [] })
      .expect(404);
  });
});
