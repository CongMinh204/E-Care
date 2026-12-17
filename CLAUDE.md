# E-Care (SWP391) – notes for Claude Code

Read this first in every session. Last updated: 2026-12-14.

## 0. How to work with Aiden

- The project owner and team leader is **Aiden**. He chats in Vietnamese: **reply in Vietnamese, plain and short** (he often reads on a phone). Code identifiers and code comments are in **English**. Explanatory and guide files in the repository (`05_Development/SETUP.md`, `05_Development/AUTH.md` and similar) are written in **Vietnamese only**, no English copy. The mock-up UI text is Vietnamese.
- When you mention a use case, workflow or screen, say plainly what it is about, not only its ID.
- **Do not commit, push or open a pull request without his approval.** He reviews first and decides. Only he merges into `main`.
- Do not invent facts about the project. If something is not here or in the SRS, ask.
- Every diagram follows `diagram-rules.md`; rule changes need his approval first. Show new or redrawn diagrams to him before they go into a document.
- Team documents live on the team Google Drive (master copy). **Do not copy documents into this folder unless he asks.** On every Drive update, upload the new file and trash the outdated one (only the version in use stays; `.png` in the PNG folder, `.drawio` in the DrawIO folder).
- Do not regenerate the ERD specification/explanation docx on every ERD change; make them only when he asks.
- Never write the database password or any secret in a file, commit, pull request, screenshot or reply.

## 1. What this is

E-Care (Elderly Care Center) is a web + mobile platform attached to a **medical center for elderly people**. Elderly users or their family members self-register, book medical appointments, follow vital signs from a smart watch, receive alerts, report symptoms and request caregiver tasks. The center's Staff, Doctors, Nurses and Caregivers do the care work.

- Model: medical-center model **with a Staff actor**. Caregiver is a center employee (not an outside provider).
- The only device is the **smart watch**, and it is **simulated** by a Device Simulator (one screen with many health scenarios). No AI camera. SOS exists only on the watch.
- Scope is simplified, but with a full rule engine (sustained-abnormality detection, default thresholds configured by Staff) and fall detection with confirmation on the watch.
- Out of scope: realtime messaging, payment for care services.

## 2. Roles (actors)

| Role | Platform | Summary |
|---|---|---|
| Elderly | Mobile | The patient: reminders, confirms medication, views vitals, reports symptoms, requests caregiver tasks, family link, confirms/cancels fall and SOS on the watch. |
| Family Member | Mobile | Linked to patients by phone number (the other side accepts). Follows vitals, alerts, prescriptions, adherence and appointment results; books appointments; requests caregiver tasks. |
| Doctor | Web | Medical records, care plans, personal thresholds, prescriptions, appointment results, alerts, symptom reports, proposals. Has a working schedule. |
| Staff | Web | Creates Doctor/Caregiver accounts, **checks in patients**, registers devices, enters **doctors'** working schedules, assigns the responsible doctor, configures default thresholds and the symptom and caregiver-task catalogs, views operation reports. |
| ~~Nurse~~ | - | **Removed from the system (2026-12-15, team decision).** No screens, API or account creation. Old Nurse accounts are locked by `V18` and cannot log in; `UserRole.NURSE` and the DB value `'Nurse'` stay only so old audit rows can still be read. |
| Caregiver | Mobile | Caregiver tasks (assigned automatically), check-in/out, results. No working schedule. |
| Administrator | Web | Creates **Staff** accounts; sees every account except other Administrators (Staff, Doctor, Caregiver, Elderly, Family Member) and can lock or unlock them (2026-12-15); views audit log and statistics. The role of an account cannot be changed after creation. |
| Smart Watch (simulated) | Device | Sends abnormal readings, fall events, SOS; applies personal thresholds and the confirmation time on the watch. |
| Scheduler | System | Timer for reminders and missed-dose checks. |

## 3. Where things are

| Path | Content |
|---|---|
| `02_SRS/Report3_Software_Requirement_Specification.docx` | SRS: use cases (UC-xx), business rules (BR-xx), entity table (section 1.5). **The Google Doc on Drive is the up-to-date source; this local copy can be stale.** |
| `02_SRS/diagrams/png/`, `02_SRS/diagrams/drawio/` | Diagrams by file type. `E-Care_ERD` is the full ERD (source of truth for the database); `E-Care_Conceptual_ERD` is the entity-only overview |
| `02_SRS/diagrams/png/erd-by-module/`, `02_SRS/diagrams/erd-by-module/` | ERD per module; docx files explaining each entity; physical ERD (`E-Care_Physical_ERD.dbml`, `PHY_ERD_*.png`, specification docx) |
| `diagram-rules.md` | Rules every diagram must follow |
| `05_Development/backend` | Spring Boot back end (Maven wrapper `mvnw.cmd`) |
| `05_Development/SETUP.md` | How to set up and run the back end against the shared database (read it before touching the DB) |
| `05_Development/scripts/setup-sqlserver.ps1` | Optional script for a private local SQL Server |

