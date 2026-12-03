import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

// Test files run in parallel: every file uses its own prefix (here E2EC) for the rows it creates.
describe('Catalogs (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  const api = () => request(app.getHttpServer());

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
    // Their qualification links go with the device type (ON DELETE CASCADE).
    await ds.query(`DELETE FROM "device_type" WHERE code LIKE 'E2EC-%'`);
    await ds.query(`DELETE FROM "qualification" WHERE name LIKE 'E2EC %'`);
  }

  describe('qualifications', () => {
    it('is read-only for instructors and writable for planners', async () => {
      await api()
        .post('/qualifications')
        .set(asInstructor)
        .send({ name: 'E2EC Nope' })
        .expect(403);

      const created = await api()
        .post('/qualifications')
        .set(asPlanner)
        .send({ name: 'E2EC Kran', validityYears: 3 })
        .expect(201);
      expect(created.body).toMatchObject({
        name: 'E2EC Kran',
        validityYears: 3,
        active: true,
      });

      const list = await api()
        .get('/qualifications')
        .set(asInstructor)
        .expect(200);
      expect(list.body.map((q: { name: string }) => q.name)).toContain(
        'E2EC Kran',
      );

      await api()
        .post('/qualifications')
        .set(asPlanner)
        .send({ name: 'E2EC Kran' })
        .expect(409);

      const updated = await api()
        .patch(`/qualifications/${created.body.id}`)
        .set(asPlanner)
        .send({ validityYears: null, active: false })
        .expect(200);
      expect(updated.body).toMatchObject({
        validityYears: null,
        active: false,
      });

      await api()
        .delete(`/qualifications/${created.body.id}`)
        .set(asInstructor)
        .expect(403);
      await api()
        .delete(`/qualifications/${created.body.id}`)
        .set(asPlanner)
        .expect(204);
      await api()
        .patch(`/qualifications/${created.body.id}`)
        .set(asPlanner)
        .send({ name: 'x' })
        .expect(404);
    });

    it('validates name and validity years', async () => {
      const res = await api()
        .post('/qualifications')
        .set(asPlanner)
        .send({ name: '' })
        .expect(400);
      expect(res.body.errors).toEqual([
        { field: 'name', message: 'Pflichtfeld.' },
      ]);

      const bad = await api()
        .post('/qualifications')
        .set(asPlanner)
        .send({ name: 'E2EC Null', validityYears: 0 })
        .expect(400);
      expect(bad.body.errors).toEqual([
        { field: 'validityYears', message: 'Wert ausserhalb des Bereichs.' },
      ]);
    });
  });

  describe('device types', () => {
    it('manages the type and its qualifications', async () => {
      const hub = await api()
        .post('/qualifications')
        .set(asPlanner)
        .send({ name: 'E2EC Hubarbeit' })
        .expect(201);
      const ipaf = await api()
        .post('/qualifications')
        .set(asPlanner)
        .send({ name: 'E2EC IPAF', validityYears: 5 })
        .expect(201);

      const created = await api()
        .post('/device-types')
        .set(asPlanner)
        .send({ code: 'E2EC-DT', name: 'E2EC Gerät', category: 'crane' })
        .expect(201);
      expect(created.body.qualifications).toEqual([]);

      const set = await api()
        .put(`/device-types/${created.body.id}/qualifications`)
        .set(asPlanner)
        .send({ qualificationIds: [ipaf.body.id, hub.body.id, hub.body.id] })
        .expect(200);
      expect(set.body.qualifications).toEqual([
        { id: hub.body.id, name: 'E2EC Hubarbeit' },
        { id: ipaf.body.id, name: 'E2EC IPAF' },
      ]);

      const unknown = await api()
        .put(`/device-types/${created.body.id}/qualifications`)
        .set(asPlanner)
        .send({ qualificationIds: ['00000000-0000-0000-0000-000000000000'] })
        .expect(400);
      expect(unknown.body.message).toBe('Unbekannte Qualifikation.');

      // A qualification cannot be deleted while a device type needs it.
      const res = await api()
        .delete(`/qualifications/${hub.body.id}`)
        .set(asPlanner)
        .expect(409);
      expect(res.body.message).toBe(
        'Der Eintrag wird noch verwendet und kann nicht gelöscht werden.',
      );

      const list = await api()
        .get('/device-types')
        .set(asInstructor)
        .expect(200);
      expect(
        list.body.find((t: { code: string }) => t.code === 'E2EC-DT')
          .qualifications,
      ).toHaveLength(2);

      const cleared = await api()
        .put(`/device-types/${created.body.id}/qualifications`)
        .set(asPlanner)
        .send({ qualificationIds: [ipaf.body.id] })
        .expect(200);
      expect(cleared.body.qualifications).toEqual([
        { id: ipaf.body.id, name: 'E2EC IPAF' },
      ]);
      await api()
        .delete(`/qualifications/${hub.body.id}`)
        .set(asPlanner)
        .expect(204);

      await api()
        .delete(`/device-types/${created.body.id}`)
        .set(asPlanner)
        .expect(204);
      await api()
        .delete(`/qualifications/${ipaf.body.id}`)
        .set(asPlanner)
        .expect(204);
    });
  });
});
