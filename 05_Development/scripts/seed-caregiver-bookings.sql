-- =====================================================================
-- E-Care local sample data: caregiver service catalog (Vietnamese names) + caregiver task bookings.
-- Run AFTER seed-local-test-data.sql (reset-local-test-data.ps1 runs it for you).
--   sqlcmd -S localhost -U <user> -d ecare -C -f 65001 -b -i seed-caregiver-bookings.sql
-- Safe to run many times: the catalog is renamed by name, and only the tasks of the sample patients are replaced.
-- Local only: it stops on Azure SQL. Task extras (services, rate, cost, feedback, late alert) are stored inside
-- CaregiverTask.request_note as [[ITEMS:..|RATE:..|COST:..]] (see CareTaskMetadataHelper).
-- Caregiver Đặng Thu Trang is Locked in the sample data, so no task is given to her.
-- =====================================================================
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;

IF SERVERPROPERTY('EngineEdition') = 5
BEGIN
    RAISERROR(N'Azure SQL detected: this script is for a private local database only.', 16, 1);
    RETURN;
END
IF NOT EXISTS (SELECT 1 FROM [User] WHERE [phone] = N'0912000401')
BEGIN
    RAISERROR(N'Run seed-local-test-data.sql first (sample patients not found).', 16, 1);
    RETURN;
END

BEGIN TRANSACTION;

-- 1. Catalog: Vietnamese names. The hourly rate lives in the description as "[RATE:n]" (kept if already set).
DECLARE @map TABLE (old_name nvarchar(200), new_name nvarchar(200), descr nvarchar(500), default_rate int);
INSERT INTO @map VALUES
(N'Bathing assistance',   N'Hỗ trợ vệ sinh cá nhân',        N'Giúp người cao tuổi tắm gội, vệ sinh cá nhân và thay quần áo.', 100000),
(N'Meal assistance',      N'Hỗ trợ ăn uống',                N'Chuẩn bị bữa ăn và hỗ trợ người cao tuổi ăn uống.',            100000),
(N'Walking assistance',   N'Đi dạo cùng người cao tuổi',    N'Đồng hành đi dạo hoặc tập vận động nhẹ.',                      100000),
(N'Medication reminder',  N'Nhắc uống thuốc',               N'Nhắc và theo dõi người cao tuổi uống thuốc đúng giờ.',         100000),
(N'Room cleaning',        N'Dọn dẹp phòng ở',               N'Dọn dẹp, sắp xếp phòng ở của người cao tuổi.',                 100000),
(N'Bathing assistances',  N'Chăm sóc vệ sinh nâng cao',     N'Tắm gội, chăm sóc da và vệ sinh toàn diện (60 phút).',         150000);

UPDATE t SET
    t.[task_name] = m.new_name,
    t.[description] = N'[RATE:' + CAST(COALESCE(
        CASE WHEN t.[description] LIKE N'[[]RATE:%]%'
             THEN TRY_CAST(SUBSTRING(t.[description], 7, CHARINDEX(N']', t.[description]) - 7) AS int) END,
        m.default_rate) AS nvarchar(20)) + N']' + NCHAR(10) + m.descr
FROM [CaregiverTaskType] t JOIN @map m ON m.old_name = t.[task_name];

IF NOT EXISTS (SELECT 1 FROM [CaregiverTaskType] WHERE [task_name] = N'Dịch vụ khác')
    INSERT INTO [CaregiverTaskType] ([task_name], [description], [estimated_duration_min], [is_active])
    VALUES (N'Dịch vụ khác', N'[RATE:100000]' + NCHAR(10) + N'Hỗ trợ khác theo yêu cầu của gia đình (đọc báo, trò chuyện...).', 30, 1);

-- 2. People and service ids
DECLARE @uHung int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0900000007');   -- V4 family member
DECLARE @uLan  int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0900000006');
DECLARE @pLan  int = (SELECT [patient_id] FROM [Patient] WHERE [user_id] = @uLan);
DECLARE @uAn int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0912000401'), @uBich int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0912000402'),
        @uCuong int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0912000403'), @uDung int = (SELECT [user_id] FROM [User] WHERE [phone] = N'0912000404');
