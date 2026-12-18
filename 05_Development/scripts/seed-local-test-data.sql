-- =====================================================================
-- E-Care - seed-local-test-data.sql
-- Fake sample data for a PRIVATE LOCAL test database only.
-- NOT a Flyway migration: never put it in db/migration, never run it on the shared Azure database.
--
-- Needs: Flyway V1..V20 already applied, the V4 sample accounts present
--        (Administrator 0900000001, Staff 0900000002, Doctor 0900000003).
-- Run once: skipped as a whole when phone 0912000101 already exists. Everything runs in one
--        transaction, so an error leaves the database unchanged.
-- Dates are relative to "today" in Asia/Ho_Chi_Minh, so the 7-day statistics always show data.
-- All new accounts use the same sample password as the V4 accounts (see SETUP.md).
-- Doctors only have the specialties that use the smart watch: Tim mạch, Nội tiết, Nội tổng quát.
-- Symptom reports are not seeded: the app keeps them in memory (SymptomStore), not in SymptomReport.
-- =====================================================================
SET NOCOUNT ON;
SET QUOTED_IDENTIFIER ON;   -- needed by the filtered unique indexes (sqlcmd turns it off by default)
SET ANSI_NULLS ON;
SET XACT_ABORT ON;

-- Guard: Azure SQL Database (EngineEdition 5) is the shared team database, never seed it.
IF CAST(SERVERPROPERTY('EngineEdition') AS int) = 5
BEGIN
    PRINT N'This is an Azure SQL Database (shared). Local databases only. Nothing done.';
    RETURN;
END

IF EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0912000101')
BEGIN
    PRINT N'Sample data already present (phone 0912000101). Nothing done.';
    RETURN;
END

DECLARE @admin int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0900000001');
DECLARE @staff int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0900000002');
IF @admin IS NULL OR @staff IS NULL OR NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0900000003')
BEGIN
    PRINT N'V4 sample accounts are missing (0900000001/2/3). Nothing done.';
    RETURN;
END

DECLARE @hash nvarchar(100) = (SELECT [password_hash] FROM [User] WHERE [phone] = N'0900000001');
DECLARE @now datetime2(0) = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2(0));
DECLARE @today date = CAST(@now AS date);

BEGIN TRANSACTION;

-- ---------------------------------------------------------------------
-- 1. Accounts (User). k = short key used below.
-- ---------------------------------------------------------------------
DECLARE @acc TABLE (k nvarchar(10) PRIMARY KEY, full_name nvarchar(150), email nvarchar(255), phone nvarchar(20),
                    role nvarchar(30), status nvarchar(30), created_by int, user_id int NULL);
INSERT INTO @acc (k, full_name, email, phone, role, status, created_by) VALUES
-- Staff (created by the Administrator)
(N'S1', N'Đỗ Thị Mai',         N'mai.dt@ecare.test',      N'0912000101', N'Staff',         N'Active', @admin),
(N'S2', N'Vũ Văn Toàn',        N'toan.vv@ecare.test',     N'0912000102', N'Staff',         N'Locked', @admin),
-- Doctors (created by Staff)
(N'DN', N'Lê Hoàng Nam',       N'nam.lh@ecare.test',      N'0912000201', N'Doctor',        N'Active', @staff),
(N'DA', N'Phạm Thị Ngọc Anh',  N'anh.ptn@ecare.test',     N'0912000202', N'Doctor',        N'Active', @staff),
(N'DT', N'Hoàng Đức Thịnh',    N'thinh.hd@ecare.test',    N'0912000203', N'Doctor',        N'Active', @staff),
(N'DB', N'Ngô Thanh Bình',     N'binh.nt@ecare.test',     N'0912000204', N'Doctor',        N'Locked', @staff),
-- Caregivers (created by Staff)
(N'C1', N'Trịnh Thị Hồng',     N'hong.tt@ecare.test',     N'0912000301', N'Caregiver',     N'Active', @staff),
(N'C2', N'Bùi Văn Lực',        N'luc.bv@ecare.test',      N'0912000302', N'Caregiver',     N'Active', @staff),
(N'C3', N'Đặng Thu Trang',     N'trang.dt@ecare.test',    N'0912000303', N'Caregiver',     N'Locked', @staff),
-- Elderly (self-registered: no creator)
(N'P01', N'Nguyễn Văn An',     N'an.nv@ecare.test',       N'0912000401', N'Elderly',       N'Active', NULL),
(N'P02', N'Trần Thị Bích',     NULL,                      N'0912000402', N'Elderly',       N'Active', NULL),
(N'P03', N'Lê Văn Cường',      NULL,                      N'0912000403', N'Elderly',       N'Active', NULL),
(N'P04', N'Phạm Thị Dung',     N'dung.pt@ecare.test',     N'0912000404', N'Elderly',       N'Active', NULL),
(N'P05', N'Hoàng Văn Em',      NULL,                      N'0912000405', N'Elderly',       N'Active', NULL),
(N'P06', N'Võ Thị Phương',     NULL,                      N'0912000406', N'Elderly',       N'Active', NULL),
(N'P07', N'Đinh Văn Giang',    NULL,                      N'0912000407', N'Elderly',       N'Active', NULL),
(N'P08', N'Lý Thị Hạnh',       NULL,                      N'0912000408', N'Elderly',       N'Active', NULL),
(N'P09', N'Mai Văn Ích',       NULL,                      N'0912000409', N'Elderly',       N'Active', NULL),
(N'P10', N'Trương Thị Kim',    NULL,                      N'0912000410', N'Elderly',       N'Active', NULL),
(N'P11', N'Châu Văn Long',     NULL,                      N'0912000411', N'Elderly',       N'Active', NULL),
(N'P12', N'Quách Thị Mỹ',      NULL,                      N'0912000412', N'Elderly',       N'Active', NULL),
-- Family members (self-registered, need an email for password reset)
(N'F1', N'Nguyễn Thị Hoa',     N'hoa.nt@ecare.test',      N'0912000501', N'Family Member', N'Active', NULL),
(N'F2', N'Trần Văn Khoa',      N'khoa.tv@ecare.test',     N'0912000502', N'Family Member', N'Active', NULL),
(N'F3', N'Phạm Minh Tuấn',     N'tuan.pm@ecare.test',     N'0912000503', N'Family Member', N'Active', NULL),
(N'F4', N'Lê Thu Thảo',        N'thao.lt@ecare.test',     N'0912000504', N'Family Member', N'Active', NULL);

-- CCCD: 12 digits, unique: '07910' + last 7 digits of the phone.
INSERT INTO [User] ([full_name], [email], [phone], [CCCD], [password_hash], [role], [status], [created_by])
SELECT full_name, email, phone, N'07910' + RIGHT(phone, 7), @hash, role, status, created_by FROM @acc;

UPDATE a SET a.user_id = u.[user_id] FROM @acc a JOIN [User] u ON u.[phone] = a.phone;
-- The V4 accounts used below get keys too.
INSERT INTO @acc (k, full_name, phone, role, status, user_id)
SELECT N'DQ', [full_name], [phone], [role], [status], [user_id] FROM [User] WHERE [phone] = N'0900000003';
INSERT INTO @acc (k, full_name, phone, role, status, user_id)
SELECT N'P00', [full_name], [phone], [role], [status], [user_id] FROM [User] WHERE [phone] = N'0900000006';
INSERT INTO @acc (k, full_name, phone, role, status, user_id)
SELECT N'F0', [full_name], [phone], [role], [status], [user_id] FROM [User] WHERE [phone] = N'0900000007';
INSERT INTO @acc (k, full_name, phone, role, status, user_id)
SELECT N'S0', [full_name], [phone], [role], [status], [user_id] FROM [User] WHERE [phone] = N'0900000002';
INSERT INTO @acc (k, full_name, phone, role, status, user_id)
SELECT N'AD', [full_name], [phone], [role], [status], [user_id] FROM [User] WHERE [phone] = N'0900000001';

-- ---------------------------------------------------------------------
-- 2. Role tables (1-1 with User)
-- ---------------------------------------------------------------------
INSERT INTO [Staff] ([user_id], [department], [position])
SELECT a.user_id, v.department, v.position FROM @acc a JOIN (VALUES
    (N'S1', N'Tiếp nhận', N'Nhân viên tiếp nhận'),
    (N'S2', N'Hành chính', N'Nhân viên hành chính')) v(k, department, position) ON v.k = a.k;

