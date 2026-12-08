# E-Care – setup (Windows)

The whole team uses **one shared cloud database** (SQL Server on Azure) with **one shared user**. Each person only installs the tools, sets 4 environment variables on their own computer and starts the back end. At the end the back end runs on `http://localhost:8080`.

**Never write the database password in any file of the project, in a commit, a pull request or a screenshot.** It lives only in the environment variables of your own computer.

## 1. Install the tools

| Tool | Version | Notes |
|---|---|---|
| JDK | **21** | Oracle JDK 21 (MSI) or Eclipse Temurin 21. Set the `JAVA_HOME` environment variable to the JDK folder, e.g. `C:\Program Files\Java\jdk-21.0.13.1` (use the real folder name). |
| SSMS | any current | Optional, to look at the tables. Install only the core components. |
| Git | any | To clone the repository. |

Check in a new terminal: `java -version` must show 21.

You do **not** need to install SQL Server on your computer (only if you want your own local database, see section 5).

## 2. Get the connection information

Ask the person who owns the cloud database for:
- the server name (like `<name>.database.windows.net`)
- the password of the shared user `ecare_app`

The password must be sent to you privately (direct message), not in a group chat that others can read later, and not through Git.

That person must also add your public IP address to the firewall of the Azure SQL server. If the back end cannot connect, the first thing to check is this firewall rule (your IP can change when you change the network).

## 3. Set the environment variables (once per computer)

Open PowerShell (administrator is not needed) and run, with your real values:

```
[Environment]::SetEnvironmentVariable('ECARE_DB_HOST', '<server-name>.database.windows.net', 'User')
[Environment]::SetEnvironmentVariable('ECARE_DB_USER', 'ecare_app', 'User')
[Environment]::SetEnvironmentVariable('ECARE_DB_PASSWORD', '<the password>', 'User')
[Environment]::SetEnvironmentVariable('ECARE_DB_TRUST_CERT', 'false', 'User')
```

Then close the terminal and open a **new** one (and restart VS Code if you use it). Variables are only loaded in new terminals.

| Variable | Meaning | Value for the shared cloud database |
|---|---|---|
| `ECARE_DB_HOST` | Address of the database server | the server name from the owner |
| `ECARE_DB_USER` | Database user | `ecare_app` |
| `ECARE_DB_PASSWORD` | Password (secret) | from the owner |
| `ECARE_DB_TRUST_CERT` | Trust any server certificate | `false` for the cloud |
| `ECARE_DB_NAME` | Database name (optional) | default `ecare` |
| `ECARE_DB_PORT` | Port (optional) | default `1433` |
| `ECARE_DB_URL` | Whole connection URL (optional) | only if the default URL does not work for you |
| `ECARE_JWT_SECRET` | Key that signs login tokens (optional, secret, at least 32 characters) | if empty, a random key is made at every start and everyone must log in again after a restart |
| `ECARE_JWT_EXPIRATION_MINUTES` | Login lifetime (optional) | default `480` (8 hours) |
| `ECARE_CORS_ORIGINS` | Web addresses allowed to call the API (optional, comma separated) | default `http://localhost:5173` |

## 4. Start the back end

In a terminal, in `05_Development\backend`:

```
.\mvnw.cmd clean package -DskipTests
java -jar target\backend-0.0.1-SNAPSHOT.jar
```

Check: open `http://localhost:8080/actuator/health`. It must show `"status":"UP"`.

### Database tables and shared data
- The tables are created by Flyway from the files in `src\main\resources\db\migration`. The first start on an empty database creates all of them.
- **Do not create or change tables by hand.**
- Because everybody uses the same database, a change of structure affects everyone. Rules:
  1. Never edit a migration file that has already been merged (`V1`, `V2`, ...). Add a new file with the next version number (`V3__...sql`).
  2. Before adding a migration, tell the team which version number you take, so two people do not create the same number.
  3. Run a new version of the back end against the shared database only after the migration is merged to `main`.
- The data is shared too: do not delete or overwrite other people's test data. Use only fake data, never real patient data.

### Sample accounts (migration V4)
One account per role, fake data only. All use the password `Ecare@2026`. Log in with the phone number or the email.

