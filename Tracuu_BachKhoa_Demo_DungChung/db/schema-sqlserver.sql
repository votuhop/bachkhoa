IF OBJECT_ID('dbo.companies', 'U') IS NULL
CREATE TABLE dbo.companies (
  id varchar(36) PRIMARY KEY, name nvarchar(max) NOT NULL
);
IF OBJECT_ID('dbo.users', 'U') IS NULL
CREATE TABLE dbo.users (
  id varchar(36) PRIMARY KEY, company_id varchar(36) NOT NULL REFERENCES dbo.companies,
  email nvarchar(320) NOT NULL UNIQUE, password_hash varchar(128) NOT NULL,
  name nvarchar(max) NOT NULL, role varchar(12) NOT NULL CHECK (role IN ('admin','editor','viewer'))
);
IF OBJECT_ID('dbo.sessions', 'U') IS NULL
CREATE TABLE dbo.sessions (
  token_hash char(64) PRIMARY KEY, user_id varchar(36) NOT NULL REFERENCES dbo.users,
  expires_at datetimeoffset(6) NOT NULL
);
IF OBJECT_ID('dbo.records', 'U') IS NULL
BEGIN
  CREATE TABLE dbo.records (
    id varchar(36) PRIMARY KEY, company_id varchar(36) NOT NULL REFERENCES dbo.companies,
    code nvarchar(60) COLLATE Latin1_General_100_BIN2 NOT NULL, title nvarchar(max) NOT NULL,
    district nvarchar(100) NOT NULL, address nvarchar(max) NOT NULL DEFAULT '',
    sheet nvarchar(40) NOT NULL DEFAULT '', parcel nvarchar(40) NOT NULL DEFAULT '',
    status varchar(16) NOT NULL CHECK (status IN ('completed','pending','registered')),
    work_type nvarchar(max) NOT NULL DEFAULT N'Đo vẽ hiện trạng', assignee nvarchar(max) NOT NULL DEFAULT '',
    recorded_on date NOT NULL, location geometry NOT NULL,
    source_crs nvarchar(max) NOT NULL DEFAULT 'EPSG:4326', location_quality nvarchar(max) NOT NULL DEFAULT 'approximate',
    visibility varchar(16) NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','review')),
    notes nvarchar(max) NOT NULL DEFAULT '', is_demo bit NOT NULL DEFAULT 0,
    created_at datetimeoffset(6) NOT NULL DEFAULT SYSUTCDATETIME(), updated_at datetimeoffset(6) NOT NULL DEFAULT SYSUTCDATETIME(),
    UNIQUE(company_id, code), CHECK (location.STSrid = 4326 AND location.STGeometryType() = 'Point')
  );
  CREATE INDEX records_company_date ON dbo.records(company_id, recorded_on DESC);
END;
IF OBJECT_ID('dbo.documents', 'U') IS NULL
CREATE TABLE dbo.documents (
  id varchar(36) PRIMARY KEY, record_id varchar(36) NOT NULL REFERENCES dbo.records,
  company_id varchar(36) NOT NULL REFERENCES dbo.companies, original_name nvarchar(max) NOT NULL,
  storage_key varchar(256) NOT NULL UNIQUE, mime_type varchar(128) NOT NULL, size_bytes bigint NOT NULL,
  version int NOT NULL, uploaded_by varchar(36) NOT NULL REFERENCES dbo.users,
  created_at datetimeoffset(6) NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID('dbo.activity', 'U') IS NULL
CREATE TABLE dbo.activity (
  id bigint IDENTITY PRIMARY KEY, company_id varchar(36) NOT NULL REFERENCES dbo.companies,
  record_id varchar(36) REFERENCES dbo.records, user_id varchar(36) REFERENCES dbo.users,
  action nvarchar(max) NOT NULL, created_at datetimeoffset(6) NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID('dbo.articles', 'U') IS NULL
CREATE TABLE dbo.articles (
  id varchar(36) PRIMARY KEY, company_id varchar(36) NOT NULL REFERENCES dbo.companies,
  title nvarchar(max) NOT NULL, category nvarchar(max) NOT NULL,
  summary nvarchar(max) NOT NULL, body nvarchar(max) NOT NULL, source nvarchar(max) NOT NULL DEFAULT '',
  verified_on date, is_demo bit NOT NULL DEFAULT 1
);
