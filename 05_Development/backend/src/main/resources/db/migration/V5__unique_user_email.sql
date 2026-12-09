-- E-Care V5__unique_user_email.sql - an email may be empty, but when it is given it must belong to one account only.
-- A filtered index is used because a plain UNIQUE constraint would allow only one account with an empty email.
-- The database collation is case-insensitive, so "A@x.com" and "a@x.com" count as the same email.
CREATE UNIQUE INDEX [UQ_User_email] ON [User] ([email]) WHERE [email] IS NOT NULL;
GO
