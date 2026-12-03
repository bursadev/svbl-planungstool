import { LANGUAGE_LABELS } from '../common/labels.js';
import type { TabularSpec } from '../common/tabular-spec.js';
import {
  bool,
  enumOf,
  normalizeKey,
  readOnly,
  ref,
  text,
} from '../common/tabular.js';
import { Location } from '../locations/location.entity.js';
import {
  CreateVocationalSchoolDto,
  UpdateVocationalSchoolDto,
} from './dto/school.dto.js';
import type { VocationalSchoolView } from './schools.service.js';
import { VocationalSchool } from './vocational-school.entity.js';

/**
 * CSV columns, import and bulk actions of `/vocational-schools`; the key is
 * the name. The ÜK-Standort is written and read as the location code.
 */
export const SCHOOLS_TABULAR: TabularSpec<VocationalSchool> = {
  entity: VocationalSchool,
  entityType: 'vocational_school',
  noun: 'Berufsschule',
  fileName: 'berufsschulen',
  label: (s) => s.name,
  columns: [
    text('Name', 'name', {
      required: true,
      examples: ['Berufsfachschule Baden', 'École professionnelle Fribourg'],
    }),
    enumOf('Sprache', 'language', LANGUAGE_LABELS, {
      required: true,
      examples: ['Deutsch', 'Französisch'],
    }),
    ref('ÜK-Standort', 'nearestLocationId', 'locations', {
      required: true,
      get: (s: VocationalSchoolView) => s.nearestLocation?.code,
      examples: ['RUP', 'MAR'],
    }),
    bool('Aktiv', 'active', { examples: ['ja', 'ja'] }),
    readOnly('Klassen', (s: VocationalSchoolView) => s.classes?.length ?? 0),
    readOnly('Lernende', (s: VocationalSchoolView) => s.apprenticeCount ?? 0),
  ],
  archive: {
    archived: { active: false },
    restored: { active: true },
    isArchived: (s) => !s.active,
  },
  import: {
    createDto: CreateVocationalSchoolDto,
    updateDto: UpdateVocationalSchoolDto,
    keyHeaders: ['Name'],
    key: (values) =>
      typeof values.name === 'string' && values.name
        ? normalizeKey(values.name)
        : null,
    entityKey: (s) => normalizeKey(s.name),
    lookups: {
      locations: async (manager) => {
        const locations = await manager.find(Location, {
          select: { id: true, code: true },
        });
        return new Map(locations.map((l) => [normalizeKey(l.code), l.id]));
      },
    },
  },
};