Layout: `05_Development/backend`, `05_Development/web` (Vite), `05_Development/mobile` (Expo), later `05_Development/simulator`.
- `web/src/`: `app` (router, layouts, role guards), `api`, `components`, `css` (every `.css` file), `i18n` (only `errors.ts`: API error messages, and `labels.ts`: Vietnamese labels of API codes), `types`, `guest` (guest home, login, reset password), `common` (profile, notifications), `doctor`, `staff`, `admin`.
- `mobile/src/`: `navigation` (one navigator per role), `api`, `components` (styles stay in `StyleSheet` and `components/theme.ts`), `i18n` (only `errors.ts`: API error messages, and `labels.ts`: Vietnamese labels of API codes), `types`, `auth` (login, reset password, choose account type, register elderly / family), `common`, `elderly`, `family`, `nurse`, `caregiver`.
- `api/` in both apps: `client.ts` (and `tokenStorage.ts` on mobile) at the root; one folder per actor holding the calls that actor makes (`api/doctor` for `/api/v1/doctor/**`, `api/staff` for `/api/v1/staff/**`, later `api/admin`, `api/elderly`, `api/family`, `api/nurse`, `api/caregiver`); `api/common` for calls shared by several roles (login, notifications, catalogs, mobile appointment booking used by Elderly and Family).
- Screen folders follow the mock-up file prefixes: `Web_`/`Guest_` → web `guest`/`common`; `DR_` doctor, `ST_` staff, `AD_` admin; `Chung_`/`DK_` → mobile `common`/`auth`; `ND_` elderly, `NN_` family, `NS_` nurse, `CG_` caregiver.
- Back-end address comes from `VITE_API_URL` (web) and `EXPO_PUBLIC_API_URL` (mobile); see each `.env.example`.

Team Google Drive root folder id `1z0-CiD-rK_jsCdlqkQ_hdcSJUSLe6AcC`: `01_ProjectIntroduction` (Report 1), `02_SRS` (Report 3), `Diagram` (`PNG`, `DrawIO`, `ERD`), `Theo dõi công việc` (task tracking).

## 4. Tech stack (decided, do not re-open)

- **Back end:** Spring Boot (Maven), Java **21**, MVC layering `Controller → Service → Repository` plus entities and DTOs, REST + JSON. Spring Security with JWT (stateless, BCrypt in `password_hash`). Role permissions are fixed in code (no Permission table).
  - Packages under `com.ecare.backend` by layer: `controller`, `service`, `repository`, `entity`, `dto`, `security`, `exception`, `config`.
  - Hibernate uses names exactly as written (`PhysicalNamingStrategyStandardImpl`): every entity sets `@Table(name = "AuditLog")` and `@Column(name = "full_name")`. Table `User` is written ``@Table(name = "`User`")``.
  - JWT HS256, subject = user id; key from `ECARE_JWT_SECRET` (random at start if empty), lifetime `ECARE_JWT_EXPIRATION_MINUTES` (default 480). No refresh token; logout only deletes the token in the app (plus audit entry). The filter reloads the account on every request, so a locked account loses access at once.
  - URL rules: `/api/auth/login` public; `/api/admin/**` Administrator, `/api/staff/**` Staff, `/api/doctor/**` Doctor; everything else needs a login. Errors are `{"code": "...", "message": "..."}` (`ErrorCode` enum); the apps translate the code.
  - Web roles: Doctor, Staff, Administrator. Mobile roles: Elderly, Family Member, Caregiver. Login sends `platform` WEB/MOBILE and a wrong platform is refused (`WRONG_PLATFORM`).
- **Database:** **SQL Server** (replaced PostgreSQL). The whole team uses **one shared Azure SQL database** (database `ecare`, one shared user `ecare_app`); a private local SQL Server is optional. Schema managed by **Flyway** (T-SQL files in `src/main/resources/db/migration`), `spring.jpa.hibernate.ddl-auto=validate` (Hibernate only checks the schema). Driver `mssql-jdbc` + `flyway-sqlserver`. Types: `uniqueidentifier` for UUID, `bit` for boolean, `nvarchar` for text, `datetimeoffset` for timestamps (appointment times use `DATETIME2(0)`).
- **Primary keys:** `INT IDENTITY(1,1)`; `BIGINT IDENTITY` for VitalReading, Alert, Notification, AuditLog, MedicationDose.
- **Connection** comes only from environment variables: `ECARE_DB_HOST`, `ECARE_DB_USER` (`ecare_app`), `ECARE_DB_PASSWORD` (secret), `ECARE_DB_TRUST_CERT` (`false` for the cloud, `true` for local), optional `ECARE_DB_NAME`, `ECARE_DB_PORT`, `ECARE_DB_URL`. `application.yml` holds no secret.
- **Run:** in `05_Development/backend`: `.\mvnw.cmd clean package -DskipTests`, then `java -jar target\backend-0.0.1-SNAPSHOT.jar`; check `http://localhost:8080/actuator/health`.
- **Web:** React + TypeScript, created with **Vite**. **Mobile:** React Native, created with **Expo**. Web and mobile only call the REST API. No shared code for now: each app keeps its own API client and types; add `05_Development/shared` later only if duplication grows.
- **Device Simulator:** a separate tool in `05_Development/simulator` (not part of web or mobile, not a user screen). It simulates the watch and sends heart rate, SpO2, blood pressure, temperature, fall and SOS events to the back-end REST API. Not created yet.
- **Registration:** only on mobile (Elderly and Family Member self-register). The web has no registration form; the guest home page only introduces the center and has Login plus a Register button that points to the mobile registration flow. Doctor, Nurse, Caregiver, Staff and Administrator accounts are created inside the system (Accounts screens).
- Notifications are in-app. UI language: **Vietnamese only** on web and mobile (2026-12-15: English removed; texts are written directly in the components, no translation keys).

