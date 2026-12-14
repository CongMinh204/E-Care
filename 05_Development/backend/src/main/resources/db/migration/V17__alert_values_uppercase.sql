-- Alert codes are written in upper case (OPEN, CRITICAL, VITAL_SIGN, HEART_RATE, ...).
-- The checks use a binary collation so a mixed-case value such as 'Open' is refused
-- (the database collation itself ignores case).

ALTER TABLE [Alert] DROP CONSTRAINT [CK_Alert_alert_type];
ALTER TABLE [Alert] DROP CONSTRAINT [CK_Alert_vital_type];
ALTER TABLE [Alert] DROP CONSTRAINT [CK_Alert_severity];
ALTER TABLE [Alert] DROP CONSTRAINT [CK_Alert_state];
GO

UPDATE [Alert] SET
    [alert_type] = CASE [alert_type]
        WHEN 'Vital Sign' THEN 'VITAL_SIGN'
        WHEN 'HEART_RATE_HIGH' THEN 'VITAL_SIGN'
        WHEN 'HEART_RATE_LOW' THEN 'VITAL_SIGN'
        WHEN 'SPO2_LOW' THEN 'VITAL_SIGN'
        ELSE UPPER([alert_type]) END,
    [vital_type] = CASE [vital_type]
        WHEN 'Heart Rate' THEN 'HEART_RATE'
        WHEN 'SpO2' THEN 'SPO2'
        WHEN 'Blood Pressure' THEN 'BLOOD_PRESSURE'
        WHEN 'Temperature' THEN 'TEMPERATURE'
        ELSE UPPER([vital_type]) END,
    [severity] = UPPER([severity]),
    [state] = UPPER([state]);
GO

ALTER TABLE [Alert] ADD CONSTRAINT [CK_Alert_alert_type]
    CHECK ([alert_type] COLLATE Latin1_General_BIN2 IN ('VITAL_SIGN', 'FALL', 'SOS', 'SYMPTOM'));
ALTER TABLE [Alert] ADD CONSTRAINT [CK_Alert_vital_type]
    CHECK ([vital_type] COLLATE Latin1_General_BIN2 IN ('HEART_RATE', 'SPO2', 'BLOOD_PRESSURE', 'TEMPERATURE'));
ALTER TABLE [Alert] ADD CONSTRAINT [CK_Alert_severity]
    CHECK ([severity] COLLATE Latin1_General_BIN2 IN ('WARNING', 'CRITICAL'));
ALTER TABLE [Alert] ADD CONSTRAINT [CK_Alert_state]
    CHECK ([state] COLLATE Latin1_General_BIN2 IN ('OPEN', 'ACKNOWLEDGED', 'RESOLVED'));
GO
