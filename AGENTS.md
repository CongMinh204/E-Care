# E-Care – Agent Instructions

Read `CLAUDE.md` before changing this project for domain decisions, architecture,
database safety, and team workflow. Also follow any more specific `AGENTS.md`
inside the directory you are working in.

Reply to the owner in short, plain Vietnamese. Keep documentation, identifiers,
and code comments in English. Do not commit, push, or open a pull request without
approval. Preserve existing user changes and never write secrets into files or
responses.

User-facing notification titles and content must use plain Vietnamese for elderly
users. Keep technical notification type codes and medicine names unchanged.

## Watch alert storage

- Clinical alerts use the SQL `Alert` table for both watch APIs and the Doctor
  patient list. `LiveStore` holds only patient-scoped realtime measurements/history,
  not a second alert list or independent alert IDs.
- Serial ingestion resolves the configured Active device's assigned patient at
  receipt time. Do not guess an owner for old RAM data or relabel cached readings
  after reassignment.
- Reassignment/reactivation must give `Device.assignedAt` a new, distinct stored
  value, even for the same patient; cache/detection identity is
  `(deviceId, patientId, assignedAt)`. Do not reuse an assignment timestamp.
  There is no device-assignment write endpoint in this checkout yet.
- Preserve unresolved-row deduplication and transaction/row-lock protection.
  Repeated signals must not reset Acknowledged state, handlers or saved notes.
- Normal readings, `SOS_OFF` and `FALL_CLEARED` must not resolve a clinical alert.
  Resolution is the responsible doctor's action; success audits share the update
  transaction. Do not silently fall back to RAM when database writes fail.
- Persistence integration retains the existing serial detection thresholds; it
  does not implement the full configured clinical threshold engine.

## API conventions

These are the current owner-approved API conventions. They supersede the older
unversioned URL and error-body examples in `CLAUDE.md`; other project decisions
there remain unchanged.

### 1. Versioned URLs

All application REST endpoints use `/api/v1`:

```text
POST /api/v1/auth/login
GET  /api/v1/patients
GET  /api/v1/patients/{patientId}/medical-record
```

Keep controller mappings, Spring Security matchers, API clients, and tests
consistent when changing routes. Login is public; `/api/v1/admin/**`,
`/api/v1/staff/**`, and `/api/v1/doctor/**` retain their respective role checks.
Do not add unversioned aliases unless requested.

### 2. Thin controllers and explicit builders

Follow `Controller → Service → Repository`. Controllers receive and validate
requests, identify the caller, delegate to a Service, and build the response.
Business rules belong in Services, not Controllers.

Store the Service result in a local variable, then return a typed
`ResponseEntity<ApiResponse<T>>` using the explicit Lombok builder:

```java
var record = medicalRecordService.getMedicalRecord(
        CurrentActor.fromRequest(httpRequest), patientId);

return ResponseEntity.ok(
        ApiResponse.<MedicalRecordResponse>builder()
                .success(true)
                .message("Request successful")
                .payload(record)
                .build()
);
```

Do not replace this controller style with automatic response wrapping or a
success factory. Keep Services independent of the HTTP response envelope.

### 3. Shared JSON response structure

Use the existing `ApiResponse<T>`:

- `success`: whether the operation succeeded.
- `message`: an English developer-facing description.
- `payload`: the response DTO or list of DTOs, not a JPA entity.
- `code`: a stable error code for failed requests.
- `fieldErrors`: validation messages keyed by request field, when applicable.

Omit null fields. Keep the names `code` and `fieldErrors`; do not rename them to
`error` or `fieldsErrors`. Clients unwrap `payload` and translate error codes
locally rather than matching message text.

For the Doctor medical-record and prescription modules, keep Vietnamese business
conflict messages in `05_Development/web/src/doctor/clinicalErrors.ts`, not the
shared `i18n/vi.ts` or `i18n/en.ts`. Match specific error codes; keep the existing
application fallback for unrelated authentication, network, and validation errors.