## 5. Database and migrations (important)

- Tables are created by Flyway on first start. **Do not create or change tables by hand.**
- **Never edit a migration that has already been merged or run** (`V1`, `V2`, `V3`, …): Flyway checks the checksum and will fail. Every change is a **new** numbered file.
- Before adding a migration, tell the team which version number you take, so two people do not use the same number. Run a new back-end version against the shared database only after its migration is merged to `main`.
- The data is shared: do not delete or overwrite other people's test data; use fake data only, never real patient data.
- Base migrations: `V1__init_schema.sql` (31 tables), `V2__seed_catalogs.sql` (catalog data), `V3__add_appointment_check_in.sql` (adds `Appointment.check_in_time DATETIME2(0) NULL`), `V4__seed_sample_accounts.sql` (one sample account per role, phones 0900000001–0900000007, emails `<role>@ecare.test`, shared sample password listed in `SETUP.md`; skipped when the phone exists), `V5__unique_user_email.sql` (unique index on `User.email`, empty allowed), `V6__add_reset_token_failed_attempts.sql` (adds `PasswordResetToken.failed_attempts`).
- Canonical continuation aligned with `dev_dangpt`: `V7__add_user_cccd.sql`, `V8__add_appointment_reason.sql`, `V9__visit_queue_and_exam_note.sql`, `V10__add_medicine_catalog.sql`, `V11__link_prescription_items_to_medicine.sql`, then this branch's `V12__patient_review.sql`. The local Docker database was explicitly reset with owner approval on 2026-12-14 and migrated from V1 through V12. Existing databases with the earlier numbering need their own migration-history reconciliation; do not rename applied scripts or reset a shared database based on this local setup.
- `V13__add_patient_video_room_name.sql` adds nullable `Patient.video_room_name` with a filtered unique index; the local Docker database is now at V13. The first authorized video-call request assigns `ecare-` plus 16 random lowercase letters/digits under the patient row lock. Later invitations reuse that saved room. Room allocation uses `PatientRepository.assignVideoRoomName`; ordinary entity updates cannot overwrite the column, so a concurrent profile save preserves it.
- Test a migration that is not merged yet only on a private local database (see `SETUP.md` section 5). `EcareBackendApplicationTests` (starts the app and runs Flyway) runs only with `ECARE_DB_TESTS=true`.
- Physical schema: 29 tables (after `V18`): `User`, `Staff`, `Doctor`, `Caregiver`, `FamilyMember`, `Patient`, `FamilyLink`, `PasswordResetToken`, `WorkSchedule`, `MedicalRecord`, `ChronicCondition`, `CarePlan`, `Appointment`, `Prescription`, `PrescriptionItem`, `MedicationDose`, `AlertThreshold`, `CaregiverTaskType`, `CaregiverTask`, `Device`, `VitalReading`, `FallEvent`, `Symptom`, `SymptomReport`, `SymptomReportItem`, `Alert`, `Notification`, `AuditLog`, `SystemSetting` (plus `flyway_schema_history`).

## 6. Domain decisions that affect code (latest wins)

