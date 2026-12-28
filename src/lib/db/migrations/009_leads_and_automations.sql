-- 009_leads_and_automations: demo-visitor leads (kept after the 24-hour demo cleanup), admin notification rules,
-- and the outbox the admin's rules write to. Only new tables and indexes; no existing table is touched.

CREATE TABLE leads (
  id               TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  name             TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  email            TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  phone            TEXT CHECK (phone IS NULL OR length(phone) BETWEEN 7 AND 20),
  willingness      TEXT NOT NULL CHECK (willingness IN ('now','one_month','three_months','exploring')),
  marketing_consent INTEGER NOT NULL CHECK (marketing_consent IN (0,1)),
  source           TEXT NOT NULL DEFAULT 'demo' CHECK (source IN ('demo')),
  demo_user_id     TEXT,            -- NO foreign key: the lead must outlive the demo account
  created_at       TEXT NOT NULL
);
CREATE INDEX leads_created ON leads(created_at);
CREATE INDEX leads_email ON leads(email);

CREATE TABLE notification_rules (
  id             TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  name           TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  trigger        TEXT NOT NULL CHECK (trigger IN ('lead_created','manual')),
  audience       TEXT NOT NULL CHECK (audience IN ('demo_leads','registered','all_leads')),
  delay_minutes  INTEGER NOT NULL DEFAULT 0 CHECK (delay_minutes BETWEEN 0 AND 10080),
  title          TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 120),
  body           TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  enabled        INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0,1)),
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE notification_outbox (
  id             TEXT PRIMARY KEY CHECK (length(id) BETWEEN 1 AND 64),
  rule_id        TEXT REFERENCES notification_rules(id) ON DELETE SET NULL,
  recipient_kind TEXT NOT NULL CHECK (recipient_kind IN ('lead','user')),
  recipient_id   TEXT NOT NULL CHECK (length(recipient_id) BETWEEN 1 AND 64),
  channel        TEXT NOT NULL CHECK (channel IN ('in_app','email','sms')),
  title          TEXT NOT NULL,
  body           TEXT NOT NULL,
  due_at         TEXT NOT NULL,
  sent_at        TEXT,
  status         TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','cancelled'))
);
CREATE INDEX notification_outbox_due ON notification_outbox(status, due_at);

CREATE INDEX notification_outbox_rule ON notification_outbox(rule_id);
