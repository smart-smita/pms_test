-- =====================================================================
-- Migration 119: Seed International Multi-Module Demo Data
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Ensure countries exist
INSERT IGNORE INTO countries (country_id, country_code, country_name, currency_code, currency_symbol, phone_code, tax_id_label, date_format, number_format, unit_system)
VALUES 
(1, 'IN', 'India', 'INR', '₹', '+91', 'GSTIN', 'DD/MM/YYYY', 'lakh_crore', 'metric'),
(2, 'US', 'United States', 'USD', '$', '+1', 'EIN', 'MM/DD/YYYY', 'international', 'imperial'),
(3, 'GB', 'United Kingdom', 'GBP', '£', '+44', 'VAT Reg', 'DD/MM/YYYY', 'international', 'metric'),
(4, 'AE', 'United Arab Emirates', 'AED', 'AED', '+971', 'TRN', 'DD/MM/YYYY', 'international', 'metric');

-- 2. Seed Demo Customers
INSERT INTO customers (customer_name, customer_code, email, contact_number, country_id, status)
SELECT 'Global Tech Solutions LLC', 'CUST-USA-01', 'finance@globaltech.us', '+1-555-0192', 2, 1
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE customer_code = 'CUST-USA-01');

INSERT INTO customers (customer_name, customer_code, email, contact_number, country_id, status)
SELECT 'Apex Infrastructure UK Ltd', 'CUST-GBR-01', 'accounts@apexuk.co.uk', '+44-20-7946', 3, 1
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE customer_code = 'CUST-GBR-01');

INSERT INTO customers (customer_name, customer_code, email, contact_number, country_id, status)
SELECT 'Al-Noor Developments PJSC', 'CUST-UAE-01', 'billing@alnoor.ae', '+971-4-3123', 4, 1
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE customer_code = 'CUST-UAE-01');

INSERT INTO customers (customer_name, customer_code, email, contact_number, country_id, status)
SELECT 'Bharat Infra Enterprises', 'CUST-IND-01', 'accounts@bharatinfra.in', '+91-9876543210', 1, 1
WHERE NOT EXISTS (SELECT 1 FROM customers WHERE customer_code = 'CUST-IND-01');

-- 3. Seed Demo Projects with Country & Base Currencies
SET @cust_us = (SELECT customer_id FROM customers WHERE customer_code = 'CUST-USA-01' LIMIT 1);
SET @cust_uk = (SELECT customer_id FROM customers WHERE customer_code = 'CUST-GBR-01' LIMIT 1);
SET @cust_ae = (SELECT customer_id FROM customers WHERE customer_code = 'CUST-UAE-01' LIMIT 1);
SET @cust_in = (SELECT customer_id FROM customers WHERE customer_code = 'CUST-IND-01' LIMIT 1);

INSERT INTO projects (project_name, project_code, customer_id, budget_amount, country_id, currency_id, status)
SELECT 'Silicon Valley Tech Hub', 'PROJ-US-001', @cust_us, 500000.00, 2, 2, 'active'
WHERE NOT EXISTS (SELECT 1 FROM projects WHERE project_code = 'PROJ-US-001');

INSERT INTO projects (project_name, project_code, customer_id, budget_amount, country_id, currency_id, status)
SELECT 'London Victoria Mixed-Use', 'PROJ-UK-001', @cust_uk, 350000.00, 3, 3, 'active'
WHERE NOT EXISTS (SELECT 1 FROM projects WHERE project_code = 'PROJ-UK-001');

INSERT INTO projects (project_name, project_code, customer_id, budget_amount, country_id, currency_id, status)
SELECT 'Dubai Marina Highrise', 'PROJ-UAE-001', @cust_ae, 1200000.00, 4, 4, 'active'
WHERE NOT EXISTS (SELECT 1 FROM projects WHERE project_code = 'PROJ-UAE-001');

INSERT INTO projects (project_name, project_code, customer_id, budget_amount, country_id, currency_id, status)
SELECT 'Mumbai Commercial Tower', 'PROJ-IND-001', @cust_in, 25000000.00, 1, 1, 'active'
WHERE NOT EXISTS (SELECT 1 FROM projects WHERE project_code = 'PROJ-IND-001');

-- 4. Seed Standard Quotation Templates
INSERT INTO quotation_templates (template_name, layout_type, status)
SELECT 'Commercial Fit-Out Standard Template', 'standard', 1
WHERE NOT EXISTS (SELECT 1 FROM quotation_templates WHERE template_name = 'Commercial Fit-Out Standard Template');

SET @tmpl_id = (SELECT template_id FROM quotation_templates WHERE template_name = 'Commercial Fit-Out Standard Template' LIMIT 1);

INSERT INTO discipline_template_items (template_id, discipline_name, item_name, description, unit, default_rate)
SELECT @tmpl_id, 'Civil & Structure', 'Reinforced Concrete Columns', 'Grade 40 structural concrete', 'sqm', 120.00
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_items WHERE template_id = @tmpl_id AND item_name = 'Reinforced Concrete Columns');

INSERT INTO discipline_template_items (template_id, discipline_name, item_name, description, unit, default_rate)
SELECT @tmpl_id, 'Electrical & Lighting', 'LED Troffer Panel 600x600', '40W Daylight recess fixtures', 'pcs', 45.00
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_items WHERE template_id = @tmpl_id AND item_name = 'LED Troffer Panel 600x600');

INSERT INTO discipline_template_items (template_id, discipline_name, item_name, description, unit, default_rate)
SELECT @tmpl_id, 'HVAC & Plumbing', 'Ductwork & Diffusers', 'Galvanized spiral ducting', 'rft', 30.00
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_items WHERE template_id = @tmpl_id AND item_name = 'Ductwork & Diffusers');
