# Geräte (`Device`, `DeviceType`): field checklist

**Status: applied on 2026-12-03** (migration `SlimDevices`). All device tables were empty before. The Geräte then came from the Excel «Staplerstunden 2026» in a one-time import (120 Geräte at 8 Standorte, 7 Gerätetypen).

Geräte are managed only on the Standort's «Geräte» tab. The `/geraete` page and its nav entry are gone. Gerätetypen stay under Kataloge.

## 1. Gerät (`device`)

| Decision | Field | UI label | Note |
|---|---|---|---|
| keep | `deviceTypeId` | Gerätetyp | Planning counts Geräte per type at the course's Standort |
| keep (renamed from `homeLocationId`) | `locationId` | Standort | Changing it moves the Gerät |
| new | `internalNumber` | Interne Nr. | Excel «Interne Nr.», e.g. «5», «S1»; optional, not unique (GOL has two «8») |
| new | `model` | Hersteller / Modell | Excel «Hersteller», e.g. «Linde R10B-01» |
| new | `lithiumIon` | Li-Ionen-Akku | `docs/open-questions.md`, question 7 |
| drop | `inventoryNumber` | Inventarnummer | Replaced by Interne Nr. |
| drop | `mobility`, `rentalFrom`, `rentalUntil`, `rentalVendor` | Mobilität, Miete | Was empty |
| drop | `status` | Status (verfügbar, in Wartung, ausgemustert) | A Gerät that is gone is deleted |
| drop | `notes` | Notizen | |
| not taken | Seriennummer, Service-Fälligkeit, monthly hours | | In the Excel only |

Also dropped: Geräteverschiebungen (`device_move`) and Wartungsfenster (`maintenance_window`), both empty. CSV import/export and bulk actions for Geräte are gone too. Planning now counts the Geräte of a type at the Standort, minus the ones other courses have reserved that day.

## 2. Gerätetyp (`device_type`)

| Decision | Field | UI label | Note |
|---|---|---|---|
| keep | `code` | Code | GG, SM, DG, DG Plattform, HAB 3a, HAB 3b, IK (the Excel's list) |
| keep | `name` | Name | e.g. Gegengewichtsstapler |
| keep | Qualifikationen | Benötigte Qualifikationen | What an Ausbilder needs for the type; none set yet |
| drop | `category` | Kategorie | Only a label, planning never read it |
| drop | `active` | Status | As for Qualifikationen: delete a type nobody uses |
| new (list only) | Geräte count | Geräte | How many Geräte of the type exist |