**Accounts and roles**
- Administrator creates Staff; Staff create Doctor and Caregiver; Elderly and Family Member self-register. The role is set at creation and cannot be changed (BR-03).
- Each role has its own table linked 1-1 to `User` (`Doctor`, `Caregiver`, `FamilyMember`, `Staff`). No Administrator table: it is a role value in `User` only.
- Password rule **BR-22**: at least 8 characters with an uppercase letter, a number and a special character.
- Login (UC-01) by phone number or email. Email is optional but, when given, **unique** (like the phone number; `UQ_User_email` from V5, upper/lower case ignored). Checks in order: account exists, password, status Active, platform.
- Audit log for login: `LOGIN`, `LOGIN_FAILED`, `LOGOUT`. `LOGIN_FAILED` is also kept for a phone/email that matches no account (V16: `actor_user_id` may be empty; `attempted_identifier` keeps the typed text masked, e.g. `0900***001`).
- Audit log for investigation (UC-51, V16): `AuditLog.patient_id` links an entry to the patient it touches (filter "who viewed this patient's record"). A `VIEW_*` entry of a doctor who is not the responsible doctor gets the mark `[NOT_RESPONSIBLE]` in `details`. Prescription, medical record, chronic condition and care plan changes write `field: 'before' -> 'after'` in `details`. The responsible-doctor change is `RESPONSIBLE_DOCTOR_CHANGE` (old name `PATIENT_DOCTOR_CHANGE` was renamed by V16) and names the old and new doctor. `ACCOUNT_LOCK`/`ACCOUNT_UNLOCK` name the account. Admin screen has ready-made views (record access, logins, prescriptions, doctor change, lock/unlock) and a failed-login overview (5 failures in 5 minutes = suspicious). No automatic alert or lock for now. The Admin statistics screen (UC-50, `/admin/statistics`, `GET /api/v1/admin/statistics/suspicious`) shows only unusual events of a period, from the audit log: password guessing (5 failures in 5 minutes), one IP failing against 3 or more accounts in 5 minutes, and the changes lock/unlock, password reset and responsible-doctor change. It only shows them; the `[NOT_RESPONSIBLE]` mark is not part of it.
- Password reset (UC-03) uses a 6-digit OTP, valid 10 min, max 5 wrong tries, resend after 60 s (defaults in code). Channel by role: **email** for employees (Doctor, Staff, Administrator, Nurse, Caregiver, created with an email by Staff/Admin) and Family Member; **SMS to the phone** for Elderly (real SMS not connected yet; the code is only logged). Employee and Family Member accounts therefore need an email. Mail settings come from `ECARE_MAIL_*` environment variables.
- Accounts are locked, not deleted. "Reset password" is built (2026-12-15, for testing): Staff reset Doctor/Caregiver and the Administrator resets Staff, and the password becomes the default from `ECARE_RESET_PASSWORD` (default `Ecare@2026`, BR-22 checked at start). The password is never logged or shown; audit action `ACCOUNT_PASSWORD_RESET`. Old tokens stay valid until they expire. Change the default before real use.

**Tables and naming**
- `Appointment` (a medical appointment with its result: `findings`, `conclusion`, notes; keeps `scheduled_by` FK to `User`, has `scheduled_end` and `check_in_time`; no `measurements` column, numbers go in `findings`) and `MedicalRecord` (one per patient). The name `Examination` is retired everywhere. Use "medical appointment" in text.
- `CaregiverTask`, `CaregiverTaskType` (column `caregiver_task_type_id`). `Nurse` and `NursingCareOrder` were dropped by `V18` (see "Nurse removed" below). Use "Caregiver Task" for caregiver work.
- `AuditLog` and `PasswordResetToken` are kept. `DeviceType`, `Permission`, `RolePermission`, `MedicalServiceProposal` are dropped.
- `WorkSchedule` is a **doctor's** shift only.

**Booking and assignment**
- Patients and families **self-book** a free doctor slot; the system confirms automatically; if several doctors have earlier free slots, the patient chooses the doctor. Staff do not arrange appointments manually.
- **Staff assign the responsible doctor** (BR-01: exactly one responsible doctor at a time).
- Staff enter only doctors' working schedules. Caregiver has **no** working schedule.
- Caregiver tasks are **auto-assigned** by the system to whoever is free (busy = checked in). No claiming. Caregiver task booking shows only free slots. A caregiver task can be cancelled only **before** check-in (UC-29).
- The doctor's recommended frequency and re-examination date are only **notes**; the patient books normally.
- **UC-65 Check In Patient (Staff):** the staff member verifies the patient's identity at the visit; if valid, selects today's confirmed appointment and clicks Check In; the system saves `Appointment.check_in_time` and notifies the doctor. No "Checked In" status exists. If the identity is not valid nothing is saved.

**Care orders removed (decided by the team, commit `fbf4d39` on `dev_hieppt`, 2026-12-13)**
- UC-58 Create Care Order, UC-59 View Care Order List and UC-61 Record Care Order Result, the Doctor's care order page, the Nurse's order screens and the Care Order Execution workflow are removed from the code. The numbers stay as gaps (do not renumber). Documents (SRS, diagrams, mock-up) are updated by Aiden later.
- `V18__remove_nurse.sql` drops `NursingCareOrder`, `Nurse` and `VitalReading.nursing_care_order_id`, and locks old Nurse accounts (2026-12-15: the Nurse actor is removed from the system). Run V18 on the shared database only after the team agrees.

