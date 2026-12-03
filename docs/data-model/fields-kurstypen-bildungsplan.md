# Kurstypen and Bildungsplan: field checklist

**Status: applied (2026-12-03, migration `SlimCourseTypes`).** The «Proposal» column shows what was decided; see «Decisions» at the end.

What this covers:
- **Kurstyp:** `course_type`, plus its requirements `course_type_qualification` and `course_type_device`.
- **Bildungsplan:** `curriculum_module` and `curriculum_module_prerequisite`, with the Jahrgänge (`cohort`) and Zeitfenster (`time_window`) shown on the same screen.

Basis:
- the entities in `backend/src/courses/` and `backend/src/curriculum/`;
- the planning pipeline (`backend/src/planning/snapshot.service.ts` and `engine/`);
- the screens, then `/kurse/typen` and `/kurse/bildungsplan` (now Kataloge tabs);
- the data in the database (the OdAOrg import; courses from 2025 to 2028).

Columns:
- **Filled:** how many rows have a value.
- **Used by planning:** what the planning run reads; «—» means only the screens use it.

## 1. Kurstyp (`course_type`, 1,624 rows)

| Proposal | Field | UI label | Filled | Used by planning |
|---|---|---|---|---|
| keep | `code` | Code | 100% (unique) | Labels everywhere |
| keep | `name` | Name | 100% | Labels |
| keep | `kind` | Art (ÜK / Erwachsenenbildung / Prüfung) | 100%: ÜK 488, adult 921, exam 215 | Readiness counts the ÜK courses; course list filter |
| drop | `track` | Lehrgang (EFZ/EBA) | 308 | — The Bildungsplan module carries the track; it must equal the type's (`curriculum.service.ts`) |
| keep | `durationDays` | Dauer in Tagen | 100% (1 day: 1,227) | Slot search, demand, split fix |
| keep | `maySpanWeeks` | Über Wochen verteilbar | 20 true | Slot search (days in several weeks) |
| drop | `weekdayRule` | Wochentagsregel (Mo–Fr / Samstag) | all «Mo–Fr» | Slot search; the Saturday branch is never used |
| see 1a | `languages` | Sprachen | every type has exactly one language | Fix «andere Sprache» |
| keep | `minParticipants` | Min. Teilnehmer | 0 | Fix «unter Minimum»; nothing is ever below an empty minimum |
| keep | `maxParticipants` | Max. Teilnehmer | 100% (12 for 1,403 types: the import default) | Demand splits groups at this size |
| drop | `description` | Beschreibung | 280 | — |
| drop | `published` | Veröffentlicht | 0 | — |
| drop | `active` | Status | all active | — (see 1b: delete instead) |
| keep | Qualifikationen (`course_type_qualification`) | Anforderungen | **0 rows** | Staffing: who may teach. Empty means every Ausbilder qualifies |
| keep | Geräte (`course_type_device`) | Anforderungen | **0 rows** | Device check, and Praxis room instead of Theorie |

### 1a. One Kurstyp per language

The import made one Kurstyp per language. For example:
- «üK 1.2 EFZ» (de), «CI 1.2 CFC» (fr) and «CI 1.2 AFC» (it) are the same ÜK module.

Consequences:
- Only the 47 German ÜK types are in the Bildungsplan. The planning run uses the German type for every language, because the course language comes from the Berufsschule.
- 641 existing courses already have a language different from their Kurstyp's.
- The French and Italian ÜK types (295) and the courses on them (48 of the types are used) are outside the plan.

Options:
- **A (proposed):** one Kurstyp per module with `languages` de/fr/it.
  - The French and Italian courses are moved onto the German type, and their types are deleted.
  - The name stays German.
  - Matching would use the code pattern: «CI 1.2 CFC» → «üK 1.2 EFZ», AFP → EBA. A list of pairs that don't match would be reviewed first.
- **B:** keep them separate and add a translation link. More data, and the same module is planned three times.

### 1b. Unused Kurstypen

1,324 of the 1,624 Kurstypen have no course: 762 adult, 187 exam, 375 ÜK (none of them are in the Bildungsplan). Most are old catalogue entries, such as «Ausbildnertag 2019» or «Romandie 2022».

Proposal: delete those with no course, no Bildungsplan module and no Bedarf, with a backup. That leaves about 300.

Alternative: keep only ÜK in this tool, if the planning tool does not plan adult and exam courses at all. Then about 2/3 of the rest go too. **To decide.**

## 2. Bildungsplan module (`curriculum_module`, 47 rows: EFZ 31, EBA 16)

