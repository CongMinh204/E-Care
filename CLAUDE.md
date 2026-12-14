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
| Staff | Web | Creates Doctor/Nurse/Caregiver accounts, **checks in patients**, registers devices, enters **doctors'** working schedules, assigns the responsible doctor, configures default thresholds and the symptom and caregiver-task catalogs, views operation reports. |
| Nurse | Mobile | **Care orders were removed (2026-12-13, team decision):** the account and role stay, but the mobile app has no nurse screens now and the duties are not defined yet. No working schedule. |
| Caregiver | Mobile | Caregiver tasks (assigned automatically), check-in/out, results. No working schedule. |
| Administrator | Web | Creates **Staff** accounts, views audit log and statistics. The role of an account cannot be changed after creation. |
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
- `web/src/`: `app` (router, layouts, role guards), `api`, `components`, `css` (every `.css` file), `i18n`, `types`, `guest` (guest home, login, reset password), `common` (profile, notifications), `doctor`, `staff`, `admin`.
- `mobile/src/`: `navigation` (one navigator per role), `api`, `components` (styles stay in `StyleSheet` and `components/theme.ts`), `i18n`, `types`, `auth` (login, reset password, choose account type, register elderly / family), `common`, `elderly`, `family`, `nurse`, `caregiver`.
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
  - Web roles: Doctor, Staff, Administrator. Mobile roles: Elderly, Family Member, Nurse, Caregiver. Login sends `platform` WEB/MOBILE and a wrong platform is refused (`WRONG_PLATFORM`).
- **Database:** **SQL Server** (replaced PostgreSQL). The whole team uses **one shared Azure SQL database** (database `ecare`, one shared user `ecare_app`); a private local SQL Server is optional. Schema managed by **Flyway** (T-SQL files in `src/main/resources/db/migration`), `spring.jpa.hibernate.ddl-auto=validate` (Hibernate only checks the schema). Driver `mssql-jdbc` + `flyway-sqlserver`. Types: `uniqueidentifier` for UUID, `bit` for boolean, `nvarchar` for text, `datetimeoffset` for timestamps (appointment times use `DATETIME2(0)`).
- **Primary keys:** `INT IDENTITY(1,1)`; `BIGINT IDENTITY` for VitalReading, Alert, Notification, AuditLog, MedicationDose.
- **Connection** comes only from environment variables: `ECARE_DB_HOST`, `ECARE_DB_USER` (`ecare_app`), `ECARE_DB_PASSWORD` (secret), `ECARE_DB_TRUST_CERT` (`false` for the cloud, `true` for local), optional `ECARE_DB_NAME`, `ECARE_DB_PORT`, `ECARE_DB_URL`. `application.yml` holds no secret.
- **Run:** in `05_Development/backend`: `.\mvnw.cmd clean package -DskipTests`, then `java -jar target\backend-0.0.1-SNAPSHOT.jar`; check `http://localhost:8080/actuator/health`.
- **Web:** React + TypeScript, created with **Vite**. **Mobile:** React Native, created with **Expo**. Web and mobile only call the REST API. No shared code for now: each app keeps its own API client and types; add `05_Development/shared` later only if duplication grows.
- **Device Simulator:** a separate tool in `05_Development/simulator` (not part of web or mobile, not a user screen). It simulates the watch and sends heart rate, SpO2, blood pressure, temperature, fall and SOS events to the back-end REST API. Not created yet.
- **Registration:** only on mobile (Elderly and Family Member self-register). The web has no registration form; the guest home page only introduces the center and has Login plus a Register button that points to the mobile registration flow. Doctor, Nurse, Caregiver, Staff and Administrator accounts are created inside the system (Accounts screens).
- Notifications are in-app. UI languages: Vietnamese and English.

## 5. Database and migrations (important)

- Tables are created by Flyway on first start. **Do not create or change tables by hand.**
- **Never edit a migration that has already been merged or run** (`V1`, `V2`, `V3`, …): Flyway checks the checksum and will fail. Every change is a **new** numbered file.
- Before adding a migration, tell the team which version number you take, so two people do not use the same number. Run a new back-end version against the shared database only after its migration is merged to `main`.
- The data is shared: do not delete or overwrite other people's test data; use fake data only, never real patient data.
- Current files: `V1__init_schema.sql` (31 tables), `V2__seed_catalogs.sql` (catalog data), `V3__add_appointment_check_in.sql` (adds `Appointment.check_in_time DATETIME2(0) NULL`), `V4__seed_sample_accounts.sql` (one sample account per role, phones 0900000001–0900000007, emails `<role>@ecare.test`, shared sample password listed in `SETUP.md`; skipped when the phone exists), `V5__unique_user_email.sql` (unique index on `User.email`, empty allowed), `V6__add_reset_token_failed_attempts.sql` (adds `PasswordResetToken.failed_attempts`).
- Test a migration that is not merged yet only on a private local database (see `SETUP.md` section 5). `EcareBackendApplicationTests` (starts the app and runs Flyway) runs only with `ECARE_DB_TESTS=true`.
- Physical schema: 31 tables: `User`, `Staff`, `Doctor`, `Nurse`, `Caregiver`, `FamilyMember`, `Patient`, `FamilyLink`, `PasswordResetToken`, `WorkSchedule`, `MedicalRecord`, `ChronicCondition`, `CarePlan`, `Appointment`, `Prescription`, `PrescriptionItem`, `MedicationDose`, `AlertThreshold`, `CaregiverTaskType`, `CaregiverTask`, `NursingCareOrder`, `Device`, `VitalReading`, `FallEvent`, `Symptom`, `SymptomReport`, `SymptomReportItem`, `Alert`, `Notification`, `AuditLog`, `SystemSetting` (plus `flyway_schema_history`).

