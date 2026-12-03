import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { DeviceType } from '../src/devices/device-type.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

// Test files run in parallel: this file prefixes its rows with E2ED.
describe('Devices (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let typeId: string;
  let locA: string;
  let locB: string;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    typeId = (
      await ds
        .getRepository(DeviceType)
        .save({ code: 'E2ED-DT', name: 'E2ED Typ' })
    ).id;
    const locations = ds.getRepository(Location);
    locA = (
      await locations.save({
        code: 'E2ED-A',
        name: 'E2ED Alpha',
        languageRegion: 'de',
      })
    ).id;
    locB = (
      await locations.save({
        code: 'E2ED-B',
        name: 'E2ED Beta',
        languageRegion: 'de',
      })
    ).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(
      `DELETE FROM "device" WHERE location_id IN (SELECT id FROM "location" WHERE code LIKE 'E2ED-%')`,
    );
    await ds.query(`DELETE FROM "device_type" WHERE code = 'E2ED-DT'`);
    await ds.query(`DELETE FROM "location" WHERE code LIKE 'E2ED-%'`);
  }

  it('creates, lists by Standort, updates and deletes a device', async () => {
    await api()
      .post('/devices')
      .set(asInstructor)
      .send({ deviceTypeId: typeId, locationId: locA })
      .expect(403);

    const created = await api()
      .post('/devices')
      .set(asPlanner)
      .send({
        deviceTypeId: typeId,
        locationId: locA,
        internalNumber: ' 5 ',
        model: 'Linde R10B-01',
        lithiumIon: true,
      })
      .expect(201);
    const id: string = created.body.id;
    expect(created.body).toEqual({
      id,
      deviceType: { id: typeId, code: 'E2ED-DT', name: 'E2ED Typ' },
      location: { id: locA, code: 'E2ED-A', name: 'E2ED Alpha' },
      internalNumber: '5',
      model: 'Linde R10B-01',
      lithiumIon: true,
    });
    const second = await api()
      .post('/devices')
      .set(asPlanner)
      .send({ deviceTypeId: typeId, locationId: locA, internalNumber: '12' })
      .expect(201);
    expect(second.body).toMatchObject({ model: null, lithiumIon: false });

    // Numbers sort numerically: 5 before 12.
    const atA = await api()
      .get(`/devices?locationId=${locA}`)
      .set(asInstructor)
      .expect(200);
    expect(atA.body.map((d: { id: string }) => d.id)).toEqual([
      id,
      second.body.id,
    ]);

    const moved = await api()
      .patch(`/devices/${id}`)
      .set(asPlanner)
      .send({ locationId: locB, model: '' })
      .expect(200);
    expect(moved.body).toMatchObject({
      location: { code: 'E2ED-B' },
      model: null,
      internalNumber: '5',
    });
    const atB = await api()
      .get(`/devices?locationId=${locB}`)
      .set(asInstructor)
      .expect(200);
    expect(atB.body.map((d: { id: string }) => d.id)).toEqual([id]);

    const unknownType = await api()
      .post('/devices')
      .set(asPlanner)
      .send({
        deviceTypeId: '00000000-0000-0000-0000-000000000000',
        locationId: locA,
      })
      .expect(400);
    expect(unknownType.body.message).toBe('Unbekannter Gerätetyp.');

    const types = await api()
      .get('/device-types?q=E2ED-DT')
      .set(asInstructor)
      .expect(200);
    expect(types.body[0].deviceCount).toBe(2);

    await api().delete(`/devices/${id}`).set(asPlanner).expect(204);
    await api().get(`/devices/${id}`).set(asPlanner).expect(404);
  });
});