INSERT INTO [Doctor] ([user_id], [specialty], [license_number], [qualification], [years_of_experience], [room], [bio])
SELECT a.user_id, v.specialty, v.license, v.qualification, v.years, v.room, v.bio FROM @acc a JOIN (VALUES
    (N'DN', N'Tim mạch',        N'SAMPLE-DR-0101', N'Thạc sĩ Y khoa',          15, N'P.201', N'Theo dõi tăng huyết áp và rối loạn nhịp tim ở người cao tuổi.'),
    (N'DA', N'Nội tiết',        N'SAMPLE-DR-0102', N'Bác sĩ chuyên khoa II',   18, N'P.202', N'Quản lý đái tháo đường và rối loạn mỡ máu.'),
    (N'DT', N'Nội tổng quát',   N'SAMPLE-DR-0103', N'Bác sĩ chuyên khoa I',     8, N'P.203', N'Khám và theo dõi bệnh nội khoa thường gặp ở người cao tuổi.'),
    (N'DB', N'Nội tiết',        N'SAMPLE-DR-0104', N'Bác sĩ chuyên khoa I',    12, N'P.204', NULL)) v(k, specialty, license, qualification, years, room, bio)
  ON v.k = a.k;

INSERT INTO [Caregiver] ([user_id], [skills], [certifications], [years_of_experience])
SELECT a.user_id, v.skills, v.cert, v.years FROM @acc a JOIN (VALUES
    (N'C1', N'Hỗ trợ tắm rửa, ăn uống',            N'Chứng chỉ chăm sóc người cao tuổi', 4),
    (N'C2', N'Hỗ trợ đi lại, tập vận động',        NULL,                                2),
    (N'C3', N'Nhắc uống thuốc, vệ sinh phòng',     NULL,                                1)) v(k, skills, cert, years)
  ON v.k = a.k;

INSERT INTO [FamilyMember] ([user_id], [address])
SELECT a.user_id, v.address FROM @acc a JOIN (VALUES
    (N'F1', N'12 Nguyễn Trãi, Thanh Xuân, Hà Nội'),
    (N'F2', N'45 Lê Lợi, Hải Châu, Đà Nẵng'),
    (N'F3', N'8 Trần Hưng Đạo, Quận 1, TP. Hồ Chí Minh'),
    (N'F4', N'27 Hùng Vương, Ninh Kiều, Cần Thơ')) v(k, address) ON v.k = a.k;

DECLARE @doc TABLE (k nvarchar(10) PRIMARY KEY, doctor_id int, user_id int, full_name nvarchar(150));
INSERT INTO @doc SELECT a.k, d.[doctor_id], a.user_id, a.full_name FROM @acc a JOIN [Doctor] d ON d.[user_id] = a.user_id;

-- ---------------------------------------------------------------------
-- 3. Patients. Code BN + user_id (6 digits), as RegistrationService does.
--    Active = has a completed medical appointment (same rule as V20). doc = responsible doctor.
-- ---------------------------------------------------------------------
DECLARE @pat TABLE (k nvarchar(10) PRIMARY KEY, dob date, gender nvarchar(30), address nvarchar(255),
                    background nvarchar(max), status nvarchar(30), doc nvarchar(10) NULL, patient_id int NULL);
INSERT INTO @pat (k, dob, gender, address, background, status, doc) VALUES
(N'P01', '1942-05-10', N'Male',   N'12 Nguyễn Trãi, Thanh Xuân, Hà Nội',        N'Tăng huyết áp 10 năm, đái tháo đường type 2.', N'Active',   N'DQ'),
(N'P02', '1945-09-22', N'Female', N'45 Lê Lợi, Hải Châu, Đà Nẵng',              N'Hồi hộp, đánh trống ngực từng đợt.',           N'Active',   N'DN'),
(N'P03', '1938-01-03', N'Male',   N'90 Bạch Đằng, Bình Thạnh, TP. Hồ Chí Minh', N'Hút thuốc 30 năm, đã bỏ 5 năm; khó thở khi gắng sức.', N'Active',   N'DN'),
(N'P04', '1950-12-14', N'Female', N'8 Trần Hưng Đạo, Quận 1, TP. Hồ Chí Minh',  N'Mỡ máu cao.',                                  N'Active',   N'DA'),
(N'P05', '1947-07-30', N'Male',   N'3 Phan Chu Trinh, Hoàn Kiếm, Hà Nội',       N'Khát nước, tiểu nhiều, đường huyết cao.',  N'Active',   N'DA'),
(N'P06', '1952-03-08', N'Female', N'27 Hùng Vương, Ninh Kiều, Cần Thơ',         N'Đau thượng vị sau ăn.',                    N'Active',   N'DT'),
(N'P07', '1940-11-19', N'Male',   N'15 Lý Thường Kiệt, Hoàn Kiếm, Hà Nội',      NULL,                                            N'Active',   N'DQ'),
(N'P08', '1955-04-25', N'Female', N'60 Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh',    N'Hay chóng mặt buổi sáng.',                     N'Inactive', N'DN'),
(N'P09', '1949-08-02', N'Male',   N'7 Hai Bà Trưng, Hải Châu, Đà Nẵng',         NULL,                                            N'Inactive', NULL),
(N'P10', '1953-06-17', N'Female', N'101 Cách Mạng Tháng 8, Quận 3, TP. Hồ Chí Minh', N'Mất ngủ.',                                N'Inactive', NULL),
(N'P11', '1944-02-28', N'Male',   N'22 Quang Trung, Gò Vấp, TP. Hồ Chí Minh',   NULL,                                            N'Inactive', NULL),
(N'P12', '1946-10-05', N'Female', N'5 Điện Biên Phủ, Ba Đình, Hà Nội',          N'Loãng xương sau mãn kinh.',                N'Active',   N'DB');

INSERT INTO [Patient] ([user_id], [responsible_doctor_id], [patient_code], [date_of_birth], [gender],
                       [address], [emergency_contact], [health_background], [status])
SELECT a.user_id, d.doctor_id, N'BN' + RIGHT(N'000000' + CAST(a.user_id AS nvarchar(10)), 6), p.dob, p.gender,
       p.address, NULL, p.background, p.status
FROM @pat p JOIN @acc a ON a.k = p.k LEFT JOIN @doc d ON d.k = p.doc;

UPDATE p SET p.patient_id = pt.[patient_id] FROM @pat p JOIN @acc a ON a.k = p.k JOIN [Patient] pt ON pt.[user_id] = a.user_id;
-- The V4 patient (Nguyễn Thị Lan) is used for one appointment today; it stays Inactive and without a doctor.
INSERT INTO @pat (k, status, patient_id)
SELECT N'P00', pt.[status], pt.[patient_id] FROM [Patient] pt JOIN @acc a ON a.user_id = pt.[user_id] WHERE a.k = N'P00';

-- ---------------------------------------------------------------------
-- 4. Family links (BR-02): accepted primary contacts, one pending, one rejected.
-- ---------------------------------------------------------------------
INSERT INTO [FamilyLink] ([family_member_id], [patient_id], [requested_by], [relationship], [is_primary_contact],
                          [status], [requested_at], [responded_at])
SELECT fm.[family_member_id], p.patient_id, rq.user_id, v.rel, v.prim, v.status,
       DATEADD(day, v.d, @now), CASE WHEN v.status = N'Pending' THEN NULL ELSE DATEADD(hour, 3, DATEADD(day, v.d, @now)) END
FROM (VALUES
    (N'F1', N'P01', N'F1',  N'Con gái',  1, N'Accepted', -35),
    (N'F2', N'P02', N'F2',  N'Con trai', 1, N'Accepted', -30),
    (N'F2', N'P03', N'F2',  N'Cháu',     0, N'Pending',   -1),
    (N'F3', N'P04', N'P04', N'Cháu nội', 1, N'Accepted', -28),
    (N'F4', N'P06', N'F4',  N'Con dâu',  0, N'Rejected', -10),
    (N'F0', N'P00', N'F0',  N'Con trai', 1, N'Accepted', -20)) v(fk, pk, rk, rel, prim, status, d)
