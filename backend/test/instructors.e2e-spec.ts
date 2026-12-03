import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { Qualification } from '../src/instructors/qualification.entity.js';
import { Location } from '../src/locations/location.entity.js';
import { asInstructor, asPlanner, createTestApp } from './create-app.js';

/** Today (UTC, like the service) plus `days`, as YYYY-MM-DD. */
function daysFromToday(days: number): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + days),
  )
    .toISOString()
    .slice(0, 10);
}

/** Today (UTC) plus `years`, as YYYY-MM-DD. */
function yearsFromToday(years: number): string {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear() + years, now.getUTCMonth(), now.getUTCDate()),
  )
    .toISOString()
    .slice(0, 10);
}

/** YYYY-MM-DD as DD.MM.YYYY. */
const swiss = (iso: string) => iso.split('-').reverse().join('.');

// Test files run in parallel: this file prefixes its rows with E2EI.
describe('Instructors (e2e)', () => {
  let app: INestApplication<App>;
  let ds: DataSource;
  let locationId: string;
  let otherLocationId: string;
  let staplerId: string;
  let kranId: string;
  const api = () => request(app.getHttpServer());

  const base = () => ({
    firstName: 'Ida',
    lastName: 'E2EI Test',
    email: 'ida@e2ei.test',
    employmentType: 'employee',
    locationIds: [locationId],
    languages: ['de', 'fr'],
  });

  beforeAll(async () => {
    app = await createTestApp();
    ds = app.get(DataSource);
    await cleanup();
    locationId = (
      await ds.getRepository(Location).save({
        code: 'E2EI-LOC',
        name: 'E2EI Ort',
        kind: 'training_centre',
        languageRegion: 'de',
      })
    ).id;
    otherLocationId = (
      await ds.getRepository(Location).save({
        code: 'E2EI-LOC2',
        name: 'E2EI Zweitort',
        kind: 'training_centre',
        languageRegion: 'de',
      })
    ).id;
    staplerId = (
      await ds
        .getRepository(Qualification)
        .save({ name: 'E2EI Stapler', validityYears: 2 })
    ).id;
    kranId = (await ds.getRepository(Qualification).save({ name: 'E2EI Kran' }))
      .id;
  });

  afterAll(async () => {
    await cleanup();
    await app.close();
  });

  async function cleanup(): Promise<void> {
    await ds.query(`DELETE FROM "instructor" WHERE last_name LIKE 'E2EI%'`);
    await ds.query(`DELETE FROM "qualification" WHERE name LIKE 'E2EI %'`);
    await ds.query(`DELETE FROM "location" WHERE code LIKE 'E2EI-LOC%'`);
  }

  it('enforces the role policy and validates the body', async () => {
    await api().post('/instructors').set(asInstructor).send(base()).expect(403);

    const res = await api()
      .post('/instructors')
      .set(asPlanner)
      .send({ ...base(), languages: [], locationIds: ['nope'], email: 'x' })
      .expect(400);
    expect(res.body.errors).toEqual(
      expect.arrayContaining([
        { field: 'languages', message: 'Mindestens ein Eintrag.' },
        expect.objectContaining({ field: 'locationIds' }),
        { field: 'email', message: 'Ungültige E-Mail-Adresse.' },
      ]),
    );

    const unknownLocation = await api()
      .post('/instructors')
      .set(asPlanner)
      .send({
        ...base(),
        locationIds: [locationId, '00000000-0000-0000-0000-000000000000'],
      })
      .expect(400);
    expect(unknownLocation.body.message).toBe('Unbekannter Standort.');
  });

  it('creates, filters, updates and deletes an instructor with qualifications', async () => {
    const created = await api()
      .post('/instructors')
      .set(asPlanner)
      .send(base())
      .expect(201);
    const id: string = created.body.id;
    expect(created.body).toMatchObject({
      firstName: 'Ida',
      lastName: 'E2EI Test',
      status: 'active',
      homeLocation: { code: 'E2EI-LOC', name: 'E2EI Ort' },
      locations: [{ id: locationId, code: 'E2EI-LOC', name: 'E2EI Ort' }],
      qualifications: [],
      availabilities: [],
    });
    expect(created.body).not.toHaveProperty('skills');
    expect(created.body).not.toHaveProperty('certificates');

    // Without «gültig bis» a new qualification runs for its validity years.
    const withQualification = await api()
      .put(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .send({})
      .expect(200);
    expect(withQualification.body.qualifications).toEqual([
      {
        id: staplerId,
        name: 'E2EI Stapler',
        validityYears: 2,
        validUntil: yearsFromToday(2),
        status: 'valid',
        daysLeft: expect.any(Number),
      },
    ]);
    expect(withQualification.body.qualifications[0].daysLeft).toBeGreaterThan(
      700,
    );

    const unknown = await api()
      .put(
        `/instructors/${id}/qualifications/00000000-0000-0000-0000-000000000000`,
      )
      .set(asPlanner)
      .send({})
      .expect(400);
    expect(unknown.body.message).toBe('Unbekannte Qualifikation.');

    const byQualification = await api()
      .get(`/instructors?qualificationId=${staplerId}`)
      .set(asInstructor)
      .expect(200);
    expect(byQualification.body.map((i: { id: string }) => i.id)).toEqual([id]);
    // The row lists the qualifications by name only.
    expect(byQualification.body[0].qualifications).toEqual([
      { id: staplerId, name: 'E2EI Stapler' },
    ]);
    const byLanguage = await api()
      .get(`/instructors?language=fr&q=e2ei`)
      .set(asInstructor)
      .expect(200);
    expect(byLanguage.body.map((i: { id: string }) => i.id)).toEqual([id]);
    const byOtherLanguage = await api()
      .get(`/instructors?language=it&q=e2ei`)
      .set(asInstructor)
      .expect(200);
    expect(byOtherLanguage.body).toEqual([]);
    await api().get('/instructors?language=xx').set(asInstructor).expect(400);

    const updated = await api()
      .patch(`/instructors/${id}`)
      .set(asPlanner)
      .send({
        employmentType: 'freelancer',
        languages: ['de'],
        // The Zweitort first: it becomes the Heimstandort.
        locationIds: [otherLocationId, locationId],
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      employmentType: 'freelancer',
      languages: ['de'],
      homeLocation: { id: otherLocationId },
      locations: [{ id: otherLocationId }, { id: locationId }],
    });
    // The Standort filter finds every Einsatzstandort, not only the first.
    const byLocation = await api()
      .get(`/instructors?locationId=${locationId}&q=e2ei`)
      .set(asPlanner)
      .expect(200);
    expect(byLocation.body.map((i: { id: string }) => i.id)).toEqual([id]);
    // Dropped fields are refused, not ignored.
    await api()
      .patch(`/instructors/${id}`)
      .set(asPlanner)
      .send({ weeklyHours: 20 })
      .expect(400);

    // A new «gültig bis» within the warning lead: «läuft ab».
    const soon = daysFromToday(30);
    const changed = await api()
      .put(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .send({ validUntil: soon })
      .expect(200);
    expect(changed.body.qualifications[0]).toMatchObject({
      validUntil: soon,
      status: 'expiring',
      daysLeft: 30,
    });

    await api()
      .delete(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .expect(204);
    await api()
      .delete(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .expect(404);
    const removed = await api()
      .get(`/instructors/${id}`)
      .set(asPlanner)
      .expect(200);
    expect(removed.body.qualifications).toEqual([]);

    // Verlauf, newest first, for writers only; the refused calls above wrote nothing.
    await api().get(`/instructors/${id}/history`).set(asInstructor).expect(403);
    const history = await api()
      .get(`/instructors/${id}/history`)
      .set(asPlanner)
      .expect(200);
    expect(
      history.body.map((e: { kind: string; action: string }) => [
        e.kind,
        e.action,
      ]),
    ).toEqual([
      ['qualification', 'remove_qualification'],
      ['qualification', 'set_qualification'],
      ['instructor', 'update'],
      ['qualification', 'set_qualification'],
      ['instructor', 'create'],
    ]);
    expect(history.body.map((e: { summary: string }) => e.summary)).toEqual([
      'hat «Ida E2EI Test» die Qualifikation «E2EI Stapler» entfernt',
      `hat Qualifikation «E2EI Stapler» von «Ida E2EI Test» geändert (gültig bis ${swiss(soon)})`,
      'hat Ausbilder «Ida E2EI Test» geändert',
      `hat «Ida E2EI Test» die Qualifikation «E2EI Stapler» gegeben (gültig bis ${swiss(yearsFromToday(2))})`,
      'hat Ausbilder «Ida E2EI Test» angelegt',
    ]);
    expect(history.body[0].changes).toEqual([]);
    expect(history.body[1].changes).toEqual([]);
    expect(history.body[2].changes).toEqual([
      { label: 'Anstellung', before: 'Angestellt', after: 'Freelancer' },
      {
        label: 'Einsatzstandorte',
        before: 'E2EI Ort',
        after: 'E2EI Zweitort, E2EI Ort',
      },
      { label: 'Sprachen', before: 'Deutsch, Französisch', after: 'Deutsch' },
    ]);
    expect(history.body[4].changes).toEqual(
      expect.arrayContaining([
        { label: 'Name', before: null, after: 'Ida E2EI Test' },
        { label: 'Einsatzstandorte', before: null, after: 'E2EI Ort' },
      ]),
    );

    await api().delete(`/instructors/${id}`).set(asPlanner).expect(204);
    await api().get(`/instructors/${id}`).set(asPlanner).expect(404);
  });

  it('manages qualifications with a derived status', async () => {
    const instructor = await api()
      .post('/instructors')
      .set(asPlanner)
      .send(base())
      .expect(201);
    const id: string = instructor.body.id;

    await api()
      .put(`/instructors/${id}/qualifications/${kranId}`)
      .set(asInstructor)
      .send({})
      .expect(403);
    await api()
      .put(
        `/instructors/00000000-0000-0000-0000-000000000000/qualifications/${kranId}`,
      )
      .set(asPlanner)
      .send({})
      .expect(404);

    // Without validity years a new qualification does not expire.
    const unlimited = await api()
      .put(`/instructors/${id}/qualifications/${kranId}`)
      .set(asPlanner)
      .send({})
      .expect(200);
    expect(unlimited.body.qualifications).toEqual([
      {
        id: kranId,
        name: 'E2EI Kran',
        validityYears: null,
        validUntil: null,
        status: 'valid',
        daysLeft: null,
      },
    ]);

    const expired = await api()
      .put(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .send({ validUntil: '2020-01-15' })
      .expect(200);
    expect(
      expired.body.qualifications.find(
        (q: { id: string }) => q.id === staplerId,
      ),
    ).toMatchObject({ validUntil: '2020-01-15', status: 'expired' });

    // Absent on one already held: «gültig bis» stays.
    const kept = await api()
      .put(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .send({})
      .expect(200);
    expect(
      kept.body.qualifications.find((q: { id: string }) => q.id === staplerId),
    ).toMatchObject({ validUntil: '2020-01-15', status: 'expired' });

    const badDate = await api()
      .put(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .send({ validUntil: '15.01.2026' })
      .expect(400);
    expect(badDate.body.errors).toEqual([
      { field: 'validUntil', message: 'Ungültiges Datum.' },
    ]);

    // Sorted by name.
    const detail = await api()
      .get(`/instructors/${id}`)
      .set(asInstructor)
      .expect(200);
    expect(
      detail.body.qualifications.map((q: { name: string; status: string }) => [
        q.name,
        q.status,
      ]),
    ).toEqual([
      ['E2EI Kran', 'valid'],
      ['E2EI Stapler', 'expired'],
    ]);

    // Held by an Ausbilder: the qualification cannot be deleted.
    await api()
      .delete(`/qualifications/${staplerId}`)
      .set(asPlanner)
      .expect(409);

    const cleared = await api()
      .put(`/instructors/${id}/qualifications/${staplerId}`)
      .set(asPlanner)
      .send({ validUntil: null })
      .expect(200);
    expect(
      cleared.body.qualifications.find(
        (q: { id: string }) => q.id === staplerId,
      ),
    ).toMatchObject({ validUntil: null, status: 'valid', daysLeft: null });

    await api()
      .delete(`/instructors/${id}/qualifications/${kranId}`)
      .set(asInstructor)
      .expect(403);
    await api().delete(`/instructors/${id}`).set(asPlanner).expect(204);
  });

  it('manages availabilities with the approval flow', async () => {
    const instructor = await api()
      .post('/instructors')
      .set(asPlanner)
      .send(base())
      .expect(201);
    const id: string = instructor.body.id;

    const vacation = await api()
      .post(`/instructors/${id}/availabilities`)
      .set(asPlanner)
      .send({ startsOn: '2026-11-02', endsOn: '2026-11-06', kind: 'vacation' })
      .expect(201);
    expect(vacation.body.status).toBe('requested');
    expect(vacation.body).not.toHaveProperty('source');

    const training = await api()
      .post(`/instructors/${id}/availabilities`)
      .set(asPlanner)
      .send({ startsOn: '2026-12-01', endsOn: '2026-12-01', kind: 'training' })
      .expect(201);
    expect(training.body.status).toBe('approved');

    const backwards = await api()
      .post(`/instructors/${id}/availabilities`)
      .set(asPlanner)
      .send({ startsOn: '2026-12-05', endsOn: '2026-12-01', kind: 'sick' })
      .expect(400);
    expect(backwards.body.message).toBe(
      'Das Enddatum liegt vor dem Startdatum.',
    );

    const approved = await api()
      .post(`/availabilities/${vacation.body.id}/approve`)
      .set(asPlanner)
      .expect(200);
    expect(approved.body.status).toBe('approved');
    expect(approved.body.decidedByUserId).toBeTruthy();

    const again = await api()
      .post(`/availabilities/${vacation.body.id}/reject`)
      .set(asPlanner)
      .expect(409);
    expect(again.body.message).toBe('Der Antrag ist bereits entschieden.');

    const detail = await api()
      .get(`/instructors/${id}`)
      .set(asInstructor)
      .expect(200);
    expect(
      detail.body.availabilities.map((a: { startsOn: string }) => a.startsOn),
    ).toEqual(['2026-12-01', '2026-11-02']);

    await api()
      .delete(`/availabilities/${training.body.id}`)
      .set(asPlanner)
      .expect(204);
    await api().delete(`/instructors/${id}`).set(asPlanner).expect(204);
  });
});
