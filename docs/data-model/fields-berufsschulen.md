# Berufsschulen (`VocationalSchool`): field checklist

**Status: applied on 2026-12-03** (migration `SlimVocationalSchools`). A ticked box is a field that was kept, an empty box one that was dropped.
The tables now hold: `vocational_school` (`name` unique, `language`, `nearest_location_id`, `active`), `school_class` (`vocational_school_id`, `code`), `school_class_day` (`school_class_id`, `school_year_start`, `weekday`). `school_holiday` is gone.

Basis of the analysis (2026-12-03): the entities in `backend/src/apprentices/` (`vocational-school`, `school-class`, `school-class-day`, `school-holiday`), every consumer in backend and web, the planning pipeline (`backend/src/planning/snapshot.service.ts` and `engine/`), the OdAOrg import, and the fill rate in the dev database (OdAOrg import: 25 schools, 1,440 classes, 1,460 school days, 1,761 holidays).
Also checked: the SVBL notes in the Obsidian vault (`30 Projects/SVBL`: Requirements, Entities, Interview and Meeting protocols).

Columns below: **Filled** = rows with a value. **Used by** = what breaks or changes if the field goes.

## 1. Berufsschule

| Keep | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| [x] | `name` | Name | 25/25 | Title, list, search, CSV, Lernende pages |
| [x] | `nearestLocationId` | ÜK-Standort | 25/25 | **Planning engine**: decides at which location the school's learners attend ÜK (RUP 17, MAR 5, GIU 3). Readiness check «Berufsschule ohne ÜK-Standort» |
| [x] | `language` | Sprache | 25/25 | **Planning engine**: since the Lernende slim-down this is the learners' course language (de 17, fr 5, it 3). Filter on the list |
| [ ] | `shortName` | Kurzname | 25/25, but **identical to `name` in all 25** | Shown wherever space is tight: Lernende list and filter, school column, planning results. Unique. Keep it and fill in real short names («bsa Aarau»), or drop it and show `name` everywhere. See note 1 |
| [ ] | `city` | Ort | 23/25 | Display, search, CSV only; no logic. The ÜK-Standort is what planning needs, not the school's town |
| [ ] | `addressLine` | Adresse | 0/25 | Detail, dialog, CSV |
| [ ] | `postalCode` | PLZ | 0/25 | Detail, dialog, CSV |
| [ ] | `canton` | Kanton | 0/25 | Dialog, CSV. Would only matter for cantonal holidays (see section 4) |
| [ ] | `contactName` | Kontakt | 0/25 | Detail, dialog, search, CSV |
| [ ] | `contactEmail` | E-Mail | 0/25 | Detail, dialog, search, CSV |
| [ ] | `contactPhone` | Telefon | 0/25 | Dialog, CSV |
| [ ] | `importMapping` | (not shown) | 0/25 | **No consumer at all.** Meant for per-school export parsing; the OdAOrg import does not use it |
| [x] | `active` | Status | 25/25 active | Archive scope of the list, «Archivierte» filter. No effect on planning (the snapshot loads every school). See note 2 |

