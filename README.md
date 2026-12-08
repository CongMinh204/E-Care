# E-Care – Elderly Care Center

SWP391 project. E-Care is a web and mobile platform for an elderly medical care center: patient medical records, prescriptions and medication reminders, appointments, nursing tasks, vital-sign monitoring with abnormality alerts, and fall detection / SOS (devices are simulated).

## Folder structure

```
.
├── 01_ProjectIntroduction/   Report 1 – Project Introduction (+ features tree diagram)
├── 02_SRS/                   Report 3 – Software Requirement Specification
│   └── diagrams/
│       ├── drawio/           editable diagram sources (.drawio)
│       ├── png/              exported diagrams (.png), erd-by-module/ = ERD per module
│       └── erd-by-module/    ERD per module (.png), entity explanations (.docx), physical ERD (.dbml, PHY_ERD_*.png)
├── 03_SDD/                   Report 4 – Software Design Specification
├── 04_Implement/             implementation documents
├── 05_Development/           source code (see below)
├── 06_Testing/               test plans and test cases
├── 99_Backup/                old versions
├── diagram-rules.md          rules every diagram must follow
└── CLAUDE.md                 project notes and decisions (read before changing code)
```

The team Google Drive is the master copy of the documents.

## Source code: `05_Development`

```
05_Development/
├── SETUP.md      how to set up the tools and connect to the shared database
├── scripts/      setup-sqlserver.ps1: optional private local SQL Server
├── backend/      Spring Boot REST API (Java 21, Maven)
├── web/          web app for Doctor, Staff, Administrator (React + TypeScript, Vite)
├── mobile/       mobile app for Elderly, Family Member, Nurse, Caregiver (React Native, Expo)
└── simulator/    (planned) Device Simulator for the smart watch
```

Web and mobile only talk to the back end through the REST API. They do not share code for now; each app has its own API client and types. A `shared/` folder may be added later if duplication grows.

### `backend/`

| Path                                   | Content                                                                                                                                                                 |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main/java/com/ecare/backend/`   | Java code. Layering: `Controller → Service → Repository`, plus entities and DTOs. `config/` holds security settings.                                              |
| `src/main/resources/application.yml` | Settings. The database connection comes only from environment variables (no password in the file).                                                                      |
| `src/main/resources/db/migration/`   | Flyway migrations `V1__…sql`, `V2__…sql`, … They create and change the database. **Never edit a migration that has already run; add a new numbered file.** |
| `src/test/`                          | Tests                                                                                                                                                                   |

Run: see [`05_Development/SETUP.md`](05_Development/SETUP.md).

### `web/` and `mobile/`

Both apps put each role's screens in its own folder. The folders match the screen-file prefixes of the mock-up.

| Folder (`web/src/`) | Content                                                | Mock-up prefix       |
| --------------------- | ------------------------------------------------------ | -------------------- |
| `app/`              | router, page layouts, role guards                      |                      |
| `api/`              | client that calls the back end (sends the login token) |                      |
| `components/`       | reusable UI parts (buttons, tables, forms)             |                      |
| `i18n/`             | Vietnamese and English texts                           |                      |
| `types/`            | data types matching the back-end DTOs                  |                      |
| `guest/`            | guest home page, login, forgot password                | `Guest_`, `Web_` |
| `common/`           | profile, notifications                                 | `Web_`             |
| `doctor/`           | Doctor screens                                         | `DR_`              |
| `staff/`            | Staff screens                                          | `ST_`              |
| `admin/`            | Administrator screens                                  | `AD_`              |

| Folder (`mobile/src/`)                         | Content                                                                  | Mock-up prefix |
| ------------------------------------------------ | ------------------------------------------------------------------------ | -------------- |
| `navigation/`                                  | one navigator per role, chosen after login                               |                |
| `api/`, `components/`, `i18n/`, `types/` | same meaning as on the web                                               |                |
| `auth/`                                        | login, forgot password, choose account type, register (elderly / family) | `DK_`        |
| `common/`                                      | profile, notifications                                                   | `Chung_`     |
| `elderly/`                                     | Elderly screens                                                          | `ND_`        |
| `family/`                                      | Family Member screens                                                    | `NN_`        |
| `nurse/`                                       | Nurse screens                                                            | `NS_`        |
| `caregiver/`                                   | Caregiver screens                                                        | `CG_`        |

Self-registration exists only in the mobile app (Elderly and Family Member). Doctor, Nurse, Caregiver, Staff and Administrator accounts are created inside the system.

Empty folders contain a `.gitkeep` file so Git keeps them; delete it when you add the first real file.

Run (after `git pull`, the libraries are not in Git):

```
cd 05_Development/web      # or 05_Development/mobile
npm install
npm run dev                # web;  mobile: npm start
```

The back-end address is set in `.env` (copy `.env.example`): `VITE_API_URL` for web, `EXPO_PUBLIC_API_URL` for mobile. Do not put secrets in these files.

Diagram conventions: see [`diagram-rules.md`](diagram-rules.md).
