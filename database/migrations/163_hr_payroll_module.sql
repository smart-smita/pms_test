-- Migration 163: Complete Employee Attendance, Payroll & HR Management Module
-- Forward-only, idempotent migration. Reuses employees, attendance_logs, attendance_settings, company_calendar, holidays, company_profiles.

-- 1. Extend employees table with HR profile, bank, tax, shift, salary & exit fields (without duplicating employee/login tables)
ALTER TABLE employees ADD COLUMN IF NOT EXISTS designation VARCHAR(120) NULL AFTER department;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS gender ENUM('male','female','other') NULL AFTER name;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS date_of_birth DATE NULL AFTER gender;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS joining_date DATE NULL AFTER date_of_birth;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS employment_type ENUM('permanent','temporary','contract','part_time') NOT NULL DEFAULT 'permanent' AFTER designation;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(120) NULL AFTER contact_number;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(40) NULL AFTER emergency_contact_name;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS work_location_id INT NULL AFTER company_id;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS shift_id INT NULL AFTER work_location_id;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS salary_structure_id INT NULL AFTER shift_id;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120) NULL AFTER hourly_rate;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(80) NULL AFTER bank_name;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS bank_ifsc_swift VARCHAR(40) NULL AFTER bank_account_number;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS tax_id_number VARCHAR(60) NULL AFTER bank_ifsc_swift;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS profile_photo VARCHAR(500) NULL AFTER tax_id_number;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS resignation_date DATE NULL AFTER status;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS exit_date DATE NULL AFTER resignation_date;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS exit_reason TEXT NULL AFTER exit_date;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS hr_status ENUM('active','inactive','resigned','terminated') NOT NULL DEFAULT 'active' AFTER status;
ALTER TABLE employees ADD COLUMN IF NOT EXISTS has_login_access TINYINT(1) NOT NULL DEFAULT 1 AFTER hr_status;

