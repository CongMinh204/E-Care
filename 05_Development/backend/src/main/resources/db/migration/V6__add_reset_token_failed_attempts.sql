-- E-Care V6__add_reset_token_failed_attempts.sql - counts wrong tries of a password reset code (OTP).
-- A code has only 6 digits, so it is cancelled after a few wrong tries (limit is set in PasswordResetService).
ALTER TABLE [PasswordResetToken] ADD [failed_attempts] int NOT NULL CONSTRAINT [DF_PasswordResetToken_failed_attempts] DEFAULT 0;
GO
