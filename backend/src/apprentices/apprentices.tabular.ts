import { APPRENTICE_STATUS_LABELS, TRACK_LABELS } from '../common/labels.js';
import type { TabularSpec } from '../common/tabular-spec.js';
import { enumOf, readOnly, text } from '../common/tabular.js';
import { Apprentice } from './apprentice.entity.js';

/**
 * CSV export of `/apprentices`. Export only: Lernende come from the school
 * export or are entered one by one, so there is no CSV import and no bulk action. The
 * AHV number is left out on purpose (sensitive).
 */
export const APPRENTICES_TABULAR: TabularSpec<Apprentice> = {
  entity: Apprentice,
  entityType: 'apprentice',
  noun: 'Lernende/n',
  fileName: 'lernende',
  label: (a) => `${a.lastName}, ${a.firstName}`,
  columns: [
    text('Nachname', 'lastName'),
    text('Vorname', 'firstName'),
    text('E-Mail', 'email'),
    readOnly('Lehrgang', (a: Apprentice) =>
      a.cohort ? TRACK_LABELS[a.cohort.track] : undefined,
    ),
    readOnly('Jahrgang', (a: Apprentice) => a.cohort?.label),
    readOnly('Berufsschule', (a: Apprentice) => a.vocationalSchool?.shortName),
    readOnly('Klasse', (a: Apprentice) => a.schoolClass?.code),
    enumOf('Status', 'status', APPRENTICE_STATUS_LABELS),
  ],
};
