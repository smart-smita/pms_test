-- Migration 161: Granular RBAC Permissions & Multi-Company Data Isolation
-- Forward-only, idempotent migration. Preserves all existing records.

-- 1. Add company_id to core entity tables for strict multi-tenant isolation
ALTER TABLE projects ADD COLUMN IF NOT EXISTS company_id INT NULL AFTER project_id;
ALTER TABLE projects ADD INDEX IF NOT EXISTS idx_projects_company_id (company_id);

ALTER TABLE customers ADD COLUMN IF NOT EXISTS company_id INT NULL AFTER customer_id;
ALTER TABLE customers ADD INDEX IF NOT EXISTS idx_customers_company_id (company_id);

ALTER TABLE vendors ADD COLUMN IF NOT EXISTS company_id INT NULL AFTER vendor_id;
ALTER TABLE vendors ADD INDEX IF NOT EXISTS idx_vendors_company_id (company_id);

ALTER TABLE quotations ADD COLUMN IF NOT EXISTS company_id INT NULL AFTER quotation_id;
ALTER TABLE quotations ADD INDEX IF NOT EXISTS idx_quotations_company_id (company_id);

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS company_id INT NULL;
ALTER TABLE audit_logs ADD INDEX IF NOT EXISTS idx_audit_company_id (company_id);

-- 2. Extend roles table for optional company-scoped roles and metadata
ALTER TABLE roles ADD COLUMN IF NOT EXISTS company_id INT NULL;
ALTER TABLE roles ADD COLUMN IF NOT EXISTS is_system TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE roles ADD COLUMN IF NOT EXISTS description VARCHAR(255) NULL;

-- 3. Backfill company_id from default company_profiles where NULL
SET @default_company_id := (
  SELECT profile_id FROM company_profiles ORDER BY is_default DESC, profile_id ASC LIMIT 1
);

UPDATE projects SET company_id = @default_company_id WHERE company_id IS NULL AND @default_company_id IS NOT NULL;
UPDATE customers SET company_id = @default_company_id WHERE company_id IS NULL AND @default_company_id IS NOT NULL;
UPDATE vendors SET company_id = @default_company_id WHERE company_id IS NULL AND @default_company_id IS NOT NULL;
UPDATE quotations SET company_id = @default_company_id WHERE company_id IS NULL AND @default_company_id IS NOT NULL;
UPDATE employees e
JOIN roles r ON e.role_id = r.role_id
SET e.company_id = @default_company_id
WHERE e.company_id IS NULL
  AND @default_company_id IS NOT NULL
  AND LOWER(r.role_name) NOT IN ('super admin', 'superadmin');

