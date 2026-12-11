-- Preserve legacy names and doses; unresolved medicines must be selected from the catalog on edit.
ALTER TABLE [PrescriptionItem] ADD [medicine_id] int NULL;
ALTER TABLE [PrescriptionItem] ADD [is_current] bit NOT NULL
    CONSTRAINT [DF_PrescriptionItem_is_current] DEFAULT 1 WITH VALUES;
GO

ALTER TABLE [PrescriptionItem] ADD CONSTRAINT [FK_PrescriptionItem_Medicine]
    FOREIGN KEY ([medicine_id]) REFERENCES [Medicine] ([medicine_id]);
GO

CREATE UNIQUE INDEX [UX_PrescriptionItem_current_medicine]
    ON [PrescriptionItem] ([prescription_id], [medicine_id])
    WHERE [is_current] = 1 AND [medicine_id] IS NOT NULL;
GO