JOIN @acc fa ON fa.k = v.fk JOIN [FamilyMember] fm ON fm.[user_id] = fa.user_id
JOIN @pat p ON p.k = v.pk JOIN @acc rq ON rq.k = v.rk;

-- ---------------------------------------------------------------------
-- 5. Doctor working schedules: Morning 07:00-11:30 and Afternoon 13:00-17:00 (ShiftType),
--    Monday-Saturday, 30 days back to 14 days ahead (today always included).
--    The locked doctor (Bình) only has old shifts, from before he was locked.
-- ---------------------------------------------------------------------
;WITH n AS (SELECT TOP (45) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 31 AS o FROM sys.all_objects)
INSERT INTO [WorkSchedule] ([user_id], [work_date], [start_time], [end_time], [shift_type], [status], [created_by])
SELECT d.user_id, DATEADD(day, n.o, @today), s.st, s.et, s.shift, N'Active', @staff
FROM @doc d CROSS JOIN n
CROSS JOIN (VALUES (N'Morning', CAST('07:00' AS time(0)), CAST('11:30' AS time(0))),
                   (N'Afternoon', CAST('13:00' AS time(0)), CAST('17:00' AS time(0)))) s(shift, st, et)
WHERE (n.o = 0 OR DATEDIFF(day, '19000101', DATEADD(day, n.o, @today)) % 7 <> 6)   -- 1900-01-01 is a Monday
  AND (d.k <> N'DB' OR n.o <= -20);

-- ---------------------------------------------------------------------
-- 6. Medical appointments (30-minute slots inside the shifts).
--    A Sunday (except today) moves to the Saturday before; every doctor's start times are distinct, so no clash.
-- ---------------------------------------------------------------------
DECLARE @appt TABLE (k nvarchar(10) PRIMARY KEY, pk nvarchar(10), dk nvarchar(10), d int, t time(0), status nvarchar(30),
                     queue int NULL, reason nvarchar(500) NULL, symptoms nvarchar(max) NULL, findings nvarchar(max) NULL,
                     diagnosis nvarchar(1000) NULL, advice nvarchar(max) NULL, conclusion nvarchar(max) NULL,
                     freq nvarchar(max) NULL, reexam int NULL,
                     hr int NULL, sys int NULL, dia int NULL, temp decimal(4,2) NULL, spo2 decimal(5,2) NULL,
                     start_at datetime2(0) NULL, appointment_id int NULL);
INSERT INTO @appt (k, pk, dk, d, t, status, queue, reason, symptoms, findings, diagnosis, advice, conclusion, freq, reexam,
                   hr, sys, dia, temp, spo2) VALUES
-- Completed visits (the first one of each patient made the profile Active)
(N'C01', N'P01', N'DQ', -20, '08:00', N'Completed', 1, N'Khám tổng quát, đau đầu buổi sáng',
    N'Đau đầu vùng chẩm buổi sáng, khát nước, tiểu nhiều.', N'Tỉnh, tiếp xúc tốt. Tim đều, phổi không rale. Đường huyết mao mạch 9,8 mmol/L.',
    N'Tăng huyết áp độ 2; Đái tháo đường type 2', N'Ăn nhạt dưới 5 g muối/ngày, hạn chế đồ ngọt, đi bộ 30 phút mỗi ngày.',
    N'Huyết áp và đường huyết chưa kiểm soát, cần dùng thuốc và tái khám.', N'Đo huyết áp sáng và tối mỗi ngày.', 14,
    82, 165, 95, 36.70, 97.00),
(N'C02', N'P01', N'DQ',  -6, '08:30', N'Completed', 2, N'Tái khám huyết áp',
    N'Hết đau đầu, đôi khi mỏi chân.', N'Tim đều 76 lần/phút. Không phù. Đường huyết mao mạch 7,4 mmol/L.',
    N'Tăng huyết áp độ 1, đang điều trị; Đái tháo đường type 2', N'Tiếp tục thuốc đúng giờ, theo dõi huyết áp tại nhà.',
    N'Đáp ứng điều trị tốt, duy trì phác đồ 30 ngày.', N'Tái khám mỗi tháng.', 24,
    76, 142, 86, 36.60, 98.00),
(N'C03', N'P02', N'DN', -15, '09:00', N'Completed', 1, N'Hồi hộp, đánh trống ngực',
    N'Hồi hộp từng cơn 5-10 phút, không đau ngực.', N'Tim không đều, tần số 96 lần/phút. Điện tâm đồ: ngoại tâm thu nhĩ thưa.',
    N'Ngoại tâm thu nhĩ lành tính', N'Hạn chế cà phê, trà đặc; ngủ đủ giấc.',
    N'Ngoại tâm thu nhĩ thưa, dùng thuốc chẹn beta liều thấp và theo dõi bằng đồng hồ.', N'Theo dõi nhịp tim qua đồng hồ thông minh.', 30,
    96, 128, 78, 36.80, 98.00),
(N'C04', N'P03', N'DN', -10, '09:30', N'Completed', 1, N'Khó thở khi gắng sức',
    N'Khó thở khi leo cầu thang, phù hai chân buổi chiều, ho khan về đêm.', N'Ran ẩm hai đáy phổi, phù nhẹ hai mắt cá chân. Nhịp thở 22 lần/phút.',
    N'Suy tim mạn độ II', N'Hạn chế muối dưới 5 g/ngày, cân mỗi sáng, theo dõi nhịp tim và SpO2 bằng đồng hồ.',
    N'Suy tim mạn độ II, cần dùng thuốc đều và theo dõi SpO2.', N'Theo dõi SpO2 và nhịp tim hằng ngày.', 21,
    88, 135, 82, 36.90, 93.00),
(N'C05', N'P04', N'DA', -12, '08:00', N'Completed', 1, N'Xét nghiệm mỡ máu',
    N'Không triệu chứng, đến kiểm tra định kỳ.', N'Thể trạng trung bình. Cholesterol toàn phần 6,8 mmol/L, LDL 4,2 mmol/L.',
    N'Rối loạn lipid máu', N'Giảm mỡ động vật, tăng rau xanh, vận động đều.',
    N'Dùng thuốc giảm mỡ máu 7 ngày rồi đánh giá lại.', NULL, 30,
    72, 130, 80, 36.50, 98.00),
(N'C06', N'P05', N'DA',  -4, '14:00', N'Completed', 1, N'Khát nước, tiểu nhiều',
    N'Khát nước nhiều, tiểu nhiều về đêm, sụt 2 kg trong tháng.', N'Thể trạng gầy nhẹ. Đường huyết mao mạch 11,2 mmol/L, HbA1c 8,4%.',
    N'Đái tháo đường type 2', N'Giảm tinh bột và đồ ngọt, đi bộ 30 phút mỗi ngày, đo đường huyết tại nhà.',
    N'Đường huyết chưa kiểm soát, bắt đầu điều trị và tái khám.', N'Tái khám mỗi tháng.', 30,
    70, 138, 84, 36.60, 97.00),
(N'C07', N'P06', N'DT',  -8, '10:00', N'Completed', 1, N'Đau thượng vị',
    N'Đau rát thượng vị sau ăn, ợ chua, nặng hơn về buổi tối.', N'Ấn đau nhẹ thượng vị, bụng mềm, không phản ứng thành bụng.',
    N'Trào ngược dạ dày thực quản', N'Ăn nhiều bữa nhỏ, tránh ăn muộn và đồ chua cay, kê cao đầu khi ngủ.',
    N'Dùng thuốc ức chế acid 14 ngày rồi đánh giá lại.', N'Tái khám sau khi hết thuốc.', 14,
    74, 124, 76, 36.40, 98.00),
(N'C08', N'P07', N'DQ',  -3, '14:30', N'Completed', 1, N'Kiểm tra sức khỏe định kỳ',
    N'Không than phiền.', N'Tim phổi bình thường.',
    N'Tăng huyết áp độ 1, ổn định', N'Duy trì chế độ ăn nhạt.',
    N'Sức khỏe ổn định.', NULL, 90,
    68, 136, 82, 36.50, 98.00),