-- 4. Seed missing legacy permissions referenced by existing routes + all granular RBAC permissions
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
  -- Legacy compatibility gaps
  ('wbs', 'view', 'wbs_view'),
  ('wbs', 'create', 'wbs_create'),
  ('wbs', 'update', 'wbs_update'),
  ('wbs', 'delete', 'wbs_delete'),
  ('masters', 'manage', 'masters_manage'),
  ('profile', 'update', 'profile_update'),

  -- General
  ('dashboard', 'view', 'dashboard.view'),
  ('project', 'view', 'project.view'),
  ('project', 'create', 'project.create'),
  ('project', 'edit', 'project.edit'),
  ('project', 'delete', 'project.delete'),
  ('project', 'assign', 'project.assign'),

  -- Users & Company
  ('company', 'view', 'company.view'),
  ('company', 'manage', 'company.manage'),
  ('user', 'view', 'user.view'),
  ('user', 'create', 'user.create'),
  ('user', 'edit', 'user.edit'),
  ('user', 'deactivate', 'user.deactivate'),
  ('role', 'manage', 'role.manage'),
  ('permission', 'manage', 'permission.manage'),

  -- Quotation & Execution
  ('quotation', 'view', 'quotation.view'),
  ('quotation', 'create', 'quotation.create'),
  ('quotation', 'edit', 'quotation.edit'),
  ('quotation', 'approve', 'quotation.approve'),
  ('planning', 'manage', 'planning.manage'),
  ('task', 'view', 'task.view'),
  ('task', 'create', 'task.create'),
  ('task', 'assign', 'task.assign'),
  ('task', 'update', 'task.update'),
  ('discipline', 'progress_update', 'discipline.progress.update'),

  -- Vendor Financials
  ('vendor_invoice', 'view', 'vendor_invoice.view'),
  ('vendor_invoice', 'create', 'vendor_invoice.create'),
  ('vendor_invoice', 'approve', 'vendor_invoice.approve'),
  ('vendor_payment', 'view', 'vendor_payment.view'),
  ('vendor_payment', 'record', 'vendor_payment.record'),
  ('vendor_receipt', 'view', 'vendor_receipt.view'),
  ('vendor_receipt', 'generate', 'vendor_receipt.generate'),
  ('vendor_pnl', 'view', 'vendor_pnl.view'),
  ('vendor_pnl', 'export', 'vendor_pnl.export'),

  -- Customer Financials
  ('customer_slab', 'view', 'customer_slab.view'),
  ('customer_slab', 'manage', 'customer_slab.manage'),
  ('customer_demand', 'view', 'customer_demand.view'),
  ('customer_demand', 'create', 'customer_demand.create'),
  ('customer_invoice', 'view', 'customer_invoice.view'),
  ('customer_invoice', 'create', 'customer_invoice.create'),
  ('customer_receipt', 'view', 'customer_receipt.view'),
  ('customer_receipt', 'record', 'customer_receipt.record'),

  -- Attendance & HR
  ('attendance', 'punch', 'attendance.punch'),
  ('attendance', 'view_own', 'attendance.view_own'),
  ('attendance', 'view_team', 'attendance.view_team'),
  ('attendance', 'view_company', 'attendance.view_company'),
  ('attendance', 'correct', 'attendance.correct'),
  ('attendance', 'approve', 'attendance.approve'),
  ('attendance', 'settings_manage', 'attendance.settings.manage'),
  ('attendance', 'gps_view', 'attendance.gps.view'),

  -- Reports & Masters
  ('report', 'view', 'report.view'),
  ('report', 'export', 'report.export'),
  ('master', 'view', 'master.view'),
  ('master', 'manage', 'master.manage'),
  ('company_settings', 'manage', 'company_settings.manage'),
  ('global_settings', 'manage', 'global_settings.manage');

-- 5. Assign default permissions to Super Admin (all permissions)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('super admin', 'superadmin');

-- 6. Assign default permissions to Admin (all except global_settings.manage and company.manage)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) = 'admin'
  AND p.permission_code NOT IN ('global_settings.manage', 'company.manage', 'settings_manage');

-- 7. Assign default permissions to Manager & Project Manager
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('manager', 'project manager')
  AND p.permission_code IN (
    'dashboard.view',
    'project.view', 'project.edit', 'project.assign',
    'projects_view', 'projects_update',
    'customers_view', 'vendors_view',
    'quotation.view', 'quotations_view',
    'planning.manage', 'planning_view', 'planning_manage',
    'task.view', 'task.create', 'task.assign', 'task.update',
    'tasks_view', 'tasks_create', 'tasks_update', 'tasks_assign',
    'discipline.progress.update', 'disciplines_view',
    'timesheets_view', 'timesheets_create', 'timesheets_update',
    'materials_view', 'labours_view', 'labour_work_logs_view', 'labour_work_logs_create',
    'site_surveys_view', 'site_surveys_create', 'site_surveys_update', 'site_surveys_verify',
    'attendance.punch', 'attendance.view_own', 'attendance.view_team', 'attendance.correct', 'attendance.approve', 'attendance.gps.view',
    'attendance_view', 'attendance_create', 'attendance_update',
    'report.view', 'reports_view',
    'documents_view', 'documents_upload',
    'profile_update',
    'wbs_view'
  );

-- 8. Assign default permissions to Employee / Site Engineer / Store Keeper
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('employee', 'site engineer', 'store keeper')
  AND p.permission_code IN (
    'dashboard.view',
    'project.view', 'projects_view',
    'task.view', 'task.update', 'tasks_view', 'tasks_update',
    'discipline.progress.update',
    'timesheets_view', 'timesheets_create',
    'materials_view', 'labours_view', 'labour_work_logs_view', 'labour_work_logs_create',
    'site_surveys_view', 'site_surveys_create',
    'attendance.punch', 'attendance.view_own', 'attendance.correct',
    'attendance_view', 'attendance_create',
    'documents_view', 'documents_upload',
    'profile_update'
  );

