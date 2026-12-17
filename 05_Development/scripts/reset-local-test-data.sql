-- =====================================================================
-- E-Care - reset-local-test-data.sql
-- Deletes the test data of a PRIVATE LOCAL database, so only sample data remains.
-- NOT a Flyway migration: never put it in db/migration, never run it on the shared Azure database.
--
-- Kept:
--   * flyway_schema_history (the schema stays at its version, nothing is migrated again);
--   * the catalogs: Symptom, CaregiverTaskType, Medicine, SystemSetting and the default
--     thresholds (AlertThreshold rows without a patient);
--   * the V4 sample accounts (phones 0900000001-0900000007): password and status are set back
--     to the V4 values, the V4 patient goes back to Inactive with no responsible doctor.
-- Deleted: every other account and all the data of every patient (appointments, records,
--   prescriptions, doses, readings, alerts, notifications, audit log, ...).
-- IDENTITY counters restart after the highest remaining id.
-- Everything runs in one transaction: an error leaves the database unchanged.
--
-- Then run seed-local-test-data.sql to add the sample data again.
-- =====================================================================
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET XACT_ABORT ON;

IF CAST(SERVERPROPERTY('EngineEdition') AS int) = 5
BEGIN
    PRINT N'This is an Azure SQL Database (shared). Local databases only. Nothing done.';
    RETURN;
END

DECLARE @keep TABLE (user_id int PRIMARY KEY);
INSERT INTO @keep SELECT [user_id] FROM [User]
WHERE [phone] IN (N'0900000001', N'0900000002', N'0900000003', N'0900000004',
                  N'0900000005', N'0900000006', N'0900000007');

BEGIN TRANSACTION;

-- Activity and patient data (children before parents).
DELETE FROM [SymptomReportItem];
DELETE FROM [Alert];
DELETE FROM [FallEvent];
DELETE FROM [SymptomReport];
DELETE FROM [Notification];
DELETE FROM [AuditLog];
DELETE FROM [PasswordResetToken];
DELETE FROM [MedicationDose];
DELETE FROM [PrescriptionItem];
DELETE FROM [Prescription];
DELETE FROM [PatientReview];
DELETE FROM [VitalReading];
DELETE FROM [CaregiverTask];
DELETE FROM [Device];
DELETE FROM [AlertThreshold] WHERE [patient_id] IS NOT NULL;
DELETE FROM [CarePlan];
DELETE FROM [ChronicCondition];
DELETE FROM [MedicalRecord];
DELETE FROM [Appointment];
DELETE FROM [WorkSchedule];
DELETE FROM [FamilyLink];

-- Catalog rows stay, but must not point to accounts that are deleted.
UPDATE [AlertThreshold] SET [updated_by] = NULL WHERE [updated_by] NOT IN (SELECT user_id FROM @keep);
UPDATE [SystemSetting]  SET [updated_by] = NULL WHERE [updated_by] NOT IN (SELECT user_id FROM @keep);

-- Patients: the V4 patient goes back to its first state, the others are deleted.
UPDATE [Patient] SET [responsible_doctor_id] = NULL, [status] = N'Inactive', [video_room_name] = NULL
WHERE [user_id] IN (SELECT user_id FROM @keep);
DELETE FROM [Patient]      WHERE [user_id] NOT IN (SELECT user_id FROM @keep);
DELETE FROM [FamilyMember] WHERE [user_id] NOT IN (SELECT user_id FROM @keep);
DELETE FROM [Caregiver]    WHERE [user_id] NOT IN (SELECT user_id FROM @keep);
DELETE FROM [Doctor]       WHERE [user_id] NOT IN (SELECT user_id FROM @keep);
DELETE FROM [Staff]        WHERE [user_id] NOT IN (SELECT user_id FROM @keep);

-- Accounts: the V4 ones get the V4 password and status back (the Nurse stays locked, V18).
UPDATE [User] SET [created_by] = NULL
WHERE [user_id] IN (SELECT user_id FROM @keep) AND [created_by] NOT IN (SELECT user_id FROM @keep);
UPDATE [User]
SET [password_hash] = N'$2a$10$oOufN4E.ChtzpCo8iC5t9.zjGeiawnApP9kVDMFpoDDNSd2RJ3xnS',
    [status] = CASE WHEN [role] = N'Nurse' THEN N'Locked' ELSE N'Active' END
WHERE [user_id] IN (SELECT user_id FROM @keep);
DELETE FROM [User] WHERE [user_id] NOT IN (SELECT user_id FROM @keep);

-- Restart every IDENTITY counter after the highest remaining id
-- (only tables that ever had a row: for an untouched table the next id is already 1).
DECLARE @t sysname, @c sysname, @sql nvarchar(max);
DECLARE ids CURSOR LOCAL FAST_FORWARD FOR
    SELECT OBJECT_NAME(ic.[object_id]), ic.[name]
    FROM sys.identity_columns ic JOIN sys.tables tb ON tb.[object_id] = ic.[object_id]
    WHERE ic.[last_value] IS NOT NULL;
OPEN ids;
FETCH NEXT FROM ids INTO @t, @c;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @sql = N'DECLARE @m bigint = (SELECT ISNULL(MAX(' + QUOTENAME(@c) + N'), 0) FROM ' + QUOTENAME(@t) + N');'
             + N' DBCC CHECKIDENT (''' + REPLACE(QUOTENAME(@t), N'''', N'''''') + N''', RESEED, @m) WITH NO_INFOMSGS;';
    EXEC sp_executesql @sql;
    FETCH NEXT FROM ids INTO @t, @c;
END
CLOSE ids;
DEALLOCATE ids;

COMMIT TRANSACTION;

SELECT N'Users left' AS what, COUNT(*) AS total FROM [User] UNION ALL
SELECT N'Patients left', COUNT(*) FROM [Patient] UNION ALL
SELECT N'Appointments left', COUNT(*) FROM [Appointment] UNION ALL
SELECT N'Audit log left', COUNT(*) FROM [AuditLog] UNION ALL
SELECT N'Symptoms (catalog)', COUNT(*) FROM [Symptom] UNION ALL
SELECT N'Medicines (catalog)', COUNT(*) FROM [Medicine];
PRINT N'Done. Now run seed-local-test-data.sql.';
