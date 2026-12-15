-- Persist delivery progress in the same transaction as each in-app notification.
ALTER TABLE [MedicationDose] ADD [reminder_slot] int NOT NULL
    CONSTRAINT [DF_MedicationDose_reminder_slot] DEFAULT (0) WITH VALUES;
GO

-- Preserve the first reminder already delivered by the previous scheduler.
UPDATE d SET [reminder_slot] = 1
FROM [MedicationDose] d
WHERE EXISTS (
    SELECT 1 FROM [Notification] n
    WHERE n.[notification_type] = N'MEDICATION_REMINDER'
      AND n.[reference_type] = N'MedicationDose'
      AND n.[reference_id] = d.[dose_id]
);
GO

ALTER TABLE [MedicationDose] ADD CONSTRAINT [CK_MedicationDose_reminder_slot]
    CHECK ([reminder_slot] BETWEEN 0 AND 3);
GO