| Role | Phone | Email | App |
|---|---|---|---|
| Administrator | 0900000001 | admin@ecare.test | web |
| Staff | 0900000002 | staff@ecare.test | web |
| Doctor | 0900000003 | doctor@ecare.test | web |
| Nurse | 0900000004 | nurse@ecare.test | mobile |
| Caregiver | 0900000005 | caregiver@ecare.test | mobile |
| Elderly | 0900000006 | elderly@ecare.test | mobile |
| Family Member | 0900000007 | family@ecare.test | mobile |

The repository is public, so these accounts must be changed or locked before any real use.

### Tests
`.\mvnw.cmd test` runs the unit tests; they need no database. The test that starts the whole application (and runs Flyway on the database in your variables) runs only when `ECARE_DB_TESTS` is `true`.

### Look at the database (optional)
In SSMS connect with:
- Server name: the server name from the owner
- Authentication: SQL Server Authentication
- Login: `ecare_app`, Password: the shared password
- Database: `ecare` (Options → Connection Properties)

You should see 31 tables plus `flyway_schema_history`.

## 5. Optional: your own local database

If you want a private database on your computer (for experiments that must not touch the shared one):

1. Install SQL Server 2022 or 2025, **Express or Developer** (Express installs as instance `SQLEXPRESS`, Developer as the default instance `MSSQLSERVER`).
2. Open PowerShell with **Run as administrator**, go to `05_Development\scripts` and run:

   ```
   powershell -ExecutionPolicy Bypass -File .\setup-sqlserver.ps1
   ```

   (Developer edition: add `-Instance MSSQLSERVER`.) Type a password for your local `ecare_app` when asked. The script turns on SQL login and TCP/IP port 1433, creates the database `ecare` and the user `ecare_app`, and saves the password in `ECARE_DB_PASSWORD`.
3. Set `ECARE_DB_HOST` to `localhost` and `ECARE_DB_TRUST_CERT` to `true` (or remove those two variables, `localhost` and `true` are the defaults), open a new terminal and start the back end as in section 4.

To go back to the shared database, set the 4 variables of section 3 again.

**Test a new migration on your local database only (before it is merged).** Keep the shared settings in your saved variables, save the local password once in its own variable `ECARE_LOCAL_DB_PASSWORD`, and override the connection only in the terminal that starts the back end:

```
$env:ECARE_DB_HOST = 'localhost'
$env:ECARE_DB_TRUST_CERT = 'true'
$env:ECARE_DB_PASSWORD = $env:ECARE_LOCAL_DB_PASSWORD
java -jar target\backend-0.0.1-SNAPSHOT.jar
```

These overrides end when that terminal is closed.

## 6. Start the web app

Needs Node.js (current LTS). In `05_Development\web`:

```
copy .env.example .env
npm install
npm run dev
```

Open `http://localhost:5173`. The back end must be running (section 4). `VITE_API_URL` in `.env` is the back-end address (default `http://localhost:8080`). Only Doctor, Staff and Administrator accounts can log in on the web.

## Troubleshooting

| Problem | What to do |
|---|---|
| Cannot open server / connection timed out | Your IP is probably not in the Azure firewall. Send your public IP to the database owner. |
| `Login failed for user 'ecare_app'` | Wrong password or user. Check the variables in a **new** terminal: `$env:ECARE_DB_USER`. Ask the owner for the current password. |
| Back end says the password is missing | The variable is only loaded in new terminals. Open a new terminal (or restart VS Code). |
| SSL / certificate error | Make sure `ECARE_DB_TRUST_CERT` is `false` for the cloud and `true` for a local database. If it still fails, ask the team for the full connection URL and set it in `ECARE_DB_URL`. |
| Flyway says a migration failed or has a wrong checksum | Do not fix the database by hand. Tell the team: someone edited an old migration or ran a different version. |
| `java -version` is not 21 | Make sure the JDK 21 `bin` folder comes first in `Path`, and `JAVA_HOME` points to JDK 21. |
| Local database: `SQL Server instance '...' not found` | Run the script again with `-Instance <name>`. The error message lists the instances on your computer. |