### 4. Centralized errors and request validation

Use `GlobalExceptionHandler` and `ErrorCode` instead of repeating error-handling
`try/catch` blocks in Controllers. Use `@Valid` with constraints on request DTOs,
such as `@NotBlank`, `@NotNull`, and `@Size`.

Return all field validation errors in `fieldErrors`. Spring Security 401/403
responses must use the same error envelope and Jackson serialization. Never
return SQL details, exception internals, or stack traces to clients.

### 5. Meaningful HTTP status codes

| Status | Meaning |
|---|---|
| `200 OK` | Successful read, update, or login |
| `201 Created` | Resource created |
| `204 No Content` | Successful logout; no response body |
| `400 Bad Request` | Invalid request data |
| `401 Unauthorized` | Missing or invalid authentication |
| `403 Forbidden` | Access denied |
| `404 Not Found` | Resource not found |
| `409 Conflict` | Conflict with the current resource state |
| `500 Internal Server Error` | Unexpected server failure |

Do not return HTTP 200 for failures or convert framework 4xx errors into 500.
Preserve framework response headers when handling their exceptions.

Exceptions to the application envelope:

- Logout remains HTTP 204 with no body; clients must not parse it as JSON.
- `/actuator/health` remains unversioned and unwrapped.

For JSON examples and frontend handling, see
`05_Development/web/README.md`. Add or update contract tests when changing an
endpoint, its status, validation, or response shape. Do not alter business rules
or database schema merely to standardize API responses.

## Prescription medicine identity

- New or updated prescription items require an active catalog `medicineId`;
  the backend stores the catalog's canonical name as a historical snapshot.
- Owner-approved edit UI rule: existing catalog-linked medicine identity
  (`medicineId` and displayed name) is read-only. The unit of every existing
  prescription item is also read-only. Retain explicit catalog reconciliation
  for legacy items without a medicine ID.
- Active prescription edits keep the original diagnosis. A start date is editable
  only before that date in `Asia/Ho_Chi_Minh` and with no Taken/Missed doses on any
  item version; the API exposes `startDateEditable` and rechecks on update.
- Edits/stops, dose confirmation and missed-dose transitions share the pessimistic
  Prescription row lock. Acquire it before checking eligibility or loading a dose
  for confirmation; missed-dose batches must recheck Pending state under that lock.
- Update requests may identify retained current lines by `itemId`; reject foreign
  or retired IDs and changes to an existing catalog identity/name or unit.
  Legacy reconciliation may supply a catalog ID but must retain its original unit.
- On update, derive `endDate` from `startDate + max(current durationDays) - 1`,
  never from retired items or a client-supplied manual date. Creation retains its
  optional endDate contract and inclusive per-item date validation.
- Hard-block repeated medicine IDs within one prescription. Across prescriptions,
  check only current items in other Active prescriptions whose inclusive item
  date windows overlap: `startDate` through `startDate + durationDays - 1`.
- Owner-approved visit completion exception: when the responsible doctor completes
  a visit and prescribes an existing medicine again, stop the whole Active
  prescription containing that current catalog medicine before creating the new
  course. Acquire the same Prescription row lock and recheck current state/items;
  stop, new prescription, dose changes and success audits share the completion
  transaction. Other doctors cannot replace the responsible doctor's prescriptions.
- An optional prescription `endDate` must not precede any item's final day.
- Preserve prior item versions and past doses on update. `is_current = 0` items
  remain readable history, not inputs to the current regimen or duplicate checks.
- Legacy medicine IDs stay nullable until explicitly selected by the doctor.
  Never guess identities or delete legacy data. Overlapping unresolved current
  items require catalog reconciliation before prescribing another course.
- Different catalog IDs/strengths remain allowed. Ingredient soft warnings,
  interaction checking, and combination-ingredient decomposition are not part of
  this change.
