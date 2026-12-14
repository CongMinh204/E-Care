-- Symptom names are shown to Vietnamese users, so translate the seeded English names.
-- Only rows that still carry the original English name are changed.
UPDATE Symptom SET symptom_name = N'Đau ngực'      WHERE symptom_name = N'Chest pain';
UPDATE Symptom SET symptom_name = N'Khó thở'       WHERE symptom_name = N'Shortness of breath';
UPDATE Symptom SET symptom_name = N'Chóng mặt'     WHERE symptom_name = N'Dizziness';
UPDATE Symptom SET symptom_name = N'Đau đầu'       WHERE symptom_name = N'Headache';
UPDATE Symptom SET symptom_name = N'Sốt'           WHERE symptom_name = N'Fever';
UPDATE Symptom SET symptom_name = N'Buồn nôn'      WHERE symptom_name = N'Nausea';
UPDATE Symptom SET symptom_name = N'Chán ăn'       WHERE symptom_name = N'Loss of appetite';
UPDATE Symptom SET symptom_name = N'Phù chân'      WHERE symptom_name = N'Swollen legs';
