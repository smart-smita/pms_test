-- Migration 152: Centralized System Terminology, Dynamic Phrases & Change History
-- Forward-only, idempotent

CREATE TABLE IF NOT EXISTS `system_terminology` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `terminology_key` VARCHAR(120) NOT NULL,
  `module` VARCHAR(80) NOT NULL,
  `default_label` VARCHAR(180) NOT NULL,
  `custom_label` VARCHAR(180) NULL,
  `singular_label` VARCHAR(180) NOT NULL,
  `plural_label` VARCHAR(180) NOT NULL,
  `description` TEXT NULL,
  `terminology_type` ENUM('word', 'compound', 'module') NOT NULL DEFAULT 'word',
  `is_customized` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_by` INT NULL,
  `updated_by` INT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_terminology_key` (`terminology_key`),
  INDEX `idx_terminology_module` (`module`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_phrases` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `phrase_key` VARCHAR(150) NOT NULL,
  `module` VARCHAR(80) NOT NULL,
  `default_phrase` TEXT NOT NULL,
  `custom_phrase` TEXT NULL,
  `is_customized` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_by` INT NULL,
  `updated_by` INT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_phrase_key` (`phrase_key`),
  INDEX `idx_phrase_module` (`module`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `terminology_history` (
  `history_id` INT NOT NULL AUTO_INCREMENT,
  `entity_type` ENUM('terminology', 'phrase') NOT NULL,
  `terminology_key` VARCHAR(150) NOT NULL,
  `module` VARCHAR(80) NOT NULL,
  `previous_value` TEXT NULL,
  `new_value` TEXT NULL,
  `changed_by` INT NULL,
  `changed_by_name` VARCHAR(150) NULL,
  `changed_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`history_id`),
  INDEX `idx_term_history_key` (`terminology_key`),
  INDEX `idx_term_history_at` (`changed_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed Complete Terminology Registry (50+ keys across all PMS modules)
INSERT IGNORE INTO `system_terminology` (`terminology_key`, `module`, `default_label`, `singular_label`, `plural_label`, `description`, `terminology_type`) VALUES
  -- Project Management
  ('project.project', 'Project Management', 'Project', 'Project', 'Projects', 'Primary project entity', 'word'),
  ('project.workspace', 'Project Management', 'Project Workspace', 'Project Workspace', 'Project Workspaces', 'Main project execution hub', 'module'),
  ('project.overview', 'Project Management', 'Project Overview', 'Project Overview', 'Project Overviews', 'Project summary tab', 'compound'),
  ('project.status', 'Project Management', 'Project Status', 'Project Status', 'Project Statuses', 'Lifecycle state of a project', 'compound'),
  ('project.manager', 'Project Management', 'Project Manager', 'Project Manager', 'Project Managers', 'Assigned project lead', 'compound'),
  ('project.allocation', 'Project Management', 'Project Allocation', 'Project Allocation', 'Project Allocations', 'Customer unit/lot allocation', 'compound'),

  -- Planning & Execution
  ('planning.wbs', 'Planning & Execution', 'WBS', 'WBS', 'WBS', 'Work Breakdown Structure / Discipline', 'word'),
  ('planning.discipline', 'Planning & Execution', 'Discipline', 'Discipline', 'Disciplines', 'Engineering or execution discipline', 'word'),
  ('planning.task', 'Planning & Execution', 'Task', 'Task', 'Tasks', 'Work item / activity under WBS', 'word'),
  ('planning.subtask', 'Planning & Execution', 'Subtask', 'Subtask', 'Subtasks', 'Child work item under a task', 'word'),
  ('planning.milestone', 'Planning & Execution', 'Milestone', 'Milestone', 'Milestones', 'Key deliverable checkpoint', 'word'),
  ('planning.planning', 'Planning & Execution', 'Planning', 'Planning', 'Planning', 'Project planning module', 'module'),
  ('planning.progress', 'Planning & Execution', 'Progress', 'Progress', 'Progress', 'Execution completion percentage', 'word'),
  ('planning.completion', 'Planning & Execution', 'Completion', 'Completion', 'Completions', 'Work completion status', 'word'),
  ('planning.working_hours', 'Planning & Execution', 'Working Hours', 'Working Hour', 'Working Hours', 'Logged labour or staff hours', 'compound'),
  ('planning.gantt', 'Planning & Execution', 'Gantt Chart', 'Gantt Chart', 'Gantt Charts', 'Timeline schedule chart', 'compound'),

  -- Workforce
  ('workforce.employee', 'Workforce', 'Employee', 'Employee', 'Employees', 'Internal staff / engineer', 'word'),
  ('workforce.labour', 'Workforce', 'Labour', 'Labour', 'Labours', 'Site worker / tradesperson', 'word'),
  ('workforce.contractor', 'Workforce', 'Contractor', 'Contractor', 'Contractors', 'Subcontractor / labour agency', 'word'),
  ('workforce.attendance', 'Workforce', 'Attendance', 'Attendance', 'Attendance', 'Daily check-in / check-out log', 'word'),
  ('workforce.timesheet', 'Workforce', 'Timesheet', 'Timesheet', 'Timesheets', 'Time & work log sheet', 'word'),
  ('workforce.work_log', 'Workforce', 'Work Log', 'Work Log', 'Work Logs', 'Daily execution log', 'compound'),
  ('workforce.labour_payment', 'Workforce', 'Labour Payment', 'Labour Payment', 'Labour Payments', 'Wage / labour payout', 'compound'),
  ('workforce.contractor_bill', 'Workforce', 'Contractor Bill', 'Contractor Bill', 'Contractor Bills', 'Subcontractor billing record', 'compound'),

  -- Commercial
  ('commercial.quotation', 'Commercial', 'Quotation', 'Quotation', 'Quotations', 'Commercial proposal / estimate', 'word'),
  ('commercial.quotation_item', 'Commercial', 'Quotation Item', 'Quotation Item', 'Quotation Items', 'Line item inside quotation', 'compound'),
  ('commercial.payment_terms', 'Commercial', 'Payment Terms', 'Payment Term', 'Payment Terms', 'Contractual payment schedule', 'compound'),
  ('commercial.payment_slab', 'Commercial', 'Payment Slab', 'Payment Slab', 'Payment Slabs', 'Milestone billing stage', 'compound'),
  ('commercial.demand', 'Commercial', 'Demand', 'Demand', 'Demands', 'Customer payment demand note', 'word'),
  ('commercial.invoice', 'Commercial', 'Invoice', 'Invoice', 'Invoices', 'Tax / commercial invoice', 'word'),
  ('commercial.receipt', 'Commercial', 'Receipt', 'Receipt', 'Receipts', 'Customer payment receipt voucher', 'word'),
  ('commercial.credit_note', 'Commercial', 'Credit Note', 'Credit Note', 'Credit Notes', 'Invoice adjustment / reversal note', 'compound'),
  ('commercial.outstanding', 'Commercial', 'Outstanding', 'Outstanding', 'Outstandings', 'Unpaid balance due', 'word'),
  ('commercial.collection', 'Commercial', 'Collection', 'Collection', 'Collections', 'Collected payment amount', 'word'),
  ('commercial.retention', 'Commercial', 'Retention', 'Retention', 'Retentions', 'Contractual retention holdback', 'word'),

  -- Site Management
  ('site.survey', 'Site Management', 'Site Survey', 'Site Survey', 'Site Surveys', 'Site inspection & photographic survey', 'compound'),
  ('site.inspection', 'Site Management', 'Site Inspection', 'Site Inspection', 'Site Inspections', 'On-site technical inspection', 'compound'),
  ('site.report', 'Site Management', 'Site Report', 'Site Report', 'Site Reports', 'Photographic or inspection report', 'compound'),
  ('site.location', 'Site Management', 'Site Location', 'Site Location', 'Site Locations', 'Physical site address / coordinates', 'compound'),
  ('site.photographs', 'Site Management', 'Site Photographs', 'Site Photograph', 'Site Photographs', 'Uploaded inspection images', 'compound'),
  ('site.measurements', 'Site Management', 'Measurements', 'Measurement', 'Measurements', 'Quantity & dimension readings', 'word'),

  -- Procurement
  ('procurement.material', 'Procurement', 'Material', 'Material', 'Materials', 'Construction material / item', 'word'),
  ('procurement.supplier', 'Procurement', 'Supplier', 'Supplier', 'Suppliers', 'Material supplier', 'word'),
  ('procurement.vendor', 'Procurement', 'Vendor', 'Vendor', 'Vendors', 'Registered vendor / supplier', 'word'),
  ('procurement.po', 'Procurement', 'Purchase Order', 'Purchase Order', 'Purchase Orders', 'Procurement order to vendor', 'compound'),
  ('procurement.grn', 'Procurement', 'Goods Receipt Note', 'Goods Receipt Note', 'Goods Receipt Notes', 'Material receipt note (GRN)', 'compound'),
  ('procurement.stock', 'Procurement', 'Stock', 'Stock', 'Stock', 'Inventory stock balance', 'word'),
  ('procurement.warehouse', 'Procurement', 'Warehouse', 'Warehouse', 'Warehouses', 'Material store / warehouse', 'word'),

  -- Administration
  ('admin.customer', 'Administration', 'Customer', 'Customer', 'Customers', 'Client / buyer record', 'word'),
  ('admin.company', 'Administration', 'Company', 'Company', 'Companies', 'Organization profile', 'word'),
  ('admin.branch', 'Administration', 'Branch', 'Branch', 'Branches', 'Company office / branch', 'word'),
  ('admin.location', 'Administration', 'Location', 'Location', 'Locations', 'Operational location', 'word'),
  ('admin.department', 'Administration', 'Department', 'Department', 'Departments', 'Organizational department', 'word'),
  ('admin.role', 'Administration', 'Role', 'Role', 'Roles', 'Access control role', 'word'),
  ('admin.permission', 'Administration', 'Permission', 'Permission', 'Permissions', 'Granular feature permission', 'word'),
  ('admin.user', 'Administration', 'User', 'User', 'Users', 'System user account', 'word');

-- Seed Dynamic Phrases
INSERT IGNORE INTO `system_phrases` (`phrase_key`, `module`, `default_phrase`) VALUES
  ('phrase.create_new_project', 'Project Management', 'Create New Project'),
  ('phrase.project_created_success', 'Project Management', 'Project Successfully Created'),
  ('phrase.select_wbs', 'Planning & Execution', 'Select WBS'),
  ('phrase.wbs_details', 'Planning & Execution', 'WBS Details'),
  ('phrase.wbs_management', 'Planning & Execution', 'WBS Management'),
  ('phrase.create_task', 'Planning & Execution', 'Create Task'),
  ('phrase.no_records_found', 'Administration', 'No Records Found'),
  ('phrase.generate_demand', 'Commercial', 'Generate Demand'),
  ('phrase.generate_invoice', 'Commercial', 'Generate Invoice'),
  ('phrase.record_receipt', 'Commercial', 'Record Receipt'),
  ('phrase.site_survey_report', 'Site Management', 'Site Survey Report'),
  ('phrase.photographic_report', 'Site Management', 'Photographic Report'),
  ('phrase.customer_tax_invoice', 'Commercial', 'Customer Tax Invoice'),
  ('phrase.payment_terms_slabs', 'Commercial', 'Payment Terms & Slabs'),
  ('phrase.confirm_delete', 'Administration', 'Are you sure you want to delete this record?'),
  ('phrase.saved_successfully', 'Administration', 'Saved Successfully');

-- Seed Permissions
INSERT IGNORE INTO `permissions` (`module`, `action`, `permission_code`) VALUES
  ('terminology', 'view', 'terminology_view'),
  ('terminology', 'manage', 'terminology_manage'),
  ('terminology', 'reset', 'terminology_reset');

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.role_id, p.id
FROM `roles` r
JOIN `permissions` p ON p.module = 'terminology'
WHERE r.role_name IN ('Super Admin', 'Admin');