Note 1 on `shortName`: dropped per decision 2026-12-03; every place that shows the short name shows `name` instead. The original recommendation was to keep it. The real names run up to 60 characters («Centre jurassien d'enseignement et de formation CEJEF Division artisanale»), and the Lernende list, filters and planning results already show the short name. It only helps once someone fills it in. The edit dialog can suggest one.

Note 2 on `active`: a school can be deleted only while nothing refers to it (classes and learners use RESTRICT). Without `active`, a school that closes but still has former learners could never leave the list. Keeping it costs one switch.

## 2. Klassen (`SchoolClass`)

| Keep | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| [x] | `vocationalSchoolId` | (parent) | 1,440 | Everything |
| [x] | `code` | Code | 1,440 | Learner's Klasse column, search, filters, edit dialog. Unique per school |
| [ ] | `track` | Lehrgang | 1,440 | **Not read by the planning engine**, which takes the track from the learner's Jahrgang. Duplicates the Jahrgang and already disagrees for **436 learners** (class says one track/year, their Jahrgang another) |
| [ ] | `startYear` | Startjahr | 1,440 | Same as `track`: not read by the engine, duplicates the Jahrgang |
| [ ] | `active` | Status | 1,440 active | Status column on the class tab only. No effect on planning |

## 3. Schultage (`SchoolClassDay`)

**Kept per decision 2026-12-03, as a separate table** (a class can have days for this and next school year). SVBL asked for them: «Klassenweise haben Schulen spezifische Schultage», and «Im nächsten Jahr kann sich der Schultag ändern» (meeting 2026-09-21). The requirements list «School days and holidays per school feed the time windows» as #should. Without them the planning run may put ÜK days on days learners are at school.

| Keep | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| [x] | `schoolClassId` + `weekday` | Schultage | 1,460 rows, 1,426 of 1,440 classes | **Planning engine**: a course day never falls on a weekday the learner's class is at school. Readiness warns «Lernende ohne bekannte Schultage». The most important school data for planning |
| [x] | `schoolYearStart` | Schuljahr | all 2026 | Engine picks the planned school year, else the latest year the class has. School days change every school year, so this is needed as soon as a second year is imported |
| [ ] | `evening` | Abendschule | 0 set | Neither the engine nor the UI uses it |

## 4. Ferien (`SchoolHoliday`): «Ferien» tab and «Ferien hinzufügen»

| Keep | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| [ ] | whole table: `startsOn`, `endsOn`, `name` | Ferien | 1,761 rows, only 10 of 25 schools | **Nothing in planning reads it.** Only the «Ferien» tab, its dialog and the OdAOrg import |

Why it exists: the requirements ask for «School days and holidays per school feed the time windows» (#should, vault `Requirements.md`), and the data model was designed on the assumption that ÜK days should not fall into a school's holidays. That rule was never built. The planning engine skips only the **national** public holidays (computed in `engine/calendar.ts`, not stored in this table). The readiness check says so outright: «Nationale Feiertage werden ausgespart; Schulferien nicht».

What the data really is: OdAOrg's «Feier-/Ferientage & Sperrzeiten». 1,747 of the 1,761 rows are **single days**, not holiday periods. They are a mix of public holidays and blocked days that OdAOrg keeps per school, class or Bereich. 15 schools have none.

Decision 2026-12-03: **dropped for the first version** (table, tab, dialog, API, import step). Dropping changes no planning result. If SVBL confirms that ÜK must avoid school holidays, it comes back together with the engine rule. In that case it would come back as holiday **periods** per school (or per canton), not as copied OdAOrg single days. That decision is recorded in `docs/open-questions.md`.

## 5. Not up for discussion

`id`, `createdAt`, `updatedAt` (base entity). The relations to Lernende (`apprentice.vocationalSchoolId`, `apprentice.schoolClassId`) stay.

## 6. UI simplifications that follow

Tick what you want done together with the field drop.

- [x] Edit dialog shrinks to Name, Sprache, ÜK-Standort and Status. Today it has 12 fields, 8 of them always empty
- [x] Detail page header: Sprache, ÜK-Standort (link), Lernende (link to `/lernende?schule=…`), Status; address and contact go
- [x] Detail page: tabs «Klassen» and «Verlauf». Classes are searchable by code and grouped and filtered by start year (Lehrbeginn, from the learners' Jahrgang, EFZ and EBA together; classes without learners last). Each class opens its own page with Schultage and learners
- [x] Klasse dialog shrinks to Code (Lehrgang, Startjahr and Status go). A class's Jahrgang is read from its learners
- [x] Schultage dialog: drop the evening flag
- [x] List: search over name and ÜK-Standort (not Ort and Kontakt); columns stay Name, Sprache, ÜK-Standort, Klassen, Lernende, Status
- [x] List subtitle: rewrite without «Ferien»
- [x] CSV export, import and bulk actions on the list: dropped (2026-12-03). Schools are created, archived and deleted one at a time; Lernende come in through the Excel import on the school or class page
- [x] Add a history tab (audit events) like on Lernende. Not needed for the field drop, but it follows the same pattern
- [x] Delete only what nothing refers to: a school without classes and learners, a class without learners (one at a time, on the class page; no bulk delete). Otherwise the school is archived; the delete button is not shown
