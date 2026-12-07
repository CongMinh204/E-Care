-- V1: initial schema for E-Care (SQL Server).
-- Generated from 02_SRS/diagrams/erd-by-module/E-Care_Physical_ERD.dbml (31 tables, 61 foreign keys).
-- Allowed values come from the 'CHECK IN (...)' notes in that file and are enforced with CHECK constraints.

CREATE TABLE [User] (
    [user_id] int IDENTITY(1,1) NOT NULL,
    [full_name] nvarchar(150) NOT NULL,
    [email] nvarchar(255) NULL,
    [phone] nvarchar(20) NOT NULL,
    [password_hash] nvarchar(100) NOT NULL,
    [role] nvarchar(30) NOT NULL,
    [status] nvarchar(30) NOT NULL,
    [created_by] int NULL,
    CONSTRAINT [PK_User] PRIMARY KEY ([user_id]),
    CONSTRAINT [UQ_User_phone] UNIQUE ([phone]),
    CONSTRAINT [CK_User_role] CHECK ([role] IN ('Elderly', 'Family Member', 'Doctor', 'Nurse', 'Caregiver', 'Staff', 'Administrator')),
    CONSTRAINT [CK_User_status] CHECK ([status] IN ('Active', 'Locked'))
);
GO

CREATE TABLE [Staff] (
    [staff_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [department] nvarchar(100) NOT NULL,
    [position] nvarchar(100) NOT NULL,
    CONSTRAINT [PK_Staff] PRIMARY KEY ([staff_id]),
    CONSTRAINT [UQ_Staff_user_id] UNIQUE ([user_id])
);
GO

CREATE TABLE [Doctor] (
    [doctor_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [specialty] nvarchar(100) NOT NULL,
    [license_number] nvarchar(50) NOT NULL,
    [qualification] nvarchar(200) NOT NULL,
    [years_of_experience] int NOT NULL,
    [room] nvarchar(50) NOT NULL,
    [bio] nvarchar(max) NULL,
    CONSTRAINT [PK_Doctor] PRIMARY KEY ([doctor_id]),
    CONSTRAINT [UQ_Doctor_user_id] UNIQUE ([user_id]),
    CONSTRAINT [UQ_Doctor_license_number] UNIQUE ([license_number])
);
GO

CREATE TABLE [Nurse] (
    [nurse_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [license_number] nvarchar(50) NOT NULL,
    [qualification] nvarchar(200) NOT NULL,
    [specialty] nvarchar(100) NOT NULL,
    [years_of_experience] int NOT NULL,
    CONSTRAINT [PK_Nurse] PRIMARY KEY ([nurse_id]),
    CONSTRAINT [UQ_Nurse_user_id] UNIQUE ([user_id]),
    CONSTRAINT [UQ_Nurse_license_number] UNIQUE ([license_number])
);
GO

CREATE TABLE [Caregiver] (
    [caregiver_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [skills] nvarchar(max) NULL,
    [certifications] nvarchar(max) NULL,
    [years_of_experience] int NOT NULL,
    CONSTRAINT [PK_Caregiver] PRIMARY KEY ([caregiver_id]),
    CONSTRAINT [UQ_Caregiver_user_id] UNIQUE ([user_id])
);
GO

CREATE TABLE [FamilyMember] (
    [family_member_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [address] nvarchar(255) NOT NULL,
    CONSTRAINT [PK_FamilyMember] PRIMARY KEY ([family_member_id]),
    CONSTRAINT [UQ_FamilyMember_user_id] UNIQUE ([user_id])
);
GO

CREATE TABLE [Patient] (
    [patient_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [responsible_doctor_id] int NULL,
    [patient_code] nvarchar(30) NOT NULL,
    [date_of_birth] date NOT NULL,
    [gender] nvarchar(30) NOT NULL,
    [address] nvarchar(255) NULL,
    [emergency_contact] nvarchar(255) NULL,
    [health_background] nvarchar(max) NULL,
    [status] nvarchar(30) NOT NULL,
    CONSTRAINT [PK_Patient] PRIMARY KEY ([patient_id]),
    CONSTRAINT [UQ_Patient_user_id] UNIQUE ([user_id]),
    CONSTRAINT [UQ_Patient_patient_code] UNIQUE ([patient_code]),
    CONSTRAINT [CK_Patient_gender] CHECK ([gender] IN ('Male', 'Female', 'Other')),
    CONSTRAINT [CK_Patient_status] CHECK ([status] IN ('Active', 'Inactive'))
);
GO

CREATE TABLE [FamilyLink] (
    [family_link_id] int IDENTITY(1,1) NOT NULL,
    [family_member_id] int NOT NULL,
    [patient_id] int NOT NULL,
    [requested_by] int NOT NULL,
    [relationship] nvarchar(50) NOT NULL,
    [is_primary_contact] bit NOT NULL,
    [status] nvarchar(30) NOT NULL,
    [requested_at] datetime2(0) NOT NULL,
    [responded_at] datetime2(0) NULL,
    CONSTRAINT [PK_FamilyLink] PRIMARY KEY ([family_link_id]),
    CONSTRAINT [CK_FamilyLink_status] CHECK ([status] IN ('Pending', 'Accepted', 'Rejected'))
);
GO

CREATE TABLE [PasswordResetToken] (
    [token_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [token_code] nvarchar(100) NOT NULL,
    [expires_at] datetime2(0) NOT NULL,
    [used_at] datetime2(0) NULL,
    CONSTRAINT [PK_PasswordResetToken] PRIMARY KEY ([token_id])
);
GO

CREATE TABLE [WorkSchedule] (
    [schedule_id] int IDENTITY(1,1) NOT NULL,
    [user_id] int NOT NULL,
    [work_date] date NOT NULL,
    [start_time] time(0) NOT NULL,
    [end_time] time(0) NOT NULL,
    [shift_type] nvarchar(50) NOT NULL,
    [status] nvarchar(30) NOT NULL,
    [created_by] int NULL,
    CONSTRAINT [PK_WorkSchedule] PRIMARY KEY ([schedule_id]),
    CONSTRAINT [CK_WorkSchedule_status] CHECK ([status] IN ('Active', 'Cancelled'))
);
GO

CREATE TABLE [MedicalRecord] (
    [medical_record_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [blood_type] nvarchar(5) NULL,
    [allergies] nvarchar(max) NULL,
    [past_diagnoses] nvarchar(max) NULL,
    [height_cm] decimal(5,2) NULL,
    [weight_kg] decimal(5,2) NULL,
    [updated_by] int NULL,
    CONSTRAINT [PK_MedicalRecord] PRIMARY KEY ([medical_record_id]),
    CONSTRAINT [UQ_MedicalRecord_patient_id] UNIQUE ([patient_id])
);
GO

CREATE TABLE [ChronicCondition] (
    [condition_id] int IDENTITY(1,1) NOT NULL,
    [medical_record_id] int NOT NULL,
    [condition_name] nvarchar(200) NOT NULL,
    [diagnosed_date] date NULL,
    [severity] nvarchar(30) NULL,
    [notes] nvarchar(max) NULL,
    [status] nvarchar(30) NOT NULL,
    [created_by] int NULL,
    CONSTRAINT [PK_ChronicCondition] PRIMARY KEY ([condition_id]),
    CONSTRAINT [CK_ChronicCondition_status] CHECK ([status] IN ('Active', 'Resolved'))
);
GO

CREATE TABLE [CarePlan] (
    [care_plan_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [doctor_id] int NOT NULL,
    [treatment_goals] nvarchar(max) NULL,
    [diet_exercise_notes] nvarchar(max) NULL,
    [start_date] date NOT NULL,
    [end_date] date NULL,
    [status] nvarchar(30) NOT NULL,
    CONSTRAINT [PK_CarePlan] PRIMARY KEY ([care_plan_id]),
    CONSTRAINT [CK_CarePlan_status] CHECK ([status] IN ('Active', 'Closed'))
);
GO

CREATE TABLE [Appointment] (
    [appointment_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [doctor_id] int NOT NULL,
    [scheduled_by] int NULL,
    [scheduled_start] datetime2(0) NOT NULL,
    [scheduled_end] datetime2(0) NOT NULL,
    [status] nvarchar(30) NOT NULL,
    [findings] nvarchar(max) NULL,
    [conclusion] nvarchar(max) NULL,
    [frequency_note] nvarchar(max) NULL,
    [suggested_reexam_date] date NULL,
    CONSTRAINT [PK_Appointment] PRIMARY KEY ([appointment_id]),
    CONSTRAINT [CK_Appointment_status] CHECK ([status] IN ('Booked', 'Completed', 'Cancelled'))
);
GO

CREATE TABLE [Prescription] (
    [prescription_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [doctor_id] int NOT NULL,
    [appointment_id] int NOT NULL,
    [diagnosis] nvarchar(max) NULL,
    [start_date] date NOT NULL,
    [end_date] date NULL,
    [notes] nvarchar(max) NULL,
    [status] nvarchar(30) NOT NULL,
    CONSTRAINT [PK_Prescription] PRIMARY KEY ([prescription_id]),
    CONSTRAINT [CK_Prescription_status] CHECK ([status] IN ('Active', 'Completed', 'Cancelled'))
);
GO

CREATE TABLE [PrescriptionItem] (
    [item_id] int IDENTITY(1,1) NOT NULL,
    [prescription_id] int NOT NULL,
    [medicine_name] nvarchar(200) NOT NULL,
    [dosage] nvarchar(100) NOT NULL,
    [unit] nvarchar(30) NOT NULL,
    [frequency_per_day] int NOT NULL,
    [schedule_times] nvarchar(200) NOT NULL,
    [duration_days] int NOT NULL,
    [instructions] nvarchar(max) NULL,
    CONSTRAINT [PK_PrescriptionItem] PRIMARY KEY ([item_id])
);
GO

CREATE TABLE [MedicationDose] (
    [dose_id] bigint IDENTITY(1,1) NOT NULL,
    [prescription_item_id] int NOT NULL,
    [patient_id] int NOT NULL,
    [scheduled_at] datetime2(0) NOT NULL,
    [status] nvarchar(30) NOT NULL,
    [confirmed_at] datetime2(0) NULL,
    [confirmed_by] int NULL,
    CONSTRAINT [PK_MedicationDose] PRIMARY KEY ([dose_id]),
    CONSTRAINT [CK_MedicationDose_status] CHECK ([status] IN ('Pending', 'Taken', 'Missed'))
);
GO

CREATE TABLE [AlertThreshold] (
    [threshold_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NULL,
    [vital_type] nvarchar(30) NOT NULL,
    [normal_min] decimal(6,2) NOT NULL,
    [normal_max] decimal(6,2) NOT NULL,
    [danger_low] decimal(6,2) NOT NULL,
    [danger_high] decimal(6,2) NOT NULL,
    [unit] nvarchar(30) NOT NULL,
    [updated_by] int NULL,
    CONSTRAINT [PK_AlertThreshold] PRIMARY KEY ([threshold_id]),
    CONSTRAINT [CK_AlertThreshold_vital_type] CHECK ([vital_type] IN ('Heart Rate', 'SpO2', 'Blood Pressure', 'Temperature'))
);
GO

CREATE TABLE [CaregiverTaskType] (
    [caregiver_task_type_id] int IDENTITY(1,1) NOT NULL,
    [task_name] nvarchar(200) NOT NULL,
    [description] nvarchar(max) NULL,
    [estimated_duration_min] int NOT NULL,
    [is_active] bit NOT NULL,
    CONSTRAINT [PK_CaregiverTaskType] PRIMARY KEY ([caregiver_task_type_id])
);
GO

CREATE TABLE [CaregiverTask] (
    [caregiver_task_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [caregiver_task_type_id] int NOT NULL,
    [requested_by] int NOT NULL,
    [assigned_caregiver_id] int NULL,
    [preferred_start] datetime2(0) NOT NULL,
    [preferred_end] datetime2(0) NOT NULL,
    [request_note] nvarchar(max) NULL,
    [status] nvarchar(30) NOT NULL,
    [check_in_time] datetime2(0) NULL,
    [check_out_time] datetime2(0) NULL,
    [task_result] nvarchar(max) NULL,
    [observations] nvarchar(max) NULL,
    [optional_measurements] nvarchar(max) NULL,
    CONSTRAINT [PK_CaregiverTask] PRIMARY KEY ([caregiver_task_id]),
    CONSTRAINT [CK_CaregiverTask_status] CHECK ([status] IN ('Requested', 'Assigned', 'In Progress', 'Completed', 'Cancelled'))
);
GO

CREATE TABLE [NursingCareOrder] (
    [nursing_care_order_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [doctor_id] int NOT NULL,
    [assigned_nurse_id] int NULL,
    [order_title] nvarchar(200) NOT NULL,
    [order_type] nvarchar(50) NOT NULL,
    [instructions] nvarchar(max) NULL,
    [scheduled_start] datetime2(0) NOT NULL,
    [scheduled_end] datetime2(0) NOT NULL,
    [requires_vitals] bit NOT NULL,
    [requires_med_admin] bit NOT NULL,
    [status] nvarchar(30) NOT NULL,
    [check_in_time] datetime2(0) NULL,
    [check_out_time] datetime2(0) NULL,
    [result_notes] nvarchar(max) NULL,
    [medication_admin_record] nvarchar(max) NULL,
    CONSTRAINT [PK_NursingCareOrder] PRIMARY KEY ([nursing_care_order_id]),
    CONSTRAINT [CK_NursingCareOrder_status] CHECK ([status] IN ('Open', 'Completed'))
);
GO

CREATE TABLE [Device] (
    [device_id] int IDENTITY(1,1) NOT NULL,
    [device_uid] nvarchar(100) NOT NULL,
    [patient_id] int NULL,
    [status] nvarchar(30) NOT NULL,
    [assigned_at] datetime2(0) NOT NULL,
    [assigned_by] int NULL,
    CONSTRAINT [PK_Device] PRIMARY KEY ([device_id]),
    CONSTRAINT [UQ_Device_device_uid] UNIQUE ([device_uid]),
    CONSTRAINT [CK_Device_status] CHECK ([status] IN ('Active', 'Inactive'))
);
GO

CREATE TABLE [VitalReading] (
    [reading_id] bigint IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [device_id] int NULL,
    [nursing_care_order_id] int NULL,
    [recorded_by] int NULL,
    [heart_rate] int NULL,
    [spo2] decimal(5,2) NULL,
    [systolic_bp] int NULL,
    [diastolic_bp] int NULL,
    [temperature] decimal(4,2) NULL,
    [is_simulated] bit NOT NULL,
    [measured_at] datetime2(0) NOT NULL,
    CONSTRAINT [PK_VitalReading] PRIMARY KEY ([reading_id])
);
GO

CREATE TABLE [FallEvent] (
    [fall_event_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [device_id] int NOT NULL,
    [event_type] nvarchar(30) NOT NULL,
    [detected_at] datetime2(0) NOT NULL,
    [confirm_deadline_at] datetime2(0) NOT NULL,
    [confirmation_status] nvarchar(30) NOT NULL,
    [confirmed_at] datetime2(0) NULL,
    CONSTRAINT [PK_FallEvent] PRIMARY KEY ([fall_event_id]),
    CONSTRAINT [CK_FallEvent_event_type] CHECK ([event_type] IN ('Fall', 'SOS')),
    CONSTRAINT [CK_FallEvent_confirmation_status] CHECK ([confirmation_status] IN ('Confirmed', 'Not Confirmed', 'Cancelled'))
);
GO

CREATE TABLE [Symptom] (
    [symptom_id] int IDENTITY(1,1) NOT NULL,
    [symptom_name] nvarchar(200) NOT NULL,
    [description] nvarchar(max) NULL,
    [is_dangerous] bit NOT NULL,
    [is_active] bit NOT NULL,
    CONSTRAINT [PK_Symptom] PRIMARY KEY ([symptom_id])
);
GO

CREATE TABLE [SymptomReport] (
    [report_id] int IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [reported_by] int NOT NULL,
    [severity] nvarchar(30) NULL,
    [is_dangerous] bit NOT NULL,
    [note] nvarchar(max) NULL,
    [doctor_id] int NULL,
    [doctor_response] nvarchar(max) NULL,
    [responded_at] datetime2(0) NULL,
    [status] nvarchar(30) NOT NULL,
    CONSTRAINT [PK_SymptomReport] PRIMARY KEY ([report_id]),
    CONSTRAINT [CK_SymptomReport_status] CHECK ([status] IN ('Sent', 'Answered'))
);
GO

CREATE TABLE [SymptomReportItem] (
    [report_id] int NOT NULL,
    [symptom_id] int NOT NULL,
    CONSTRAINT [PK_SymptomReportItem] PRIMARY KEY ([report_id], [symptom_id])
);
GO

CREATE TABLE [Alert] (
    [alert_id] bigint IDENTITY(1,1) NOT NULL,
    [patient_id] int NOT NULL,
    [alert_type] nvarchar(30) NOT NULL,
    [vital_type] nvarchar(30) NULL,
    [severity] nvarchar(30) NOT NULL,
    [state] nvarchar(30) NOT NULL,
    [title] nvarchar(200) NOT NULL,
    [message] nvarchar(max) NULL,
    [occurrence_count] int NOT NULL,
    [reading_id] bigint NULL,
    [fall_event_id] int NULL,
    [symptom_report_id] int NULL,
    [triggered_at] datetime2(0) NOT NULL,
    [acknowledged_by] int NULL,
    [resolved_by] int NULL,
    [resolution_note] nvarchar(max) NULL,
    CONSTRAINT [PK_Alert] PRIMARY KEY ([alert_id]),
    CONSTRAINT [CK_Alert_alert_type] CHECK ([alert_type] IN ('Vital Sign', 'Fall', 'SOS', 'Symptom')),
    CONSTRAINT [CK_Alert_vital_type] CHECK ([vital_type] IN ('Heart Rate', 'SpO2', 'Blood Pressure', 'Temperature')),
    CONSTRAINT [CK_Alert_severity] CHECK ([severity] IN ('Warning', 'Critical')),
    CONSTRAINT [CK_Alert_state] CHECK ([state] IN ('Open', 'Acknowledged', 'Resolved'))
);
GO

CREATE TABLE [Notification] (
    [notification_id] bigint IDENTITY(1,1) NOT NULL,
    [recipient_user_id] int NOT NULL,
    [notification_type] nvarchar(50) NOT NULL,
    [title] nvarchar(200) NOT NULL,
    [content] nvarchar(max) NULL,
    [reference_type] nvarchar(50) NULL,
    [reference_id] bigint NULL,
    [is_read] bit NOT NULL,
    [read_at] datetime2(0) NULL,
    CONSTRAINT [PK_Notification] PRIMARY KEY ([notification_id])
);
GO

CREATE TABLE [AuditLog] (
    [log_id] bigint IDENTITY(1,1) NOT NULL,
    [actor_user_id] int NOT NULL,
    [action_type] nvarchar(50) NOT NULL,
    [target_entity] nvarchar(100) NOT NULL,
    [target_id] bigint NULL,
    [details] nvarchar(max) NULL,
    [ip_address] nvarchar(45) NULL,
    [created_at] datetime2(0) NOT NULL,
    CONSTRAINT [PK_AuditLog] PRIMARY KEY ([log_id])
);
GO

CREATE TABLE [SystemSetting] (
    [setting_key] nvarchar(100) NOT NULL,
    [setting_value] nvarchar(500) NOT NULL,
    [value_type] nvarchar(30) NOT NULL,
    [description] nvarchar(max) NULL,
    [updated_by] int NULL,
    CONSTRAINT [PK_SystemSetting] PRIMARY KEY ([setting_key])
);
GO

-- Foreign keys
ALTER TABLE [User] ADD CONSTRAINT [FK_User_created_by] FOREIGN KEY ([created_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Staff] ADD CONSTRAINT [FK_Staff_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Doctor] ADD CONSTRAINT [FK_Doctor_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Nurse] ADD CONSTRAINT [FK_Nurse_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Caregiver] ADD CONSTRAINT [FK_Caregiver_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [FamilyMember] ADD CONSTRAINT [FK_FamilyMember_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Patient] ADD CONSTRAINT [FK_Patient_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Patient] ADD CONSTRAINT [FK_Patient_responsible_doctor_id] FOREIGN KEY ([responsible_doctor_id]) REFERENCES [Doctor] ([doctor_id]);
GO
ALTER TABLE [FamilyLink] ADD CONSTRAINT [FK_FamilyLink_family_member_id] FOREIGN KEY ([family_member_id]) REFERENCES [FamilyMember] ([family_member_id]);
GO
ALTER TABLE [FamilyLink] ADD CONSTRAINT [FK_FamilyLink_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [FamilyLink] ADD CONSTRAINT [FK_FamilyLink_requested_by] FOREIGN KEY ([requested_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [PasswordResetToken] ADD CONSTRAINT [FK_PasswordResetToken_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [WorkSchedule] ADD CONSTRAINT [FK_WorkSchedule_user_id] FOREIGN KEY ([user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [WorkSchedule] ADD CONSTRAINT [FK_WorkSchedule_created_by] FOREIGN KEY ([created_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [MedicalRecord] ADD CONSTRAINT [FK_MedicalRecord_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [MedicalRecord] ADD CONSTRAINT [FK_MedicalRecord_updated_by] FOREIGN KEY ([updated_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [ChronicCondition] ADD CONSTRAINT [FK_ChronicCondition_medical_record_id] FOREIGN KEY ([medical_record_id]) REFERENCES [MedicalRecord] ([medical_record_id]);
GO
ALTER TABLE [ChronicCondition] ADD CONSTRAINT [FK_ChronicCondition_created_by] FOREIGN KEY ([created_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [CarePlan] ADD CONSTRAINT [FK_CarePlan_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [CarePlan] ADD CONSTRAINT [FK_CarePlan_doctor_id] FOREIGN KEY ([doctor_id]) REFERENCES [Doctor] ([doctor_id]);
GO
ALTER TABLE [Appointment] ADD CONSTRAINT [FK_Appointment_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [Appointment] ADD CONSTRAINT [FK_Appointment_doctor_id] FOREIGN KEY ([doctor_id]) REFERENCES [Doctor] ([doctor_id]);
GO
ALTER TABLE [Appointment] ADD CONSTRAINT [FK_Appointment_scheduled_by] FOREIGN KEY ([scheduled_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Prescription] ADD CONSTRAINT [FK_Prescription_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [Prescription] ADD CONSTRAINT [FK_Prescription_doctor_id] FOREIGN KEY ([doctor_id]) REFERENCES [Doctor] ([doctor_id]);
GO
ALTER TABLE [Prescription] ADD CONSTRAINT [FK_Prescription_appointment_id] FOREIGN KEY ([appointment_id]) REFERENCES [Appointment] ([appointment_id]);
GO
ALTER TABLE [PrescriptionItem] ADD CONSTRAINT [FK_PrescriptionItem_prescription_id] FOREIGN KEY ([prescription_id]) REFERENCES [Prescription] ([prescription_id]);
GO
ALTER TABLE [MedicationDose] ADD CONSTRAINT [FK_MedicationDose_prescription_item_id] FOREIGN KEY ([prescription_item_id]) REFERENCES [PrescriptionItem] ([item_id]);
GO
ALTER TABLE [MedicationDose] ADD CONSTRAINT [FK_MedicationDose_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [MedicationDose] ADD CONSTRAINT [FK_MedicationDose_confirmed_by] FOREIGN KEY ([confirmed_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [AlertThreshold] ADD CONSTRAINT [FK_AlertThreshold_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [AlertThreshold] ADD CONSTRAINT [FK_AlertThreshold_updated_by] FOREIGN KEY ([updated_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [CaregiverTask] ADD CONSTRAINT [FK_CaregiverTask_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [CaregiverTask] ADD CONSTRAINT [FK_CaregiverTask_caregiver_task_type_id] FOREIGN KEY ([caregiver_task_type_id]) REFERENCES [CaregiverTaskType] ([caregiver_task_type_id]);
GO
ALTER TABLE [CaregiverTask] ADD CONSTRAINT [FK_CaregiverTask_requested_by] FOREIGN KEY ([requested_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [CaregiverTask] ADD CONSTRAINT [FK_CaregiverTask_assigned_caregiver_id] FOREIGN KEY ([assigned_caregiver_id]) REFERENCES [Caregiver] ([caregiver_id]);
GO
ALTER TABLE [NursingCareOrder] ADD CONSTRAINT [FK_NursingCareOrder_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [NursingCareOrder] ADD CONSTRAINT [FK_NursingCareOrder_doctor_id] FOREIGN KEY ([doctor_id]) REFERENCES [Doctor] ([doctor_id]);
GO
ALTER TABLE [NursingCareOrder] ADD CONSTRAINT [FK_NursingCareOrder_assigned_nurse_id] FOREIGN KEY ([assigned_nurse_id]) REFERENCES [Nurse] ([nurse_id]);
GO
ALTER TABLE [Device] ADD CONSTRAINT [FK_Device_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [Device] ADD CONSTRAINT [FK_Device_assigned_by] FOREIGN KEY ([assigned_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [VitalReading] ADD CONSTRAINT [FK_VitalReading_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [VitalReading] ADD CONSTRAINT [FK_VitalReading_device_id] FOREIGN KEY ([device_id]) REFERENCES [Device] ([device_id]);
GO
ALTER TABLE [VitalReading] ADD CONSTRAINT [FK_VitalReading_nursing_care_order_id] FOREIGN KEY ([nursing_care_order_id]) REFERENCES [NursingCareOrder] ([nursing_care_order_id]);
GO
ALTER TABLE [VitalReading] ADD CONSTRAINT [FK_VitalReading_recorded_by] FOREIGN KEY ([recorded_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [FallEvent] ADD CONSTRAINT [FK_FallEvent_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [FallEvent] ADD CONSTRAINT [FK_FallEvent_device_id] FOREIGN KEY ([device_id]) REFERENCES [Device] ([device_id]);
GO
ALTER TABLE [SymptomReport] ADD CONSTRAINT [FK_SymptomReport_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [SymptomReport] ADD CONSTRAINT [FK_SymptomReport_reported_by] FOREIGN KEY ([reported_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [SymptomReport] ADD CONSTRAINT [FK_SymptomReport_doctor_id] FOREIGN KEY ([doctor_id]) REFERENCES [Doctor] ([doctor_id]);
GO
ALTER TABLE [SymptomReportItem] ADD CONSTRAINT [FK_SymptomReportItem_report_id] FOREIGN KEY ([report_id]) REFERENCES [SymptomReport] ([report_id]);
GO
ALTER TABLE [SymptomReportItem] ADD CONSTRAINT [FK_SymptomReportItem_symptom_id] FOREIGN KEY ([symptom_id]) REFERENCES [Symptom] ([symptom_id]);
GO
ALTER TABLE [Alert] ADD CONSTRAINT [FK_Alert_patient_id] FOREIGN KEY ([patient_id]) REFERENCES [Patient] ([patient_id]);
GO
ALTER TABLE [Alert] ADD CONSTRAINT [FK_Alert_reading_id] FOREIGN KEY ([reading_id]) REFERENCES [VitalReading] ([reading_id]);
GO
ALTER TABLE [Alert] ADD CONSTRAINT [FK_Alert_fall_event_id] FOREIGN KEY ([fall_event_id]) REFERENCES [FallEvent] ([fall_event_id]);
GO
ALTER TABLE [Alert] ADD CONSTRAINT [FK_Alert_symptom_report_id] FOREIGN KEY ([symptom_report_id]) REFERENCES [SymptomReport] ([report_id]);
GO
ALTER TABLE [Alert] ADD CONSTRAINT [FK_Alert_acknowledged_by] FOREIGN KEY ([acknowledged_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Alert] ADD CONSTRAINT [FK_Alert_resolved_by] FOREIGN KEY ([resolved_by]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [Notification] ADD CONSTRAINT [FK_Notification_recipient_user_id] FOREIGN KEY ([recipient_user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [AuditLog] ADD CONSTRAINT [FK_AuditLog_actor_user_id] FOREIGN KEY ([actor_user_id]) REFERENCES [User] ([user_id]);
GO
ALTER TABLE [SystemSetting] ADD CONSTRAINT [FK_SystemSetting_updated_by] FOREIGN KEY ([updated_by]) REFERENCES [User] ([user_id]);
GO
