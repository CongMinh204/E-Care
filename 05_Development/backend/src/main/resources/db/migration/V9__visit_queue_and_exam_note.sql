-- Outpatient visit flow: queue number at check-in, the moment the doctor calls the patient in,
-- a structured exam note (symptoms, diagnosis, advice; findings and conclusion already exist),
-- the NoShow status, and vital signs measured during a visit.

ALTER TABLE [Appointment] ADD
    [queue_number] int NULL,
    [exam_started_at] datetime2(0) NULL,
    [symptoms] nvarchar(max) NULL,
    [diagnosis] nvarchar(1000) NULL,
    [advice] nvarchar(max) NULL;
GO

ALTER TABLE [Appointment] DROP CONSTRAINT [CK_Appointment_status];
ALTER TABLE [Appointment] ADD CONSTRAINT [CK_Appointment_status]
    CHECK ([status] IN ('Booked', 'Completed', 'Cancelled', 'NoShow'));
GO

ALTER TABLE [VitalReading] ADD [appointment_id] int NULL;
GO

ALTER TABLE [VitalReading] ADD CONSTRAINT [FK_VitalReading_appointment_id]
    FOREIGN KEY ([appointment_id]) REFERENCES [Appointment] ([appointment_id]);