**Medication**
- Issued prescriptions are immutable. The responsible doctor explicitly stops a course and can create a new independent course from the Prescription tab. `appointmentId` is optional on creation; never attach an independent course to an old visit. Retain prior records, item versions and Taken/Missed doses. The visit-completion automatic-stop exception remains unchanged. PUT prescription editing is removed; `startDateEditable` remains false for response compatibility.
- The elderly user confirms intake. **Only** the elderly user confirms a dose (the nurse rule was removed with the Nurse actor); family and doctors keep their view rights.
- Owner-approved medication timing (2026-12-15): send at most three in-app reminders at the scheduled time, +30 minutes and +60 minutes. Persist the highest delivered reminder slot with the notification under the Prescription lock. After downtime, send only the current 30-minute slot, never replay older reminders; stop reminders at midnight, after intake confirmation, or when the course is stopped. Pending doses become Missed only after their scheduled day ends in Asia/Ho_Chi_Minh; accepted family members are notified then. Confirmation must recheck the clinic day and course eligibility under the same lock. Retain the existing five-hour early-confirmation limit. Existing Taken/Missed history is unchanged. V19 adds MedicationDose.reminder_slot and must be coordinated before use on the shared database.

**Monitoring and alerts**
- The doctor sets personal thresholds (pushed to the watch); Staff configure the defaults; personal overrides default (BR-10).
- The watch compares readings with the thresholds itself and sends **only abnormal** readings: immediate-danger values raise a Critical alert at once; other abnormal values only after they stay abnormal for the sustained period (BR-12, default 10 min) → Warning. Open/Acknowledged alerts of the same type for the same patient are updated, not duplicated (BR-13).
- Alert states Open → Acknowledged → Resolved; family or doctor acknowledge, only the doctor resolves; no automatic escalation (BR-14, BR-15).
- Fall and SOS come only from the watch. Confirmation window on the watch (default 60 s); unconfirmed → watch sends the event → Critical alert (BR-16, BR-17). No SOS button in the app.
- UC-38 Process Abnormal Readings: the actor is the Smart Watch, not the Scheduler.
- Time values (confirmation time, sustained period, missed-dose time) are defaults in code, not tables.

**Symptoms, proposals, family link, profiles**
- The elderly user labels severity (normal / abnormal / dangerous); the system does not classify. "Dangerous" raises a Critical alert. Every report goes to the responsible doctor; the doctor's reply goes only to the elderly user (BR-18, BR-19).
- UC-62 Propose Medical Care Service is kept: the doctor's note; the patient then requests it as a caregiver task.
- Family link by unique phone number; the other side accepts; either side can remove the link (`FamilyLink`, BR-02).
- Self-registered profile = basic info + basic health indicators (`Patient.status` **Inactive**; there is no "Registered" status). Booking only a caregiver service = Standard Service Account. Fully **Active** only after the medical appointment and completed profile: the system sets `Patient.status` to **Active** when the doctor completes the patient's first medical appointment (`DoctorAppointmentService.saveExam`, audit `PATIENT_ACTIVATED`); one way, nothing sets it back to Inactive. `V20__activate_patients_with_completed_visit.sql` activates patients who already had a completed visit (not yet run on the shared database: announce V20 to the team first).
- A device is assigned to at most one patient; data from unassigned devices is rejected (BR-20). Every access to medical data is logged (BR-21).

## 7. Use cases (SRS Report 3, section 1.3.2)

Numbering has gaps on purpose (removed use cases); **do not renumber**.
- MF-01 Users: UC-01 Login, 02 Logout, 03 Reset Password, 04 Change Password, 05 Update Personal Profile, 06 Manage Staff Accounts (Admin), 64 Manage Employee Accounts (Staff).
- MF-02 Intake: UC-08 Register Account, 09 Send Family Link Request, 10 Book Medical Appointment, 11 Respond to Family Link Request, 12 View Patient List, 13 View Patient Profile, 65 Check In Patient.
- MF-03 Record: UC-14 View Medical Record, 15 Update Medical History, 16 Manage Care Plan, 17 Set Personal Alert Thresholds.
- MF-04 Prescription: UC-18 Create Prescription, 19 Update or Stop Prescription, 20 View Medication Schedule, 21 Confirm Medication Intake, 22 View Medication Adherence.
- MF-05 Appointments: UC-23 Manage Doctor Working Schedule, 25 View Appointment Schedule, 26 Record Appointment Result, 27 View Appointment Result.
- MF-06 Care tasks: UC-28 Request Caregiver Task, 29 Cancel Request, 31 View Caregiver Task List, 32 Check In/Out Task, 33 Record Task Result, 34 Track Task Status, 62 Propose Medical Care Service.
- MF-07 Devices: UC-35 Manage Devices, 36 Send Simulated Device Data, 37 View Vital Signs.
- MF-08 Alerts: UC-38 Process Abnormal Readings, 39 View Alerts, 40 Acknowledge, 41 Resolve.
- MF-09 Fall/SOS: UC-42 Confirm Fall Event, 43 Send SOS.
- MF-10 Symptoms: UC-44 Report Symptom, 45 Respond to Symptom Report, 46 View Symptom History.
- MF-11 UC-47 View Notifications. MF-12 UC-49 View Operation Report, 50 View System Statistics, 51 View Audit Log. MF-13 UC-52 Configure Default Thresholds, 53 Manage Symptom Catalog, 54 Manage Caregiver Task Catalog.

