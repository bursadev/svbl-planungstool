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

A room used to have exactly one Art: Theorieraum, Praxishalle or Aussenfläche. A Praxishalle with seats can also host theory.

- **Built (2026-12-03, migration `RoomPurposes`):** each room has «Geeignet für» with Theorie, Praxis or both (at least one). Theorieräume became Theorie (176), Praxishallen and Aussenflächen became Praxis (103); Aussenfläche is gone for now. Planning needs Praxis for a course type with devices and Theorie for every other one. No course type needs devices yet, so planning only picks rooms ticked for Theorie: tick Theorie on a hall with seats to make it count.
- **What the imported courses did:** the same course types ran in all three old kinds. Of 9,156 course days, 3,548 ÜK days were in a Praxishalle, 2,826 in a Theorieraum and 252 on an Aussenfläche.
- **Still open for SVBL:** which halls have seats and should also count for theory; whether outdoor areas need their own purpose again; and whether a course day uses one room or a theory room plus a hall (several rooms per day would be a bigger change to Kurstage and planning).

## 7. Is «Li» (Lithium-Ionen) a Gerätetyp of its own or a property of the Gerät?

The Excel «Staplerstunden 2026» types its devices as GG, SM, DG, HAB 3a, HAB 3b, IK and «GG Li», «SM Li», «DG Li», and also has a column «Li-Ionen» (Ja/Nein).

- **Built (2026-12-03, migration `SlimDevices`):** «Li» is the battery, a property of the Gerät («Li-Ionen-Akku»). There are 7 Gerätetypen (GG, SM, DG, DG Plattform, HAB 3a, HAB 3b, IK); «GG Li» was imported as GG with Li-Ionen. A Gerät counts as Li-Ionen when either the type or the column says so (32 of 120).
- **The two sources disagree for 9 Geräte:** BRN GG Li 4 (Linde) has «Nein» in the column; GUN SM 5, GUN GG 8, MUT GG 2, RUM DG D4, RUM DG D5, RUM GG S2, RUM GG S5 and ZOF DG 1 have no «Li» in the type but «Ja» in the column.
- **If a course needs a Li-Ionen device** (or a training covers it separately), «Li» must become its own Gerätetyp again, so course types can require it.
- **Also to confirm:**
  - What «IK» stands for. It was imported as «Industriekran»; its only Gerät is RUP «Mars Uto 4t».
  - Whether the 6 Thun Geräte are still in use: they only have hours in January.
- **Not imported:** the 4 RUP Geräte marked «aufgelöst»; ZOF GG 1 (Linde E16C-02, «Retour»); and 2 rows whose Standort cell holds the serial number H2X386Y10850 (Linde GG 7, service due 2025-11, no hours).

## 8. Do we need Zeitfenster per module and Jahrgang?

A Zeitfenster says when a Jahrgang must attend an ÜK module (from/to, optionally per Standort). The Bildungsplan screen can record them, but none exist yet (0 rows).

- **Today, without Zeitfenster:** the planning run puts each module in its Bildungsplan semester and plans it anywhere in the run period; the readiness check warns that windows are missing.
- **With Zeitfenster:** demand is planned only inside the window. That matters if the OdA fixes dates per Jahrgang (for example «üK 2.0 in the 2nd semester, between October and December»).
- **To decide:** does the OdA define such windows? If so, who maintains them, and are they the same for every Standort? If not, the Zeitfenster can be dropped and the semester is enough.
- **Kept for now** (decision 2026-12-03), in Kataloge › Bildungsplan.
