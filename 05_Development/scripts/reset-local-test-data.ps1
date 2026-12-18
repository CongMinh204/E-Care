# E-Care - reset the PRIVATE LOCAL database to sample data only.
# Runs reset-local-test-data.sql, then seed-local-test-data.sql and seed-caregiver-bookings.sql (both stop by themselves on Azure SQL).
# Usage (from any folder):
#   .\05_Development\scripts\reset-local-test-data.ps1
#   .\05_Development\scripts\reset-local-test-data.ps1 -User ecare_app -Database ecare
param(
    [string]$Server = "localhost",
    [string]$Database = "ecare",
    [string]$User = "sa"
)
$ErrorActionPreference = "Stop"

if (-not (Get-Command sqlcmd -ErrorAction SilentlyContinue)) {
    throw "sqlcmd not found. Install the SQL Server command line tools, or run the two .sql files in SSMS."
}

$secure = Read-Host "Password of SQL login '$User'" -AsSecureString
$env:SQLCMDPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto(
    [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
try {
    foreach ($file in "reset-local-test-data.sql", "seed-local-test-data.sql", "seed-caregiver-bookings.sql") {
        Write-Host "== $file"
        sqlcmd -S $Server -U $User -d $Database -C -f 65001 -b -i (Join-Path $PSScriptRoot $file)
        if ($LASTEXITCODE -ne 0) { throw "$file failed (exit code $LASTEXITCODE). Nothing from this file was saved." }
    }
    Write-Host "Done: the database now holds only the sample data."
}
finally {
    Remove-Item Env:SQLCMDPASSWORD -ErrorAction SilentlyContinue
}