## 6. Domain decisions that affect code (latest wins)

**Accounts and roles**
- Administrator creates Staff; Staff create Doctor, Nurse and Caregiver; Elderly and Family Member self-register. The role is set at creation and cannot be changed (BR-03).
- Each role has its own table linked 1-1 to `User` (`Doctor`, `Nurse`, `Caregiver`, `FamilyMember`, `Staff`). No Administrator table: it is a role value in `User` only.
- Password rule **BR-22**: at least 8 characters with an uppercase letter, a number and a special character.
- Login (UC-01) by phone number or email. Email is optional but, when given, **unique** (like the phone number; `UQ_User_email` from V5, upper/lower case ignored). Checks in order: account exists, password, status Active, platform.
- Audit log for login: `LOGIN`, `LOGIN_FAILED`, `LOGOUT`. `LOGIN_FAILED` is also kept for a phone/email that matches no account (V16: `actor_user_id` may be empty; `attempted_identifier` keeps the typed text masked, e.g. `0900***001`).
- Audit log for investigation (UC-51, V16): `AuditLog.patient_id` links an entry to the patient it touches (filter "who viewed this patient's record"). A `VIEW_*` entry of a doctor who is not the responsible doctor gets the mark `[NOT_RESPONSIBLE]` in `details`. Prescription, medical record, chronic condition and care plan changes write `field: 'before' -> 'after'` in `details`. The responsible-doctor change is `RESPONSIBLE_DOCTOR_CHANGE` (old name `PATIENT_DOCTOR_CHANGE` was renamed by V16) and names the old and new doctor. `ACCOUNT_LOCK`/`ACCOUNT_UNLOCK` name the account. Admin screen has ready-made views (record access, logins, prescriptions, doctor change, lock/unlock) and a failed-login overview (5 failures in 5 minutes = suspicious). No automatic alert or lock for now.
- Password reset (UC-03) uses a 6-digit OTP, valid 10 min, max 5 wrong tries, resend after 60 s (defaults in code). Channel by role: **email** for employees (Doctor, Staff, Administrator, Nurse, Caregiver, created with an email by Staff/Admin) and Family Member; **SMS to the phone** for Elderly (real SMS not connected yet; the code is only logged). Employee and Family Member accounts therefore need an email. Mail settings come from `ECARE_MAIL_*` environment variables.
- Accounts are locked, not deleted; Staff/Admin "reset password" gives a temporary password shown once (decided, not built yet).

**Tables and naming**
- `Appointment` (a medical appointment with its result: `findings`, `conclusion`, notes; keeps `scheduled_by` FK to `User`, has `scheduled_end` and `check_in_time`; no `measurements` column, numbers go in `findings`) and `MedicalRecord` (one per patient). The name `Examination` is retired everywhere. Use "medical appointment" in text.
- `CaregiverTask`, `CaregiverTaskType` (column `caregiver_task_type_id`). `NursingCareOrder` stays in the database and entity code but is no longer used by any screen or API (see "Care orders removed" below). Use "Caregiver Task" for caregiver work.
- `AuditLog` and `PasswordResetToken` are kept. `DeviceType`, `Permission`, `RolePermission`, `MedicalServiceProposal` are dropped.
- `WorkSchedule` is a **doctor's** shift only.

**Booking and assignment**
- Patients and families **self-book** a free doctor slot; the system confirms automatically; if several doctors have earlier free slots, the patient chooses the doctor. Staff do not arrange appointments manually.
- **Staff assign the responsible doctor** (BR-01: exactly one responsible doctor at a time).
- Staff enter only doctors' working schedules. Nurse and Caregiver have **no** working schedule.
- Caregiver tasks are **auto-assigned** by the system to whoever is free (busy = checked in). No claiming. Caregiver task booking shows only free slots. A caregiver task can be cancelled only **before** check-in (UC-29).
- The doctor's recommended frequency and re-examination date are only **notes**; the patient books normally.
- **UC-65 Check In Patient (Staff):** the staff member verifies the patient's identity at the visit; if valid, selects today's confirmed appointment and clicks Check In; the system saves `Appointment.check_in_time` and notifies the doctor. No "Checked In" status exists. If the identity is not valid nothing is saved.

**Care orders removed (decided by the team, commit `fbf4d39` on `dev_hieppt`, 2026-12-13)**
- UC-58 Create Care Order, UC-59 View Care Order List and UC-61 Record Care Order Result, the Doctor's care order page, the Nurse's order screens and the Care Order Execution workflow are removed from the code. The numbers stay as gaps (do not renumber). Documents (SRS, diagrams, mock-up) are updated by Aiden later.
- The table `NursingCareOrder` and its entity are still there (no migration drops them yet); do not build new features on them.

**Medication**
- The elderly user confirms intake. The old rule that a nurse may confirm a dose while checked in on a care order is **obsolete**, because care orders were removed; who else may record a dose is not decided yet.
- A dose not confirmed within the missed-dose time (default 30 min) becomes Missed and linked family members are notified (BR-05).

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
- Self-registered profile = basic info + basic health indicators (`Patient.status` **Inactive**; there is no "Registered" status). Booking only a caregiver service = Standard Service Account. Fully **Active** only after the medical appointment and completed profile.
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
