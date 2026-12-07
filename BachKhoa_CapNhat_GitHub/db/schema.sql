CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS companies(id uuid PRIMARY KEY, name text NOT NULL);
CREATE TABLE IF NOT EXISTS users(id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies, email text UNIQUE NOT NULL, password_hash text NOT NULL, name text NOT NULL, role text NOT NULL CHECK(role IN ('admin','editor','viewer')));
CREATE TABLE IF NOT EXISTS sessions(token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES users, expires_at timestamptz NOT NULL);
CREATE TABLE IF NOT EXISTS records(id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies, code text NOT NULL, title text NOT NULL, district text NOT NULL, address text NOT NULL DEFAULT '', sheet text NOT NULL DEFAULT '', parcel text NOT NULL DEFAULT '', status text NOT NULL CHECK(status IN ('completed','pending','registered')), work_type text NOT NULL DEFAULT 'Đo vẽ hiện trạng', assignee text NOT NULL DEFAULT '', recorded_on date NOT NULL, location geometry(Point,4326) NOT NULL, source_crs text NOT NULL DEFAULT 'EPSG:4326', location_quality text NOT NULL DEFAULT 'approximate', visibility text NOT NULL DEFAULT 'internal' CHECK(visibility IN ('internal','review')), notes text NOT NULL DEFAULT '', is_demo boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,code));
CREATE INDEX IF NOT EXISTS records_location_idx ON records USING gist(location);
CREATE INDEX IF NOT EXISTS records_company_idx ON records(company_id);
CREATE TABLE IF NOT EXISTS documents(id uuid PRIMARY KEY, record_id uuid NOT NULL REFERENCES records, company_id uuid NOT NULL REFERENCES companies, original_name text NOT NULL, storage_key text NOT NULL UNIQUE, mime_type text NOT NULL, size_bytes bigint NOT NULL, version integer NOT NULL, uploaded_by uuid NOT NULL REFERENCES users, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS activity(id bigserial PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies, record_id uuid REFERENCES records, user_id uuid REFERENCES users, action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS articles(id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies, title text NOT NULL, category text NOT NULL, summary text NOT NULL, body text NOT NULL, source text NOT NULL DEFAULT '', verified_on date, is_demo boolean NOT NULL DEFAULT true);

CREATE TABLE IF NOT EXISTS extract_sources(id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies, drive_root_id text NOT NULL, name text NOT NULL, source_url text NOT NULL, scanned_at timestamptz NOT NULL, scan_complete boolean NOT NULL DEFAULT false, UNIQUE(company_id,drive_root_id), UNIQUE(id,company_id));
CREATE TABLE IF NOT EXISTS extract_files(id uuid PRIMARY KEY, company_id uuid NOT NULL REFERENCES companies, source_id uuid NOT NULL, drive_file_id text NOT NULL, name text NOT NULL, source_path text NOT NULL, source_url text NOT NULL, year_label text NOT NULL DEFAULT '', size_bytes bigint NOT NULL, mime_type text NOT NULL, storage_key text NOT NULL UNIQUE, sha256 text NOT NULL, search_text text NOT NULL, source_modified_at timestamptz, location geometry(Point,4326), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(company_id,drive_file_id), FOREIGN KEY(source_id,company_id) REFERENCES extract_sources(id,company_id));
CREATE INDEX IF NOT EXISTS extract_files_company_idx ON extract_files(company_id);
CREATE INDEX IF NOT EXISTS extract_files_location_idx ON extract_files USING gist(location);

ALTER TABLE extract_files ADD COLUMN IF NOT EXISTS boundary geometry(Polygon,4326);
ALTER TABLE extract_files ADD COLUMN IF NOT EXISTS coordinate_status text NOT NULL DEFAULT 'unlocated' CHECK(coordinate_status IN ('unlocated','candidate','verified'));
ALTER TABLE extract_files ADD COLUMN IF NOT EXISTS coordinate_evidence jsonb;
ALTER TABLE extract_files ADD COLUMN IF NOT EXISTS coordinate_verified_at timestamptz;

ALTER TABLE extract_sources ADD COLUMN IF NOT EXISTS provider text NOT NULL DEFAULT 'drive' CHECK(provider IN ('drive','upload'));
ALTER TABLE extract_files ADD COLUMN IF NOT EXISTS notes text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS extract_files_sha_idx ON extract_files(company_id,sha256);
