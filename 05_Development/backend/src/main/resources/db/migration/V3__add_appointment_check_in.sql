-- =====================================================================
-- E-Care (Elderly Care Center) - V3__add_appointment_check_in.sql
-- Adds the arrival time of a patient to a medical appointment (UC-65
-- Check In Patient). NULL means the patient has not arrived yet.
-- =====================================================================
ALTER TABLE [Appointment] ADD [check_in_time] DATETIME2(0) NULL;
GO
