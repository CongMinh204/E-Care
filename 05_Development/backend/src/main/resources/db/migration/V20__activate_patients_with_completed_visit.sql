-- A patient profile is Active after the first completed medical appointment.
-- Until now nothing set Active, so patients who already had a completed visit stay Inactive.
-- One-way: Active profiles are never set back to Inactive.
UPDATE [Patient]
SET [status] = N'Active'
WHERE [status] = N'Inactive'
  AND EXISTS (SELECT 1 FROM [Appointment] a
              WHERE a.[patient_id] = [Patient].[patient_id] AND a.[status] = N'Completed');
GO
