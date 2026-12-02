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
- **Why it is open:** the requirements foresee Berufsbildner logging in to see or register their learners. The user role «Berufsbildner» still exists, but an account with that role can no longer be linked to a person or a company.
- **If the answer is "yes":** bring back the two tables and the links `apprentice.training_company_id` / `apprentice.trainer_id` / `user.trainer_id`. OdAOrg delivers the company name per learner (2,944 companies in the last import), but no Berufsbildner.