(N'C09', N'P12', N'DB', -25, '08:00', N'Completed', 1, N'Kiểm tra loãng xương',
    N'Đau mỏi lưng, giảm chiều cao nhẹ.', N'Đau nhẹ khi ấn cột sống thắt lưng, không yếu chân. Mật độ xương T-score -2,8.',
    N'Loãng xương', N'Bổ sung canxi và vitamin D, đi bộ ngoài nắng buổi sáng, tránh té ngã.',
    N'Bổ sung canxi và vitamin D 30 ngày rồi đánh giá lại.', NULL, NULL,
    75, 132, 80, 36.60, 97.00),
-- Cancelled and no-show
(N'X01', N'P03', N'DN',  -2, '15:00', N'Cancelled', NULL, N'Tái khám suy tim', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'X02', N'P05', N'DA',  -1, '08:30', N'NoShow',    NULL, N'Tái khám đường huyết',  NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
-- Today: two already checked in (queue), the others waiting at the front desk (Patient Check-In screen)
(N'T01', N'P08', N'DN',   0, '07:30', N'Booked', 1,    N'Chóng mặt buổi sáng',      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'T02', N'P02', N'DN',   0, '10:00', N'Booked', 2,    N'Tái khám nhịp tim',        NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'T03', N'P09', N'DQ',   0, '08:00', N'Booked', NULL, N'Khám lần đầu, mệt mỏi',    NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'T04', N'P10', N'DN',   0, '08:30', N'Booked', NULL, N'Mất ngủ kéo dài',          NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'T05', N'P06', N'DT',   0, '13:30', N'Booked', NULL, N'Tái khám dạ dày',         NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'T06', N'P00', N'DA',   0, '09:00', N'Booked', NULL, N'Khám lần đầu',             NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
-- Coming visits
(N'B01', N'P01', N'DQ',   7, '09:00', N'Booked', NULL, N'Tái khám huyết áp',        NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'B02', N'P04', N'DA',   3, '10:30', N'Booked', NULL, N'Đánh giá lại mỡ máu',      NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL),
(N'B03', N'P03', N'DN',   5, '14:00', N'Booked', NULL, N'Tái khám suy tim',            NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL);

UPDATE @appt SET start_at = DATEADD(minute, DATEDIFF(minute, CAST('00:00' AS time(0)), t),
        CAST(CASE WHEN d <> 0 AND DATEDIFF(day, '19000101', DATEADD(day, d, @today)) % 7 = 6
                  THEN DATEADD(day, d - 1, @today) ELSE DATEADD(day, d, @today) END AS datetime2(0)));

INSERT INTO [Appointment] ([patient_id], [doctor_id], [scheduled_by], [scheduled_start], [scheduled_end], [status],
        [findings], [conclusion], [frequency_note], [suggested_reexam_date], [check_in_time], [reason],
        [queue_number], [exam_started_at], [symptoms], [diagnosis], [advice])
SELECT p.patient_id, d.doctor_id, pa.user_id, x.start_at, DATEADD(minute, 30, x.start_at), x.status,
       x.findings, x.conclusion, x.freq,
       CASE WHEN x.reexam IS NULL THEN NULL ELSE DATEADD(day, x.reexam, CAST(x.start_at AS date)) END,
       CASE WHEN x.queue IS NULL THEN NULL ELSE DATEADD(minute, -10, x.start_at) END,
       x.reason, x.queue,
       CASE WHEN x.status = N'Completed' THEN DATEADD(minute, 5, x.start_at) END,
       x.symptoms, x.diagnosis, x.advice
FROM @appt x JOIN @pat p ON p.k = x.pk JOIN @acc pa ON pa.k = x.pk JOIN @doc d ON d.k = x.dk;

UPDATE x SET x.appointment_id = a.[appointment_id]
FROM @appt x JOIN @pat p ON p.k = x.pk JOIN @doc d ON d.k = x.dk
JOIN [Appointment] a ON a.[patient_id] = p.patient_id AND a.[doctor_id] = d.doctor_id AND a.[scheduled_start] = x.start_at;

-- Vital signs measured at each completed visit (patient + appointment, no device), as DoctorAppointmentService saves them.
INSERT INTO [VitalReading] ([patient_id], [device_id], [recorded_by], [heart_rate], [spo2], [systolic_bp], [diastolic_bp],
                            [temperature], [is_simulated], [measured_at], [appointment_id])
SELECT p.patient_id, NULL, d.user_id, x.hr, x.spo2, x.sys, x.dia, x.temp, 0, DATEADD(minute, 20, x.start_at), x.appointment_id
FROM @appt x JOIN @pat p ON p.k = x.pk JOIN @doc d ON d.k = x.dk WHERE x.status = N'Completed';

-- ---------------------------------------------------------------------
-- 7. Medical records, chronic conditions, care plans (Active patients)
-- ---------------------------------------------------------------------
INSERT INTO [MedicalRecord] ([patient_id], [blood_type], [allergies], [past_diagnoses], [height_cm], [weight_kg], [updated_by])
SELECT p.patient_id, v.bt, v.allergies, v.past, v.h, v.w, d.user_id
FROM (VALUES
    (N'P01', N'O+',  N'Penicillin (nổi mẩn)', N'Viêm dạ dày (2015)',               165.00, 68.50),
    (N'P02', N'A+',  NULL,                    N'Mổ ruột thừa (1980)',               152.00, 50.00),
    (N'P03', N'B+',  N'Hải sản',              N'Viêm phế quản cấp (2023)',          168.00, 58.00),
    (N'P04', N'AB+', NULL,                    NULL,                                 155.00, 62.00),
    (N'P05', N'O+',  NULL,                    N'Gãy xương cẳng tay trái (1999)',    170.00, 76.00),
    (N'P06', N'A-',  N'Aspirin',              NULL,                                 150.00, 47.50),
    (N'P07', N'B+',  NULL,                    NULL,                                 163.00, 60.00),
    (N'P12', N'O+',  NULL,                    N'Gãy xương cổ tay (2019)',           149.00, 52.00)) v(pk, bt, allergies, past, h, w)
JOIN @pat p ON p.k = v.pk JOIN @doc d ON d.k = p.doc;

INSERT INTO [ChronicCondition] ([medical_record_id], [condition_name], [diagnosed_date], [severity], [notes], [status], [created_by])
SELECT m.[medical_record_id], v.name, DATEADD(day, v.d, @today), v.sev, v.notes, v.status, d.user_id
FROM (VALUES
    (N'P01', N'Tăng huyết áp',                     -3650, N'Vừa', N'Đang dùng Amlodipine.',          N'Active'),
    (N'P01', N'Đái tháo đường type 2',             -1800, N'Vừa', N'Đang dùng Metformin.',           N'Active'),
    (N'P02', N'Ngoại tâm thu nhĩ',                   -15, N'Nhẹ', NULL,                              N'Active'),
    (N'P03', N'Suy tim mạn',                        -400, N'Vừa', N'SpO2 nền khoảng 93-95%.',       N'Active'),
    (N'P04', N'Rối loạn lipid máu',                  -12, N'Nhẹ', NULL,                              N'Active'),
    (N'P05', N'Đái tháo đường type 2',              -900, N'Vừa', N'Đang dùng Metformin, Gliclazide.', N'Active'),
    (N'P06', N'Trào ngược dạ dày thực quản',          -8, N'Vừa', NULL,                              N'Active'),
    (N'P07', N'Tăng huyết áp',                     -1200, N'Nhẹ', NULL,                              N'Active'),
    (N'P07', N'Viêm phế quản cấp',                  -400, N'Nhẹ', N'Đã khỏi.',                       N'Resolved'),
    (N'P12', N'Loãng xương',                      -1500, N'Vừa', N'Đang bổ sung canxi và vitamin D.', N'Active')) v(pk, name, d, sev, notes, status)
JOIN @pat p ON p.k = v.pk JOIN [MedicalRecord] m ON m.[patient_id] = p.patient_id JOIN @doc d ON d.k = p.doc;

INSERT INTO [CarePlan] ([patient_id], [doctor_id], [treatment_goals], [diet_exercise_notes], [start_date], [end_date], [status])
SELECT p.patient_id, d.doctor_id, v.goals, v.notes, DATEADD(day, v.d, @today), NULL, N'Active'
FROM (VALUES
    (N'P01', N'Huyết áp dưới 140/90 mmHg, HbA1c dưới 7%.', N'Ăn nhạt, ít đường; đi bộ 30 phút mỗi ngày.', -20),
    (N'P02', N'Nhịp tim lúc nghỉ dưới 100 lần/phút, ít cơn hồi hộp.', N'Hạn chế cà phê, ngủ đủ giấc.',     -15),
    (N'P03', N'SpO2 trên 92%, cân nặng ổn định, ít khó thở.', N'Hạn chế muối dưới 5 g/ngày, cân mỗi sáng.', -10),
    (N'P05', N'HbA1c dưới 7%, đường huyết đói 4,4-7,2 mmol/L.', N'Giảm tinh bột, đi bộ 30 phút mỗi ngày.',   -4)) v(pk, goals, notes, d)
JOIN @pat p ON p.k = v.pk JOIN @doc d ON d.k = p.doc;

-- ---------------------------------------------------------------------
-- 8. Prescriptions with medicines from the V10 catalog, and their doses (for the adherence screens).
--    One prescription per completed visit. miss_mod: every miss_mod-th past dose of an item is Missed
--    (NULL = no misses), so each patient has a different adherence rate over the last 30 days.
--    Rate = Taken / (Taken + Missed); Pending doses (today after now, future) are not counted.
--    Rate over the last 30 days (all courses of a patient together): P12 52%, P03 70%, P04 71%, P02 81%, P01 82%,
--    P06 89%, P05 and P07 100%. Patients with no completed visit have no prescription.
-- ---------------------------------------------------------------------
DECLARE @rx TABLE (k nvarchar(10) PRIMARY KEY, ak nvarchar(10), diagnosis nvarchar(max), days int, status nvarchar(30),
                   miss_mod int NULL, miss_off int NULL, prescription_id int NULL);
INSERT INTO @rx (k, ak, diagnosis, days, status, miss_mod, miss_off) VALUES
    (N'R0', N'C01', N'Tăng huyết áp độ 2; Đái tháo đường type 2',  14, N'Completed', 4,  0),
    (N'R1', N'C02', N'Tăng huyết áp độ 1; Đái tháo đường type 2',  30, N'Active',    10, 3),
    (N'R2', N'C05', N'Rối loạn lipid máu',                          7, N'Completed', 3,  0),
    (N'R3', N'C03', N'Ngoại tâm thu nhĩ',                          30, N'Active',    5,  1),
    (N'R4', N'C04', N'Suy tim mạn độ II',                          30, N'Active',    3,  1),
    (N'R5', N'C06', N'Đái tháo đường type 2',                      30, N'Active',    NULL, NULL),
    (N'R6', N'C07', N'Trào ngược dạ dày thực quản',                14, N'Active',    8,  2),
    (N'R7', N'C08', N'Tăng huyết áp độ 1',                         90, N'Active',    NULL, NULL),
    (N'R8', N'C09', N'Loãng xương',                                30, N'Active',    2,  0);

INSERT INTO [Prescription] ([patient_id], [doctor_id], [appointment_id], [diagnosis], [start_date], [end_date], [notes], [status])
SELECT a.[patient_id], a.[doctor_id], a.[appointment_id], r.diagnosis, CAST(a.[scheduled_start] AS date),
       DATEADD(day, r.days - 1, CAST(a.[scheduled_start] AS date)), N'Uống sau ăn.', r.status
FROM @rx r JOIN @appt x ON x.k = r.ak JOIN [Appointment] a ON a.[appointment_id] = x.appointment_id;

UPDATE r SET r.prescription_id = pr.[prescription_id]
FROM @rx r JOIN @appt x ON x.k = r.ak JOIN [Prescription] pr ON pr.[appointment_id] = x.appointment_id;

-- Same medicine_name text as PrescriptionService: INN (brand) strength.
INSERT INTO [PrescriptionItem] ([prescription_id], [medicine_name], [dosage], [unit], [frequency_per_day], [schedule_times],
                                [duration_days], [instructions], [medicine_id], [is_current])
SELECT r.prescription_id,
       m.[inn_name] + CASE WHEN m.[brand_name] IS NULL OR m.[brand_name] = N'' THEN N'' ELSE N' (' + m.[brand_name] + N')' END + N' ' + m.[strength],
       v.dosage, m.[default_unit], v.freq, v.times, r.days, v.instr, m.[medicine_id], 1
FROM (VALUES
    (N'R0', N'Amlodipine',   N'5mg',          N'1', 1, N'08:00',       N'Uống buổi sáng.'),
    (N'R0', N'Metformin',    N'500mg',        N'1', 2, N'08:00,20:00', N'Uống ngay sau bữa ăn.'),
    (N'R1', N'Amlodipine',   N'5mg',          N'1', 1, N'08:00',       N'Uống buổi sáng.'),
    (N'R1', N'Metformin',    N'500mg',        N'1', 2, N'08:00,20:00', N'Uống ngay sau bữa ăn.'),
    (N'R2', N'Atorvastatin', N'10mg',         N'1', 1, N'20:00',       N'Uống buổi tối.'),
    (N'R3', N'Bisoprolol',   N'2.5mg',        N'1', 1, N'08:00',       N'Uống buổi sáng, không bỏ thuốc đột ngột.'),
    (N'R4', N'Bisoprolol',   N'5mg',          N'1', 1, N'08:00',       N'Uống buổi sáng.'),
    (N'R4', N'Perindopril',  N'5mg',          N'1', 1, N'08:00',       N'Uống buổi sáng.'),
    (N'R4', N'Aspirin',      N'81mg',         N'1', 1, N'12:00',       N'Uống sau bữa trưa.'),
    (N'R5', N'Metformin',    N'500mg',        N'1', 2, N'08:00,20:00', N'Uống ngay sau bữa ăn.'),
    (N'R5', N'Gliclazide',   N'30mg',         N'1', 1, N'08:00',       N'Uống trong bữa sáng.'),
    (N'R6', N'Omeprazole',   N'20mg',         N'1', 1, N'06:30',       N'Uống lúc đói, trước ăn sáng 30 phút.'),
    (N'R7', N'Amlodipine',   N'5mg',          N'1', 1, N'08:00',       N'Uống buổi sáng.'),
    (N'R8', N'Calci carbonat + Vitamin D3', N'500mg/200IU', N'1', 1, N'08:00', N'Uống sau bữa sáng.')) v(rk, inn, strength, dosage, freq, times, instr)
JOIN @rx r ON r.k = v.rk
JOIN [Medicine] m ON m.[inn_name] = v.inn AND m.[strength] = v.strength;

-- Doses: day by day from the start date. Before today: Taken, or Missed when the miss rule hits.
-- Today: Taken when the time has passed and the dose is not a miss, else Pending. After today: Pending.
;WITH n AS (SELECT TOP (100) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1 AS i FROM sys.all_objects),
times AS (
    SELECT it.[item_id], pr.[patient_id], pr.[start_date], it.[duration_days], r.miss_mod, r.miss_off,
           CAST(LTRIM(s.value) AS time(0)) AS tm
    FROM [PrescriptionItem] it
    JOIN [Prescription] pr ON pr.[prescription_id] = it.[prescription_id]
    JOIN @rx r ON r.prescription_id = pr.[prescription_id]
    CROSS APPLY STRING_SPLIT(it.[schedule_times], N',') s),
doses AS (
    SELECT t.[item_id], t.[patient_id], t.miss_mod, t.miss_off,
           DATEADD(minute, DATEDIFF(minute, CAST('00:00' AS time(0)), t.tm), CAST(DATEADD(day, n.i, t.[start_date]) AS datetime2(0))) AS at
    FROM times t JOIN n ON n.i < t.[duration_days]),
numbered AS (
    SELECT d.*, ROW_NUMBER() OVER (PARTITION BY d.[item_id] ORDER BY d.at) AS seq FROM doses d),
marked AS (
    SELECT q.*, CASE WHEN q.miss_mod IS NOT NULL AND (q.seq + q.miss_off) % q.miss_mod = 0 THEN 1 ELSE 0 END AS is_miss
    FROM numbered q)
INSERT INTO [MedicationDose] ([prescription_item_id], [patient_id], [scheduled_at], [status], [confirmed_at], [confirmed_by], [reminder_slot])
SELECT x.[item_id], x.[patient_id], x.at, x.st,
       CASE WHEN x.st = N'Taken' THEN DATEADD(minute, 5 + (x.seq % 6) * 4, x.at) END,
       CASE WHEN x.st = N'Taken' THEN pt.[user_id] END,
       CASE WHEN x.st = N'Pending' THEN 0 WHEN x.st = N'Missed' THEN 3 WHEN x.seq % 4 = 0 THEN 2 ELSE 1 END
FROM (SELECT m.*, CASE WHEN CAST(m.at AS date) < @today THEN CASE WHEN m.is_miss = 1 THEN N'Missed' ELSE N'Taken' END
                       WHEN CAST(m.at AS date) = @today AND m.at <= DATEADD(minute, -20, @now) AND m.is_miss = 0 THEN N'Taken'
                       ELSE N'Pending' END AS st
      FROM marked m) x
JOIN [Patient] pt ON pt.[patient_id] = x.[patient_id];

-- ---------------------------------------------------------------------
-- 9. Watches (BR-20: one patient per device) and watch readings: heart rate and SpO2 every 2 hours, last 24 hours.
-- ---------------------------------------------------------------------
INSERT INTO [Device] ([device_uid], [patient_id], [status], [assigned_at], [assigned_by])
SELECT v.uid, p.patient_id, v.status, DATEADD(day, v.d, @now), @staff
FROM (VALUES (N'SAMPLE-WATCH-0001', N'P01', N'Active', -19),
             (N'SAMPLE-WATCH-0002', N'P02', N'Active', -14),
             (N'SAMPLE-WATCH-0003', N'P03', N'Active',  -9),
             (N'SAMPLE-WATCH-0004', N'P04', N'Active', -11),
             (N'SAMPLE-WATCH-0005', N'P05', N'Active',  -3),
             (N'SAMPLE-WATCH-0006', N'P06', N'Active',  -7),
             (N'SAMPLE-WATCH-0007', N'P07', N'Active',  -2),
             (N'SAMPLE-WATCH-0008', N'P12', N'Active', -24),
             (N'SAMPLE-WATCH-0009', NULL,   N'Inactive', -30)) v(uid, pk, status, d)
LEFT JOIN @pat p ON p.k = v.pk;

;WITH n AS (SELECT TOP (12) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) AS i FROM sys.all_objects)
INSERT INTO [VitalReading] ([patient_id], [device_id], [recorded_by], [heart_rate], [spo2], [is_simulated], [measured_at])
SELECT dv.[patient_id], dv.[device_id], NULL,
       v.hr + (n.i % 4) * 2 - 3, v.spo2 - (n.i % 3), 0, DATEADD(hour, -2 * n.i, @now)
FROM [Device] dv
JOIN (VALUES (N'SAMPLE-WATCH-0001', 74, 98.00), (N'SAMPLE-WATCH-0002', 92, 98.00), (N'SAMPLE-WATCH-0003', 86, 95.00),
             (N'SAMPLE-WATCH-0004', 72, 98.00), (N'SAMPLE-WATCH-0005', 78, 97.00), (N'SAMPLE-WATCH-0006', 70, 98.00),
             (N'SAMPLE-WATCH-0007', 68, 98.00), (N'SAMPLE-WATCH-0008', 75, 97.00)) v(uid, hr, spo2)
  ON v.uid = dv.[device_uid]
CROSS JOIN n;

-- ---------------------------------------------------------------------
-- 9b. Personal alert thresholds set by the responsible doctor (UC-17, BR-10). Same shape as
--     DoctorThresholdService.save: one Heart Rate row and one SpO2 row, danger columns = normal limits.
--     Patients without rows (P04, P06, P07, P12) use the defaults in code (60-100 bpm, SpO2 90).
-- ---------------------------------------------------------------------
INSERT INTO [AlertThreshold] ([patient_id], [vital_type], [normal_min], [normal_max], [danger_low], [danger_high], [unit], [updated_by])
SELECT p.patient_id, N'Heart Rate', t.hr_low, t.hr_high, t.hr_low, t.hr_high, N'bpm', d.user_id
FROM (VALUES (N'P01', 55, 95, 94), (N'P02', 50, 110, 92), (N'P03', 55, 100, 93), (N'P05', 55, 100, 94)) t(pk, hr_low, hr_high, spo2_low)
JOIN @pat p ON p.k = t.pk JOIN @doc d ON d.k = (SELECT doc FROM @pat WHERE k = t.pk);

INSERT INTO [AlertThreshold] ([patient_id], [vital_type], [normal_min], [normal_max], [danger_low], [danger_high], [unit], [updated_by])
SELECT p.patient_id, N'SpO2', t.spo2_low, 100, t.spo2_low, 100, N'%', d.user_id
FROM (VALUES (N'P01', 55, 95, 94), (N'P02', 50, 110, 92), (N'P03', 55, 100, 93), (N'P05', 55, 100, 94)) t(pk, hr_low, hr_high, spo2_low)
JOIN @pat p ON p.k = t.pk JOIN @doc d ON d.k = (SELECT doc FROM @pat WHERE k = t.pk);

-- ---------------------------------------------------------------------
-- 10. Audit log, written with the same texts as the services (AuthService, AccountService,
--     DoctorAssignmentService, DoctorAppointmentService, CheckInService, MedicalRecordService).
--     Covers the Admin audit log views and the 5 cases of the System Statistics screen (last 7 days).
-- ---------------------------------------------------------------------
DECLARE @log TABLE (actor nvarchar(10) NULL, action nvarchar(50), target nvarchar(100), target_k nvarchar(10) NULL,
                    target_id bigint NULL, patient_k nvarchar(10) NULL, details nvarchar(max) NULL,
                    ip nvarchar(45) NULL, attempted nvarchar(100) NULL, at datetime2(0));

-- Accounts created by the Administrator / Staff, and self-registrations (about 40 days ago).
INSERT INTO @log (actor, action, target, target_k, details, ip, at)
SELECT CASE WHEN a.created_by = @admin THEN N'AD' WHEN a.created_by = @staff THEN N'S0' ELSE a.k END,
       CASE WHEN a.created_by IS NULL THEN N'ACCOUNT_REGISTER' ELSE N'ACCOUNT_CREATE' END, N'User', a.k,
       CASE WHEN a.created_by IS NULL THEN N'Registered ' + a.role + N' account' ELSE N'Created ' + a.role + N' account' END,
       CASE WHEN a.created_by IS NULL THEN N'10.0.2.15' ELSE N'192.168.1.10' END,
       DATEADD(minute, ROW_NUMBER() OVER (ORDER BY a.phone) * 7, DATEADD(day, -40, CAST(@today AS datetime2(0))))
FROM @acc a WHERE a.phone LIKE N'0912%';

-- Daily web logins (07:40-08:05) for the last 7 days, and some mobile logins.
;WITH n AS (SELECT TOP (7) ROW_NUMBER() OVER (ORDER BY (SELECT NULL)) - 1 AS o FROM sys.all_objects)
INSERT INTO @log (actor, action, target, target_k, details, ip, at)
SELECT v.k, N'LOGIN', N'User', v.k, N'Login, platform ' + v.platform, v.ip,
       DATEADD(minute, v.m, DATEADD(day, -n.o, CAST(@today AS datetime2(0))))
FROM n CROSS JOIN (VALUES
    (N'AD', N'WEB', N'192.168.1.10', 460), (N'S0', N'WEB', N'192.168.1.11', 465), (N'S1', N'WEB', N'192.168.1.12', 468),
    (N'DQ', N'WEB', N'192.168.1.21', 470), (N'DN', N'WEB', N'192.168.1.22', 475), (N'DA', N'WEB', N'192.168.1.23', 480),
    (N'DT', N'WEB', N'192.168.1.24', 485), (N'P01', N'MOBILE', N'10.0.2.31', 1200), (N'F1', N'MOBILE', N'10.0.2.41', 1230))
    v(k, platform, ip, m)
WHERE DATEADD(minute, v.m, DATEADD(day, -n.o, CAST(@today AS datetime2(0)))) <= @now;

INSERT INTO @log (actor, action, target, target_k, details, ip, at) VALUES
-- (a) PASSWORD_GUESSING: doctor Thịnh, 6 wrong passwords in 4 minutes, then a successful login.
(N'DT', N'LOGIN_FAILED', N'User', N'DT', N'Wrong password, platform WEB', N'113.161.42.7', DATEADD(minute, 1330, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(N'DT', N'LOGIN_FAILED', N'User', N'DT', N'Wrong password, platform WEB', N'113.161.42.7', DATEADD(second, 50, DATEADD(minute, 1330, DATEADD(day, -1, CAST(@today AS datetime2(0)))))),
(N'DT', N'LOGIN_FAILED', N'User', N'DT', N'Wrong password, platform WEB', N'113.161.42.7', DATEADD(minute, 1332, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(N'DT', N'LOGIN_FAILED', N'User', N'DT', N'Wrong password, platform WEB', N'113.161.42.7', DATEADD(second, 40, DATEADD(minute, 1332, DATEADD(day, -1, CAST(@today AS datetime2(0)))))),
(N'DT', N'LOGIN_FAILED', N'User', N'DT', N'Wrong password, platform WEB', N'113.161.42.7', DATEADD(minute, 1333, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(N'DT', N'LOGIN_FAILED', N'User', N'DT', N'Wrong password, platform WEB', N'113.161.42.7', DATEADD(minute, 1334, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(N'DT', N'LOGIN',        N'User', N'DT', N'Login, platform WEB',          N'113.161.42.7', DATEADD(minute, 1340, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
-- (b) PASSWORD_GUESSING edge case: elderly An, exactly 5 failures from first to last in 5 minutes (still counted), no login after.
(N'P01', N'LOGIN_FAILED', N'User', N'P01', N'Wrong password, platform MOBILE', N'14.231.8.19', DATEADD(minute, 300, DATEADD(day, -3, CAST(@today AS datetime2(0))))),
(N'P01', N'LOGIN_FAILED', N'User', N'P01', N'Wrong password, platform MOBILE', N'14.231.8.19', DATEADD(minute, 301, DATEADD(day, -3, CAST(@today AS datetime2(0))))),
(N'P01', N'LOGIN_FAILED', N'User', N'P01', N'Wrong password, platform MOBILE', N'14.231.8.19', DATEADD(minute, 302, DATEADD(day, -3, CAST(@today AS datetime2(0))))),
(N'P01', N'LOGIN_FAILED', N'User', N'P01', N'Wrong password, platform MOBILE', N'14.231.8.19', DATEADD(minute, 304, DATEADD(day, -3, CAST(@today AS datetime2(0))))),
(N'P01', N'LOGIN_FAILED', N'User', N'P01', N'Wrong password, platform MOBILE', N'14.231.8.19', DATEADD(minute, 305, DATEADD(day, -3, CAST(@today AS datetime2(0))))),
-- (c) Not suspicious: doctor Ngọc Anh, 4 failures in 3 minutes, then login.
(N'DA', N'LOGIN_FAILED', N'User', N'DA', N'Wrong password, platform WEB', N'192.168.1.23', DATEADD(minute, 840, DATEADD(day, -2, CAST(@today AS datetime2(0))))),
(N'DA', N'LOGIN_FAILED', N'User', N'DA', N'Wrong password, platform WEB', N'192.168.1.23', DATEADD(minute, 841, DATEADD(day, -2, CAST(@today AS datetime2(0))))),
(N'DA', N'LOGIN_FAILED', N'User', N'DA', N'Wrong password, platform WEB', N'192.168.1.23', DATEADD(minute, 842, DATEADD(day, -2, CAST(@today AS datetime2(0))))),
(N'DA', N'LOGIN_FAILED', N'User', N'DA', N'Wrong password, platform WEB', N'192.168.1.23', DATEADD(minute, 843, DATEADD(day, -2, CAST(@today AS datetime2(0))))),
(N'DA', N'LOGIN',        N'User', N'DA', N'Login, platform WEB',          N'192.168.1.23', DATEADD(minute, 845, DATEADD(day, -2, CAST(@today AS datetime2(0))))),
-- Wrong platform (elderly on the web) also counts as a failed login.
(N'P02', N'LOGIN_FAILED', N'User', N'P02', N'Role Elderly cannot log in on platform WEB', N'10.0.2.32', DATEADD(minute, 600, DATEADD(day, -4, CAST(@today AS datetime2(0))))),
-- Logouts
(N'DQ', N'LOGOUT', N'User', N'DQ', N'Logout', N'192.168.1.21', DATEADD(minute, 1020, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(N'S0', N'LOGOUT', N'User', N'S0', N'Logout', N'192.168.1.11', DATEADD(minute, 1025, DATEADD(day, -1, CAST(@today AS datetime2(0)))));

-- (d) IP_MANY_ACCOUNTS: one IP fails against 4 accounts in 3 minutes (2 known, 2 unknown and masked).
INSERT INTO @log (actor, action, target, target_k, details, ip, attempted, at) VALUES
(N'S1', N'LOGIN_FAILED', N'User', N'S1', N'Wrong password, platform WEB',  N'203.113.10.77', NULL,               DATEADD(minute, 120, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(N'DN', N'LOGIN_FAILED', N'User', N'DN', N'Wrong password, platform WEB',  N'203.113.10.77', NULL,               DATEADD(minute, 121, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(NULL,  N'LOGIN_FAILED', N'User', NULL,  N'Unknown account, platform WEB', N'203.113.10.77', N'0987***321',      DATEADD(minute, 122, DATEADD(day, -1, CAST(@today AS datetime2(0))))),
(NULL,  N'LOGIN_FAILED', N'User', NULL,  N'Unknown account, platform WEB', N'203.113.10.77', N'ad***@gmail.com', DATEADD(minute, 123, DATEADD(day, -1, CAST(@today AS datetime2(0)))));

-- (e) Lock / unlock and password reset (AccountService texts: name (role, phone)).
INSERT INTO @log (actor, action, target, target_k, details, ip, at)
SELECT v.actor, v.action, N'User', v.k,
       v.verb + a.full_name + N' (' + a.role + N', ' + a.phone + N')', N'192.168.1.' + v.ip,
       DATEADD(minute, v.m, DATEADD(day, v.d, CAST(@today AS datetime2(0))))
FROM (VALUES
    (N'AD', N'ACCOUNT_LOCK',           N'S2', N'Locked account ',            N'10', -6, 540),
    (N'S0', N'ACCOUNT_LOCK',           N'C2', N'Locked account ',            N'11', -4, 560),
    (N'S0', N'ACCOUNT_UNLOCK',         N'C2', N'Unlocked account ',          N'11', -4, 690),
    (N'S0', N'ACCOUNT_LOCK',           N'DB', N'Locked account ',            N'11', -3, 600),
    (N'S0', N'ACCOUNT_LOCK',           N'C3', N'Locked account ',            N'11', -1, 900),
    (N'AD', N'ACCOUNT_PASSWORD_RESET', N'S1', N'Reset password of account ', N'10', -2, 500),
    (N'S0', N'ACCOUNT_PASSWORD_RESET', N'DN', N'Reset password of account ', N'11', -1, 510)) v(actor, action, k, verb, ip, d, m)
JOIN @acc a ON a.k = v.k;

-- (f) Responsible doctor assignments (DoctorAssignmentService text). P03 was first with Quân, then moved to Nam;
--     P08 got Nam 2 days ago; the others were assigned before their first visit.
INSERT INTO @log (actor, action, target, patient_k, details, ip, at)
SELECT N'S0', N'RESPONSIBLE_DOCTOR_CHANGE', N'Patient', v.pk,
       N'Responsible doctor: ' + ISNULL(o.full_name + N' (doctor #' + CAST(o.doctor_id AS nvarchar(10)) + N')', N'none')
         + N' -> ' + n.full_name + N' (doctor #' + CAST(n.doctor_id AS nvarchar(10)) + N')',
       N'192.168.1.11', DATEADD(minute, 600, DATEADD(day, v.d, CAST(@today AS datetime2(0))))
FROM (VALUES (N'P01', NULL,  N'DQ', -21), (N'P02', NULL, N'DN', -16), (N'P03', NULL, N'DQ', -11), (N'P03', N'DQ', N'DN', -5),
             (N'P04', NULL, N'DA', -13), (N'P05', NULL, N'DA', -5),  (N'P06', NULL, N'DT', -9),  (N'P07', NULL, N'DQ', -4),
             (N'P08', NULL, N'DN', -2),  (N'P12', NULL, N'DB', -26)) v(pk, oldk, newk, d)
LEFT JOIN @doc o ON o.k = v.oldk JOIN @doc n ON n.k = v.newk;

-- (g) Visit flow: check-in by Staff, result recorded by the doctor, first visit activates the profile.
INSERT INTO @log (actor, action, target, target_id, patient_k, details, ip, at)
SELECT N'S0', N'CHECK_IN_PATIENT', N'Appointment', x.appointment_id, x.pk, NULL, N'192.168.1.11', DATEADD(minute, -10, x.start_at)
FROM @appt x WHERE x.queue IS NOT NULL;
INSERT INTO @log (actor, action, target, target_id, patient_k, details, ip, at)
SELECT x.dk, N'RECORD_APPOINTMENT_RESULT', N'Appointment', x.appointment_id, x.pk, NULL, N'192.168.1.20',
       DATEADD(minute, 28, x.start_at)
FROM @appt x WHERE x.status = N'Completed';
INSERT INTO @log (actor, action, target, patient_k, details, ip, at)
SELECT x.dk, N'PATIENT_ACTIVATED', N'Patient', x.pk,
       N'Patient ' + N'BN' + RIGHT(N'000000' + CAST(a.user_id AS nvarchar(10)), 6) + N' status: ''Inactive'' -> ''Active'' (first completed visit)',
       N'192.168.1.20', DATEADD(minute, 28, x.start_at)
FROM @appt x JOIN @acc a ON a.k = x.pk
WHERE x.status = N'Completed' AND x.k <> N'C02';   -- C02 is An's second visit

-- (h) Medical record views; one by a doctor who is not responsible gets the [NOT_RESPONSIBLE] mark.
INSERT INTO @log (actor, action, target, target_id, patient_k, details, ip, at)
SELECT v.dk, N'VIEW_MEDICAL_RECORD', N'MedicalRecord', m.[medical_record_id], v.pk,
       N'Viewed medical record for patient ' + CAST(p.patient_id AS nvarchar(10)) + v.mark,
       N'192.168.1.20', DATEADD(minute, v.m, DATEADD(day, v.d, CAST(@today AS datetime2(0))))
FROM (VALUES (N'DQ', N'P01', -1, 560, N''), (N'DN', N'P03', -1, 600, N''), (N'DA', N'P04', -2, 610, N''),
             (N'DT', N'P01', -1, 1345, N' [NOT_RESPONSIBLE]')) v(dk, pk, d, m, mark)
JOIN @pat p ON p.k = v.pk JOIN [MedicalRecord] m ON m.[patient_id] = p.patient_id;

-- (i) Prescriptions created by the examining doctor, and adherence viewed by doctors and a family member.
INSERT INTO @log (actor, action, target, target_id, patient_k, details, ip, at)
SELECT x.dk, N'CREATE_PRESCRIPTION', N'Prescription', r.prescription_id, x.pk,
       N'Created prescription for patient ' + CAST(p.patient_id AS nvarchar(10)) + N'. Diagnosis: ' + r.diagnosis
         + N'. ' + CAST(r.days AS nvarchar(10)) + N' days',
       N'192.168.1.20', DATEADD(minute, 25, x.start_at)
FROM @rx r JOIN @appt x ON x.k = r.ak JOIN @pat p ON p.k = x.pk;
INSERT INTO @log (actor, action, target, patient_k, details, ip, at)
SELECT v.ak, N'VIEW_MEDICATION_ADHERENCE', N'Patient', v.pk,
       N'Viewed medication adherence from ' + CONVERT(nvarchar(10), DATEADD(day, -30, @today), 23) + N'T00:00 to '
         + CONVERT(nvarchar(10), DATEADD(day, v.d, @today), 23) + N'T23:59:59',
       CASE WHEN v.ak = N'F1' THEN N'10.0.2.41' ELSE N'192.168.1.20' END,
       DATEADD(minute, v.m, DATEADD(day, v.d, CAST(@today AS datetime2(0))))
FROM (VALUES (N'DQ', N'P01', -1, 570), (N'DN', N'P03', -1, 610), (N'DN', N'P02', -2, 620),
             (N'DA', N'P05', -1, 640), (N'F1', N'P01', -1, 1210)) v(ak, pk, d, m);

-- Keep only entries in the past (today's later events have not happened yet).
INSERT INTO [AuditLog] ([actor_user_id], [action_type], [target_entity], [target_id], [details], [ip_address],
                        [attempted_identifier], [patient_id], [created_at])
SELECT ac.user_id, l.action, l.target,
       COALESCE(l.target_id, CAST(tk.user_id AS bigint), CASE WHEN l.target = N'Patient' THEN CAST(p.patient_id AS bigint) END),
       l.details, l.ip, l.attempted, p.patient_id, l.at
FROM @log l
LEFT JOIN @acc ac ON ac.k = l.actor
LEFT JOIN @acc tk ON tk.k = l.target_k
LEFT JOIN @pat p ON p.k = l.patient_k
WHERE l.at <= @now
ORDER BY l.at;

-- ---------------------------------------------------------------------
-- 11. A few in-app notifications (doctor told about today's check-in, family about a pending link)
-- ---------------------------------------------------------------------
INSERT INTO [Notification] ([recipient_user_id], [notification_type], [title], [content], [reference_type], [reference_id], [is_read], [read_at])
SELECT d.user_id, N'APPOINTMENT_CHECK_IN', N'Bệnh nhân đã check-in',
       a.full_name + N' (' + N'BN' + RIGHT(N'000000' + CAST(a.user_id AS nvarchar(10)), 6) + N') đã đến cho lịch khám '
         + FORMAT(x.start_at, 'HH:mm') + N' ngày ' + FORMAT(x.start_at, 'dd/MM/yyyy') + N'.',
       N'Appointment', x.appointment_id, 0, NULL
FROM @appt x JOIN @doc d ON d.k = x.dk JOIN @acc a ON a.k = x.pk
WHERE x.d = 0 AND x.queue IS NOT NULL;

COMMIT TRANSACTION;

-- Summary
SELECT N'Users' AS what, COUNT(*) AS total FROM [User] UNION ALL
SELECT N'Patients Active', COUNT(*) FROM [Patient] WHERE [status] = N'Active' UNION ALL
SELECT N'Patients Inactive', COUNT(*) FROM [Patient] WHERE [status] = N'Inactive' UNION ALL
SELECT N'Patients without doctor', COUNT(*) FROM [Patient] WHERE [responsible_doctor_id] IS NULL UNION ALL
SELECT N'Appointments', COUNT(*) FROM [Appointment] UNION ALL
SELECT N'Appointments today', COUNT(*) FROM [Appointment] WHERE CAST([scheduled_start] AS date) = @today UNION ALL
SELECT N'Work shifts', COUNT(*) FROM [WorkSchedule] UNION ALL
SELECT N'Prescriptions', COUNT(*) FROM [Prescription] UNION ALL
SELECT N'Medication doses', COUNT(*) FROM [MedicationDose] UNION ALL
SELECT N'Vital readings', COUNT(*) FROM [VitalReading] UNION ALL
SELECT N'Alert thresholds (personal)', COUNT(*) FROM [AlertThreshold] WHERE [patient_id] IS NOT NULL UNION ALL
SELECT N'Audit log entries', COUNT(*) FROM [AuditLog];

-- Adherence per patient over the last 30 days (same formula as the app): Taken / (Taken + Missed).
SELECT u.[full_name] AS patient,
       SUM(CASE WHEN d.[status] = N'Taken' THEN 1 ELSE 0 END)   AS taken,
       SUM(CASE WHEN d.[status] = N'Missed' THEN 1 ELSE 0 END)  AS missed,
       SUM(CASE WHEN d.[status] = N'Pending' THEN 1 ELSE 0 END) AS pending,
       CAST(100.0 * SUM(CASE WHEN d.[status] = N'Taken' THEN 1 ELSE 0 END)
            / NULLIF(SUM(CASE WHEN d.[status] IN (N'Taken', N'Missed') THEN 1 ELSE 0 END), 0) AS decimal(5,1)) AS adherence_pct
FROM [MedicationDose] d
JOIN [Patient] pt ON pt.[patient_id] = d.[patient_id]
JOIN [User] u ON u.[user_id] = pt.[user_id]
WHERE d.[scheduled_at] >= DATEADD(day, -30, @today)
GROUP BY u.[full_name] ORDER BY adherence_pct;
