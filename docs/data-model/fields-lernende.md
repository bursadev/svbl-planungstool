# Lernende (`Apprentice`): field checklist

**Status: applied on 2026-12-02** (migration `SlimApprentices`). A ticked box is a field that was kept, an empty box one that was dropped.
The table `apprentice` now holds: `first_name`, `last_name`, `ahv_number`, `email`, `cohort_id`, `vocational_school_id`, `school_class_id`, `status`.
Lehrbetriebe and Berufsbildner were dropped as whole entities at the same time. The two decisions SVBL still has to confirm are in `docs/open-questions.md`.

Basis of the analysis (2026-12-02): `backend/src/apprentices/apprentice.entity.ts`, every consumer in backend and web,
and the fill rate of the 5,428 imported rows in the dev database (OdAOrg import).

Columns below: **Filled** = rows with a value. **Used by** = what breaks or changes if the field goes.

## 1. Needed by the platform (recommend keep)

| Keep | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| [x] | `firstName` | Name | 100% | List, detail title, search, CSV, planning demand lists |
| [x] | `lastName` | Name | 100% | Same; default sort |
| [ ] | `externalId` | (not shown) | 100% | OdAOrg person id. **Correction:** not used for matching, the import wipes and re-inserts. Only searched and exported. Droppable; see note below the table |
| [ ] | `language` | Sprache | 100% | Dropped per decision 2026-12-02. The planning run then takes the course language from the Berufsschule. **Changes results for 61 learners:** Italian speakers at German-language schools, today planned into Italian courses, would be planned into German ones. The Sprache filter of the list goes too |
| [ ] | `track` | Lehrgang (EFZ/EBA) | 100% | Dropped per decision 2026-12-02. Read from the Jahrgang instead (every cohort is one track; 0 of 5,428 rows disagree). Not from the class: 123 learners have none |
| [x] | `cohortId` | Jahrgang | 100% | **Planning engine** (demand per cohort), list column + filter + sort, CSV |
| [x] | `vocationalSchoolId` | Berufsschule | 100% | **Planning engine** (nearest location), list column + filter + sort, CSV |
| [x] | `schoolClassId` | Klasse | 98% | **Planning engine** (school days block course days), list column, search, CSV |
| [x] | `status` | Status | 100% | **Planning engine** (only `active` are planned), archive scope of the list, CSV |
| [ ] | `trainingCompanyId` | Lehrbetrieb | 97% | Dropped per decision 2026-12-02. Removes the Lehrbetrieb column, filter, sort and search on the list, and the learner counts / learner list on the Lehrbetrieb pages. Lehrbetriebe then have no link to learners at all |

Note on `externalId`: until AHV numbers actually arrive, it is the only stable id of a person. Dropping it is safe today; it would have to come back if the import ever updates rows instead of wiping them before AHV numbers exist.

## 2. Filled, but only displayed (your call)

| Keep | Field | UI label | Filled | Notes |
|---|---|---|---|---|
| [ ] | `birthDate` | Geburtsdatum | 100% (12 are the placeholder `2000-01-01`) | List column, detail, CSV; no logic reads it. Dropped per decision 2026-12-02; the AHV number takes over as the identity |
| [ ] | `apprenticeshipStart` | Lehrbeginn | 100% | Not real data: the import derives it from the class code (1 Aug of the start year). Same information as Jahrgang. Detail + CSV only |
| [ ] | `apprenticeshipEnd` | Lehrende | 100% | Also derived (start + 3 years EFZ / 2 years EBA, 31 July). The import uses the computed date once to set `status`; the stored column is only shown in detail + CSV |

## 3. Never filled, no logic depends on them (recommend drop)

All of these are empty in every row; OdAOrg does not deliver them. They only appear on the «Stammdaten» tab (as «–») and partly in the CSV.

| Keep | Field | UI label | Filled | Notes |
|---|---|---|---|---|
| [x] | `ahvNumber` | AHV-Nummer | 0% | Kept per decision 2026-12-02: the unique identity of a person (unique constraint already exists). Empty until a source delivers it. Stays hidden from non-planner roles and out of the CSV |
| [ ] | `gender` | Geschlecht | 0% | Detail + CSV. The `gender` DB enum is used by no other entity and would go too |
| [x] | `email` | E-Mail | 0% | Kept per decision 2026-12-02: contact. Empty until a source delivers it. Detail, CSV, search |
| [ ] | `phone` | Telefon | 0% | Detail, CSV |
| [ ] | `addressLine` | Adresse | 0% | Detail, CSV |
| [ ] | `postalCode` | Adresse (PLZ) | 0% | Detail, CSV |
| [ ] | `city` | Adresse (Ort) | 0% | Detail, CSV |
| [ ] | `nativeLanguage` | Muttersprache | 0% | Detail only |
| [ ] | `professionCode` | Berufsnummer | 0% | Detail only |
| [ ] | `hasBm1` | BM1 | always «Nein» | Detail only. Meant to add school days for BM1 learners, but the engine does not read it and there is no data source |
| [ ] | `trainerId` | Berufsbildner | 0% | Detail; the Lehrbetrieb page counts learners per Berufsbildner (always 0). The `Trainer` entity itself stays (it belongs to Lehrbetriebe and user accounts) |
| [ ] | `importBatchId` | (not shown) | 0% | Provenance link to an import batch; the OdAOrg script does not set it |
| [ ] | `importedAt` | Importiert am | 0% | Detail only |

## 4. Not up for discussion

`id`, `createdAt`, `updatedAt` (base entity) and the `enrollments` relation (Kursteilnahmen, read by the planning engine) stay.

## 5. UI simplifications that follow

Tick what you want done together with the field drop.

- [x] «Stammdaten» tab shrinks to the kept fields (with the current choice: AHV-Nummer, E-Mail, Berufsschule, Klasse; Lehrgang and Jahrgang stay in the header)
- [ ] With so few fields left, drop the tab bar on the detail page and show the Stammdaten as a plain card under the header (not done: the placeholder tabs below were to stay, so the tab bar stays too)
- [ ] Remove the two placeholder tabs «Bildungsplan» («Kommt mit dem Import.») and «Kursteilnahmen» («Kommt mit dem Zeitplan.») until they have content
- [x] CSV export: remove the dropped columns
- [x] Search: remove the external id and Lehrbetrieb from the searched fields (name, e-mail and class stay)
- [x] List: remove the columns Geburtsdatum and Lehrbetrieb and the filters Sprache and Lehrbetrieb; Lehrgang stays as a column and filter, read from the Jahrgang
- [x] Lehrbetrieb pages: removed entirely, together with the Lehrbetrieb and Berufsbildner entities
