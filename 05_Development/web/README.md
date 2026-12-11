# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## E-Care API response contract

All application endpoints use `/api/v1`, including `/api/v1/auth/login`,
`/api/v1/patients`, and `/api/v1/patients/{patientId}/medical-record`.
`VITE_API_URL` remains the server origin (for example, `http://localhost:8080`);
include `/api/v1` in each endpoint path, not in that environment variable.
Unversioned application endpoints are not retained as aliases.

Application JSON endpoints return a shared envelope. Successful responses use
the existing HTTP status (200 for reads/updates/login, 201 for creation):

```json
{
  "success": true,
  "message": "Request successful",
  "payload": { "patientId": 7 }
}
```

Failures retain their HTTP status (for example, 400, 401, 403, 404, 409, or 500)
and stable error code. Null fields are omitted:

```json
{
  "success": false,
  "message": "title: must not be blank",
  "code": "VALIDATION_ERROR",
  "fieldErrors": { "title": "must not be blank" }
}
```

`fieldErrors` appears for field validation failures and includes every invalid
field. Messages are English developer diagnostics; web/mobile should translate
`code` locally rather than matching message text. Existing business error codes
are preserved. Unexpected server failures use `INTERNAL_ERROR` without returning
exception details; otherwise unmapped framework HTTP errors use `HTTP_ERROR`.

Use `src/api/client.ts` for application API calls. `apiRequest<T>()` unwraps
`payload`, so screens and `src/api/auth.ts` still receive their original DTOs.
Failures throw `ApiError` with `status`, `code`, and optional `fieldErrors`.
There is no fallback for legacy unwrapped success responses: deploy the backend
and web client contract change together.

Exceptions:

- Logout returns HTTP 204 with no response body and is not parsed as JSON.
- `/actuator/health` keeps the standard Actuator response and is not wrapped;
  check it directly rather than through the application payload-unwrapping helper.
- Spring Security 401/403 responses use the same error envelope.

The mobile API folder currently has no client implementation. When one is
added, use this same contract: unwrap successful `payload`, preserve HTTP status
and `code`, expose `fieldErrors`, and handle 204 before JSON parsing.

### Latest saved vitals in the medical record

`GET /api/v1/patients/{patientId}/vitals/latest` returns the latest saved
`VitalReading` with a positive HR or SpO₂ for that patient, ordered by
`measuredAt` descending, then reading ID descending. It uses medical-record
view permissions and logs access. It does not require a `MedicalRecord` row
or a currently assigned/connected watch.

The payload contains `patientId`, `heartRate`, `spo2`, and `measuredAt`.
Both metrics come from the same row; missing or non-positive metrics are omitted,
never filled from older measurements. When no usable measurement exists, the
response is HTTP 200 with `success: true` and no `payload`; the client normalizes
this to `null`. Authorization, missing patients, and server/network failures
remain errors, not empty measurements.

The record labels these values as saved measurements and displays their original
local measurement time, not the fetch time. It does not use the live-watch
dashboard as a fallback. Deploy/restart the backend with the updated web client.

### Contract checks

```bash
npm test
npm run build
npm run lint
```

## Doctor patient-list summaries

`GET /api/v1/doctor/patients` is a separate Doctor-only view; the shared
`GET /api/v1/patients` contract is unchanged. It includes all assigned patients,
including Inactive patients and patients without a medical record. Each DTO has
the identifying fields, age, `activeConditions`, optional `lastCompletedAt` and
`nextBookedAt`, and the boolean flags `hasBookedToday`, `hasCriticalAlert`,
`hasWarningAlert`.

Completed visits cover the patient's full history. Upcoming and today's
`Booked` appointments belong to the logged-in doctor. Dates and birthdays use
`Asia/Ho_Chi_Minh`; database timestamps are displayed as clinic-local values,
without conversion to the browser's timezone. Active condition names have a
stable name/ID order; the first displayed name does not mean the primary disease.

The list performs accent-insensitive name/code/phone search, combines independent
exam/alert/today filters, then sorts by highest unresolved severity, today's
booking, name and code before paging 20 rows at a time. Filters and page are in
the URL. Summary and popup refreshes run every 10 seconds only while visible.

Patient-scoped saved-alert endpoints are:

```text
GET  /api/v1/doctor/patients/{patientId}/alerts
GET  /api/v1/doctor/patients/{patientId}/alerts/{alertId}
POST /api/v1/doctor/patients/{patientId}/alerts/{alertId}/acknowledge
POST /api/v1/doctor/patients/{patientId}/alerts/{alertId}/resolve
```

