-- The Nurse role was removed from the system (team decision, 2026-12-15).
--  * Old Nurse accounts are locked, not deleted: the audit log and notifications still refer to them.
--  * The care orders (NursingCareOrder) were removed earlier, now their table and the link from VitalReading go.
--  * The Nurse detail table goes. The value 'Nurse' stays allowed in User.role so old accounts can still be read.
UPDATE [User] SET [status] = N'Locked' WHERE [role] = N'Nurse' AND [status] <> N'Locked';
GO

IF COL_LENGTH('VitalReading', 'nursing_care_order_id') IS NOT NULL
BEGIN
    IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE name = 'FK_VitalReading_nursing_care_order_id')
        ALTER TABLE [VitalReading] DROP CONSTRAINT [FK_VitalReading_nursing_care_order_id];
    ALTER TABLE [VitalReading] DROP COLUMN [nursing_care_order_id];
END
GO

IF OBJECT_ID('NursingCareOrder', 'U') IS NOT NULL DROP TABLE [NursingCareOrder];
GO
IF OBJECT_ID('Nurse', 'U') IS NOT NULL DROP TABLE [Nurse];
GO