-- 2. Employee History (transfers, promotions, shift/salary changes, exit)
CREATE TABLE IF NOT EXISTS employee_history (
  history_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  company_id INT NULL,
  event_type ENUM('joined','transfer','department_change','designation_change','shift_change','salary_revision','resignation','termination','rejoined','other') NOT NULL,
  effective_date DATE NOT NULL,
  from_value VARCHAR(255) NULL,
  to_value VARCHAR(255) NULL,
  remarks TEXT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_eh_emp (employee_id),
  KEY idx_eh_comp (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. HR Shifts & Working Hours
CREATE TABLE IF NOT EXISTS hr_shifts (
  shift_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  shift_name VARCHAR(120) NOT NULL,
  shift_type ENUM('general','day','night','rotational','custom') NOT NULL DEFAULT 'general',
  start_time TIME NOT NULL DEFAULT '09:00:00',
  end_time TIME NOT NULL DEFAULT '18:00:00',
  break_minutes INT NOT NULL DEFAULT 60,
  working_days_json JSON NULL,
  weekly_off_days_json JSON NULL,
  grace_minutes INT NOT NULL DEFAULT 15,
  overtime_eligible TINYINT(1) NOT NULL DEFAULT 1,
  overtime_rate_multiplier DECIMAL(4,2) NOT NULL DEFAULT 1.50,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_hr_shifts_comp (company_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default General Shift if none exists
INSERT INTO hr_shifts (company_id, shift_name, shift_type, start_time, end_time, break_minutes, working_days_json, weekly_off_days_json, grace_minutes, overtime_eligible, overtime_rate_multiplier, status)
SELECT NULL, 'General Shift (9 AM - 6 PM)', 'general', '09:00:00', '18:00:00', 60, '[1,2,3,4,5]', '[0,6]', 15, 1, 1.50, 'active'
WHERE NOT EXISTS (SELECT 1 FROM hr_shifts WHERE is_deleted = 0 LIMIT 1);

-- 4. Leave Types, Balances & Requests
CREATE TABLE IF NOT EXISTS hr_leave_types (
  leave_type_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  leave_name VARCHAR(100) NOT NULL,
  leave_code VARCHAR(30) NOT NULL,
  is_paid TINYINT(1) NOT NULL DEFAULT 1,
  annual_allocation DECIMAL(5,2) NOT NULL DEFAULT 12.00,
  carry_forward_allowed TINYINT(1) NOT NULL DEFAULT 0,
  max_carry_forward DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  requires_document TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hlt_comp (company_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO hr_leave_types (company_id, leave_name, leave_code, is_paid, annual_allocation, carry_forward_allowed, max_carry_forward, requires_document)
SELECT NULL, 'Casual Leave', 'CL', 1, 12.00, 0, 0.00, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_leave_types WHERE leave_code = 'CL' AND company_id IS NULL);
INSERT INTO hr_leave_types (company_id, leave_name, leave_code, is_paid, annual_allocation, carry_forward_allowed, max_carry_forward, requires_document)
SELECT NULL, 'Sick Leave', 'SL', 1, 10.00, 0, 0.00, 1 WHERE NOT EXISTS (SELECT 1 FROM hr_leave_types WHERE leave_code = 'SL' AND company_id IS NULL);
INSERT INTO hr_leave_types (company_id, leave_name, leave_code, is_paid, annual_allocation, carry_forward_allowed, max_carry_forward, requires_document)
SELECT NULL, 'Earned Leave', 'EL', 1, 15.00, 1, 15.00, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_leave_types WHERE leave_code = 'EL' AND company_id IS NULL);
INSERT INTO hr_leave_types (company_id, leave_name, leave_code, is_paid, annual_allocation, carry_forward_allowed, max_carry_forward, requires_document)
SELECT NULL, 'Paid Leave', 'PL', 1, 15.00, 0, 0.00, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_leave_types WHERE leave_code = 'PL' AND company_id IS NULL);
INSERT INTO hr_leave_types (company_id, leave_name, leave_code, is_paid, annual_allocation, carry_forward_allowed, max_carry_forward, requires_document)
SELECT NULL, 'Unpaid Leave', 'LWP', 0, 0.00, 0, 0.00, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_leave_types WHERE leave_code = 'LWP' AND company_id IS NULL);

CREATE TABLE IF NOT EXISTS hr_leave_balances (
  balance_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  company_id INT NULL,
  leave_type_id INT NOT NULL,
  leave_year INT NOT NULL,
  allocated_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  carry_forward_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  used_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  remaining_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hlb_emp_type_yr (employee_id, leave_type_id, leave_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_leave_requests (
  leave_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  company_id INT NULL,
  leave_type_id INT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  total_days DECIMAL(5,2) NOT NULL DEFAULT 1.00,
  reason TEXT NOT NULL,
  document_path VARCHAR(500) NULL,
  status ENUM('pending','manager_approved','approved','rejected','cancelled') NOT NULL DEFAULT 'pending',
  manager_reviewed_by INT NULL,
  manager_reviewed_at DATETIME NULL,
  manager_comments TEXT NULL,
  admin_approved_by INT NULL,
  admin_approved_at DATETIME NULL,
  admin_comments TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_hlr_emp (employee_id, status),
  KEY idx_hlr_comp (company_id, status),
  KEY idx_hlr_dates (start_date, end_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Salary Components, Salary Structures & Employee Salary Assignments
CREATE TABLE IF NOT EXISTS hr_salary_components (
  component_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  component_name VARCHAR(120) NOT NULL,
  component_code VARCHAR(40) NOT NULL,
  component_type ENUM('earning','deduction') NOT NULL,
  calc_type ENUM('fixed','percentage_of_basic','percentage_of_gross','hourly','daily') NOT NULL DEFAULT 'fixed',
  default_value DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  is_statutory TINYINT(1) NOT NULL DEFAULT 0,
  is_taxable TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hsc_comp (company_id, component_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Basic Salary', 'BASIC', 'earning', 'percentage_of_gross', 50.00, 0, 1 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'BASIC' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'House Rent Allowance', 'HRA', 'earning', 'percentage_of_basic', 40.00, 0, 1 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'HRA' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Conveyance Allowance', 'CONV', 'earning', 'fixed', 0.00, 0, 1 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'CONV' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Medical Allowance', 'MED', 'earning', 'fixed', 0.00, 0, 1 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'MED' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Special Allowance', 'SPECIAL', 'earning', 'fixed', 0.00, 0, 1 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'SPECIAL' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Provident Fund', 'PF', 'deduction', 'percentage_of_basic', 0.00, 1, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'PF' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Professional Tax', 'PT', 'deduction', 'fixed', 0.00, 1, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'PT' AND company_id IS NULL);
INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
SELECT NULL, 'Income Tax / TDS', 'TDS', 'deduction', 'fixed', 0.00, 1, 0 WHERE NOT EXISTS (SELECT 1 FROM hr_salary_components WHERE component_code = 'TDS' AND company_id IS NULL);

CREATE TABLE IF NOT EXISTS hr_salary_structures (
  structure_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  structure_name VARCHAR(150) NOT NULL,
  pay_basis ENUM('monthly','daily','hourly','fixed_contract') NOT NULL DEFAULT 'monthly',
  currency_code VARCHAR(16) NOT NULL DEFAULT 'AED',
  country_id INT NULL,
  effective_date DATE NULL,
  description TEXT NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_hss_comp (company_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_salary_structure_items (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  structure_id INT NOT NULL,
  component_id INT NOT NULL,
  calc_type ENUM('fixed','percentage_of_basic','percentage_of_gross','hourly','daily') NOT NULL DEFAULT 'fixed',
  amount_or_percent DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  KEY idx_hssi_struct (structure_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_employee_salary_assignments (
  assignment_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  company_id INT NULL,
  structure_id INT NOT NULL,
  pay_basis ENUM('monthly','daily','hourly','fixed_contract') NOT NULL DEFAULT 'monthly',
  base_salary DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  currency_code VARCHAR(16) NOT NULL DEFAULT 'AED',
  effective_from DATE NOT NULL,
  effective_to DATE NULL,
  is_current TINYINT(1) NOT NULL DEFAULT 1,
  remarks TEXT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hesa_emp (employee_id, is_current)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Salary Advances & Recoveries
CREATE TABLE IF NOT EXISTS hr_salary_advances (
  advance_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  company_id INT NULL,
  advance_date DATE NOT NULL,
  advance_amount DECIMAL(14,2) NOT NULL,
  reason TEXT NOT NULL,
  recovery_method ENUM('full','installments','partial') NOT NULL DEFAULT 'installments',
  num_installments INT NOT NULL DEFAULT 1,
  monthly_recovery_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  recovered_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  outstanding_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status ENUM('pending','manager_approved','approved','disbursed','settled','rejected','cancelled') NOT NULL DEFAULT 'pending',
  manager_reviewed_by INT NULL,
  manager_reviewed_at DATETIME NULL,
  admin_approved_by INT NULL,
  admin_approved_at DATETIME NULL,
  remarks TEXT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_hsa_emp (employee_id, status),
  KEY idx_hsa_comp (company_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_advance_recoveries (
  recovery_id INT AUTO_INCREMENT PRIMARY KEY,
  advance_id INT NOT NULL,
  payroll_item_id INT NULL,
  employee_id INT NOT NULL,
  recovery_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  recovery_type ENUM('payroll_deduction','manual_settlement') NOT NULL DEFAULT 'payroll_deduction',
  remarks TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_har_adv_payroll (advance_id, payroll_item_id),
  KEY idx_har_emp (employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Monthly Payroll Runs, Payroll Items & Salary Payments
CREATE TABLE IF NOT EXISTS hr_payroll_runs (
  payroll_run_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NOT NULL,
  payroll_month INT NOT NULL,
  payroll_year INT NOT NULL,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  total_employees INT NOT NULL DEFAULT 0,
  total_gross DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  total_deductions DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  total_net DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  total_paid DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  status ENUM('draft','calculated','pending_approval','approved','paid','partially_paid','cancelled') NOT NULL DEFAULT 'draft',
  calculated_by INT NULL,
  calculated_at DATETIME NULL,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  remarks TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hpr_comp_period (company_id, payroll_month, payroll_year)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_payroll_items (
  payroll_item_id INT AUTO_INCREMENT PRIMARY KEY,
  payroll_run_id INT NOT NULL,
  company_id INT NOT NULL,
  employee_id INT NOT NULL,
  payroll_month INT NOT NULL,
  payroll_year INT NOT NULL,
  pay_basis ENUM('monthly','daily','hourly','fixed_contract') NOT NULL DEFAULT 'monthly',
  currency_code VARCHAR(16) NOT NULL DEFAULT 'AED',
  total_working_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  present_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  paid_leave_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  unpaid_leave_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  weekly_off_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  holiday_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  payable_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  worked_hours DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  overtime_hours DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  overtime_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  basic_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  allowances_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  incentives_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  other_earnings_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  unpaid_leave_deduction DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  statutory_deductions DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  advance_recovery_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  other_deductions_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  earnings_breakdown JSON NULL,
  deductions_breakdown JSON NULL,
  gross_salary DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_deductions DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  net_salary DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  payment_status ENUM('unpaid','partially_paid','paid') NOT NULL DEFAULT 'unpaid',
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  adjustment_notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hpi_comp_emp_period (company_id, employee_id, payroll_month, payroll_year),
  KEY idx_hpi_run (payroll_run_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_payroll_payments (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  payroll_run_id INT NOT NULL,
  payroll_item_id INT NOT NULL,
  employee_id INT NOT NULL,
  company_id INT NOT NULL,
  payment_date DATE NOT NULL,
  amount DECIMAL(14,2) NOT NULL,
  payment_mode VARCHAR(60) NOT NULL DEFAULT 'Bank Transfer',
  reference_number VARCHAR(120) NULL,
  remarks TEXT NULL,
  paid_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_hpp_item (payroll_item_id),
  KEY idx_hpp_emp (employee_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. HR Settings (Company/Global)
CREATE TABLE IF NOT EXISTS hr_settings (
  hr_setting_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  payroll_cycle_day INT NOT NULL DEFAULT 1,
  salary_calc_basis ENUM('calendar_days','working_days','fixed_30_days') NOT NULL DEFAULT 'calendar_days',
  unpaid_leave_deduction_enabled TINYINT(1) NOT NULL DEFAULT 1,
  overtime_enabled TINYINT(1) NOT NULL DEFAULT 1,
  overtime_multiplier DECIMAL(4,2) NOT NULL DEFAULT 1.50,
  leave_approval_flow ENUM('manager_then_admin','manager_only','admin_only') NOT NULL DEFAULT 'manager_then_admin',
  advance_approval_flow ENUM('manager_then_admin','admin_only') NOT NULL DEFAULT 'manager_then_admin',
  allow_multiple_punches TINYINT(1) NOT NULL DEFAULT 0,
  show_bank_details_on_payslip TINYINT(1) NOT NULL DEFAULT 1,
  updated_by INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_hr_settings_comp (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO hr_settings (company_id)
SELECT NULL WHERE NOT EXISTS (SELECT 1 FROM hr_settings WHERE company_id IS NULL);

-- 9. Seed Granular HR & Payroll Permissions
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
  ('hr', 'view', 'hr.view'),
  ('hr', 'dashboard_view', 'hr.dashboard.view'),
  ('hr', 'leave_view', 'hr.leave.view'),
  ('hr', 'leave_apply', 'hr.leave.apply'),
  ('hr', 'leave_approve', 'hr.leave.approve'),
  ('hr', 'shift_view', 'hr.shift.view'),
  ('hr', 'shift_manage', 'hr.shift.manage'),
  ('hr', 'salary_view', 'hr.salary.view'),
  ('hr', 'salary_manage', 'hr.salary.manage'),
  ('hr', 'payroll_view', 'hr.payroll.view'),
  ('hr', 'payroll_process', 'hr.payroll.process'),
  ('hr', 'payroll_approve', 'hr.payroll.approve'),
  ('hr', 'payroll_pay', 'hr.payroll.pay'),
  ('hr', 'advance_view', 'hr.advance.view'),
  ('hr', 'advance_request', 'hr.advance.request'),
  ('hr', 'advance_approve', 'hr.advance.approve'),
  ('hr', 'payslip_view', 'hr.payslip.view'),
  ('hr', 'payslip_download', 'hr.payslip.download'),
  ('hr', 'reports_view', 'hr.reports.view'),
  ('hr', 'settings_manage', 'hr.settings.manage');

-- Grant all HR permissions to Super Admin & Admin
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('super admin', 'superadmin', 'admin')
  AND p.module = 'hr';

-- Grant team HR permissions to Manager / Project Manager
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('manager', 'project manager')
  AND p.permission_code IN (
    'hr.view', 'hr.dashboard.view',
    'hr.leave.view', 'hr.leave.apply', 'hr.leave.approve',
    'hr.shift.view',
    'hr.advance.view', 'hr.advance.request', 'hr.advance.approve',
    'hr.payslip.view', 'hr.payslip.download',
    'hr.reports.view'
  );

-- Grant self-service HR permissions to Employee / Site Engineer / Store Keeper
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('employee', 'site engineer', 'store keeper')
  AND p.permission_code IN (
    'hr.view', 'hr.dashboard.view',
    'hr.leave.view', 'hr.leave.apply',
    'hr.shift.view',
    'hr.advance.view', 'hr.advance.request',
    'hr.payslip.view', 'hr.payslip.download'
  );

