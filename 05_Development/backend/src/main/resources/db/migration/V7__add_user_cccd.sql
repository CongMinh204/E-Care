-- E-Care V7__add_user_cccd.sql - adds the citizen ID card number (CCCD) to User: required, exactly 12 digits, unique.
-- Existing accounts have no CCCD yet, so they get a fake unique one made from user_id (sample data only);
-- real numbers are entered by Staff/Administrator later.
ALTER TABLE [User] ADD [CCCD] NVARCHAR(12) NULL;
GO

UPDATE [User] SET [CCCD] = RIGHT('000000000000' + CAST([user_id] AS VARCHAR(12)), 12) WHERE [CCCD] IS NULL;
GO

ALTER TABLE [User] ALTER COLUMN [CCCD] NVARCHAR(12) NOT NULL;
GO

ALTER TABLE [User] ADD CONSTRAINT [CK_User_CCCD] CHECK ([CCCD] NOT LIKE '%[^0-9]%' AND LEN([CCCD]) = 12);
GO

CREATE UNIQUE INDEX [UQ_User_CCCD] ON [User] ([CCCD]);
GO
