import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { DeviceType } from '../src/devices/device-type.entity.js';
import { Qualification } from '../src/instructors/qualification.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

// Test files run in parallel: this file prefixes its rows with E2EK.
describe('Course types (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let qualificationId: string;
  let otherQualificationId: string;
  let deviceTypeId: string;
  const api = () => request(app.getHttpServer());

  const base = {
    code: 'E2EK-1',
    name: 'E2EK Grundkurs',
    kind: 'uk',
    durationDays: 2,
    languages: ['de', 'fr'],
    maxParticipants: 12,
  };

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    qualificationId = (
      await ds
        .getRepository(Qualification)
        .save({ name: 'E2EK Stapler', validityYears: 3 })
    ).id;
    otherQualificationId = (
      await ds.getRepository(Qualification).save({ name: 'E2EK Kran' })
    ).id;
    deviceTypeId = (
      await ds
        .getRepository(DeviceType)
        .save({ code: 'E2EK-DT', name: 'E2EK Gerät' })
    ).id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(`DELETE FROM "course_type" WHERE code LIKE 'E2EK-%'`);
    await ds.query(`DELETE FROM "device_type" WHERE code = 'E2EK-DT'`);
    await ds.query(`DELETE FROM "qualification" WHERE name LIKE 'E2EK %'`);
  }

  it('creates a course type, sets its requirements and deletes it', async () => {
    await api().post('/course-types').set(asInstructor).send(base).expect(403);

    const created = await api()
      .post('/course-types')
      .set(asPlanner)
      .send(base)
      .expect(201);
    const id: string = created.body.id;
    expect(created.body).toMatchObject({
      ...base,
      maySpanWeeks: false,
      requiredQualifications: [],
      requiredDevices: [],
      curriculumModule: null,
    });

    for (const removed of [
      'track',
      'weekdayRule',
      'description',
      'published',
      'active',
    ]) {
      expect(created.body).not.toHaveProperty(removed);
    }

    const withReqs = await api()
      .put(`/course-types/${id}/requirements`)
      .set(asPlanner)
      .send({
        qualificationIds: [qualificationId, otherQualificationId],
        devices: [{ deviceTypeId, quantity: 4 }],
      })
      .expect(200);
    expect(withReqs.body.requiredQualifications).toEqual([
      { id: otherQualificationId, name: 'E2EK Kran' },
      { id: qualificationId, name: 'E2EK Stapler' },
    ]);
    expect(withReqs.body).not.toHaveProperty('requiredSkills');
    expect(withReqs.body).not.toHaveProperty('requiredCertificates');
    expect(withReqs.body.requiredDevices).toEqual([
      {
        deviceType: { id: deviceTypeId, code: 'E2EK-DT', name: 'E2EK Gerät' },
        quantity: 4,
      },
    ]);

    const badQuantity = await api()
      .put(`/course-types/${id}/requirements`)
      .set(asPlanner)
      .send({
        qualificationIds: [],
        devices: [{ deviceTypeId, quantity: 0 }],
      })
      .expect(400);
    expect(badQuantity.body.errors).toEqual([
      { field: 'devices.0.quantity', message: 'Wert ausserhalb des Bereichs.' },
    ]);

    const unknownQualification = await api()
      .put(`/course-types/${id}/requirements`)
      .set(asPlanner)
      .send({
        qualificationIds: ['00000000-0000-0000-0000-000000000000'],
        devices: [],
      })
      .expect(400);
    expect(unknownQualification.body.message).toBe('Unbekannte Qualifikation.');

    // A required qualification cannot be deleted while the course type needs it.
    await api()
      .delete(`/qualifications/${qualificationId}`)
      .set(asPlanner)
      .expect(409);

    const list = await api().get('/course-types').set(asInstructor).expect(200);
    const listed = list.body.find((t: { id: string }) => t.id === id);
    expect(listed.requiredDevices).toHaveLength(1);
    expect(listed.requiredQualifications).toHaveLength(2);

    const minOverMax = await api()
      .patch(`/course-types/${id}`)
      .set(asPlanner)
      .send({ minParticipants: 20 })
      .expect(400);
    expect(minOverMax.body.message).toBe(
      'Die Mindestteilnehmerzahl liegt über dem Maximum.',
    );

    await api()
      .patch(`/course-types/${id}`)
      .set(asPlanner)
      .send({ minParticipants: 6 })
      .expect(200);
    await api().delete(`/course-types/${id}`).set(asPlanner).expect(204);
    await api().get(`/course-types/${id}`).set(asPlanner).expect(404);
  });

  it('saves the requirements together with the type, and refuses unknown ones before writing', async () => {
    const created = await api()
      .post('/course-types')
      .set(asPlanner)
      .send({
        ...base,
        code: 'E2EK-2',
        requirements: {
          qualificationIds: [qualificationId],
          devices: [{ deviceTypeId, quantity: 2 }],
        },
      })
      .expect(201);
    expect(created.body.requiredQualifications).toEqual([
      { id: qualificationId, name: 'E2EK Stapler' },
    ]);
    expect(created.body.requiredDevices).toEqual([
      expect.objectContaining({ quantity: 2 }),
    ]);

    // An edit without `requirements` keeps them; with them replaces them.
    const renamed = await api()
      .patch(`/course-types/${created.body.id}`)
      .set(asPlanner)
      .send({ name: 'E2EK Umbenannt' })
      .expect(200);
    expect(renamed.body.requiredQualifications).toHaveLength(1);
    const cleared = await api()
      .patch(`/course-types/${created.body.id}`)
      .set(asPlanner)
      .send({ requirements: { qualificationIds: [], devices: [] } })
      .expect(200);
    expect(cleared.body).toMatchObject({
      requiredQualifications: [],
      requiredDevices: [],
    });

    const unknown = await api()
      .post('/course-types')
      .set(asPlanner)
      .send({
        ...base,
        code: 'E2EK-3',
        requirements: {
          qualificationIds: ['00000000-0000-0000-0000-000000000000'],
          devices: [],
        },
      })
      .expect(400);
    expect(unknown.body.message).toBe('Unbekannte Qualifikation.');
    const none = await ds.query(
      `SELECT 1 FROM course_type WHERE code = 'E2EK-3'`,
    );
    expect(none).toHaveLength(0);
  });

  it('validates the body', async () => {
    const res = await api()
      .post('/course-types')
      .set(asPlanner)
      .send({
        ...base,
        code: '',
        durationDays: 0,
        languages: [],
        kind: 'party',
      })
      .expect(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        { field: 'code', message: 'Pflichtfeld.' },
        { field: 'durationDays', message: 'Wert ausserhalb des Bereichs.' },
        { field: 'languages', message: 'Mindestens ein Eintrag.' },
        { field: 'kind', message: 'Ungültiger Wert.' },
      ]),
    );
  });
});
