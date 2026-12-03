# Standorte (`Location`): field checklist

**Status: applied on 2026-12-03** (migration `SlimLocations`). The «Proposal» column now holds the decision. The dropped values, the deleted Standorte and their rooms are backed up outside the repo.

The table now holds: `location` (`code` unique, `name`, `language_region`, `hosts_uk`, `active`) and `room` (unchanged). `location_distance` is gone.

Basis of the analysis: the entities in `backend/src/locations/` (`location`, `room`, `location-distance`), every reference from other tables, the planning pipeline (`backend/src/planning/snapshot.service.ts` and `engine/`), the web screens under `/standorte`, and the data in the database (the OdAOrg import).

Columns: **Filled** = rows with a value. **Used by** = what reads the field besides the Standorte screens themselves.

## 1. Standort (`location`, 83 rows, 71 active)

| Proposal | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| keep | `code` | Code | 100% (unique) | Everywhere a Standort is shown short (course lists, pickers) |
| keep | `name` | Name | 100% | Everywhere |
| keep | `languageRegion` | Sprachregion | 100% (de 44, fr 33, it 6) | Planning: Ausbilder region score (same region +12, other −10) |
| keep | `hostsUk` | ÜK-Standort | 24 of 83 | Planning: readiness warning, «anderer ÜK-Standort» fix; Berufsschule picker for the nearest ÜK-Standort |
| drop | `parallelCourseCapacity` | Parallele Kurse | 18 differ from 1 (max 12) | Was the slot-search cap «Standortkapazität erreicht»; the import had set it to the most courses ever seen at once. Now only free rooms limit parallel courses |
| keep | `active` | Status | 71 active | Archive scope; courses, Ausbilder and schools point at Standorte with RESTRICT, so a used one can't be deleted |
| drop | `kind` | Art (Schulungszentrum / Kundenstandort) | 100% (52 / 31) | Only labels and the list filter; planning never reads it. 150 of 7,387 courses run at a Kundenstandort |
| drop | `addressLine` | Adresse | 0% | Address formatting on the detail page |
| drop | `postalCode` | PLZ | 0% | Same |
| drop | `city` | Ort | 0% | Same (the name usually carries the place) |
| drop | `canton` | Kanton | 0% | List filter «Kanton» |
| drop | `contactName` | Kontakt | 0% | Detail page, list column «Kontakt» |
| drop | `contactEmail` | E-Mail | 0% | Same |
| drop | `contactPhone` | Telefon | 0% | Same |

Also dropped on `/standorte`: CSV export/import, bulk actions and the Art/Kanton filters. The list shows Standort (name, code, ÜK badge), Sprachregion, Räume and Status.

**Kundenstandorte:** the 18 that nothing pointed at were deleted with their 16 rooms (83 → 65 Standorte, 295 → 279 rooms). The 13 with courses (150 courses, e.g. DSE «DS Extern bei Firma», ROE, DUL) stay as plain Standorte.

## 2. Raum (`room`, 295 rows at 76 Standorte)

Tab «Räume» on the Standort. 167 rooms are used by course days (9,156 days, every one has a room).

| Proposal | Field | UI label | Filled | Used by |
|---|---|---|---|---|
| keep | `name` | Raum | 100% (unique per Standort) | Course days, Kurs detail |
| changed | `kind` → `purposes` | Geeignet für | Theorie 176, Praxis 103 (migration `RoomPurposes`) | Was a single Art (Theorieraum, Praxishalle, Aussenfläche); now Theorie, Praxis or both. Planning: a course with devices needs Praxis, otherwise Theorie. Aussenfläche became Praxis (`docs/open-questions.md`, question 6) |
| keep | `capacity` | Plätze | 119 of 295 (4–50) | Planning: room must hold the course's seats; empty = unlimited |
| keep? | `active` | Status | all active | Planning skips inactive rooms; used rooms can't be deleted |

## 3. Reisezeiten (`location_distance`, 0 rows)

Tab «Reisezeiten» on `/standorte`: a matrix of travel minutes between Standorte. It was empty and planning never read it (the travel score uses only the language region). **Dropped** with its API and tab.

## 4. Links to Standorte

| From | Field | Data | Note |
|---|---|---|---|
| Kurs (`course`) | `location_id` | 7,387 courses at 33 Standorte | The core link |
| Kurstag (`course_day`) | `location_id` | set on 7,888 of 9,156 days, but only 20 differ from the course's Standort | Override per day; belongs to the Kurse review |
| Kurstag (`course_day`) | `room_id` | 9,156 days, 167 rooms | |
| Ausbilder | `home_location_id` + `instructor_location` | 523 Ausbilder at 16 Standorte; no further Einsatzstandorte yet | Einsatzstandorte |
| Berufsschule | `nearest_location_id` | 25 schools → 3 Standorte | Nearest ÜK-Standort |
| Bedarf (`demand`) | `location_id` | 159 rows, 3 Standorte | Planning run |
| Gerät (`device`) | `home_location_id` | 0 | Geräte tab on the Standort |
| Geräteverschiebung (`device_move`) | from/to | 0 | |
| Zeitfenster (`time_window`) | `location_id` | 0 | Curriculum |

**50 of the 83 Standorte** are used by nothing (no course, Ausbilder or Berufsschule). Most are Kundenstandorte from the import with an address in the name, e.g. «Post Urdorf, Heinrich Stutz-Strasse 27».

## 5. Decisions (2026-12-03)

1. Reisezeiten, address, PLZ, Ort, Kanton, contact: dropped.
2. Art: dropped. Unused Kundenstandorte deleted, those with courses kept as plain Standorte.
3. ÜK-Standort: kept (where ÜK courses can run; the Berufsschule's nearest ÜK-Standort, readiness and fixes use it).
4. Parallele Kurse: dropped.
5. Raum-Art: «Geeignet für» Theorie and/or Praxis instead of one Art; Aussenfläche dropped. Raum «Aktiv»: unchanged.