Main workflows (swimlane diagrams, 1.2.x): Account Registration and Booking, Patient Intake, Medical Appointment Result and Note, Prescription and Medication, Vital Signs Monitoring and Alert, Fall Detection and SOS, Caregiver Task Request, Symptom Reporting, Medical Care Service Proposal, Family Link Request.

## 8. Screens and mock-up

- Screen authorization matrix is in the SRS (section 1.4.2). "My Working Schedule" is **Doctor only**; "Patient Check-In" is for Staff; "Medical Appointment Booking" is for Elderly and Family.
- Mock-up: clickable prototype, UI text in Vietnamese, built in waves (wave 1 common/Elderly/Family; wave 2 landing, registration, Doctor, Nurse, Caregiver; wave 3 Staff and Administrator not done). The Elderly user can also request caregiver tasks and view their status (screens `ND_DatDichVu`, `ND_TrangThaiDichVu`). Mock-up plan needs his approval before building.

## 9. Git workflow

- Repository `CongMinh204/E-Care` (public). Branch ruleset **"Protect main"**: restrict updates and deletions, block force pushes, pull request required (0 approvals), Repository admin bypass. **Only Aiden merges into `main`**; everyone else works on a branch and opens a pull request. Do not push to `main`.
- Commit messages: short, English, conventional style (for example `docs: …`, `feat: …`).

## 10. Open items (2026-12-08)

1. Web login for Administrator, Staff and Doctor is built (UC-01, UC-02, branch `dev_minhnc`, V4 not merged yet): back-end auth API, web login page, role shell with the mock-up menus; the role home pages are placeholders. Next: forgot password (UC-03), account screens, registration, patient intake and booking.
2. SRS section 3 "Functional Requirements" (MF-01 … MF-13) is still empty; sections 4.2 and 5.2 and the screens flow (1.4.1) are not finished.
3. Reports 4 and 7 and the task tracking sheet are not yet checked against the latest decisions above.
4. Missing draw.io sources for three workflow diagrams (1.2.1b, 1.2.5, 1.2.7); a few old diagram files may be outdated (ask before deleting).
5. Wave 3 mock-ups (Staff, Administrator).

## 11. Connecting a new laptop and phone (Expo Go and Jitsi)

This guide assumes the new laptop runs the backend, Web and Metro. The current Jitsi
flow was verified on Android using Expo Go 58.0.5 with this Expo 58 project. A custom
E-Care APK, ADB and wireless debugging are not required for this flow. Expo Go and a
separately installed E-Care development APK keep separate login sessions.

### Network requirements

- Wi-Fi on either 2.4 GHz or 5 GHz can work. The devices must be able to reach each
  other over the local network; matching the radio band is not the requirement.
- Cellular **5G** is different from **5 GHz Wi-Fi**. A phone can share its cellular
  connection through a Wi-Fi hotspot and the laptop can join it. Verify reachability
  with the health check below, because hotspot/router isolation can vary.
- A phone using cellular data and a laptop on an unrelated Wi-Fi network do not
  share the LAN used by this guide. Guest Wi-Fi may also block device-to-device access.
- Both devices need Internet access to the hosted Jitsi service. No public provider
  callback or tunnel is required for the tested LAN flow.

### 1. Prepare the laptop

Transfer the correct working version of E-Care, including the Jitsi changes. Do not
assume a fresh GitHub clone contains uncommitted or unpublished work. Respect the
owner's approval requirement before committing or pushing anything.

Install Java 21 and Node.js/npm compatible with the project's dependencies. Configure
the backend's approved database connection privately; never put real credentials in
this guide or source control. Use the existing approved schema and the migration
workflow in section 5.

### 2. Find the laptop's current Wi-Fi IPv4 address

- Windows: run `ipconfig` and read the IPv4 address of the active Wi-Fi adapter.
- Linux: run `ip -4 addr` and inspect the active Wi-Fi interface.
- macOS: check the active Wi-Fi connection in Network settings.

The examples below use **laptop `192.168.1.20`** and **phone `192.168.1.30`**.
Replace both with the actual addresses. Do not reuse another developer's IP or pick
the address of a Docker, VPN or disconnected adapter.

### 3. Configure API addresses

In `05_Development/mobile/.env`:

```dotenv
EXPO_PUBLIC_API_URL=http://192.168.1.20:8080
EXPO_PUBLIC_JITSI_BASE_URL=https://meet.jit.si
```

Inspect `.env.local` and other mode-specific local environment files for overrides.
Remove stale API overrides so editing `.env` actually changes the effective address.
Restart Metro and reload the project after changing environment configuration.

**Why the phone must not use `localhost` or `127.0.0.1` for this LAN API:** these
addresses always mean the device sending the request. On the laptop they reach the
laptop; on the phone they reach the phone, where the E-Care backend is not running.
Use the laptop's Wi-Fi IP for Mobile. ADB port forwarding is a separate development
arrangement and is not needed or assumed here.

When the Doctor opens Web on this same laptop, `05_Development/web/.env` can use:

```dotenv
VITE_API_URL=http://localhost:8080
```

