ALTER TABLE [Patient] ADD [video_room_name] nvarchar(64) NULL;
GO

CREATE UNIQUE INDEX [UX_Patient_video_room_name]
    ON [Patient] ([video_room_name])
    WHERE [video_room_name] IS NOT NULL;
GO
