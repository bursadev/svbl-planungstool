import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

/** Search of the Qualifikationen; bulk delete of the Gerätetypen (neither has CSV). */
describe('Catalogs search and bulk (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    // Qualification links go with their device type (ON DELETE CASCADE).
    await ds.query(`DELETE FROM "device_type" WHERE code LIKE 'E2E-KAT-%'`);
    await ds.query(`DELETE FROM "qualification" WHERE name LIKE 'E2E-KAT %'`);
  }

  const api = () => request(app.getHttpServer());
  describe('qualifications', () => {
    it('searches ignoring accents and pages, without archiving', async () => {
      for (const body of [
        { name: 'E2E-KAT Kran', validityYears: 3 },
        { name: 'E2E-KAT Hebebühne' },
      ]) {
        await api()
          .post('/qualifications')
          .set(asPlanner)
          .send(body)
          .expect(201);
      }

      const found = await api()
        .get('/qualifications?q=e2e-kat%20hebebuhne')
        .set(asPlanner)
        .expect(200);
      expect(found.body.map((q: { name: string }) => q.name)).toEqual([
        'E2E-KAT Hebebühne',
      ]);
      expect(found.headers['x-total-count']).toBe('1');

      const paged = await api()
        .get('/qualifications?q=E2E-KAT&page=1&pageSize=1&sort=name&dir=desc')
        .set(asPlanner)
        .expect(200);
      expect(paged.headers['x-total-count']).toBe('2');
      expect(paged.body.map((q: { name: string }) => q.name)).toEqual([
        'E2E-KAT Kran',
      ]);

      // No archiving: the archive scope is ignored.
      const archived = await api()
        .get('/qualifications?q=E2E-KAT&archive=archived')
        .set(asPlanner)
        .expect(200);
      expect(archived.body).toHaveLength(2);
      await api()
        .patch(`/qualifications/${paged.body[0].id}`)
        .set(asPlanner)
        .send({ active: false })
        .expect(400);
    });

    it('has no CSV or bulk endpoints', async () => {
      await api().get('/qualifications/export.csv').set(asPlanner).expect(404);
      await api()
        .post('/qualifications/bulk')
        .set(asPlanner)
        .send({ action: 'archive', ids: [] })
        .expect(404);
    });
  });

  describe('device types', () => {
    it('has no CSV endpoints; types with qualifications are entered one by one', async () => {
      for (const path of ['export.csv', 'import-template.csv']) {
        await api().get(`/device-types/${path}`).set(asPlanner).expect(404);
      }
      await api()
        .post('/device-types/import')
        .set(asPlanner)
        .send({ csv: 'Code;Name' })
        .expect(404);

      const [kran] = await ds.query(
        `SELECT id FROM qualification WHERE name = 'E2E-KAT Kran'`,
      );
      for (const [code, name] of [
        ['E2E-KAT-DT1', 'Stapler Test'],
        ['E2E-KAT-DT2', 'Kran Test'],
      ]) {
        await api()
          .post('/device-types')
          .set(asPlanner)
          .send({ code, name })
          .expect(201);
      }
      const [dt1] = await ds.query(
        `SELECT id FROM device_type WHERE code = 'E2E-KAT-DT1'`,
      );
      await api()
        .put(`/device-types/${dt1.id}/qualifications`)
        .set(asPlanner)
        .send({ qualificationIds: [kran.id] })
        .expect(200);
      const list = await api()
        .get('/device-types?q=E2E-KAT-DT1')
        .set(asPlanner)
        .expect(200);
      expect(
        list.body[0].qualifications.map((q: { name: string }) => q.name),
      ).toEqual(['E2E-KAT Kran']);
    });

    it('deletes in bulk; referenced qualifications refuse deletion until then', async () => {
      const [kran] = await ds.query(
        `SELECT id FROM qualification WHERE name = 'E2E-KAT Kran'`,
      );
      await api()
        .delete(`/qualifications/${kran.id}`)
        .set(asPlanner)
        .expect(409);

      const types: { id: string }[] = await ds.query(
        `SELECT id FROM device_type WHERE code LIKE 'E2E-KAT-%'`,
      );
      await api()
        .post('/device-types/bulk')
        .set(asInstructor)
        .send({ action: 'delete', ids: types.map((t) => t.id) })
        .expect(403);
      const deleted = await api()
        .post('/device-types/bulk')
        .set(asPlanner)
        .send({ action: 'delete', ids: types.map((t) => t.id) })
        .expect(200);
      expect(deleted.body.failed).toEqual([]);
      expect(deleted.body.succeeded).toHaveLength(2);

      // Without the device types nothing references the qualification any more.
      await api()
        .delete(`/qualifications/${kran.id}`)
        .set(asPlanner)
        .expect(204);
    });
  });
});