Web and Mobile must reach **the same backend instance**, not merely databases with
the same data: video invitations are kept in that instance's memory. The patient
room name persists in SQL; restarting the backend clears invitations but keeps
the saved room name. Keep backend
`ECARE_JITSI_BASE_URL` and Mobile `EXPO_PUBLIC_JITSI_BASE_URL` aligned; both default to
`https://meet.jit.si`. A custom host must be an HTTPS origin without credentials,
path, query, fragment or trailing slash.

### 4. Run the backend and Web

The backend must listen on LAN port 8080, not only a loopback interface. For a
connectivity test against an existing approved database, run from
`05_Development/backend` using **one** of these commands:

```powershell
# Windows / PowerShell
.\mvnw.cmd spring-boot:run "-Dspring-boot.run.arguments=--server.address=0.0.0.0 --server.port=8080 --spring.flyway.enabled=false"
```

```bash
# Linux / macOS
bash mvnw spring-boot:run "-Dspring-boot.run.arguments=--server.address=0.0.0.0 --server.port=8080 --spring.flyway.enabled=false"
```

These commands disable automatic migrations for this connectivity check. Keep
Hibernate schema validation enabled. If the approved schema is missing or incompatible,
follow section 5 rather than enabling unmerged migrations or changing tables by hand.

In another terminal, from the repository root:

```bash
cd 05_Development/web
npm ci
npm run dev -- --port 5173 --strictPort
```

Open `http://localhost:5173` on the laptop. Its default origin matches the backend's
default CORS configuration. This guide assumes local Web, not a hosted HTTPS frontend
calling a private HTTP backend.

### 5. Allow the new phone through the laptop firewall

| Inbound TCP port | Purpose |
|---|---|
| `8080` | E-Care backend |
| `8081` | Metro / Expo Go project |

Restrict access to the actual phone's IP and the laptop's LAN interface. On Windows,
allow Java and Node.js on the trusted Private network or create equivalent scoped
inbound TCP rules. On Linux with UFW enabled, an example is:

```bash
sudo ufw allow proto tcp from 192.168.1.30 to 192.168.1.20 port 8080
sudo ufw allow proto tcp from 192.168.1.30 to 192.168.1.20 port 8081
```

Use the real addresses, not these examples. A rule for the old phone's IP does not
automatically cover a new phone. Do not disable the firewall to make the test pass.

From the **phone's browser**, open:

```text
http://192.168.1.20:8080/actuator/health
```

Expect a JSON response with `status` equal to `UP`. This endpoint is public,
unversioned and does not use the application response envelope. If it fails, resolve
the IP, backend listener, firewall or network isolation before troubleshooting login.

### 6. Start Metro in Expo Go mode

In a third terminal, from the repository root:

```bash
cd 05_Development/mobile
npm ci
npx expo start --go --lan --clear
```

Stop an existing Metro on 8081 before starting another. If this workstation's
transient `ecare-mobile-metro.service` is running, stop it with
`systemctl --user stop ecare-mobile-metro.service` first. Do not assume that service
exists on a different laptop.