DECLARE @pAn int = (SELECT [patient_id] FROM [Patient] WHERE [user_id] = @uAn), @pBich int = (SELECT [patient_id] FROM [Patient] WHERE [user_id] = @uBich),
        @pCuong int = (SELECT [patient_id] FROM [Patient] WHERE [user_id] = @uCuong), @pDung int = (SELECT [patient_id] FROM [Patient] WHERE [user_id] = @uDung);
DECLARE @cgHa int = (SELECT c.[caregiver_id] FROM [Caregiver] c JOIN [User] u ON u.[user_id] = c.[user_id] WHERE u.[phone] = N'0900000005'),
        @cgHong int = (SELECT c.[caregiver_id] FROM [Caregiver] c JOIN [User] u ON u.[user_id] = c.[user_id] WHERE u.[phone] = N'0912000301'),
        @cgLuc int = (SELECT c.[caregiver_id] FROM [Caregiver] c JOIN [User] u ON u.[user_id] = c.[user_id] WHERE u.[phone] = N'0912000302');
DECLARE @tVeSinh int = (SELECT [caregiver_task_type_id] FROM [CaregiverTaskType] WHERE [task_name] = N'Hỗ trợ vệ sinh cá nhân'),
        @tAnUong int = (SELECT [caregiver_task_type_id] FROM [CaregiverTaskType] WHERE [task_name] = N'Hỗ trợ ăn uống'),
        @tDiDao  int = (SELECT [caregiver_task_type_id] FROM [CaregiverTaskType] WHERE [task_name] = N'Đi dạo cùng người cao tuổi'),
        @tThuoc  int = (SELECT [caregiver_task_type_id] FROM [CaregiverTaskType] WHERE [task_name] = N'Nhắc uống thuốc'),
        @tDonPhong int = (SELECT [caregiver_task_type_id] FROM [CaregiverTaskType] WHERE [task_name] = N'Dọn dẹp phòng ở'),
        @tKhac   int = (SELECT [caregiver_task_type_id] FROM [CaregiverTaskType] WHERE [task_name] = N'Dịch vụ khác');
IF @pLan IS NULL OR @pAn IS NULL OR @cgHa IS NULL OR @cgHong IS NULL OR @cgLuc IS NULL OR @tVeSinh IS NULL OR @tAnUong IS NULL
   OR @tDiDao IS NULL OR @tThuoc IS NULL OR @tDonPhong IS NULL OR @tKhac IS NULL
BEGIN
    RAISERROR(N'Missing base data (patients, caregivers or catalog). Run reset-local-test-data.ps1 first.', 16, 1);
    ROLLBACK TRANSACTION;
    RETURN;
END

-- 3. Replace the tasks of the sample patients
DELETE FROM [CaregiverTask] WHERE [patient_id] IN (@pLan, @pAn, @pBich, @pCuong, @pDung);

DECLARE @now datetime2(0) = CAST(SYSDATETIMEOFFSET() AT TIME ZONE 'SE Asia Standard Time' AS datetime2(0));
DECLARE @late varchar(19) = CONVERT(varchar(19), DATEADD(MINUTE, -10, @now), 126);
DECLARE @fb1 varchar(19) = CONVERT(varchar(19), DATEADD(MINUTE, -20, @now), 126);
DECLARE @fb2 varchar(19) = CONVERT(varchar(19), DATEADD(HOUR, -2, @now), 126);

-- Feedback texts are base64 (UTF-8, URL-safe): "Người chăm sóc đến muộn khoảng 15 phút" / "Cô Hà chăm sóc rất tận tâm, chu đáo"
INSERT INTO [CaregiverTask] ([patient_id], [caregiver_task_type_id], [requested_by], [assigned_caregiver_id], [preferred_start], [preferred_end],
                             [request_note], [status], [check_in_time], [check_out_time], [task_result], [observations], [optional_measurements])