The list endpoint returns only `Open`/`Acknowledged` records, Critical first.
Detail still reads a Resolved record. Actions return the updated DTO, record
the acting user and audit entry, and use conditional state updates: a repeated
or stale transition returns HTTP 409 `CONFLICT` without overwriting the existing
handler/note. Resolve accepts `{ "note": "..." }` (optional note, maximum 500
characters). Wrong-patient alert IDs return `ALERT_NOT_FOUND`; another doctor's
patients remain forbidden.

Successful acknowledge/resolve audits share the alert transaction, so a rollback
cannot leave a misleading success entry. Both updates recheck the responsible
doctor in the database. Pre-mutation polling responses cannot overwrite a saved
result. Resolution notes remain separate per patient/alert while switching
selection, and the note is read-only during a database write.

The clinical list and its popup use the **SQL `Alert` table**, not `LiveStore`.
Serial watch ingestion now writes to this same table. No database migration or
seed changes are needed.
No alerts does not mean clinically stable, and API failures are not converted
into empty/healthy results.

`/doctor/alerts?patientId=...&alertId=...` opens the exact saved alert and uses
only the patient-scoped database endpoints. Invalid/missing selections do not
fall back to another alert or the watch. Without either query parameter, the
existing watch-alert screen retains its endpoints and response DTOs; those
endpoints now read the same saved SQL alerts as described below.

### Watch-to-database ingestion

`WatchIngestionService` receives serial data/events and resolves the configured
`ECARE_SERIAL_DEVICE_UID` to an **Active, assigned Device** at receipt time.
Unregistered, unassigned or Inactive devices do not create alerts. Configure
the correct serial port for the host and restart the backend after deployment;
this change does not register devices or change their patient assignments.
Assignment/reactivation tooling must update `Device.assignedAt` to a **distinct
stored timestamp**, even when reassigning the same patient. RAM vitals and
detection counters are scoped to `(deviceId, patientId, assignedAt)`. This checkout
has no assignment-write endpoint; unobserved external off/on changes that reuse
the same timestamp cannot be distinguished from the same ongoing assignment.

The existing serial rules are retained: heart rate above 120 bpm or SpO2 below
94% for ten consecutive valid, finger-on samples. `FALL_DETECTED`, `SOS_ON` and
`SOS_ON_VITALS` also create saved alerts. This is persistence integration, not a
replacement of the existing detector with the full clinical threshold engine.
Matching `Open`/`Acknowledged` rows are updated, including occurrence count and
latest triggered time, without resetting the handler/state or downgrading
Critical. Resolved records remain history; a subsequent event creates a new row.
`SOS_OFF`, `FALL_CLEARED` and normal readings do **not** resolve clinical alerts.

`/api/v1/watch/dashboard` and `/api/v1/watch/alerts` now read saved Vital Sign,
Fall and SOS alerts for the assigned patient. They retain their existing JSON
DTOs, uppercase codes and UTC `createdAt`; IDs now always come from `Alert`.
Vital `type` codes are neutral (`HEART_RATE`, `SPO2`, `BLOOD_PRESSURE`,
`TEMPERATURE`, or `VITAL_SIGN`), because the schema does not prove high/low
direction or which device produced a stored record. `FALL` and `SOS` are retained.
These endpoints select clinical categories, not proven device provenance.
Both Open and Acknowledged count as unresolved on the dashboard. Watch and
patient-scoped actions share stored states, notes and transaction-scoped success
audits. Only an accepted family member or the responsible doctor may acknowledge;
only the responsible doctor may resolve. Repeat/stale actions return 409.

Realtime measurements/history still use a patient-scoped RAM cache. Reassignment
cannot relabel the previous patient's measurements as the new patient's.
Persisted alerts survive a backend restart; RAM measurements do not. Old
in-memory alerts are not imported because their historic patient identity is
not reliable. A failed ingestion is logged without a successful RAM fallback;
there is no durable offline serial queue/replay in this change.

`tests/doctor/patientList.browser.js` is a function scenario for the Playwright
browser harness, against the web dev server on `http://127.0.0.1:5177`. It creates
an isolated browser context and intercepts every application API request,
including writes; it does not modify application database records. API adapters
and filter/sort/date helpers are also covered by the regular Vitest suite.
`tests/doctor/patientAlertRaces.browser.js` adds delayed-poll/mutation, per-alert
draft and contact-error/retry regressions with the same API isolation.
