# Prescription Workspace Design

## Agreed outcome

Rebuild only the Doctor patient's Prescription tab using the latest interactive
prototype at `.superpowers/artifacts/prescription-split/mockup.html`.

The owner approved these business rules:

- Issued prescriptions cannot be edited. The doctor can stop a course and create
  another course with a new prescription ID.
- Stopping and creating are separate explicit actions. Creating from this tab
  does not automatically stop, replace, or reactivate another prescription.
- A prescription created in this tab may be independent of an appointment.
  Never attach it to an older appointment merely to satisfy a database constraint.
- Existing medicines, historical item versions, Taken/Missed doses, and audits
  remain stored. Removing editing is not permission to erase history.

## Screen

- Keep the existing application navigation, patient header, and other patient tabs.
- Place compact patient-wide adherence statistics above the workspace. Retain
  7-day, 30-day, and all-time ranges and the existing completed-dose denominator.
  No completed doses means an unavailable rate, not zero percent.
- Left column: read-only Active prescriptions and their current medicine lines,
  including dosage, times, duration in days, and prescribing doctor. Keep the
  separate Stop action with its confirmation dialog. No Edit or Re-prescribe action.
- Place history below the left list, initially collapsed. Open it after a
  successful stop. Existing details remain read-only and show duration in days.
- Right column: an inline new-prescription form containing patient identity,
  diagnosis, start date, medicine rows, and optional notes.
- Do not include a source-prescription selector, replacement note, or replacement
  submit label. The submit label is `Kê đơn mới`.
- Each medicine expands independently. Initially open the first row and collapse
  the remaining rows to one line with its name and open/remove controls. Preserve
  every draft value when toggling, and open a newly added row.
- The medicine input searches the existing active catalog, as in the examination
  flow. Support typing, mouse selection, arrows, Enter, Escape, and outside click.
  New typing clears the selected catalog identity. A typed name is not a selection.
- In this form, suggestions show one compact name/strength line. Omit the route
  subtitle; preserve the existing examination picker's default presentation.
- Initialize production with an empty medicine draft, not the prototype's samples.
- Retain independent loading, permission, no-data, and request-error states.
  Reveal the invalid medicine row when validation fails.

## API and storage decisions

Reuse these routes and existing Web clients:

| Route | Use |
|---|---|
| GET /api/v1/patients/{patientId}/prescriptions | Active courses and history |
| GET /api/v1/prescriptions/{prescriptionId} | Read-only details |
| GET /api/v1/medicines?q=... | Active catalog search |
| POST /api/v1/prescriptions | Create and generate dose schedule |
| PATCH /api/v1/prescriptions/{prescriptionId}/stop | Explicit stop |
| GET /api/v1/patients/{patientId}/medication-adherence | Patient-wide statistics |
| GET /api/v1/patients/{patientId}/medical-record | Existing appointment metadata |

The existing POST currently requires `appointmentId` in the request, entity, and
SQL schema. Make it optional while keeping the same route and 201 envelope.
For a missing/null appointment, require the patient's responsible doctor. Keep
the existing validation and prescriber permissions when an appointment is supplied.
Do not create a fictitious Appointment row or resolve an implicit latest visit.

Use one new Flyway migration to make `Prescription.appointment_id` nullable;
preserve its foreign key for non-null values and all existing data. V14 is the
candidate in this checkout, which currently ends at V13. Recheck team branches
and coordinate the version before creating the migration.

Remove the PUT prescription-edit endpoint. A PUT to an existing prescription
resource then receives the framework's HTTP 405 and existing JSON error envelope.
Retain the response's legacy `startDateEditable` field as false for compatibility.
Do not remove historical medicine-version columns or data.

The new Web form omits appointmentId. Responses may omit this null property;
Web types and links must handle absent/null values. Old appointment-linked
prescriptions retain their links. Mobile currently does not consume this property.

Reuse canonical medicine identity, inclusive item-date checks, dose generation,
overlap validation, responsible-doctor checks, and transaction/audit behavior.
Compute the form's endDate using existing `getPrescriptionEndDate`; preserve the
POST's existing optional-endDate contract for other callers.

## Implementation decisions

- Extract the examination's search logic into a small shared
  `MedicineSearchInput`. Both the examination and the new form consume it;
  a compact presentation option applies only to the new form.
- Reuse existing request clients and payload validation helpers where applicable.
  No generic form engine, new state library, new application API route, or new
  application environment variable is required.
- Keep drafts in component state, keyed to the patient. Stopping an old course or
  refreshing adherence must not reset the new form. Clear after acknowledged
  creation or the explicit reset action.
- Existing visit completion still uses `createForVisit`, including its previously
  approved automatic-stop exception. This change does not redesign that flow.
- Existing visit results and PDFs remain visit-bound. An independent prescription
  must not appear retroactively in their medicine lists.
- Preserve Prescription row locks used by stopping, intake confirmation, and
  missed-dose processing. UI prevents repeated submission and never automatically
  retries an ambiguous POST; this change does not add general request idempotency.

## Verification and boundaries

Verify optional appointment creation, authority checks, 405 editing rejection,
unchanged old results, dose creation and stop behavior, draft isolation,
catalog selection, collapsed-field validation, and patient-wide adherence refresh.

Use H2 and intercepted browser requests for normal verification. Test the new
Flyway migration only in a dedicated disposable local SQL Server database.
Do not reset the owner's database, run unmerged migrations on shared Azure SQL,
change call functionality, publish Git changes, or copy prototype clinical data
into production.
