import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { parseCsv } from '../src/common/csv.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

/** Archive filter and search of the Qualifikationen; CSV and bulk actions of the Gerätetypen. */
describe('Catalogs CSV and bulk (e2e)', () => {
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
  const importCsv = (path: string, body: string, dryRun: boolean) =>
    api()
      .post(`${path}/import?dryRun=${dryRun}`)
      .set(asPlanner)
      .send({ csv: body });

  describe('qualifications', () => {
    it('searches ignoring accents, pages and filters by archive scope', async () => {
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

      const [kran] = await ds.query(
        `SELECT id FROM qualification WHERE name = 'E2E-KAT Kran'`,
      );
      await api()
        .patch(`/qualifications/${kran.id}`)
        .set(asPlanner)
        .send({ active: false })
        .expect(200);
      const active = await api()
        .get('/qualifications?q=E2E-KAT&archive=active')
        .set(asPlanner)
        .expect(200);
      expect(active.body.map((q: { name: string }) => q.name)).toEqual([
        'E2E-KAT Hebebühne',
      ]);
      const archived = await api()
        .get('/qualifications?q=E2E-KAT&archive=archived')
        .set(asPlanner)
        .expect(200);
      expect(archived.body.map((q: { name: string }) => q.name)).toEqual([
        'E2E-KAT Kran',
      ]);
      const all = await api()
        .get('/qualifications?q=E2E-KAT')
        .set(asPlanner)
        .expect(200);
      expect(all.body).toHaveLength(2);

      // The dialog restores through PATCH.
      const restored = await api()
        .patch(`/qualifications/${kran.id}`)
        .set(asPlanner)
        .send({ active: true })
        .expect(200);
      expect(restored.body.active).toBe(true);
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
    const header = 'Code;Name;Kategorie;Aktiv;Qualifikationen';

    it('serves the template with the Qualifikationen column', async () => {
      const res = await api()
        .get('/device-types/import-template.csv')
        .set(asInstructor)
        .expect(200);
      expect(parseCsv(res.text)[0]).toEqual(header.split(';'));
    });

    it('resolves qualifications by name and reports unknown ones', async () => {
      const bad = await importCsv(
        '/device-types',
        [header, 'E2E-KAT-DT1;Stapler;Stapler;ja;E2E-KAT Nope'].join('\r\n'),
        true,
      ).expect(200);
      expect(bad.body.errors).toEqual([
        {
          line: 2,
          column: 'Qualifikationen',
          message: '«E2E-KAT Nope» nicht gefunden.',
        },
      ]);

      const body = [
        header,
        'E2E-KAT-DT1;Stapler Test;Stapler;ja;E2E-KAT Kran, e2e-kat hebebühne',
        'E2E-KAT-DT2;Kran Test;crane;ja;',
      ].join('\r\n');
      const real = await importCsv('/device-types', body, false).expect(200);
      expect(real.body).toMatchObject({
        written: true,
        created: 2,
        errors: [],
      });

      const list = await api()
        .get('/device-types?q=E2E-KAT-DT1')
        .set(asPlanner)
        .expect(200);
      expect(list.body).toHaveLength(1);
      expect(
        list.body[0].qualifications.map((q: { name: string }) => q.name),
      ).toEqual(['E2E-KAT Hebebühne', 'E2E-KAT Kran']);

      const exported = await api()
        .get('/device-types/export.csv?q=E2E-KAT')
        .set(asPlanner)
        .expect(200);
      expect(parseCsv(exported.text)[0]).toEqual(header.split(';'));
      const again = await importCsv(
        '/device-types',
        exported.text,
        false,
      ).expect(200);
      expect(again.body).toMatchObject({
        created: 0,
        updated: 0,
        unchanged: 2,
        errors: [],
      });

      // A missing column keeps the qualifications; an empty cell clears them.
      const renamed = await importCsv(
        '/device-types',
        'Code;Name\r\nE2E-KAT-DT1;Stapler Neu',
        false,
      ).expect(200);
      expect(renamed.body).toMatchObject({ updated: 1, errors: [] });
      const kept = await api()
        .get('/device-types?q=E2E-KAT-DT1')
        .set(asPlanner)
        .expect(200);
      expect(kept.body[0].qualifications).toHaveLength(2);

      const update = await importCsv(
        '/device-types',
        'Code;Qualifikationen\r\nE2E-KAT-DT1;E2E-KAT Kran',
        false,
      ).expect(200);
      expect(update.body).toMatchObject({
        updated: 1,
        written: true,
        errors: [],
      });
      const after = await api()
        .get('/device-types?q=E2E-KAT-DT1')
        .set(asPlanner)
        .expect(200);
      expect(
        after.body[0].qualifications.map((q: { name: string }) => q.name),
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
