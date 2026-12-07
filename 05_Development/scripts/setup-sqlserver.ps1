<#
  E-Care: one-time local database setup for SQL Server.

  What it does (safe to run again):
    1. Turns on SQL login (Mixed Mode) and TCP/IP on port 1433, restarts SQL Server.
    2. Creates database  ecare  and login/user  ecare_app  (db_owner on ecare only).
    3. Saves the password of ecare_app in the user environment variable ECARE_DB_PASSWORD.

  The tables are NOT created here. The back end creates them (Flyway) the first time it starts.

  Run in a PowerShell opened with "Run as administrator":
    powershell -ExecutionPolicy Bypass -File .\setup-sqlserver.ps1
  If SQL Server was installed with another instance name, pass it:
    powershell -ExecutionPolicy Bypass -File .\setup-sqlserver.ps1 -Instance MSSQLSERVER
#>
param(
    [string]$Instance = 'SQLEXPRESS'   # 'SQLEXPRESS' for Express; 'MSSQLSERVER' for the default instance (Developer)
)
$ErrorActionPreference = 'Stop'

# --- must be administrator ---------------------------------------------------
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw 'Please run this script in a PowerShell opened with "Run as administrator".' }

# --- find the instance -------------------------------------------------------
$names = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\Instance Names\SQL' -ErrorAction SilentlyContinue
if (-not $names -or -not $names.$Instance) {
    $found = if ($names) { ($names.PSObject.Properties | Where-Object { $_.Name -notlike 'PS*' } | ForEach-Object { $_.Name }) -join ', ' } else { 'none' }
    throw "SQL Server instance '$Instance' not found. Instances on this machine: $found. Use -Instance <name>."
}
$instId  = $names.$Instance                                   # e.g. MSSQL17.SQLEXPRESS
$base    = "HKLM:\SOFTWARE\Microsoft\Microsoft SQL Server\$instId\MSSQLServer"
$service = if ($Instance -eq 'MSSQLSERVER') { 'MSSQLSERVER' } else { "MSSQL`$$Instance" }
$server  = if ($Instance -eq 'MSSQLSERVER') { 'localhost' } else { "localhost\$Instance" }

# --- find sqlcmd -------------------------------------------------------------
$sqlcmd = (Get-Command sqlcmd.exe -ErrorAction SilentlyContinue).Source
if (-not $sqlcmd) {
    $sqlcmd = Get-ChildItem 'C:\Program Files\Microsoft SQL Server', 'C:\Program Files (x86)\Microsoft SQL Server' -Filter SQLCMD.EXE -Recurse -ErrorAction SilentlyContinue |
              Sort-Object FullName -Descending | Select-Object -First 1 -ExpandProperty FullName
}
if (-not $sqlcmd) { throw 'sqlcmd.exe not found. Install "SQL Server Command Line Utilities" or SSMS, then run again.' }

# --- ask for the password ----------------------------------------------------
function Read-PlainPassword($prompt) {
    $s = Read-Host $prompt -AsSecureString
    [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
}
$pw  = Read-PlainPassword 'Choose a password for the database user ecare_app (min 8 chars, upper + lower + digit, no single quote)'
$pw2 = Read-PlainPassword 'Type it again'
if ($pw -ne $pw2) { throw 'The two passwords are different.' }
if ($pw.Length -lt 8 -or $pw.Contains("'") -or $pw -cnotmatch '[A-Z]' -or $pw -cnotmatch '[a-z]' -or $pw -notmatch '\d') {
    throw 'Password too weak (need 8+ chars with upper, lower, digit and no single quote).'
}

# --- 1. Mixed Mode + TCP/IP on 1433 -----------------------------------------
Set-ItemProperty $base -Name LoginMode -Value 2
Set-ItemProperty "$base\SuperSocketNetLib\Tcp" -Name Enabled -Value 1
Set-ItemProperty "$base\SuperSocketNetLib\Tcp\IPAll" -Name TcpPort -Value '1433'
Set-ItemProperty "$base\SuperSocketNetLib\Tcp\IPAll" -Name TcpDynamicPorts -Value ''
Write-Host "Restarting SQL Server ($service)..."
Restart-Service $service -Force
Start-Sleep -Seconds 5

# --- 2. database + user (one statement per call on purpose) -------------------
function Invoke-Sql([string]$query, [string]$database = 'master') {
    & $sqlcmd -S $server -E -C -b -d $database -Q $query
    if ($LASTEXITCODE -ne 0) { throw "SQL failed: $query" }
}
Invoke-Sql "IF DB_ID('ecare') IS NULL CREATE DATABASE ecare;"
Invoke-Sql "IF SUSER_ID('ecare_app') IS NULL CREATE LOGIN ecare_app WITH PASSWORD='$pw', CHECK_POLICY=OFF; ELSE ALTER LOGIN ecare_app WITH PASSWORD='$pw';"
Invoke-Sql "IF USER_ID('ecare_app') IS NULL CREATE USER ecare_app FOR LOGIN ecare_app;" 'ecare'
Invoke-Sql "ALTER ROLE db_owner ADD MEMBER ecare_app;" 'ecare'

# --- 3. save the password for the back end ----------------------------------
[Environment]::SetEnvironmentVariable('ECARE_DB_PASSWORD', $pw, 'User')

# --- check: log in as ecare_app over TCP 1433 ---------------------------------
& $sqlcmd -S 'localhost,1433' -U ecare_app -P $pw -C -d ecare -b -Q "SELECT 'OK: logged in as ' + SUSER_NAME() + ' on database ' + DB_NAME();"
if ($LASTEXITCODE -ne 0) { throw 'Login test failed. See the Troubleshooting section in 05_Development/SETUP.md.' }

Write-Host ''
Write-Host 'DONE. Close this window and open a NEW terminal so ECARE_DB_PASSWORD is loaded.'
