# Standard API Response Design

## Intent and approval

The owner approved the explicit-controller-wrapper approach in conversation on
2026-12-08. Give the existing REST endpoints one predictable response contract
without changing clinical rules, authentication, or database schema. The owner
subsequently requested the MangaBlade-style `/api/v1` application prefix.

## Approaches

- **Chosen: explicit controller wrapping.** Each JSON controller returns
  `ResponseEntity<ApiResponse<T>>`. HTTP status and response type remain visible.
- Automatic `ResponseBodyAdvice` wrapping was considered but rejected: it hides
  behavior and requires special handling for health, empty responses, and files.
- Keeping successful DTOs unwrapped is valid HTTP, but does not meet the owner's
  request for a common success/error envelope.

## Contract

`ApiResponse<T>` has `success`, `message`, `payload`, `code`, and `fieldErrors`.
Omit null fields. Use `payload` for successful data, preserve existing error
`code` values, and use singular `fieldErrors: Map<String, String>`.

- Success: `success=true`, English developer message, typed `payload`.
- Failure: `success=false`, English developer message, stable `code`.
- Validation: include every invalid field; retain the first message when a
  field has multiple violations. Preserve the existing first-field summary
  message for compatibility.
- Unexpected failure: HTTP 500, `INTERNAL_ERROR`, generic message, server-side
  logging without returning exception messages, SQL, or stack traces.
- Preserve framework HTTP statuses and headers; a bad path variable or HTTP
  method must not become a 500 because of a generic exception handler.
- Use `/api/v1` for application URLs, preserving endpoint suffixes and HTTP
  statuses: 200 reads/updates, 201 creates, 204 logout with no body. Do not wrap
  or version `/actuator/health`.
- No `ResponseBodyAdvice`, timestamps, trace IDs, pagination redesign, or
  duplicated numeric HTTP status in the body.

## Boundaries

- Controllers wrap existing DTOs; services and repositories keep their current
  interfaces and behavior.
- Owner follow-up: match MangaBlade's controller style. Store the service result
  in a local variable, then explicitly set `success`, `message`, and `payload`
  using `ApiResponse.<T>builder()`. Keep the immutable record with Lombok
  `@Builder`; the wire contract and existing error factories stay unchanged.
- `GlobalExceptionHandler` produces the envelope for controller/MVC failures.
- Spring Security's 401/403 writers use the same envelope and Jackson JSON
  serialization, not string concatenation. Keep authentication rules unchanged.
- Web `apiRequest<T>` unwraps `payload` so existing auth callers still receive
  `LoginResponse` / `UserInfo`. Its `ApiError` retains `status` and `code` and
  additionally exposes optional field errors.
- Web/mobile translate stable codes themselves; server messages are not the
  localization contract.
- Mobile `src/api` currently contains only `.gitkeep`. Document its future
  contract; do not invent a mobile client or modify Expo APIs.
- Versioning follow-up: move all four controller prefixes, login permit rule,
  and doctor/staff/admin role matchers to `/api/v1`. Update web auth paths and
  HTTP contract tests together. Keep `VITE_API_URL` as the server origin; do not
  retain unversioned aliases. Verify login remains public and all three role
  restrictions still apply under the new prefix.

## Scope and safety

Update all four current controllers: Auth, Patient, MedicalRecord, and CarePlan.
Migrate all current callers of the old backend `dto/ApiError`; remove that old
record only after no callers remain. Do not recreate the user's deleted
`exception/ApiError` or `ClinicalQueryHelper`.

The workspace contains uncommitted owner changes, including clinical controllers,
entities, repositories, service tests, and `pom.xml`. Preserve those changes.
No database migrations or shared-database calls are needed. No commits, pushes,
PRs, UI changes, or unrelated refactors. Use existing Java/Jackson dependencies.
One web development-only test dependency (Vitest) may be added for fetch contract
tests; there are currently no web test scripts.

## Verification

Test JSON shape, omitted nulls, all current controller actions, real HTTP statuses,
validation fields, framework errors, security 401/403, JSON escaping, logout 204,
and unwrapped health output. Mock services/repositories for HTTP contract tests;
never require shared Azure credentials.

Test web payload unwrapping, 204 without JSON parsing, errors/field errors, network
failure, and existing public-login versus authenticated-401 behavior.

Baseline before implementation: backend `sh ./mvnw test` succeeds (58 tests,
0 failures/errors, 1 database-dependent test skipped); web `npm run build`
succeeds. A passing baseline is not evidence of the new contract.