Install an Expo Go version compatible with SDK 58 from [Expo's download page](https://expo.dev/go).
Open Expo Go on the phone and scan Metro's QR code. Confirm its address uses the new
laptop's Wi-Fi IP. If Expo asks for account sign-in, use the same Expo account in
Expo Go and Expo CLI; this is separate from the patient's E-Care account. On iOS,
Expo Go also needs Local Network permission; iOS video calling has not been verified.

The explicit `--go` flag matters because this project also includes `expo-dev-client`.
Use `--dev-client` only when intentionally testing the separately installed development
APK. Ordinary JS/TS edits do not require rebuilding an APK; adding native modules not
bundled in Expo Go requires revisiting the development-build choice.

### 7. Test the invitation and browser call

1. Sign in to E-Care inside Expo Go as the intended Elderly patient and keep it visible.
2. Sign in on Web as that patient's current responsible Doctor.
3. Create a new video invitation and open its Jitsi room. Complete Jitsi's moderator
   sign-in on the Doctor's browser if prompted. Close old rooms when starting a new test.
4. On the phone, accept the invitation. The room opens in the browser; allow its camera
   and microphone access. No Jitsi app installation is required.
5. Verify picture and sound, then leave using Jitsi's meeting control. Closing the E-Care
   invitation dialog is not a remote hangup command.

### When changing devices or networks

- New laptop or changed laptop IP: update the Mobile API address, check overrides,
  restart Metro and scan its new QR code.
- New phone or changed phone IP: update scoped firewall rules and sign in inside its
  Expo Go installation. No E-Care APK build or ADB pairing is needed for this flow.
- Backend health fails on the phone: check LAN reachability and TCP 8080 first.
- Health works but Expo Go cannot load: check TCP 8081, the QR address, SDK compatibility
  and Expo Go launch mode.
- Expo Go opens but login reports a network error: check the effective API address,
  especially a stale `localhost` value in `.env.local`.
- Login works but no invitation appears: verify the Elderly role, foreground state,
  responsible Doctor, same backend instance and a fresh invitation (pending lifetime is
  60 seconds). Reopening an old Jitsi room does not create a new E-Care invitation.

References: [Expo CLI launch modes](https://docs.expo.dev/more/expo-cli/),
[Expo network troubleshooting](https://docs.expo.dev/troubleshooting/development-server-connection/),
and [the project's tested Mobile setup](05_Development/mobile/README.md).

## 12. Doctor medical record and chronic conditions (2026-12-16)

- Doctor patient tabs are Overview, Medical record, Chronic conditions, Prescriptions, Examination results and Vitals. The chronic tab uses `?tab=conditions`; Staff tabs are unchanged.
- The medical record keeps the complete supplied outpatient form (`MS: 15/BV-01`), with blank unsupported values and all code boxes, summary, signatures and records handover. I.13 is the patient's own phone with CCCD beside it; I.14 is the referring diagnosis, showing `Không có` and only `Tự đến` checked on the same line by owner decision. These referral defaults are not stored patient facts.
- The Web/PDF header displays the approved fixed center name `TT Y tế: Chăm Sóc Sức Khỏe Người Cao Tuổi`. `KHOA` uses the selected completed visit's examining doctor specialty (`latestCompletedVisit.specialty`); leave it blank when unavailable, with no responsible-doctor fallback.
- Fill-in answer areas retain a dotted baseline on Web and PDF whether populated or empty. Values sit above the line; labels and code boxes keep their own styling.
- On Web and PDF, `THÔNG TIN BỔ SUNG` follows `IV. KHÁM BỆNH`, and `TỔNG KẾT BỆNH ÁN` comes last, including its handover table and closing signatures.
- Web/PDF personal history shows allergies and past diagnoses under `+ Bản thân`, followed by `+ Gia đình`; unclassified patient background remains separately labeled. The PDF supplement retains saved blood type and height when present, matching the Web form.
- Medical-record PDFs include only the selected visit's examination metric box. Do not fetch or render an additional latest-watch reading block during PDF export.
- Item I.11 uses optional Doctor-only `MedicalRecordResponse.primaryFamilyContact`: exactly one Accepted primary FamilyLink supplies its account name/phone and FamilyMember address. Web and PDF share this source, including before a record is saved and after a history update. Missing/ambiguous primary links leave the fields blank; lookup failures remain errors. Do not parse or fall back to legacy `Patient.emergencyContact`, overwrite that data, broaden Family readers, or add a migration for this mapping.
- History/allergy editing uses a pencil button beside `2. Tiền sử bệnh`, with the accessible name and tooltip `Cập nhật tiền sử và dị ứng`, opening the existing modal. Keep responsible-doctor eligibility and disabled states; omit the icon when no edit handler is supplied and hide it for printing. Add/edit/pagination of chronic conditions stays in its own tab; existing CRUD, duplicate checks and raw legacy severity values are retained. PDF exports include every chronic condition, not only the current UI page.
- The medical-record action row has no duplicate title or enclosing card. Align its maximum width with the 900px form, retain 24px between page sections, keep visit metadata left and the primary PDF action right. The PDF button has a 44px minimum height and uses full width on narrow screens.
- Latest-vitals API `/api/v1/patients/{patientId}/vitals/latest` selects saved watch readings only (`device_id` present, `appointment_id` absent); never fall back to manual examination or unidentified legacy readings.
- The patient-list detail panel and Overview use `/api/v1/patients/{patientId}/vitals/latest-exam`, labeled `Chỉ số lần khám gần nhất`. Both cards and the form/PDF share the latest Completed appointment selector (`scheduledStart DESC, appointmentId DESC`) and its patient/appointment-scoped reading mapper, with no device. If that visit lacks measurements, leave them empty; never substitute a reading from an earlier visit or combine rows. Overview omits the measurement timestamp and adherence date-range line but retains the 30-day calculation. Its vital shortcut opens examination results. The Medical record tab has no separate latest-vitals card or polling.
- Examination metrics use optional `latestCompletedVisit.vitals` from one matching patient/appointment row. The Web/PDF metric box places SpO2 (%) immediately below pulse; owner-approved presentation omits the measurement-time and saved-weight notes below the box. Recent saved readings stay separate; no recent-reading fallback fills examination blanks. Weight still comes from the saved record, and respiratory rate remains blank.
- The record screen displays errors for failed administrative or medicine reads. An authorized examining doctor can still read clinical content and request the independently authorized server PDF when the narrower profile API denies access; unavailable profile data does not enable editing. Failed medical-record reads block export.
- Full PDFs use the existing Java OpenHTMLtoPDF renderer and embedded Liberation Serif fonts with XHTML table/block layout. Long content may add pages; no fixed page cap or runtime Word conversion.
- This change introduces no schema/migration/dependency/package-version change; V19 remains the highest migration file in this checkout. Making currently blank Word fields editable/persistent needs a separate storage/version review.
