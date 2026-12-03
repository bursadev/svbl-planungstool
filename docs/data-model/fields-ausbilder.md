# Ausbilder (`Instructor`): field checklist

**Status: steps 1 to 4 applied on 2026-12-03** (migrations `SlimInstructors`, `InstructorLocations`, `Qualifications`, `QualificationNoActive`, `Absences`). A ticked box is a field that was kept, an empty box one that was dropped. 

Basis of the analysis (2026-12-03): `backend/src/instructors/`, every consumer in backend and web, and the fill rate of the 523 rows of the OdAOrg import (273 active, 250 archived). The values of the dropped columns are backed up outside the repo.

## 1. Fields

| Keep | Field | UI label | Filled | Note |
|---|---|---|---|---|
| [x] | `firstName`, `lastName` | Name | 100% | |
| [x] | `email` | E-Mail | 94% | Shown in the header card, edited in «Bearbeiten» |
| [x] | `phone` | Telefon | 88% | Same |
| [x] | `employmentType` | Anstellung | 100% | Planning: freelancers cost a fee |
| [x] | `homeLocationId` | Heimstandort | 100% | Planning: site score. The first of the Einsatzstandorte (step 2) |
| [x] | `languages` | Sprachen | 100% | Stays a list for bilingual Ausbilder; today everyone has exactly one |
| [x] | `status` | Status | 100% | Archive scope |
| [ ] | `externalRef` | Externe Referenz | 96% | OdAOrg person id. A later re-import has to recognise people by e-mail or name |
| [ ] | `weeklyHours` | Wochenstunden | 37% | Workload % × 42 from OdAOrg; planning never read it |
| [ ] | `overtimeCapHours` | Überstundenlimit | 0% | |
| [ ] | `costRate` | Kostensatz | 0% | |
| [ ] | `maxTravelMinutes` | Max. Reisezeit | 0% | |
| [ ] | `preferences.preferredLocationIds` | Bevorzugte Standorte | 0% | Replaced by the ordered Einsatzstandorte (step 2) |
| [ ] | `preferences.avoidInstructorIds` | (not shown) | 0% | |
| [ ] | `preferences.notes` | Implizites Wissen | 100% | Held the OdAOrg «Funktion». Dropped for now; notes for the AI may come back later |

## 2. Steps

- [x] **1. Slim fields, list and Verlauf** (2026-12-03): the fields above; no CSV export, import or bulk actions on `/ausbilder`; «Ausbilder anlegen» in the filter row; tab «Verlauf» with the Ausbilder's changes, skills, certificates, absences (also those requested in «Mein Bereich») and assignments.
- [x] **2. Einsatzstandorte** (2026-12-03, migration `InstructorLocations`): an ordered list of locations (at least one) instead of Heimstandort and Bevorzugte Standorte. The first stays in `instructor.home_location_id` (the Heimstandort), places 2, 3, … are in `instructor_location`. Planning: the Heimstandort scores best (+30), a further Einsatzstandort gets +8 on top of its region score, a site not on the list only its region score (same region +12, other −10). The list's Standort filter matches every Einsatzstandort.
- [x] **3. Qualifikationen** (2026-12-03, migration `Qualifications`): skills and certificates are one concept. Catalog (Kataloge → Qualifikationen): name and an optional validity in years, no CSV. Ausbilder: the qualifications they hold, each with an optional «gültig bis» (proposed from the validity; «läuft ab» under 60 days). Kurstyp and Gerätetyp: each its own list of required qualifications; planning needs all of them, valid on every course day. The 59 skills were kept with their ids, the one Ausbilder link too. Dropped: category, description, code, issuer, document URL, note, issue date, warning lead time, the «N courses per year» maintenance rule. Which course types need which qualification is open (`docs/open-questions.md`, question 5).
- [x] **4. Abwesenheiten** (2026-12-03, migration `Absences`): the tab «Verfügbarkeit» became «Abwesenheiten» with Ferien, Weiterbildung, Krankheit and Andere (instead of Sperre); only Ferien needs a planner's approval (Ausbilder request it in «Mein Bereich»). Dropped: the kind «Verfügbar» (planning never read it) and the hidden `source`.

## 3. Links

| Link | Data | Decision |
|---|---|---|
| Einsätze (`assignment`) | 4,723, on 223 Ausbilder | Keep |
| Qualifikationen (`instructor_qualification`) | 1 | Former skills and certificates (step 3) |
| Abwesenheiten (`availability`) | 2 | Table and API keep the name `availability` |
| Benutzer-Login (`user.instructor_id`) | 0 | Keep: Ausbilder will log in («Mein Bereich») |
