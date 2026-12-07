-- E-Care V2__seed_catalogs.sql - sample catalog data (Staff can change it later).
INSERT INTO [Symptom] ([symptom_name], [description], [is_dangerous], [is_active]) VALUES
(N'Chest pain', N'Pain or pressure in the chest', 1, 1),
(N'Shortness of breath', N'Difficulty breathing', 1, 1),
(N'Dizziness', N'Feeling faint or unsteady', 0, 1),
(N'Headache', N'Pain in the head', 0, 1),
(N'Fever', N'Body temperature above normal', 0, 1),
(N'Nausea', N'Feeling the need to vomit', 0, 1),
(N'Loss of appetite', N'Not wanting to eat', 0, 1),
(N'Swollen legs', N'Swelling in the feet or legs', 0, 1);
GO
INSERT INTO [CaregiverTaskType] ([task_name], [description], [estimated_duration_min], [is_active]) VALUES
(N'Bathing assistance', N'Help the patient wash and dress', 45, 1),
(N'Meal assistance', N'Prepare and help with a meal', 40, 1),
(N'Walking assistance', N'Accompany the patient for a walk or movement exercise', 30, 1),
(N'Medication reminder', N'Remind and watch the patient take medicine', 15, 1),
(N'Room cleaning', N'Clean and tidy the patient room', 30, 1);
GO
