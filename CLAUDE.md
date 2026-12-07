# E-Care (SWP391) – notes for Claude Code

Read this first. The project owner is Aiden. He chats in Vietnamese: **reply in Vietnamese, plain and short** (he often reads on a phone). Documents and code identifiers are in **English**. The mock-up UI text is Vietnamese.

## What this is
E-Care is a web + mobile platform for an elderly medical care center. It covers patient intake, medical records, prescriptions and medication reminders, appointments, nursing and caregiver tasks, vital-sign monitoring with alerts, and fall detection / SOS. The only device is a smart watch, which is simulated.

Roles: Elderly (patient), Family Member, Doctor, Nurse, Caregiver, Staff, Administrator.

## Where things are
| Path | Content |
|---|---|
| `02_SRS/Report3_Software_Requirement_Specification.docx` | The SRS: use cases, business rules (BR-xx), entity table (section 1.5) |
| `02_SRS/diagrams/png/` and `02_SRS/diagrams/drawio/` | All diagrams, split by file type (PNG in `png`, editable draw.io source in `drawio`). `E-Care_ERD` is the full ERD and the source of truth for the database; `E-Care_Conceptual_ERD` is the entity-only overview |
| `02_SRS/diagrams/png/erd-by-module/` | ERD per module (6 PNG files) |
| `02_SRS/diagrams/erd-by-module/` | Docx files explaining every entity (Vietnamese, `_EN`, and the conceptual ERD) |
| `diagram-rules.md` | Rules every diagram must follow |
| `05_Development/` | Source code goes here (empty so far) |

The team's Google Drive is the master copy of the documents. The same files must also be kept in this folder.

## Decided stack (do not re-open)
- Back end: Spring Boot (Maven), Spring MVC layering `Controller → Service → Repository` plus entities and DTOs, REST + JSON. Spring Security with JWT (stateless, BCrypt in `password_hash`). Role permissions are fixed in code (no Permission table).
- Database: **SQL Server** (team decision, replaces PostgreSQL), schema managed by Flyway migrations written in T-SQL (`V1__...sql`) plus seed data, both in Git. Driver `mssql-jdbc`, plus the `flyway-sqlserver` module. Use `uniqueidentifier` for UUID, `bit` for boolean, `nvarchar` (not `varchar`) for text, `datetimeoffset` for timestamps. The web and mobile apps only call the REST API, so they are not affected.
- Primary keys: `INT IDENTITY(1,1)` (`BIGINT IDENTITY` for VitalReading, Alert, Notification, AuditLog, MedicationDose), decided by Aiden. Physical ERD: `02_SRS/diagrams/erd-by-module/` (`E-Care_Physical_ERD.dbml`, `PHY_ERD_*.png`, Specification docx).
- Web: React + TypeScript. Mobile: React Native.
- Java version: **21** (decided by Aiden). SQL Server (Developer or Express edition) is installed directly on the machine (no Docker).

Suggested layout: `05_Development/backend`, `05_Development/web`, `05_Development/mobile`.

## Domain decisions that affect code
- Account creation: Administrator creates Staff; Staff create Doctor, Nurse and Caregiver accounts. The role is set at creation and not changed later.
- Each role has its own table linked 1-1 to `User` (Doctor, Nurse, Caregiver, FamilyMember, Staff). There is no Administrator table: it is only a role value in `User`.
- Table names: `CaregiverTask`, `CaregiverTaskType` (column `caregiver_task_type_id`), `NursingCareOrder`, `Appointment` (a medical appointment with its result: `findings`, `conclusion`, notes) and `MedicalRecord` (the patient's medical record, one per patient). There is no separate Examination table; the name `Examination` is retired everywhere.
- Family link: by unique phone number; the other side must accept (`FamilyLink`).
- Booking shows only free slots. For the first exam the patient picks a slot and the system assigns the doctor. If several doctors have earlier free slots, the patient chooses. A re-exam date from the doctor is only a note; the patient books it normally.
- Caregiver and nurse are auto-assigned by the system to whoever is free (busy = checked in). There is no claiming. Cancelling a caregiver task is allowed only before check-in (UC-29).
- A nurse may record medication only when their work schedule covers the dose time.
- Alerts: the watch checks the readings against the personal thresholds. It sends immediate-danger values at once and other abnormal values only after they stay abnormal for the sustained period (BR-12, default 10 minutes). The system then raises the alert (Critical or Warning). Alerts of the same type for the same patient that are Open or Acknowledged are updated, not duplicated (BR-13).
- Fall and SOS events come only from the watch. There is no SOS button in the app.
- Time values (confirmation time, sustained period, and so on) are defaults in code, not tables.
- `AuditLog` is kept (BR-21). `PasswordResetToken` is kept. `DeviceType`, `Permission`, `RolePermission` and `MedicalServiceProposal` are dropped.
- Decided: `scheduled_by` (FK to `User`, who booked: the elderly person or a family member) is added to `Appointment`. `measurements` is dropped; visit measurements go in `findings` of `Appointment`. Module ERDs, conceptual ERD, SRS and the physical ERD all use `Appointment` now.

## How Aiden wants to work
- He reviews and decides before anything is committed or pushed to GitHub (repo `CongMinh204/E-Care`). **Do not commit or push without his approval.**
- When you mention a use case or workflow, say plainly what it is about.
- Every diagram follows `diagram-rules.md`; rule changes need his approval first.
- Whenever you draw an ERD, add a detailed explanation of each entity.
- When you update a team document, update both the Drive copy and this local copy, and remove outdated files so only the version in use remains. New diagrams go into `png/` or `drawio/` by file type.

## Suggested next steps
1. Install JDK 21 and SQL Server on the machine; create database `ecare`.
2. Generate the Spring Boot skeleton in `05_Development/backend`: Maven, JPA entities from the ERD, Flyway `V1` migration, seed data (one account per role), Spring Security + JWT.
3. Build the sign-in and registration APIs first, then patient intake and booking.
4. Build the web screens from the mock-up (Design artifact "E-Care – Mockup đợt 1").
