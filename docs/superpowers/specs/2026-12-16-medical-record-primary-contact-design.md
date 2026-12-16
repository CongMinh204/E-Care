# Medical Record Item 11 — Primary Family Contact Design

## Status and scope

Implemented locally after the owner's approval to execute the follow-up plan to `2026-12-16-outpatient-full-form-design.md`. Verification uses isolated H2 and synthetic Web fixtures; no live database action or runtime restart was performed.

The change replaces the data source of item I.11 on the Doctor medical-record form and its exported PDF. Preserve the supplied form's wording, layout, blank writing areas and all other approved presentation decisions, including the six-row metric box.

## Problem and current evidence

- `05_Development/scripts/seed-local-demo.sql` populates `Patient.emergency_contact` with `Liên hệ người thân đã liên kết` for demo patients.
- `MedicalRecordForm.tsx` and `MedicalRecordPdfTemplate.java` display that string as a person's name/address and extract a telephone number only if the exact marker `Điện thoại:` exists.
- Existing `FamilyLink` records have `status` and `is_primary_contact`. `FamilyLinkService.accept` assigns a primary when none exists; removing a primary promotes a remaining accepted link. This work does not change those writes.
- The linked account already supplies `User.full_name` and `User.phone`; `FamilyMember.address` supplies the relative's address. No new storage is needed.

## Required behavior

1. Select only links for the requested patient with `status = 'Accepted'` and `is_primary_contact = true`.
2. Exactly one matching link supplies the contact. Zero matches, including accepted links without a primary marker, leave item I.11 empty. If legacy/concurrent data has multiple primary matches, leave it empty instead of choosing an arbitrary person. Do not repair rows during a read.
3. Use the selected relative's account name, relative address and account phone. Do not use the patient's own address/phone or a relationship label as substitutes.
4. On the left, show the available name/address, separated by a comma only when both exist. On the right, show the relative's phone. Null or whitespace-only parts stay blank; retain other available parts from that same relative.
5. An absent contact leaves the existing dotted writing areas, with no replacement dash, `Chưa ghi nhận`, or explanatory note.
6. Item I.11 has no fallback to `Patient.emergencyContact`, including structured legacy strings. Preserve that column and all its data; other screens consuming it remain outside this change.
7. Re-read the current accepted primary contact when retrieving/updating the medical record and exporting a PDF. Existing Web data refresh rules apply; do not add contact polling. A fresh export uses current authorized data and does not claim to be a historical contact snapshot.
8. Repository/read failures remain errors through existing handling. Do not turn a failed lookup into an empty successful record/PDF.

## API and architecture

Append optional `primaryFamilyContact` to `MedicalRecordResponse`, using a small DTO:

```java
public record PrimaryFamilyContactResponse(String fullName, String address, String phone) {}
```

`MedicalRecordService` resolves the contact once per response immediately after existing patient access checks, before writes or success audits, so lookup failure cannot leave a successful update audit. The field is populated only for authorized Doctor readers, including the already authorized examining doctor; it is omitted for Family Member readers. As with the existing optional Doctor visit data, no new cross-family disclosure is introduced.

Expose it consistently for existing GET and PUT `/api/v1/patients/{patientId}/medical-record`, including before a `MedicalRecord` row has been created. Null fields are omitted according to the existing JSON convention. Do not modify request DTOs, controller envelopes, URLs, statuses or authorization rules.

The Web form reads `record.primaryFamilyContact`. The PDF template receives that same value from the freshly authorized record response; it performs no independent family selection. Keep the narrower patient-profile API and its failure/retry behavior unchanged. Clinical reads/PDF export must still work when the separate profile read is denied.

## Global constraints

- No schema, entity, migration, dependency or package-version change; V19 is the highest migration file inspected in this checkout, and no V20 is reserved.
- No live/shared database reads or writes, reset, reseed, or deletion during implementation verification. Use isolated H2 and synthetic intercepted browser fixtures.
- Preserve existing patient/profile/medical-record/PDF authorization, `/api/v1` routes, `ApiResponse<T>`, audit behavior and error handling.
- Preserve the entire outpatient form and the approved six-row metric box; missing information stays blank.
- Keep documentation, identifiers and comments in English; product text stays Vietnamese.
- Preserve unrelated owner changes. Do not commit, push, open a PR or restart the main backend as part of this scoped implementation unless separately authorized.

## Acceptance criteria

- A primary accepted relative appears identically in Web/PDF I.11, even when the legacy emergency-contact string contains the demo sentence or a different person's details.
- Non-primary, Pending, Rejected and other-patient links never supply the contact.
- No primary, multiple primaries and missing individual contact parts render safely without guessed values.
- GET and history PUT preserve the new response field; accepted Family Member readers do not receive it.
- Reassignment/removal of the primary is reflected on a fresh read/export; lookup failures remain visible errors.
- Long Vietnamese names/addresses and text containing `<`, `>` or `&` remain readable and escaped; the Web does not overflow at 390px and the actual Java PDF retains its content within page bounds.

## Out of scope

Seed data cleanup, migration renumbering, a new primary-contact selection UI, changes to FamilyLink acceptance/removal concurrency, a manually editable emergency-contact form, historical contact snapshots, unrelated profile/Staff/Mobile screens and removal of the owner's referral defaults.