| Proposal | Field | UI label | Filled | Used by planning |
|---|---|---|---|---|
| keep | `track` | Lehrgang | 100% | Which apprentices need the module |
| keep | `courseTypeId` | Kurstyp | 100% (unique) | The Kurstyp the demand plans |
| keep | `semester` | Semester | 100% (1–6) | The semester in which the cohort must attend |
| keep | `sequence` | Reihenfolge | 100% (unique per track) | Order within a semester (sorting only) |
| drop | `active` | Status | all active | Demand and readiness skip inactive modules; delete the module instead |
| keep | Voraussetzungen (`curriculum_module_prerequisite`) | Voraussetzungen | **0 rows** | Readiness count; proposals plan modules with prerequisites first |

**Specialisations not modelled.** 15 EFZ modules are not planned today:
- the Fachrichtung variants «.D» (Distribution) and «.L» (Lager);
- the electives 5.HAB/5.Kran and 6.R3/6.R4.

Demand skips them (`VARIANT_MODULE_RE` in `engine/readiness.ts`) because nothing says which apprentice takes which variant. That is a separate open question; see below.

## 3. Jahrgang (`cohort`, 7 rows) and Zeitfenster (`time_window`, 0 rows)

| Proposal | Field | Filled | Used by planning |
|---|---|---|---|
| keep | `cohort.track`, `cohort.startYear` | 100% | The semester of a cohort in a period |
| derive | `cohort.label` | 100% («2024 EFZ») | Labels; it is always «startYear track» |
| drop | `cohort.expectedEndYear` | 7 | — Planning uses 6 semesters for EFZ and 4 for EBA |
| keep (open question 8) | Zeitfenster (from/to per module and Jahrgang, optional Standort, note) | **0 rows** | Demand plans inside the window; without one it uses the whole run period, and readiness warns |

## 4. Where to manage it: Kataloge

Today Kurstypen and Bildungsplan are tabs of «Kurse», next to the Durchführungen. They are master data that change rarely, like Qualifikationen and Gerätetypen.

Proposal:
- **`/kataloge` tabs:** Kurstypen · Bildungsplan · Qualifikationen · Gerätetypen. The Kurstypen tab keeps its search, filters and paging.
- **Kurstyp requirements** (Qualifikationen, Geräte with quantity) are edited in the Kurstyp dialog.
- **Bildungsplan tab:** keeps the EFZ/EBA switch, the module table, Jahrgänge and Zeitfenster.
- **«Kurse» nav entry:** becomes just the Durchführungen. The old URLs `/kurse/typen` and `/kurse/bildungsplan` redirect to the new tabs.

## Decisions (2026-12-03)

Backup of every Kurstyp, module and Jahrgang row, and of every course's Kurstyp, before the migration: `2026-12-03-kurstypen.jsonl` (outside the repo, 9,065 lines).

- **Languages (1a, option A):** 32 French and Italian ÜK types were merged into their German Bildungsplan type; the list was confirmed pair by pair and is in the migration. Their courses moved over, and all 47 Bildungsplan types are now offered in de, fr and it. Not merged, because they have no German counterpart: the makeup exams (CI 1.4 RP, CI 2.0 RP/RT), 1201–1218, 1301, 7.02.1, 7.41, JVL and CP PTI.
- **Unused types (1b):** deleted when they had no course, no Bildungsplan module and no Bedarf. 1,624 → 270 Kurstypen (ÜK 83, adult 159, exam 28). Adult and exam courses stay in the tool.
- **Dropped:** the Kurstyp's Lehrgang, Wochentagsregel (and the Saturday branch of the slot search), Beschreibung, Veröffentlicht and Aktiv (Kurstypen are deleted, not archived); the module's Aktiv; the Jahrgang's expected end year.
- **Lehrgang of a Kurstyp:** comes from its Bildungsplan module. The Kurstypen filter «Lehrgang» means «in the EFZ/EBA Bildungsplan»; «Nicht im Bildungsplan» replaces «Ohne Lehrgang». A module accepts any ÜK Kurstyp not yet in a Bildungsplan.
- **Jahrgang label:** the column stays (many places read it), but the backend always sets it to «startYear Lehrgang»; it can no longer be edited.
- **Kept:** Min. Teilnehmer, Voraussetzungen, and the Zeitfenster (open question 8).
- **Screens:** Kataloge has the tabs Kurstypen · Bildungsplan · Qualifikationen · Gerätetypen, each its own route (`/kataloge/kurstypen`, …). «Kurse» shows only the Durchführungen; `/kurse/typen` and `/kurse/bildungsplan` redirect with their filters.
