import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Qualification } from '../src/instructors/qualification.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

/** The Prüfung of Stammdaten rows: one endpoint for every reviewable type, with audit entries. */
describe('Reviews (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let id: string;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await ds.query(
      `DELETE FROM "qualification" WHERE name = 'E2E-REV Stapler'`,
    );
    id = (
      await ds.getRepository(Qualification).save({ name: 'E2E-REV Stapler' })
    ).id;
  });

  afterAll(async () => {
    await ds.query(`DELETE FROM "audit_entry" WHERE entity_id = $1`, [id]);
    await ds.query(`DELETE FROM "qualification" WHERE id = $1`, [id]);
    await app.close();
  });

  it('starts unreviewed, is shown in the list, and moves between the states with a note', async () => {
    const initial = await api()
      .get(`/reviews/qualification/${id}`)
      .set(asInstructor)
      .expect(200);
    expect(initial.body).toMatchObject({
      label: 'E2E-REV Stapler',
      status: 'unreviewed',
      note: null,
      changedBy: null,
    });

    await api()
      .put(`/reviews/qualification/${id}`)
      .set(asInstructor)
      .send({ status: 'ok' })
      .expect(403);
    const missingNote = await api()
      .put(`/reviews/qualification/${id}`)
      .set(asPlanner)
      .send({ status: 'flagged', note: '  ' })
      .expect(400);
    expect(missingNote.body.message).toContain('notieren');

    const flagged = await api()
      .put(`/reviews/qualification/${id}`)
      .set(asPlanner)
      .send({ status: 'flagged', note: 'Gültigkeit prüfen' })
      .expect(200);
    expect(flagged.body).toMatchObject({
      status: 'flagged',
      note: 'Gültigkeit prüfen',
      changedBy: { id: expect.any(String) },
    });

    const list = await api()
      .get('/qualifications?q=E2E-REV')
      .set(asPlanner)
      .expect(200);
    expect(list.body[0].review).toMatchObject({
      status: 'flagged',
      note: 'Gültigkeit prüfen',
    });

    await api()
      .put(`/reviews/qualification/${id}`)
      .set(asPlanner)
      .send({ status: 'ok' })
      .expect(200);
    const history = await ds.query(
      `SELECT action, summary FROM audit_entry WHERE entity_id = $1 ORDER BY occurred_at`,
      [id],
    );
    expect(history.map((h: { summary: string }) => h.summary)).toEqual([
      'hat Qualifikation «E2E-REV Stapler» zur Prüfung markiert',
      'hat Qualifikation «E2E-REV Stapler» als geprüft markiert',
    ]);
  });

  it('refuses unknown types and ids', async () => {
    await api().get(`/reviews/planning_run/${id}`).set(asPlanner).expect(400);
    await api()
      .get('/reviews/qualification/00000000-0000-0000-0000-000000000000')
      .set(asPlanner)
      .expect(404);
  });
});