VALUES
-- Upcoming bookings (Assigned): caregivers are free until check-in
(@pLan,   @tDiDao,    @uLan,   @cgHa,   DATEADD(HOUR, 2, @now),  DATEADD(HOUR, 3, @now),
 CONCAT('[[ITEMS:', @tDiDao, '|RATE:100000|COST:100000]]', CHAR(10), N'Đi dạo nhẹ quanh sân chung cư, tránh nắng gắt.'), N'Assigned', NULL, NULL, NULL, NULL, NULL),
(@pBich,  @tDonPhong, @uBich,  @cgLuc,  DATEADD(HOUR, 4, @now),  DATEADD(HOUR, 6, @now),
 CONCAT('[[ITEMS:', @tDonPhong, ',', @tThuoc, '|RATE:200000|COST:400000]]', CHAR(10), N'Lau dọn phòng ngủ và kiểm tra hộp thuốc buổi tối.'), N'Assigned', NULL, NULL, NULL, NULL, NULL),
(@pCuong, @tKhac,     @uCuong, @cgHong, DATEADD(HOUR, 26, @now), DATEADD(HOUR, 28, @now),
 CONCAT('[[ITEMS:', @tKhac, '|RATE:100000|COST:200000]]', CHAR(10), N'Hỗ trợ đọc báo và trò chuyện cùng ông buổi sáng.'), N'Assigned', NULL, NULL, NULL, NULL, NULL),
-- Late: start time passed more than 15 minutes ago and nobody checked in (red warning, change/cancel actions)
(@pLan,   @tAnUong,   @uHung,  @cgHa,   DATEADD(MINUTE, -25, @now), DATEADD(MINUTE, 95, @now),
 CONCAT('[[ITEMS:', @tAnUong, ',', @tThuoc, '|RATE:200000|COST:400000]]', CHAR(10), N'Chuẩn bị cháo ấm và nhắc bà uống thuốc huyết áp sau ăn.'), N'Assigned', NULL, NULL, NULL, NULL, NULL),
(@pAn,    @tVeSinh,   @uAn,    @cgHong, DATEADD(MINUTE, -40, @now), DATEADD(MINUTE, 80, @now),
 CONCAT('[[ITEMS:', @tVeSinh, '|RATE:100000|COST:200000|LATEALERT:', @late, '|LATENOTIFY:', @late, ']]', CHAR(10), N'Cần chuẩn bị nước ấm và khăn sạch.'), N'Assigned', NULL, NULL, NULL, NULL, NULL),
-- In progress: checked in, so these caregivers count as busy
(@pLan,   @tVeSinh,   @uHung,  @cgHa,   DATEADD(MINUTE, -150, @now), DATEADD(MINUTE, -90, @now),
 CONCAT('[[ITEMS:', @tVeSinh, ',', @tDonPhong, '|RATE:200000|COST:400000]]', CHAR(10), N'Hỗ trợ tắm gội nước ấm và thay ga giường.'), N'In Progress',
 DATEADD(MINUTE, -145, @now), NULL, N'Đã hỗ trợ vệ sinh cá nhân và thay quần áo sạch sẽ.', N'Tinh thần bà vui vẻ, hợp tác tốt.', N'Uống 300ml nước ấm'),
(@pBich,  @tAnUong,   @uBich,  @cgLuc,  DATEADD(MINUTE, -70, @now), DATEADD(MINUTE, 50, @now),
 CONCAT('[[ITEMS:', @tAnUong, '|RATE:100000|COST:200000|FBTYPE:LATE|FBMSG:TmfGsOG7nWkgY2jEg20gc8OzYyDEkeG6v24gbXXhu5luIGtob-G6o25nIDE1IHBow7p0|FBAT:', @fb1, ']]', CHAR(10), N'Nấu cơm mềm, ít muối cho người tăng huyết áp.'), N'In Progress',
 DATEADD(MINUTE, -55, @now), NULL, N'Đang chuẩn bị bữa trưa dinh dưỡng.', N'Bệnh nhân tỉnh táo, huyết áp ổn định.', NULL),
