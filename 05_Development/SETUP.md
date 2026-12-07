# E-Care – local setup (Windows)

Do this once on your own computer. At the end you have your own SQL Server database `ecare` and the back end runs on `http://localhost:8080`.

## 1. Install the tools

| Tool | Version | Notes |
|---|---|---|
| JDK | **21** | Oracle JDK 21 (MSI) or Eclipse Temurin 21. Set the `JAVA_HOME` environment variable to the JDK folder, e.g. `C:\Program Files\Java\jdk-21.0.13.1` (use the real folder name). |
| SQL Server | **2022 or 2025, Express or Developer** | Download from microsoft.com (SQL Server downloads). Choose **Basic**. Express installs as instance `SQLEXPRESS`; Developer installs as the default instance `MSSQLSERVER`. |
| SSMS | any current | Optional, to look at the tables. Install only the core components. |
| Git | any | To clone the repository. |

Check in a new terminal: `java -version` must show 21.

## 2. Create the database (once)

1. Open PowerShell with **Run as administrator**.
2. Go to the folder `05_Development\scripts` of the project.
3. Run (Express):

   ```
   powershell -ExecutionPolicy Bypass -File .\setup-sqlserver.ps1
   ```

   If you installed the Developer edition (default instance), add `-Instance MSSQLSERVER`.
4. Type a password for the database user `ecare_app` when asked (at least 8 characters, with an upper case letter, a lower case letter and a digit, no single quote `'`). Choose your own; do not share it and do not write it in any file of the project.
5. Wait for the line `OK: logged in as ecare_app on database ecare` and then `DONE`.
6. Close PowerShell and open a **new** terminal (so the new environment variable is loaded).

The script turns on SQL login and TCP/IP port 1433, creates the database `ecare` and the user `ecare_app`, and saves your password in the user environment variable `ECARE_DB_PASSWORD`. It is safe to run again. It does **not** create the tables.

## 3. Start the back end

In a terminal, in `05_Development\backend`:

```
.\mvnw.cmd clean package -DskipTests
java -jar target\backend-0.0.1-SNAPSHOT.jar
```

The first start creates all tables and the sample catalog data automatically (Flyway). **Do not create or change tables by hand.** Everything about the schema comes from the files in `src\main\resources\db\migration`.

Check: open `http://localhost:8080/actuator/health`. It must show `"status":"UP"`.

## 4. Look at the database (optional)

In SSMS connect with:
- Server name: `localhost,1433`
- Authentication: SQL Server Authentication
- Login: `ecare_app`, Password: the one you chose
- Options → tick **Trust server certificate**

Right-click `ecare` → Refresh. You should see 31 tables plus `flyway_schema_history`.

## Troubleshooting

| Problem | What to do |
|---|---|
| `SQL Server instance '...' not found` | Run again with `-Instance <name>`. The error message lists the instances on your computer. |
| `Login failed for user 'ecare_app'` | Run the script again and set the password again. |
| Cannot connect to `localhost,1433` | Run the script again (it enables TCP/IP and restarts SQL Server). |
| Back end says the password is missing | Open a new terminal after running the script; the variable is only loaded in new terminals. |
| `java -version` is not 21 | Make sure the JDK 21 `bin` folder comes first in `Path`, and `JAVA_HOME` points to JDK 21. |
