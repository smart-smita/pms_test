-- Migration 146: Labour Discipline Templates Master & Pre-seeded Trade Packages
-- Description: Creates dedicated tables for Labour Discipline Templates and seeds 4 production-grade trade packages

-- 1. Create labour_discipline_templates table
CREATE TABLE IF NOT EXISTS labour_discipline_templates (
  id INT(11) NOT NULL AUTO_INCREMENT,
  template_code VARCHAR(50) NOT NULL,
  template_name VARCHAR(150) NOT NULL,
  project_type_id INT(11) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  status TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_labour_tpl_code (template_code),
  KEY idx_labour_tpl_ptype (project_type_id),
  KEY idx_labour_tpl_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create labour_discipline_template_items table
CREATE TABLE IF NOT EXISTS labour_discipline_template_items (
  id INT(11) NOT NULL AUTO_INCREMENT,
  template_id INT(11) NOT NULL,
  discipline_id INT(11) DEFAULT NULL,
  discipline_name VARCHAR(150) NOT NULL,
  labour_id INT(11) DEFAULT NULL,
  labour_role VARCHAR(150) NOT NULL,
  labour_type VARCHAR(100) NOT NULL DEFAULT 'direct_labour',
  crew_size INT(11) NOT NULL DEFAULT 1,
  default_hours DECIMAL(10,2) NOT NULL DEFAULT 8.00,
  unit VARCHAR(30) NOT NULL DEFAULT 'Hours',
  default_rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  default_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  sort_order INT(11) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_labour_item_tpl (template_id),
  KEY idx_labour_item_disc (discipline_id),
  KEY idx_labour_item_labour (labour_id),
  CONSTRAINT fk_labour_tpl_item_tpl FOREIGN KEY (template_id) REFERENCES labour_discipline_templates (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 3. Seed Production-Grade Demo Labour Discipline Templates
-- ============================================================================

-- Template 1: Turnkey Civil & Structural Workforce Package
INSERT INTO labour_discipline_templates (template_code, template_name, project_type_id, description, status)
SELECT 'TPL-LAB-CIVIL-01', 'Turnkey Civil & Structural Workforce Package', NULL, 'Standard labour crew allocation for heavy foundation, RCC superstructure, and masonry packages', 1
WHERE NOT EXISTS (SELECT 1 FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-CIVIL-01');

SET @tpl_civil = (SELECT id FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-CIVIL-01');

-- Items for Template 1: Earthwork & Foundation
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 1, 'Civil Works', NULL, 'Heavy Machinery & Excavator Operator', 'direct_labour', 1, 80.00, 'Hours', 175.00, 14000.00, 1
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Heavy Machinery & Excavator Operator');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 1, 'Civil Works', NULL, 'Shoring & Trenching Specialist', 'direct_labour', 2, 80.00, 'Hours', 140.00, 22400.00, 2
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Shoring & Trenching Specialist');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 1, 'Civil Works', NULL, 'Excavation & Earthwork Helper', 'direct_labour', 4, 80.00, 'Hours', 80.00, 25600.00, 3
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Excavation & Earthwork Helper');

-- Items for Template 1: Reinforced Concrete Superstructure
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 7, 'Structural Steelwork', NULL, 'Senior Shuttering & Formwork Carpenter', 'direct_labour', 2, 120.00, 'Hours', 135.00, 32400.00, 4
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Senior Shuttering & Formwork Carpenter');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 7, 'Structural Steelwork', NULL, 'Senior Bar Bender & Steel Fixer', 'direct_labour', 2, 120.00, 'Hours', 125.00, 30000.00, 5
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Senior Bar Bender & Steel Fixer');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 7, 'Structural Steelwork', NULL, 'Transit Mixer & Concrete Pump Operator', 'direct_labour', 1, 100.00, 'Hours', 160.00, 16000.00, 6
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Transit Mixer & Concrete Pump Operator');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 7, 'Structural Steelwork', NULL, 'Concrete Pouring & Curing Helper', 'direct_labour', 6, 120.00, 'Hours', 80.00, 57600.00, 7
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Concrete Pouring & Curing Helper');

-- Items for Template 1: Masonry & Plastering
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 1, 'Civil Works', NULL, 'Master Brickwork & Block Mason', 'direct_labour', 3, 100.00, 'Hours', 130.00, 39000.00, 8
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Master Brickwork & Block Mason');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 1, 'Civil Works', NULL, 'Plastering & Surface Finish Artisan', 'direct_labour', 2, 80.00, 'Hours', 135.00, 21600.00, 9
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Plastering & Surface Finish Artisan');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_civil, 1, 'Civil Works', NULL, 'Mortar Mixing & Scaffolding Helper', 'direct_labour', 3, 100.00, 'Hours', 80.00, 24000.00, 10
WHERE @tpl_civil IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_civil AND labour_role = 'Mortar Mixing & Scaffolding Helper');


-- Template 2: Comprehensive MEP & Building Services Crew
INSERT INTO labour_discipline_templates (template_code, template_name, project_type_id, description, status)
SELECT 'TPL-LAB-MEP-01', 'Comprehensive MEP & Building Services Crew', NULL, 'Full mechanical, electrical, plumbing and HVAC subcontract workforce gang', 1
WHERE NOT EXISTS (SELECT 1 FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-MEP-01');

SET @tpl_mep = (SELECT id FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-MEP-01');

-- Items for Template 2: Electrical Works
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 2, 'Electrical Installation', NULL, 'Licensed Industrial & Commercial Electrician', 'contractor', 2, 100.00, 'Hours', 140.00, 28000.00, 1
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Licensed Industrial & Commercial Electrician');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 2, 'Electrical Installation', NULL, 'Conduit & Cable Pulling Wireman', 'contractor', 3, 100.00, 'Hours', 110.00, 33000.00, 2
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Conduit & Cable Pulling Wireman');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 2, 'Electrical Installation', NULL, 'Electrical Apprentice / Helper', 'contractor', 2, 100.00, 'Hours', 80.00, 16000.00, 3
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Electrical Apprentice / Helper');

-- Items for Template 2: Plumbing & Drainage
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 3, 'Plumbing & Drainage', NULL, 'Certified Master Plumber', 'contractor', 2, 80.00, 'Hours', 135.00, 21600.00, 4
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Certified Master Plumber');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 3, 'Plumbing & Drainage', NULL, 'Pipe Fitter & Pressure Test Welder', 'contractor', 2, 80.00, 'Hours', 125.00, 20000.00, 5
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Pipe Fitter & Pressure Test Welder');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 3, 'Plumbing & Drainage', NULL, 'Drainage Line & Fixture Helper', 'contractor', 2, 80.00, 'Hours', 80.00, 12800.00, 6
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Drainage Line & Fixture Helper');

-- Items for Template 2: HVAC & Air Conditioning
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 4, 'HVAC & Air Conditioning', NULL, 'HVAC Ducting & Sheet Metal Fabricator', 'contractor', 2, 80.00, 'Hours', 150.00, 24000.00, 7
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'HVAC Ducting & Sheet Metal Fabricator');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 4, 'HVAC & Air Conditioning', NULL, 'Chilled Water Pipe Welder (6G)', 'contractor', 1, 60.00, 'Hours', 160.00, 9600.00, 8
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Chilled Water Pipe Welder (6G)');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_mep, 4, 'HVAC & Air Conditioning', NULL, 'Duct Acoustic & Thermal Insulation Helper', 'contractor', 2, 80.00, 'Hours', 85.00, 13600.00, 9
WHERE @tpl_mep IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_mep AND labour_role = 'Duct Acoustic & Thermal Insulation Helper');


-- Template 3: Luxury Architectural Fit-out & Interior Joinery
INSERT INTO labour_discipline_templates (template_code, template_name, project_type_id, description, status)
SELECT 'TPL-LAB-FITOUT-01', 'Luxury Architectural Fit-out & Interior Joinery', NULL, 'High-end interior fit-out crew specializing in architectural millwork, marble, and finishes', 1
WHERE NOT EXISTS (SELECT 1 FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-FITOUT-01');

SET @tpl_fitout = (SELECT id FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-FITOUT-01');

-- Items for Template 3: Carpentry & Joinery
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_fitout, 5, 'Carpentry & Joinery', NULL, 'Master Joiner & Veneer Cabinetmaker', 'direct_labour', 2, 80.00, 'Hours', 160.00, 25600.00, 1
WHERE @tpl_fitout IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_fitout AND labour_role = 'Master Joiner & Veneer Cabinetmaker');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_fitout, 5, 'Carpentry & Joinery', NULL, 'False Ceiling & Acoustic Drywall Artisan', 'direct_labour', 2, 80.00, 'Hours', 135.00, 21600.00, 2
WHERE @tpl_fitout IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_fitout AND labour_role = 'False Ceiling & Acoustic Drywall Artisan');

-- Items for Template 3: Finishing & Tiling
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_fitout, 6, 'Interior & Exterior Finishing', NULL, 'Italian Marble & Book-Match Stone Mason', 'direct_labour', 2, 80.00, 'Hours', 145.00, 23200.00, 3
WHERE @tpl_fitout IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_fitout AND labour_role = 'Italian Marble & Book-Match Stone Mason');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_fitout, 6, 'Interior & Exterior Finishing', NULL, 'Diamond Polishing & Grouting Helper', 'direct_labour', 2, 80.00, 'Hours', 85.00, 13600.00, 4
WHERE @tpl_fitout IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_fitout AND labour_role = 'Diamond Polishing & Grouting Helper');

-- Items for Template 3: Painting & Coating
INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_fitout, 8, 'Painting & Coating', NULL, 'Airless Spray & PU Wood Polishing Specialist', 'direct_labour', 2, 60.00, 'Hours', 130.00, 15600.00, 5
WHERE @tpl_fitout IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_fitout AND labour_role = 'Airless Spray & PU Wood Polishing Specialist');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_fitout, 8, 'Painting & Coating', NULL, 'Surface Preparation & Putty Sanding Helper', 'direct_labour', 2, 60.00, 'Hours', 80.00, 9600.00, 6
WHERE @tpl_fitout IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_fitout AND labour_role = 'Surface Preparation & Putty Sanding Helper');


