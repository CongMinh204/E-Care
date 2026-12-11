-- E-Care V7__add_medicine_catalog.sql - standard medicine catalog (INN/generic + brand + Vietnamese name + strength)
-- aligned with Circular 26/2025/TT-BYT Article 6 Clauses 5 and 6.
CREATE TABLE [Medicine] (
    [medicine_id] int IDENTITY(1,1) NOT NULL,
    [inn_name] nvarchar(200) NOT NULL,
    [brand_name] nvarchar(200) NULL,
    [vi_name] nvarchar(200) NULL,
    [strength] nvarchar(100) NOT NULL,
    [default_unit] nvarchar(30) NOT NULL,
    [route] nvarchar(50) NOT NULL,
    [is_active] bit NOT NULL CONSTRAINT [DF_Medicine_is_active] DEFAULT 1,
    CONSTRAINT [PK_Medicine] PRIMARY KEY ([medicine_id])
);
GO

INSERT INTO [Medicine] ([inn_name], [brand_name], [vi_name], [strength], [default_unit], [route], [is_active]) VALUES
(N'Amlodipine', N'Amlor', N'Thuốc hạ huyết áp', N'5mg', N'Viên', N'Uống', 1),
(N'Losartan', N'Cozaar', N'Thuốc hạ huyết áp', N'50mg', N'Viên', N'Uống', 1),
(N'Perindopril', N'Coversyl', N'Thuốc hạ huyết áp, suy tim', N'5mg', N'Viên', N'Uống', 1),
(N'Bisoprolol', N'Concor', N'Thuốc chẹn beta tim mạch', N'2.5mg', N'Viên', N'Uống', 1),
(N'Bisoprolol', N'Concor', N'Thuốc chẹn beta tim mạch', N'5mg', N'Viên', N'Uống', 1),
(N'Metformin', N'Glucophage', N'Thuốc hạ đường huyết (tiểu đường)', N'500mg', N'Viên', N'Uống', 1),
(N'Metformin', N'Glucophage', N'Thuốc hạ đường huyết (tiểu đường)', N'850mg', N'Viên', N'Uống', 1),
(N'Gliclazide', N'Diamicron MR', N'Thuốc hạ đường huyết (tiểu đường)', N'30mg', N'Viên', N'Uống', 1),
(N'Atorvastatin', N'Lipitor', N'Thuốc giảm mỡ máu', N'10mg', N'Viên', N'Uống', 1),
(N'Rosuvastatin', N'Crestor', N'Thuốc giảm mỡ máu', N'10mg', N'Viên', N'Uống', 1),
(N'Aspirin', N'Aspirin pH8', N'Thuốc chống kết tập tiểu cầu', N'81mg', N'Viên', N'Uống', 1),
(N'Clopidogrel', N'Plavix', N'Thuốc chống kết tập tiểu cầu', N'75mg', N'Viên', N'Uống', 1),
(N'Paracetamol', N'Hapacol', N'Thuốc giảm đau, hạ sốt', N'500mg', N'Viên', N'Uống', 1),
(N'Omeprazole', N'Losec', N'Thuốc giảm tiết axit dạ dày', N'20mg', N'Viên', N'Uống', 1),
(N'Esomeprazole', N'Nexium', N'Thuốc giảm tiết axit dạ dày', N'20mg', N'Viên', N'Uống', 1),
(N'Cetirizine', N'Cetimed', N'Thuốc chống dị ứng', N'10mg', N'Viên', N'Uống', 1),
(N'Glucosamine sulfate', NULL, N'Thuốc hỗ trợ thoái hóa khớp', N'500mg', N'Viên', N'Uống', 1),
(N'Calci carbonat + Vitamin D3', N'Calci-D', N'Bổ sung canxi, loãng xương', N'500mg/200IU', N'Viên', N'Uống', 1),
(N'Salbutamol', N'Ventolin', N'Thuốc giãn phế quản (hen, COPD)', N'100mcg/liều', N'Chai', N'Xịt họng', 1),
(N'Mometasone furoate', N'Locgoda', N'Thuốc bôi giảm viêm, ngứa da', N'0.1% 15g', N'Tuýp', N'Bôi ngoài da', 1);
GO
