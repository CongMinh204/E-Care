# Additive Local Demo Dataset

Owner approved in conversation on 2026-12-13.

## Goal and scope

Populate a coherent, fictional E-Care demonstration dataset in the existing local
`ecare` database without updating or deleting existing rows. Do not connect to
Azure, change application behavior/schema, modify applied Flyway migrations,
or touch unrelated user changes. Do not commit or push.

## Approaches

- **Add an isolated demo cohort:** selected by the owner; existing data survives.
- Reset and rebuild: rejected because it would discard current test data.

## Dataset

- Eight elderly patients: six Active and two Inactive; four family members with
  Accepted, Pending, and Rejected links.
- Two doctors, two nurses, two caregivers, and one staff member; use an existing
  Administrator as creator. New account hashes are copied in SQL from an existing
  sample account; no plaintext password or hash is written into source files.
- Doctor-only shifts; non-overlapping 30-minute appointments covering future
  bookings, today's queue/check-in, historical completed visits, cancellation,
  and no-show.
- Active patients receive medical records, plausible chronic conditions and care
  plans. Prescriptions use active catalog identities and canonical name snapshots.
  Inclusive duration, unique medicines, current/history item versions, dose
  schedules and Taken/Missed/Pending confirmation details must agree.
- Caregiver tasks and nurse orders cover pending, assigned/checked-in, completed,
  and eligible cancellation states without double-booking checked-in workers.
- Patient-owned simulated devices, timestamped readings, fall/SOS events,
  deduplicated Open/Acknowledged alerts and doctor-resolved alerts.
- Notifications use plain Vietnamese; technical type codes and medicine names
  remain unchanged. Audit entries reference actual demo actions.
- Seed SQL symptom reports and their items as database examples. The current
  SymptomReportService uses RAM, so these SQL rows will not appear in that API.
  Do not alter that service as part of this task.
- Leave PasswordResetToken and SystemSetting empty unless an implemented workflow
  needs them; do not invent valid reset credentials or table-driven timing defaults.

## Execution and safety

Use a standalone local-only script, not a Flyway migration. Connect by executing
sqlcmd inside the verified `ecare-sqlserver` container. Require database `ecare`,
the expected local server identity, SQL Server Developer Edition, and migrations
V1–V10. Use clinic time (Asia/Ho_Chi_Minh), a versioned dataset marker and
namespaced fake identities. Refuse collisions and partial datasets.

Run inserts and assertions in one transaction with XACT_ABORT and an application
lock. Default to dry-run/rollback; require `--apply` for commit. A completed marker
makes subsequent runs no-ops, preserving later user edits to the cohort.

## Verification

First run assertions against the unseeded database to demonstrate missing-data
failures. A dry run must pass all scenario assertions and leave all original rows
unchanged. Apply once, verify all old row fingerprints, run again and prove no
duplicate rows or further changes. Check foreign keys, cross-patient ownership,
creator roles, schedules, statuses, prescription dates/versions/doses, alert source
and handler consistency, notification ownership and scenario coverage.
