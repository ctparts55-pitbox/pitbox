#!/bin/bash
set -e

# Пароль приложения передаётся через переменную окружения
APP_PASSWORD="${PITBOX_APP_PASSWORD:-changeme}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<-EOSQL

-- Расширения
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================
-- Ограниченный пользователь для приложения
-- ============================================
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'pitbox_app') THEN
    CREATE ROLE pitbox_app WITH LOGIN PASSWORD '${APP_PASSWORD}';
  END IF;
END
\$\$;

GRANT USAGE ON SCHEMA public TO pitbox_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO pitbox_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO pitbox_app;

-- ============================================
-- Таблицы: глобальные
-- ============================================

CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone           VARCHAR(20) UNIQUE NOT NULL,
  phone_verified  BOOLEAN DEFAULT false,
  password_hash   VARCHAR(255),
  first_name      VARCHAR(100),
  last_name       VARCHAR(100),
  patronymic      VARCHAR(100),
  avatar_url      TEXT,
  last_login_at   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE TABLE subscription_plans (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            VARCHAR(100) NOT NULL,
  code            VARCHAR(50) UNIQUE NOT NULL,
  price_monthly   DECIMAL(10,2) NOT NULL,
  price_yearly    DECIMAL(10,2) NOT NULL,
  max_branches    INT NOT NULL DEFAULT 1,
  max_employees   INT NOT NULL DEFAULT 12,
  features        JSONB DEFAULT '{}',
  is_active       BOOLEAN DEFAULT true
);

INSERT INTO subscription_plans (name, code, price_monthly, price_yearly, max_branches, max_employees)
VALUES
  ('Базовый',      'basic',    649,   5990,  1, 12),
  ('Расширенный',  'extended', 1200,  12900, 2, -1);

-- ============================================
-- Таблицы: тенантные
-- ============================================

CREATE TABLE organizations (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name            VARCHAR(255) NOT NULL,
  slug            VARCHAR(100) UNIQUE NOT NULL,
  inn             VARCHAR(12),
  owner_type      VARCHAR(10) CHECK (owner_type IN ('solo','team')) DEFAULT 'solo',
  phone           VARCHAR(20),
  email           VARCHAR(255),
  address         TEXT,
  city            VARCHAR(100),
  logo_url        TEXT,
  stamp_url       TEXT,
  sms_ru_api_key  VARCHAR(255),
  legal_name      TEXT,
  legal_details   JSONB DEFAULT '{}',
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now(),
  deleted_at      TIMESTAMPTZ
);

CREATE TABLE branches (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id   UUID NOT NULL REFERENCES organizations(id),
  name              VARCHAR(255) NOT NULL,
  address           TEXT,
  phone             VARCHAR(20),
  is_main           BOOLEAN DEFAULT true,
  working_hours     JSONB DEFAULT '{}',
  slot_duration_min INT DEFAULT 60,
  max_parallel_slots INT DEFAULT 2,
  created_at        TIMESTAMPTZ DEFAULT now(),
  deleted_at        TIMESTAMPTZ
);

CREATE TABLE organization_members (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           UUID NOT NULL REFERENCES users(id),
  organization_id   UUID NOT NULL REFERENCES organizations(id),
  branch_id         UUID REFERENCES branches(id),
  role              VARCHAR(20) NOT NULL CHECK (role IN ('OWNER','ADMIN','MECHANIC','CLIENT')),
  is_active         BOOLEAN DEFAULT true,
  joined_at         TIMESTAMPTZ DEFAULT now(),
  invited_by        UUID REFERENCES users(id),
  deleted_at        TIMESTAMPTZ,
  UNIQUE(user_id, organization_id, role)
);

CREATE TABLE trial_registrations (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone             VARCHAR(20) UNIQUE NOT NULL,
  used_at           TIMESTAMPTZ DEFAULT now(),
  organization_id   UUID REFERENCES organizations(id)
);

CREATE TABLE subscriptions (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id       UUID UNIQUE NOT NULL REFERENCES organizations(id),
  plan_id               UUID NOT NULL REFERENCES subscription_plans(id),
  status                VARCHAR(20) DEFAULT 'trial'
                          CHECK (status IN ('trial','active','past_due','frozen','cancelled')),
  trial_started_at      TIMESTAMPTZ,
  trial_ends_at         TIMESTAMPTZ,
  current_period_start  TIMESTAMPTZ,
  current_period_end    TIMESTAMPTZ,
  billing_cycle         VARCHAR(10) CHECK (billing_cycle IN ('monthly','yearly')),
  cancel_requested_at   TIMESTAMPTZ,
  frozen_at             TIMESTAMPTZ,
  auto_delete_at        TIMESTAMPTZ,
  created_at            TIMESTAMPTZ DEFAULT now(),
  updated_at            TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE org_settings (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id       UUID UNIQUE NOT NULL REFERENCES organizations(id),
  timezone              VARCHAR(50) DEFAULT 'Asia/Omsk',
  currency              VARCHAR(3) DEFAULT 'RUB',
  working_days          JSONB DEFAULT '["mon","tue","wed","thu","fri","sat"]',
  working_hours_from    TIME DEFAULT '09:00',
  working_hours_to      TIME DEFAULT '19:00',
  appointment_slot_min  INT DEFAULT 60,
  max_photos_per_phase  INT DEFAULT 5,
  auto_remind_days      INT DEFAULT 180,
  auto_remind_mileage   INT DEFAULT 10000,
  sms_new_appointment   BOOLEAN DEFAULT true,
  sms_car_ready         BOOLEAN DEFAULT true,
  sms_reminder          BOOLEAN DEFAULT true,
  onboarding_completed  BOOLEAN DEFAULT false,
  created_at            TIMESTAMPTZ DEFAULT now(),
  updated_at            TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE audit_log (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  organization_id   UUID REFERENCES organizations(id),
  user_id           UUID REFERENCES users(id),
  action            VARCHAR(50) NOT NULL,
  entity_type       VARCHAR(50),
  entity_id         UUID,
  changes           JSONB DEFAULT '{}',
  ip_address        VARCHAR(45),
  user_agent        TEXT,
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- ============================================
-- RLS
-- ============================================

ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE branches FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON branches
  USING (organization_id = current_setting('app.current_org_id', true)::uuid);

ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON organization_members
  USING (organization_id = current_setting('app.current_org_id', true)::uuid);

ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON subscriptions
  USING (organization_id = current_setting('app.current_org_id', true)::uuid);

ALTER TABLE org_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE org_settings FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON org_settings
  USING (organization_id = current_setting('app.current_org_id', true)::uuid);

ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_tenant ON audit_log
  USING (
    organization_id IS NULL
    OR organization_id = current_setting('app.current_org_id', true)::uuid
  );

-- ============================================
-- Права + индексы
-- ============================================
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO pitbox_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO pitbox_app;

CREATE INDEX idx_org_members_user ON organization_members(user_id);
CREATE INDEX idx_org_members_org  ON organization_members(organization_id);
CREATE INDEX idx_branches_org     ON branches(organization_id);
CREATE INDEX idx_audit_org        ON audit_log(organization_id);
CREATE INDEX idx_audit_created    ON audit_log(created_at);
CREATE INDEX idx_users_phone      ON users(phone);

EOSQL