-- Template 4: Facilities Annual Maintenance & Overhaul Crew
INSERT INTO labour_discipline_templates (template_code, template_name, project_type_id, description, status)
SELECT 'TPL-LAB-MAINT-01', 'Facilities Annual Maintenance & Overhaul Crew', NULL, 'Dedicated multi-skilled maintenance technicians for preventive maintenance contracts', 1
WHERE NOT EXISTS (SELECT 1 FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-MAINT-01');

SET @tpl_maint = (SELECT id FROM labour_discipline_templates WHERE template_code = 'TPL-LAB-MAINT-01');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_maint, 9, 'General Maintenance', NULL, 'Lead Facilities Engineer & Inspector', 'direct_labour', 1, 160.00, 'Hours', 160.00, 25600.00, 1
WHERE @tpl_maint IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_maint AND labour_role = 'Lead Facilities Engineer & Inspector');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_maint, 9, 'General Maintenance', NULL, 'Multi-Skilled Maintenance Technician', 'direct_labour', 2, 160.00, 'Hours', 120.00, 38400.00, 2
WHERE @tpl_maint IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_maint AND labour_role = 'Multi-Skilled Maintenance Technician');

INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_id, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
SELECT @tpl_maint, 9, 'General Maintenance', NULL, 'Preventive Maintenance Routine Helper', 'direct_labour', 2, 160.00, 'Hours', 80.00, 25600.00, 3
WHERE @tpl_maint IS NOT NULL AND NOT EXISTS (SELECT 1 FROM labour_discipline_template_items WHERE template_id = @tpl_maint AND labour_role = 'Preventive Maintenance Routine Helper');


-- Record migration in schema_migrations
INSERT INTO schema_migrations (version, applied_at)
SELECT '146_labour_discipline_templates.sql', NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM schema_migrations WHERE version = '146_labour_discipline_templates.sql'
);

