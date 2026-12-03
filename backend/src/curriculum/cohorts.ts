import type { EntityManager } from 'typeorm';
import type { Track } from '../database/enums.js';
import { cohortLabel } from '../planning/engine/calendar.js';
import { Cohort } from './cohort.entity.js';

/**
 * The Jahrgang of a Lehrgang and Lehrbeginn (start year of the school year), created when it does
 * not exist yet: Jahrgänge are not maintained by hand, they follow from the Lernende.
 */
export async function ensureCohort(
  manager: EntityManager,
  track: Track,
  startYear: number,
): Promise<Cohort> {
  await manager
    .createQueryBuilder()
    .insert()
    .into(Cohort)
    .values({ track, startYear, label: cohortLabel(track, startYear) })
    .orIgnore()
    .execute();
  return manager.findOneByOrFail(Cohort, { track, startYear });
}
