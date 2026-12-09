-- E-Care V4__seed_sample_accounts.sql - one sample account per role, for development and testing.
-- Fake data only. All sample accounts use the same sample password (listed in 05_Development/SETUP.md),
-- stored here only as a BCrypt hash. Change or lock these accounts before any real use.
-- An account is skipped when its phone number already exists.
DECLARE @hash nvarchar(100) = N'$2a$10$oOufN4E.ChtzpCo8iC5t9.zjGeiawnApP9kVDMFpoDDNSd2RJ3xnS';
DECLARE @admin int, @staff int, @user int;

-- Administrator (no creator: the first account of the system)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000001')
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Quản trị viên', N'admin@ecare.test', N'0900000001', @hash, N'Administrator', N'Active', NULL);
SELECT @admin = [user_id] FROM [User] WHERE [phone] = N'0900000001';

-- Staff (created by the Administrator)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000002')
BEGIN
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Nhân viên trung tâm', N'staff@ecare.test', N'0900000002', @hash, N'Staff', N'Active', @admin);
    SET @user = SCOPE_IDENTITY();
    INSERT INTO [Staff] ([user_id], [department], [position])
    VALUES (@user, N'Tiếp nhận', N'Nhân viên tiếp nhận');
END
SELECT @staff = [user_id] FROM [User] WHERE [phone] = N'0900000002';

-- Doctor (created by Staff)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000003')
BEGIN
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Trần Minh Quân', N'doctor@ecare.test', N'0900000003', @hash, N'Doctor', N'Active', @staff);
    SET @user = SCOPE_IDENTITY();
    INSERT INTO [Doctor] ([user_id], [specialty], [license_number], [qualification], [years_of_experience], [room], [bio])
    VALUES (@user, N'Nội tổng quát', N'SAMPLE-DR-0001', N'Bác sĩ chuyên khoa I', 10, N'P.101', NULL);
END

-- Nurse (created by Staff)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000004')
BEGIN
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Lê Thanh Tâm', N'nurse@ecare.test', N'0900000004', @hash, N'Nurse', N'Active', @staff);
    SET @user = SCOPE_IDENTITY();
    INSERT INTO [Nurse] ([user_id], [license_number], [qualification], [specialty], [years_of_experience])
    VALUES (@user, N'SAMPLE-NS-0001', N'Cử nhân điều dưỡng', N'Điều dưỡng lão khoa', 5);
END

-- Caregiver (created by Staff)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000005')
BEGIN
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Phạm Thu Hà', N'caregiver@ecare.test', N'0900000005', @hash, N'Caregiver', N'Active', @staff);
    SET @user = SCOPE_IDENTITY();
    INSERT INTO [Caregiver] ([user_id], [skills], [certifications], [years_of_experience])
    VALUES (@user, N'Hỗ trợ tắm rửa, ăn uống, đi lại', NULL, 3);
END

-- Elderly (self-registered: no creator; patient status Inactive until the first medical appointment)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000006')
BEGIN
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Nguyễn Thị Lan', N'elderly@ecare.test', N'0900000006', @hash, N'Elderly', N'Active', NULL);
    SET @user = SCOPE_IDENTITY();
    INSERT INTO [Patient] ([user_id], [responsible_doctor_id], [patient_code], [date_of_birth], [gender],
                           [address], [emergency_contact], [health_background], [status])
    VALUES (@user, NULL, N'SAMPLE-P0001', '1950-03-15', N'Female',
            N'Địa chỉ mẫu', N'0900000007', NULL, N'Inactive');
END

-- Family Member (self-registered: no creator)
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000007')
BEGIN
    INSERT INTO [User] ([full_name], [email], [phone], [password_hash], [role], [status], [created_by])
    VALUES (N'Nguyễn Văn Hùng', N'family@ecare.test', N'0900000007', @hash, N'Family Member', N'Active', NULL);
    SET @user = SCOPE_IDENTITY();
    INSERT INTO [FamilyMember] ([user_id], [address])
    VALUES (@user, N'Địa chỉ mẫu');
END
GO
