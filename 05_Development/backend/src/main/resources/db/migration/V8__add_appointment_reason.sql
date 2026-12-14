-- Reason for the visit or symptoms, written by the patient or family member when booking (UC-10).
-- Optional: the elderly user may skip it. Shown to the doctor before the appointment.
ALTER TABLE [Appointment] ADD [reason] nvarchar(500) NULL;
