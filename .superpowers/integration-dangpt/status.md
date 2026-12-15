# Integration checkpoint — steps 1–3

- Source branch: `dev_hieuchu`, saved through `3eff6da`.
- Saved commits: `127dd81` (reviews/reminders), `1040805` (agenda/Jitsi), `3eff6da` (docs).
- Integration branch: `integration/dev-dangpt-jitsi-20261214`.
- Incoming branch: `origin/dev_dangpt`, `dcc4ada`.
- Merge is deliberately pending with all code resolutions staged. No merge commit, push, or PR.
- All 24 Git conflict paths resolved; no conflict markers in application sources.
- Local `.gitignore`, Mobile `.env`, and three unrelated older design specs remain outside the saved commits.

## Resolution decisions

- Preserve CCCD plus optional Elderly gender in login/session/profile/registration, and gender plus booking limits in bookable patients.
- Preserve SQL clinical alerts, watch queries, row locks and new operation-report/visit vital queries together.
- Preserve prescription identity/version/start-date/diagnosis rules, Vietnamese medicine display names, and visit prescriptions/results.
- Owner explicitly approved automatic replacement on visit completion: the responsible doctor may stop whole Active prescriptions containing the new current catalog medicine. Replacement loads IDs only, then locks rows in ID order before checking state/items; pending-dose changes and audits share the completion transaction. Other doctors cannot auto-replace.
- Preserve Elderly medication/dashboard, Family prescriptions/watch alerts, and Jitsi receiver; add shared notification screens, service/family-link routes and shortcuts.
- Preserve patient agenda header tools, search context, clinical tabs and list navigation state; add visit filters/pagination and care-order CSS/routes.
- Adapt overview requests to the paginated appointment API and collect all pages before selecting the patient's next visit.
- Rebuild Mobile lockfile with Expo SDK 58-compatible sharing/file-system modules, retaining WebBrowser.

## Verification at this checkpoint

- Backend compilation plus 98 focused contract/service/JPA query tests passed; JPA tests use isolated H2 with Flyway disabled.
- Web production build passed; Web lint passed with existing warnings.
- Mobile TypeScript and lint on the five manually merged source files passed.
- Full Mobile lint: 14 errors / 4 warnings in unchanged or incoming files; not fixed as part of conflict resolution.
- Staged whitespace check passed. Full regression and real-device tests are deferred to step 5.

## Deferred to step 4

- `V11__patient_review.sql` and `V11__link_prescription_items_to_medicine.sql` still share a version.
- Git accepted incoming migration renames (appointment reason V7→V8, queue V8→V9, medicine catalog V9→V10, item catalog link V10→V11). Their history must be reconciled against the actual database before any migration change or backend restart.
- Do not run Flyway, repair migration history, rename applied scripts, or change shared schema based only on the Git result.
- No shared database changes or backend restart during steps 1–3.

## Step 4 completed — owner-approved local reset, 2026-12-14

- Owner authorized using Dang's Flyway chain, increasing this branch's version, and deleting the local database contents to start again.
- Confirmed running backend target was `jdbc:sqlserver://localhost:1433;databaseName=ecare`, served by Docker container `ecare-sqlserver` bound only to loopback. No Azure/shared database was accessed.
- V1–V11 match `origin/dev_dangpt` byte-for-byte. Renamed this branch's unchanged review script to `V12__patient_review.sql`; no duplicate versions remain.
- Built a clean backend JAR and checked that it contains exactly the 12 current scripts.
- Stopped old backend PID 24112, recreated only local `ecare`, restored the existing `ecare_app` login's database user/db_owner role, and launched backend PID 113496 with Flyway enabled and Hibernate validate.
- Reused existing process/container credentials only in memory/environment. No secrets were written to configuration, scripts or responses.
- Actual SQL Server Flyway history has 12 successful entries, versions 1–12; schema contains 34 user tables including Flyway history. Hibernate validation passed and health returned HTTP 200 / UP.
- Old local test data is removed; only migration seed data remains. No automatic recreation of the previous demo dataset.
- Merge remains pending/staged; full regression and final merge commit remain outside this step.
