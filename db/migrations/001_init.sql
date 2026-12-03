-- =====================================================================
-- Pragya Mitra — initial schema
-- Multi-tenant school admission enquiry system.
-- Tenant isolation is enforced by Postgres RLS, not by application code.
-- =====================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------
-- Application role.
-- The app connects ONLY as this role. It is deliberately:
--   * not the table owner  (owners bypass RLS unless FORCE is set)
--   * NOBYPASSRLS          (superusers and bypassrls roles ignore policies)
-- Change the password in production and keep it in DATABASE_URL only.
-- ---------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'pragya_app') THEN
    CREATE ROLE pragya_app LOGIN PASSWORD 'change_me_in_production' NOBYPASSRLS;
  END IF;
END
$$;

-- ---------------------------------------------------------------------
-- tenants — global lookup. No RLS: the app must resolve slug -> id
-- BEFORE it knows which tenant it is serving.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenants (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]{2,32}$'),
  display_name_hi text NOT NULL,
  display_name_en text NOT NULL,
  city_hi         text NOT NULL DEFAULT '',
  city_en         text NOT NULL DEFAULT '',
  whatsapp_number text NOT NULL DEFAULT '',
  admin_email     text NOT NULL DEFAULT '',
  config          jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Without USAGE on the schema the app role cannot see the tables at all,
-- which looks like "RLS returned nothing" rather than a permissions bug.
GRANT USAGE ON SCHEMA public TO pragya_app;
GRANT SELECT ON tenants TO pragya_app;

-- ---------------------------------------------------------------------
-- users — one or more admins per tenant
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id     uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email         text NOT NULL,
  password_hash text NOT NULL,
  role          text NOT NULL DEFAULT 'OWNER' CHECK (role IN ('OWNER', 'STAFF')),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, email)
);
CREATE INDEX IF NOT EXISTS users_tenant_idx ON users (tenant_id);

-- ---------------------------------------------------------------------
-- tenant_modules — per-school feature switches (the module registry)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tenant_modules (
  tenant_id  uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  module_id  text NOT NULL,
  enabled    boolean NOT NULL DEFAULT false,
  config     jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, module_id)
);

-- ---------------------------------------------------------------------
-- enq_leads — the enquiry module's data
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS enq_leads (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id      uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  reference_no   text NOT NULL,
  student_name   text NOT NULL,
  parent_name    text NOT NULL DEFAULT '',
  phone          text NOT NULL,
  class_name     text NOT NULL DEFAULT '',
  message        text NOT NULL DEFAULT '',
  source         text NOT NULL DEFAULT 'website'
                 CHECK (source IN ('website', 'whatsapp', 'walkin', 'phone')),
  status         text NOT NULL DEFAULT 'NEW'
                 CHECK (status IN ('NEW', 'CONTACTED', 'VISITED', 'ADMITTED', 'LOST')),
  notes          text NOT NULL DEFAULT '',
  whatsapp_sent  boolean NOT NULL DEFAULT false,
  whatsapp_error text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, reference_no)
);
CREATE INDEX IF NOT EXISTS enq_leads_tenant_created_idx ON enq_leads (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS enq_leads_tenant_status_idx  ON enq_leads (tenant_id, status);
CREATE INDEX IF NOT EXISTS enq_leads_tenant_phone_idx   ON enq_leads (tenant_id, phone);
CREATE INDEX IF NOT EXISTS enq_leads_tenant_class_idx   ON enq_leads (tenant_id, class_name);

-- ---------------------------------------------------------------------
-- Row Level Security
--
-- ENABLE turns policies on; FORCE makes them apply to the table owner too.
-- current_setting('app.tenant_id', true) returns NULL when the setting is
-- absent, and `NULL = <anything>` is NULL — never true. So a query that
-- forgets to set the tenant returns ZERO rows, never every tenant's rows.
-- That is the fail-closed property this whole design rests on.
-- ---------------------------------------------------------------------
ALTER TABLE users          ENABLE ROW LEVEL SECURITY;
ALTER TABLE users          FORCE  ROW LEVEL SECURITY;
ALTER TABLE tenant_modules ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_modules FORCE  ROW LEVEL SECURITY;
ALTER TABLE enq_leads      ENABLE ROW LEVEL SECURITY;
ALTER TABLE enq_leads      FORCE  ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON users;
CREATE POLICY tenant_isolation ON users
  FOR ALL TO pragya_app
  USING      (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

DROP POLICY IF EXISTS tenant_isolation ON tenant_modules;
CREATE POLICY tenant_isolation ON tenant_modules
  FOR ALL TO pragya_app
  USING      (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

DROP POLICY IF EXISTS tenant_isolation ON enq_leads;
CREATE POLICY tenant_isolation ON enq_leads
  FOR ALL TO pragya_app
  USING      (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON users, tenant_modules, enq_leads TO pragya_app;

-- ---------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tenants_updated_at ON tenants;
CREATE TRIGGER tenants_updated_at BEFORE UPDATE ON tenants
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS users_updated_at ON users;
CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS tenant_modules_updated_at ON tenant_modules;
CREATE TRIGGER tenant_modules_updated_at BEFORE UPDATE ON tenant_modules
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS enq_leads_updated_at ON enq_leads;
CREATE TRIGGER enq_leads_updated_at BEFORE UPDATE ON enq_leads
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
