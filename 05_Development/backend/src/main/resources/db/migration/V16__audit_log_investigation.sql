-- Audit log for investigations (UC-51):
--  * actor_user_id may be empty, so a failed login with an unknown phone/email can be recorded;
--  * attempted_identifier keeps what was typed in that case (masked by the application);
--  * patient_id links an entry to the patient whose data it touches (who viewed / changed what).
ALTER TABLE AuditLog ALTER COLUMN actor_user_id INT NULL;
GO
IF COL_LENGTH('AuditLog', 'attempted_identifier') IS NULL
    ALTER TABLE AuditLog ADD attempted_identifier NVARCHAR(100) NULL;
IF COL_LENGTH('AuditLog', 'patient_id') IS NULL
    ALTER TABLE AuditLog ADD patient_id INT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AuditLog_patient' AND object_id = OBJECT_ID('AuditLog'))
    CREATE INDEX IX_AuditLog_patient ON AuditLog (patient_id, created_at) WHERE patient_id IS NOT NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AuditLog_action_time' AND object_id = OBJECT_ID('AuditLog'))
    CREATE INDEX IX_AuditLog_action_time ON AuditLog (action_type, created_at);
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AuditLog_ip' AND object_id = OBJECT_ID('AuditLog'))
    CREATE INDEX IX_AuditLog_ip ON AuditLog (ip_address, created_at);
GO
-- Fill patient_id for the entries written before this change.
UPDATE AuditLog SET patient_id = target_id
WHERE target_entity = N'Patient' AND target_id IS NOT NULL AND patient_id IS NULL
  AND target_id IN (SELECT patient_id FROM Patient);
UPDATE a SET a.patient_id = m.patient_id
FROM AuditLog a JOIN MedicalRecord m ON m.medical_record_id = a.target_id
WHERE a.target_entity = N'MedicalRecord' AND a.patient_id IS NULL;
UPDATE a SET a.patient_id = p.patient_id
FROM AuditLog a JOIN Prescription p ON p.prescription_id = a.target_id
WHERE a.target_entity = N'Prescription' AND a.patient_id IS NULL;
UPDATE a SET a.patient_id = ap.patient_id
FROM AuditLog a JOIN Appointment ap ON ap.appointment_id = a.target_id
WHERE a.target_entity = N'Appointment' AND a.patient_id IS NULL;
GO
-- One name for the change of responsible doctor.
UPDATE AuditLog SET action_type = N'RESPONSIBLE_DOCTOR_CHANGE' WHERE action_type = N'PATIENT_DOCTOR_CHANGE';
GO
