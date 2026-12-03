import { DEVICE_CATEGORY_LABELS } from '../common/labels.js';
import type { TabularSpec } from '../common/tabular-spec.js';
import {
  bool,
  enumOf,
  normalizeKey,
  refList,
  text,
} from '../common/tabular.js';
import { Qualification } from '../instructors/qualification.entity.js';
import { DeviceTypeQualification } from './device-type-qualification.entity.js';
import { DeviceType } from './device-type.entity.js';
import {
  withQualifications,
  type DeviceTypeView,
} from './device-types.service.js';
import {
  ImportDeviceTypeDto,
  ImportDeviceTypeUpdateDto,
} from './dto/device-type.dto.js';

/** Ids of a list for the «unchanged» check; an empty list counts as an empty cell. */
const idsOrNull = (ids: string[]): string[] | null => (ids.length ? ids : null);

/**
 * CSV columns, import and bulk actions of `/device-types`; the key is the
 * code. The qualifications are a list in one cell (by name) and replace the
 * current ones like `PUT /device-types/:id/qualifications`; an empty cell
 * clears them.
 */
export const DEVICE_TYPES_TABULAR: TabularSpec<DeviceType> = {
  entity: DeviceType,
  entityType: 'device_type',
  noun: 'Gerätetyp',
  fileName: 'geraetetypen',
  label: (t) => t.name ?? t.code,
  columns: [
    text('Code', 'code', { required: true, examples: ['STAPLER-S', 'HAB'] }),
    text('Name', 'name', {
      required: true,
      examples: ['Stapler Kat. S', 'Hubarbeitsbühne'],
    }),
    enumOf('Kategorie', 'category', DEVICE_CATEGORY_LABELS, {
      required: true,
      examples: ['Stapler', 'Hebebühne'],
    }),
    bool('Aktiv', 'active', { examples: ['ja', 'ja'] }),
    refList('Qualifikationen', 'qualificationIds', 'qualifications', {
      nullable: true,
      get: (t: DeviceTypeView) => t.qualifications.map((q) => q.name),
      examples: ['Staplerfahrer-Ausbildner', ''],
    }),
  ],
  archive: {
    archived: { active: false },
    restored: { active: true },
    isArchived: (t) => !t.active,
  },
  import: {
    createDto: ImportDeviceTypeDto,
    updateDto: ImportDeviceTypeUpdateDto,
    keyHeaders: ['Code'],
    key: (values) =>
      typeof values.code === 'string' && values.code
        ? normalizeKey(values.code)
        : null,
    entityKey: (t) => normalizeKey(t.code),
    lookups: {
      qualifications: async (manager) =>
        new Map(
          (await manager.find(Qualification)).map((q) => [
            normalizeKey(q.name),
            q.id,
          ]),
        ),
    },
    loadExisting: async (manager) => {
      const links = await manager.find(DeviceTypeQualification, {
        relations: { qualification: true },
      });
      const types = await manager.find(DeviceType);
      return types.map((t) => withQualifications(t, links));
    },
    currentValues: (entity) => {
      const t = entity as DeviceTypeView;
      return {
        code: t.code,
        name: t.name,
        category: t.category,
        active: t.active,
        qualificationIds: idsOrNull(t.qualifications.map((q) => q.id)),
      };
    },
    virtualFields: ['qualificationIds'],
    afterSave: async (manager, rows) => {
      for (const { entity, values } of rows) {
        if (!('qualificationIds' in values)) continue;
        await manager.delete(DeviceTypeQualification, {
          deviceTypeId: entity.id,
        });
        const ids = (values.qualificationIds as string[] | null) ?? [];
        if (ids.length) {
          await manager.insert(
            DeviceTypeQualification,
            ids.map((qualificationId) => ({
              deviceTypeId: entity.id,
              qualificationId,
            })),
          );
        }
      }
    },
  },
};
