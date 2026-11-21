-- Migration 122: Three Work Categories & Installation Settings
-- Idempotent & Forward-Only

-- 1. Ensure system_settings table exists
CREATE TABLE IF NOT EXISTS system_settings (
  setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
  setting_value TEXT NOT NULL,
  setting_group VARCHAR(50) NOT NULL DEFAULT 'general',
  description VARCHAR(255) NULL,
  updated_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Seed the 3 independent Work Category settings (default all 1/enabled)
INSERT INTO system_settings (setting_key, setting_value, setting_group, description)
VALUES 
  ('is_labour_enabled', '1', 'project_configuration', 'Enable Labour work category (workforce, timesheets, wages, labour quotations)'),
  ('is_material_enabled', '1', 'project_configuration', 'Enable Materials work category (procurement, stock, POs, material quotations)'),
  ('is_discipline_enabled', '1', 'project_configuration', 'Enable Discipline work category (discipline templates, slabs, milestone billing)')
ON DUPLICATE KEY UPDATE 
  setting_group = VALUES(setting_group),
  description = VALUES(description);

-- 3. Seed email & SMTP installation settings if missing
INSERT IGNORE INTO system_settings (setting_key, setting_value, setting_group, description)
VALUES
  ('smtp_host', 'smtp.ethereal.email', 'email_configuration', 'SMTP Outgoing Host Server'),
  ('smtp_port', '587', 'email_configuration', 'SMTP Port (587 TLS or 465 SSL)'),
  ('smtp_user', '', 'email_configuration', 'SMTP Username / Login Email'),
  ('smtp_pass', '', 'email_configuration', 'SMTP Password / App Secret'),
  ('smtp_from_email', 'noreply@pms.local', 'email_configuration', 'System Outgoing From Email Address'),
  ('cron_enabled', '1', 'system_configuration', 'Enable Automated Cron Tasks'),
  ('cron_timesheet_reminder', '0 9 * * 1', 'system_configuration', 'Cron Schedule: Weekly Timesheet Reminders'),
  ('cron_payment_reminder', '0 10 * * 1', 'system_configuration', 'Cron Schedule: Payment Slab Reminders');

