CREATE TABLE [PatientReview] (
    [review_id] bigint IDENTITY(1,1) PRIMARY KEY,
    [doctor_id] int NOT NULL REFERENCES [Doctor] ([doctor_id]),
    [patient_id] int NOT NULL REFERENCES [Patient] ([patient_id]),
    [appointment_id] int NOT NULL REFERENCES [Appointment] ([appointment_id]),
    [review_date] date NOT NULL,
    [pinned_at] datetime2(0) NOT NULL,
    [note] nvarchar(350) NULL,
    [completed_at] datetime2(0) NULL,
    [version] bigint NOT NULL,
    CONSTRAINT [UQ_PatientReview_day] UNIQUE ([doctor_id], [review_date], [patient_id])
);
