SET NOCOUNT ON;
IF DB_ID(N'BachKhoa_Demo') IS NULL
    RESTORE DATABASE [BachKhoa_Demo] FROM DISK=N'/backup/BachKhoa_Demo.bak'
    WITH CHECKSUM, MOVE N'BachKhoa_Demo' TO N'/var/opt/mssql/data/BachKhoa_Demo.mdf',
    MOVE N'BachKhoa_Demo_log' TO N'/var/opt/mssql/data/BachKhoa_Demo_log.ldf';
IF DB_ID(N'BachKhoa_NoiBo') IS NULL
    RESTORE DATABASE [BachKhoa_NoiBo] FROM DISK=N'/backup/BachKhoa_NoiBo.bak'
    WITH CHECKSUM, MOVE N'BachKhoa_NoiBo' TO N'/var/opt/mssql/data/BachKhoa_NoiBo.mdf',
    MOVE N'BachKhoa_NoiBo_log' TO N'/var/opt/mssql/data/BachKhoa_NoiBo_log.ldf';
IF SUSER_ID(N'bachkhoa_web') IS NULL
    CREATE LOGIN [bachkhoa_web] WITH PASSWORD=N'$(BK_APP_PASSWORD)';
GO
USE [BachKhoa_Demo];
IF USER_ID(N'bachkhoa_web') IS NULL CREATE USER [bachkhoa_web] FOR LOGIN [bachkhoa_web];
IF IS_ROLEMEMBER(N'db_datareader',N'bachkhoa_web')=0 ALTER ROLE [db_datareader] ADD MEMBER [bachkhoa_web];
IF IS_ROLEMEMBER(N'db_datawriter',N'bachkhoa_web')=0 ALTER ROLE [db_datawriter] ADD MEMBER [bachkhoa_web];
GO
