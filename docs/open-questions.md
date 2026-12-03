# Open questions

Decisions we took to keep the model small, and that SVBL still has to confirm. Each entry says what is built today and what would have to change if the answer is different.

The older question catalogue from the kick-off phase (German) is in `docs/design-handoff/domain/Open Questions.md`.

## 1. Do we need to know the language of each Lernende/r?

Or is a learner simply assigned to a school, and a school teaches in one language?

- **Built today (2026-12-02):** the language is not stored per learner. The planning run takes the teaching language of the Berufsschule (`vocational_school.language`) as the language of the courses a learner attends.
- **Why it is open:** in the OdAOrg data, 61 of 5,428 learners did not match their school: Italian-speaking learners at German-language schools who attended Italian courses. They are now planned into German courses.
- **If the answer is "per learner":** add `apprentice.language` back (the migration `SlimApprentices` restores it from the school on revert), fill it from the import, and read it in `backend/src/planning/snapshot.service.ts` instead of the school language.

## 2. Do we need to store and maintain Lehrbetriebe and Berufsbildner?

Or is knowing the Lernende enough?

- **Built today (2026-12-02):** both are gone: the tables `training_company` and `trainer`, their API, the pages under «Lernende → Lehrbetriebe», the Lehrbetrieb column and filter on the Lernende list, and the link from a user account to a Berufsbildner. The planning run never read them.
- **Why it is open:** the requirements foresee Berufsbildner logging in to see or register their learners. The user role «Berufsbildner» is removed as well, so there is no login for them.
- **If the answer is "yes":** bring back the two tables and the links `apprentice.training_company_id` / `apprentice.trainer_id` / `user.trainer_id`, and the user role `trainer`. OdAOrg delivers the company name per learner (2,944 companies in the last import), but no Berufsbildner.

## 3. Must ÜK days avoid the school holidays of the learners' Berufsschule?

Or is it enough that they avoid school days and the national public holidays?

- **Built today (2026-12-03):** the planning run avoids the weekdays a learner's class is at school and the national public holidays. It does **not** look at school holidays: the stored `school_holiday` rows (OdAOrg «Feier-/Ferientage & Sperrzeiten», 10 of 25 schools, almost only single days) are only shown on the «Ferien» tab. Proposed: drop them for the first version (see `docs/data-model/fields-berufsschulen.md`, section 4).
- **Why it is open:** learners often take their company vacation during school holidays, so an ÜK in those weeks may find them away. Cantonal public holidays (e.g. Berchtoldstag, Fronleichnam) are not covered by the national list either.
- **If the answer is "yes":** store holiday periods per Berufsschule (or per canton, then `vocational_school.canton` comes back), fill them once a year, and exclude them in `backend/src/planning/engine/calendar.ts` the way the national holidays are excluded.

## 4. What happens to Lernende who are missing from a school's file?

The Berufsschulen send SVBL an Excel file per class. A learner who was in last year's file may not be in this one.

- **Built today (2026-12-03):** nothing happens to them. The import (`backend/src/apprentices/apprentice-import.service.ts`) only adds and updates; learners who left keep their status until a planner changes it on their page.
- **Why it is open:** a learner can be missing because they finished, dropped out or changed school, or because the school forgot a row. If nobody notices, they stay «aktiv» and the planning run keeps planning ÜK days for them.
- **Options:**
  - List them in the import preview («In der Datei fehlen: …») so the planner can follow up, without changing them.
  - Offer to set them to «ausgetreten» in the same import, as a checkbox the planner ticks.
  - Leave it to a yearly cleanup: everyone of a Jahrgang who was not in any file of the current school year.

## 5. Which course types does an Ausbilder's qualification cover?

Planning may only staff a course with an Ausbilder who holds the qualifications its course type needs. Today no course type needs any, so every Ausbilder qualifies for every course.

- **Found on 2026-12-03:** the OdAOrg import brought 1,624 course types. Many are not courses at all but bookkeeping entries, e.g. «0001 [PERS] #1751 Ausbildner fix RUP», «00 AFFITTO AULA» or «[MBF] Taxe d'inscription examens modules». The skill catalog (59 entries) mostly repeats course names («3.2 EFZ Lagerung und Inventur»), with a few real certificates in between («IPAF – Trainer», «VSAA – Trainer», «SVEB»).
- **Why it is open:** before qualifications can be linked to course types, it has to be clear which of the 1,624 are real courses and how SVBL groups them (e.g. all Stapler courses need «Stapler-Ausbildner»). That knowledge is not in OdAOrg.
- **Options:**
  - Clean up the course types first (separate the bookkeeping entries), then link qualifications to course types.
  - Link qualifications to groups of course types (by code range, e.g. 3xxx Stapler) instead of single ones.
  - Start without requirements and add them course type by course type as planners notice gaps.

## 6. Can a room serve more than one purpose?

Today each room has exactly one Art: Theorieraum, Praxishalle or Aussenfläche. A Praxishalle with seats could also host theory, and a course day may need both.

- **Built today (2026-12-03):** 279 rooms (Theorieraum 176, Praxishalle 83, Aussenfläche 20). Planning picks a Praxishalle for a course type that needs devices and a Theorieraum for every other one; an Aussenfläche is never picked. No course type needs devices yet, so planning only ever picks Theorieräume.
- **What the imported courses did:** the same course types ran in all three kinds. Of 9,156 course days, 3,548 ÜK days were in a Praxishalle, 2,826 in a Theorieraum and 252 on an Aussenfläche. The Art of the room tells little about what the course needs.
- **Why it is open:** with a single Art, a Praxishalle with seats never counts for theory courses, so planning sees fewer free rooms than there are. It is also unclear whether a course day uses one room or a theory room plus a hall.
- **Options:**
  - **Multiselect «Geeignet für»** (Theorie, Praxis, optionally Aussen): a room counts for every purpose ticked. Planning needs Praxis for courses with devices and Theorie for the others. Proposed.
  - Keep the single Art and fold Aussenfläche into Praxishalle.
  - Drop the Art: any room with enough seats fits, and only the devices decide where practice runs.
  - One course day books several rooms (theory and hall): more realistic, but a bigger change to Kurstage and planning.