-- Completed, with result and feedback
(@pLan,   @tAnUong,   @uHung,  @cgHa,   DATEADD(HOUR, -9, @now), DATEADD(HOUR, -7, @now),
 CONCAT('[[ITEMS:', @tAnUong, ',', @tThuoc, '|RATE:200000|COST:400000|FBTYPE:SATISFIED|FBMSG:Q8O0IEjDoCBjaMSDbSBzw7NjIHLhuqV0IHThuq1uIHTDom0sIGNodSDEkcOhbw|FBAT:', @fb2, ']]', CHAR(10), N'Ăn sáng nhẹ và uống thuốc sáng lúc 8h.'), N'Completed',
 DATEADD(HOUR, -9, @now), DATEADD(HOUR, -7, @now), N'Đã nấu cháo thịt bằm, hỗ trợ bà ăn hết suất và uống đủ thuốc huyết áp buổi sáng.', N'Bà ăn ngon miệng, đi lại trong phòng vững vàng.', N'Uống 500ml nước, ăn hết 100% khẩu phần'),
(@pDung,  @tDiDao,    @uDung,  @cgHong, DATEADD(HOUR, -6, @now), DATEADD(HOUR, -5, @now),
 CONCAT('[[ITEMS:', @tDiDao, '|RATE:100000|COST:100000]]', CHAR(10), N'Đi bộ nhẹ 20 phút ở công viên gần nhà.'), N'Completed',
 DATEADD(HOUR, -6, @now), DATEADD(HOUR, -5, @now), N'Đã đồng hành tập đi bộ 25 phút và tập hít thở nhẹ.', N'Nhịp thở đều, không chóng mặt.', N'Đi bộ ~1.200 bước'),
(@pLan,   @tDonPhong, @uLan,   @cgHa,   DATEADD(HOUR, -28, @now), DATEADD(HOUR, -26, @now),
 CONCAT('[[ITEMS:', @tDonPhong, '|RATE:100000|COST:200000]]', CHAR(10), N'Sắp xếp lại tủ thuốc và lau sàn phòng khách.'), N'Completed',
 DATEADD(HOUR, -28, @now), DATEADD(HOUR, -26, @now), N'Đã dọn dẹp phòng ngủ, phòng khách và phân loại thuốc theo ngày.', N'Phòng thoáng mát, không vật cản gây trơn trượt.', NULL),
(@pAn,    @tThuoc,    @uAn,    @cgLuc,  DATEADD(HOUR, -52, @now), DATEADD(HOUR, -51, @now),
 CONCAT('[[ITEMS:', @tThuoc, '|RATE:100000|COST:100000]]', CHAR(10), N'Nhắc uống thuốc tiểu đường và đo đường huyết.'), N'Completed',
 DATEADD(HOUR, -52, @now), DATEADD(HOUR, -51, @now), N'Đã nhắc ông uống thuốc đúng giờ theo đơn bác sĩ.', N'Sức khỏe ổn định.', N'Đường huyết sau ăn: 7.2 mmol/L'),
-- Cancelled before check-in (UC-29)
(@pLan,   @tDiDao,    @uHung,  @cgHong, DATEADD(HOUR, -22, @now), DATEADD(HOUR, -21, @now),
 CONCAT('[[ITEMS:', @tDiDao, '|RATE:100000|COST:100000]]', CHAR(10), N'Hủy do gia đình có việc đột xuất.'), N'Cancelled', NULL, NULL, NULL, NULL, NULL);

COMMIT TRANSACTION;

SELECT [task_name], [estimated_duration_min] AS minutes, LEFT([description], 14) AS rate_tag FROM [CaregiverTaskType] ORDER BY [caregiver_task_type_id];
SELECT [status], COUNT(*) AS total FROM [CaregiverTask] GROUP BY [status] ORDER BY [status];
