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
