-- Migration 160: GPS-Based Punch In/Out, Geofencing, Attendance Rules, Dashboard & Corrections
-- Forward-only, idempotent migration extending attendance_logs and projects.

-- 1. Extend attendance_logs
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS company_id INT NULL AFTER employee_id;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS project_id INT NULL AFTER task_id;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS in_accuracy_meters DECIMAL(10,2) NULL AFTER in_distance_meters;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS out_accuracy_meters DECIMAL(10,2) NULL AFTER out_distance_meters;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS device_info VARCHAR(255) NULL AFTER out_status;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS break_minutes INT NOT NULL DEFAULT 0 AFTER total_working_hours;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS net_working_hours DECIMAL(6,2) NULL AFTER break_minutes;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS geofence_exception TINYINT(1) NOT NULL DEFAULT 0 AFTER net_working_hours;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS attendance_grade ENUM('present','late','early_leave','half_day','full_day','absent','weekly_off','holiday','on_leave') NOT NULL DEFAULT 'present' AFTER geofence_exception;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS approved_by INT NULL AFTER attendance_grade;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS approved_at DATETIME NULL AFTER approved_by;

ALTER TABLE attendance_logs ADD INDEX IF NOT EXISTS idx_att_company_date (company_id, attendance_date);
ALTER TABLE attendance_logs ADD INDEX IF NOT EXISTS idx_att_project_date (project_id, attendance_date);

-- 2. Extend projects for dynamic geofence rules
ALTER TABLE projects ADD COLUMN IF NOT EXISTS geofence_mandatory TINYINT(1) NOT NULL DEFAULT 0 AFTER radius_meters;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS allow_outside_attendance TINYINT(1) NOT NULL DEFAULT 1 AFTER geofence_mandatory;

-- 3. Extend employees with company_id if not present
ALTER TABLE employees ADD COLUMN IF NOT EXISTS company_id INT NULL AFTER role_id;

-- 4. Global & Company Attendance Settings
CREATE TABLE IF NOT EXISTS attendance_settings (
  setting_id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  work_start_time TIME NOT NULL DEFAULT '09:00:00',
  work_end_time TIME NOT NULL DEFAULT '18:00:00',
  late_grace_minutes INT NOT NULL DEFAULT 15,
  early_leave_grace_minutes INT NOT NULL DEFAULT 15,
  half_day_hours DECIMAL(4,2) NOT NULL DEFAULT 4.00,
  full_day_hours DECIMAL(4,2) NOT NULL DEFAULT 8.00,
  default_break_minutes INT NOT NULL DEFAULT 60,
  max_gps_accuracy_meters INT NOT NULL DEFAULT 200,
  geofence_mandatory TINYINT(1) NOT NULL DEFAULT 0,
  allow_outside_attendance TINYINT(1) NOT NULL DEFAULT 1,
  updated_by INT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_att_settings_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default global attendance settings row if empty
INSERT INTO attendance_settings (company_id, work_start_time, work_end_time, late_grace_minutes, early_leave_grace_minutes, half_day_hours, full_day_hours, default_break_minutes, max_gps_accuracy_meters)
SELECT NULL, '09:00:00', '18:00:00', 15, 15, 4.00, 8.00, 60, 200
WHERE NOT EXISTS (SELECT 1 FROM attendance_settings WHERE company_id IS NULL);

-- 5. Attendance Correction & Missed Punch Requests
CREATE TABLE IF NOT EXISTS attendance_corrections (
  correction_id INT AUTO_INCREMENT PRIMARY KEY,
  attendance_id INT NULL,
  employee_id INT NOT NULL,
  company_id INT NULL,
  project_id INT NULL,
  correction_type ENUM('missed_punch_in','missed_punch_out','time_adjustment') NOT NULL,
  requested_date DATE NOT NULL,
  requested_check_in DATETIME NULL,
  requested_check_out DATETIME NULL,
  original_check_in DATETIME NULL,
  original_check_out DATETIME NULL,
  reason TEXT NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  review_notes TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ac_emp (employee_id),
  KEY idx_ac_company_status (company_id, status),
  KEY idx_ac_att (attendance_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

