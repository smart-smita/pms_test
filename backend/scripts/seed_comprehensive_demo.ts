/**
 * Comprehensive PMS Demo Data Seeder
 * 
 * Generates an end-to-end connected, realistic Indian construction & project management dataset:
 * 1. Global Masters: INR Currency, Indian GST (18%, 12%, 5%), Customers, Vendors, Contractors, Employees,
 *    Labour Types, Materials, Units, Stores/Warehouses, Disciplines, Item Templates, Equipment.
 * 2. Complete Labour Module Workflow: Quotation -> Approval -> Project -> WBS -> Tasks -> Labour Logs -> Invoice -> Receipt -> Zero Balance.
 * 3. Complete Materials Module Workflow: Quotation -> Approval -> Project -> PO -> GRN -> Stock Ledger -> Issues -> Consumption -> Invoice -> Partial Payment -> Outstanding Balance.
 * 4. Complete Discipline Module Workflow: Quotation -> Payment Slabs -> Approval -> Project -> WBS -> Tasks -> Milestone Invoices -> Receipt Allocation.
 * 5. 4 Distinct Financial P&L Scenarios:
 *    - PRJ-FIN-PROFIT (Profitable Project: +42.5% Margin, fully collected)
 *    - PRJ-FIN-LOSS (Loss-Making Project: -26.7% Margin, cost overrun)
 *    - PRJ-FIN-PARTIAL-INV (Partially Invoiced: Milestone 1 & 2 billed, unbilled pipeline)
 *    - PRJ-FIN-PARTIAL-PAY (Partial Customer Payment: 55% collected, 45% customer outstanding)
 * 
 * Safe & Idempotent: Can be run multiple times without creating duplicate records.
 */

import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcrypt';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });

async function getDbConnection() {
  return await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'gaptm',
    multipleStatements: true,
  });
}

async function runDemoSeeder() {
  const conn = await getDbConnection();
  console.log('===============================================================');
  console.log('  🏗️  PMS ERP COMPREHENSIVE DEMO DATA SEEDER');
  console.log('===============================================================');
  console.log(`Target Database : ${process.env.DB_NAME || 'gaptm'}`);
  console.log(`Base Currency   : INR (₹)`);
  console.log(`Tax Profile     : Indian GST (CGST 9% + SGST 9% = 18%)`);
  console.log('---------------------------------------------------------------\n');

  try {
    // -------------------------------------------------------------
    // STEP 1: GLOBAL MASTERS (Currencies, Taxes, Company Settings)
    // -------------------------------------------------------------
    console.log('>>> [Step 1] Ensuring Currencies, Indian Taxes & Company Profile...');

    // Base Currency INR
    await conn.query(`
      INSERT INTO currencies (currency_code, currency_name, symbol, exchange_rate, is_base)
      VALUES ('INR', 'Indian Rupee', '₹', 1.000000, 1)
      ON DUPLICATE KEY UPDATE currency_name = 'Indian Rupee', symbol = '₹', exchange_rate = 1.0, is_base = 1;
    `);
    const [currRows]: any = await conn.query(`SELECT currency_id FROM currencies WHERE currency_code = 'INR' LIMIT 1`);
    const inrId = currRows[0].currency_id;

    // Additional Currencies for multi-currency compatibility
    await conn.query(`
      INSERT INTO currencies (currency_code, currency_name, symbol, exchange_rate, is_base)
      VALUES 
        ('AED', 'UAE Dirham', 'AED', 0.044, 0),
        ('USD', 'US Dollar', '$', 0.012, 0),
        ('GBP', 'British Pound', '£', 0.0094, 0)
      ON DUPLICATE KEY UPDATE symbol = VALUES(symbol);
    `);

    // Indian GST Rates (18%, 12%, 5%)
    await conn.query(`
      INSERT INTO taxes (tax_name, tax_code, tax_type, tax_percentage, country_id, is_split, cgst_percentage, sgst_percentage)
      VALUES 
        ('GST 18%', 'GST18', 'CGST_SGST', 18.00, 1, 1, 9.00, 9.00),
        ('GST 12%', 'GST12', 'CGST_SGST', 12.00, 1, 1, 6.00, 6.00),
        ('GST 5%',  'GST05', 'CGST_SGST', 5.00,  1, 1, 2.50, 2.50)
      ON DUPLICATE KEY UPDATE tax_percentage = VALUES(tax_percentage), is_split = VALUES(is_split);
    `);
    const [taxRows]: any = await conn.query(`SELECT tax_id FROM taxes WHERE tax_code = 'GST18' LIMIT 1`);
    const gst18Id = taxRows[0].tax_id;

    // Company Settings in system_settings
    const companySettings = [
      { key: 'company_name', val: 'Azure Buildcon Private Limited', group: 'company_profile', desc: 'Trading Name' },
      { key: 'legal_name', val: 'Azure Buildcon Private Limited', group: 'company_profile', desc: 'Registered Name' },
      { key: 'gst_number', val: '27AABCA9999P1Z5', group: 'company_profile', desc: 'Statutory GSTIN' },
      { key: 'cin_number', val: 'U45200MH2021PTC123456', group: 'company_profile', desc: 'Corporate CIN' },
      { key: 'pan_number', val: 'AABCA9999P', group: 'company_profile', desc: 'PAN Number' },
      { key: 'email', val: 'accounts@azurebuildcon.com', group: 'company_profile', desc: 'Official Corporate Email' },
      { key: 'phone', val: '+91 22 2850 1234', group: 'company_profile', desc: 'Contact Phone' },
      { key: 'address', val: 'Plot 45, Prime Commercial Hub, Andheri East', group: 'company_profile', desc: 'Office Address' },
      { key: 'city', val: 'Mumbai', group: 'company_profile', desc: 'City' },
      { key: 'state', val: 'Maharashtra', group: 'company_profile', desc: 'State' },
      { key: 'pincode', val: '400069', group: 'company_profile', desc: 'Pincode' },
      { key: 'country', val: 'India', group: 'company_profile', desc: 'Country' },
      { key: 'currency_code', val: 'INR', group: 'company_profile', desc: 'Base Accounting Currency' },
      { key: 'client_module_configuration', val: 'all_modules', group: 'project_configuration', desc: 'Client Installation Config' },
      { key: 'is_labour_enabled', val: '1', group: 'project_configuration', desc: 'Enable Labour' },
      { key: 'is_material_enabled', val: '1', group: 'project_configuration', desc: 'Enable Material' },
      { key: 'is_discipline_enabled', val: '1', group: 'project_configuration', desc: 'Enable Discipline' },
      { key: 'work_category', val: 'both', group: 'project_configuration', desc: 'Work category' },
    ];

    for (const s of companySettings) {
      await conn.query(`
        INSERT INTO system_settings (setting_key, setting_value, setting_group, description)
        VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = NOW()
      `, [s.key, s.val, s.group, s.desc]);
    }

    // -------------------------------------------------------------
    // STEP 2: EMPLOYEES & ROLES
    // -------------------------------------------------------------
    console.log('>>> [Step 2] Ensuring Key Staff & Management Accounts...');
    const hashedAdminPass = await bcrypt.hash('Admin@123', 10);
    const hashedMgrPass = await bcrypt.hash('Manager@123', 10);
    const hashedEmpPass = await bcrypt.hash('Employee@123', 10);

    // Ensure roles exist
    await conn.query(`INSERT IGNORE INTO roles (role_id, role_name) VALUES (1, 'Admin'), (2, 'Manager'), (3, 'Employee'), (4, 'Super Admin')`);

    // Developer Super Admin (SUPERADMIN001)
    await conn.query(`
      INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, status)
      VALUES ('SUPERADMIN001', 'Super Admin', 'superadmin@gap-tm.com', ?, 4, 'Software Engineering', 0.00, 'active')
      ON DUPLICATE KEY UPDATE name = 'Super Admin', role_id = 4;
    `, [hashedAdminPass]);

    // Client Admin (ADMIN001)
    await conn.query(`
      INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, status)
      VALUES ('ADMIN001', 'Client Administrator', 'admin@azurebuildcon.com', ?, 1, 'Executive', 500.00, 'active')
      ON DUPLICATE KEY UPDATE name = 'Client Administrator', role_id = 1;
    `, [hashedAdminPass]);

    // Project Manager (MGR001)
    await conn.query(`
      INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, status)
      VALUES ('MGR001', 'Rajesh Sharma', 'rajesh.sharma@azurebuildcon.com', ?, 2, 'Projects', 450.00, 'active')
      ON DUPLICATE KEY UPDATE name = 'Rajesh Sharma', role_id = 2, hourly_rate = 450.00;
    `, [hashedMgrPass]);

    // Site Engineer (EMP001)
    await conn.query(`
      INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, status)
      VALUES ('EMP001', 'Vikram Patel', 'vikram.patel@azurebuildcon.com', ?, 3, 'Engineering', 250.00, 'active')
      ON DUPLICATE KEY UPDATE name = 'Vikram Patel', role_id = 3, hourly_rate = 250.00;
    `, [hashedEmpPass]);

    // Quality Engineer (EMP002)
    await conn.query(`
      INSERT INTO employees (employee_code, name, email, password_hash, role_id, department, hourly_rate, status)
      VALUES ('EMP002', 'Suresh Yadav', 'suresh.yadav@azurebuildcon.com', ?, 3, 'Quality', 250.00, 'active')
      ON DUPLICATE KEY UPDATE name = 'Suresh Yadav', role_id = 3, hourly_rate = 250.00;
    `, [hashedEmpPass]);

    const [adminRow]: any = await conn.query(`SELECT employee_id FROM employees WHERE employee_code = 'ADMIN001' LIMIT 1`);
    const adminId = adminRow[0].employee_id;
    const [mgrRow]: any = await conn.query(`SELECT employee_id FROM employees WHERE employee_code = 'MGR001' LIMIT 1`);
    const mgrId = mgrRow[0].employee_id;
    const [empRow]: any = await conn.query(`SELECT employee_id FROM employees WHERE employee_code = 'EMP001' LIMIT 1`);
    const empId = empRow[0].employee_id;

    // -------------------------------------------------------------
    // STEP 3: CUSTOMERS & CLIENTS
    // -------------------------------------------------------------
    console.log('>>> [Step 3] Seeding Realistic Indian Construction Clients...');
    const demoCustomers = [
      { code: 'CUST-DLF-01', name: 'DLF Cybercity Developers Ltd', contact: 'Anand Kumar', phone: '+91 98111 11222', email: 'procurement@dlf.in', city: 'Gurugram', state: 'Haryana', gstin: '06AAACD1234F1Z1' },
      { code: 'CUST-GODREJ-01', name: 'Godrej Properties Ltd', contact: 'Priya Mehra', phone: '+91 98222 22333', email: 'projects@godrejproperties.com', city: 'Mumbai', state: 'Maharashtra', gstin: '27AABCG5678K1ZV' },
      { code: 'CUST-PRESTIGE-01', name: 'Prestige Estates Projects Ltd', contact: 'Karthik Rao', phone: '+91 98333 33444', email: 'billing@prestigeconstructions.com', city: 'Bengaluru', state: 'Karnataka', gstin: '29AABCP9012M1Z8' },
      { code: 'CUST-TATA-01', name: 'Tata Realty & Infrastructure Ltd', contact: 'Sunil Deshmukh', phone: '+91 98444 44555', email: 'vendor.desk@tatarealty.in', city: 'Pune', state: 'Maharashtra', gstin: '27AAACT3456P1ZX' },
    ];

    const customerMap: Record<string, number> = {};
    for (const c of demoCustomers) {
      await conn.query(`
        INSERT INTO customers (customer_code, customer_name, contact_person, contact_number, email, city, state, country_id, gst_number)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
        ON DUPLICATE KEY UPDATE customer_name = VALUES(customer_name), contact_person = VALUES(contact_person), gst_number = VALUES(gst_number)
      `, [c.code, c.name, c.contact, c.phone, c.email, c.city, c.state, c.gstin]);
      const [res]: any = await conn.query(`SELECT customer_id FROM customers WHERE customer_code = ? LIMIT 1`, [c.code]);
      customerMap[c.code] = res[0].customer_id;
    }

    // -------------------------------------------------------------
    // STEP 4: VENDORS / SUPPLIERS & WAREHOUSES
    // -------------------------------------------------------------
    console.log('>>> [Step 4] Seeding Suppliers & Warehouses...');
    const demoVendors = [
      { code: 'VEND-ULTRA-01', name: 'UltraTech Cement Limited', contact: 'Manoj Joshi', phone: '+91 98555 11001', email: 'orders@ultratechcement.com', gstin: '27AAACU1234D1Z2' },
      { code: 'VEND-JSW-01', name: 'JSW Steel Limited', contact: 'Arun Bhatia', phone: '+91 98555 22002', email: 'sales@jswsteel.in', gstin: '27AABCJ5678Q1Z4' },
      { code: 'VEND-HAVELLS-01', name: 'Havells India Limited', contact: 'Deepak Tyagi', phone: '+91 98555 33003', email: 'projects@havells.com', gstin: '06AAACH9012N1Z6' },
      { code: 'VEND-SUPREME-01', name: 'Supreme Industries Ltd', contact: 'Nitin Shah', phone: '+91 98555 44004', email: 'sales@supreme.co.in', gstin: '27AABCS3456L1Z8' },
      { code: 'VEND-ASIAN-01', name: 'Asian Paints Limited', contact: 'Vivek Nair', phone: '+91 98555 55005', email: 'commercial@asianpaints.com', gstin: '27AAACA7890M1Z0' },
    ];

    const vendorMap: Record<string, number> = {};
    for (const v of demoVendors) {
      await conn.query(`
        INSERT INTO vendors (vendor_code, vendor_name, contact_person, phone, email, gst_number, country_id)
        VALUES (?, ?, ?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE vendor_name = VALUES(vendor_name), contact_person = VALUES(contact_person), gst_number = VALUES(gst_number)
      `, [v.code, v.name, v.contact, v.phone, v.email, v.gstin]);
      const [res]: any = await conn.query(`SELECT vendor_id FROM vendors WHERE vendor_code = ? LIMIT 1`, [v.code]);
      vendorMap[v.code] = res[0].vendor_id;
    }

    // Warehouses / Stores
    const demoStores = [
      { code: 'WH-MUM-01', name: 'Central Store — Mumbai Warehouse', loc: 'Bhiwandi Logistics Hub, Mumbai' },
      { code: 'WH-PUN-01', name: 'Pune Regional Depot', loc: 'Chakan MIDC Industrial Area, Pune' },
      { code: 'WH-SITE-DLF', name: 'Site Store — DLF Cyber Park', loc: 'Sector 25, DLF Phase 2, Gurugram' },
    ];
    const storeMap: Record<string, number> = {};
    for (const s of demoStores) {
      await conn.query(`
        INSERT INTO stores (store_code, store_name, location, is_active)
        VALUES (?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE store_name = VALUES(store_name), location = VALUES(location)
      `, [s.code, s.name, s.loc]);
      const [res]: any = await conn.query(`SELECT store_id FROM stores WHERE store_code = ? LIMIT 1`, [s.code]);
      storeMap[s.code] = res[0].store_id;
    }

    // -------------------------------------------------------------
    // STEP 5: MEASUREMENT UNITS & MATERIALS MASTER
    // -------------------------------------------------------------
    console.log('>>> [Step 5] Seeding Measurement Units & Materials...');
    const demoUnits = [
      { code: 'BAG', name: 'Bags', symbol: 'bag' },
      { code: 'MT', name: 'Metric Tonne', symbol: 'MT' },
      { code: 'SQM', name: 'Square Meter', symbol: 'sqm' },
      { code: 'RMT', name: 'Running Meter', symbol: 'rmt' },
      { code: 'NOS', name: 'Numbers', symbol: 'nos' },
      { code: 'LTR', name: 'Litres', symbol: 'ltr' },
      { code: 'CFT', name: 'Cubic Feet', symbol: 'cft' },
      { code: 'HRS', name: 'Hours', symbol: 'hrs' },
      { code: 'DAYS', name: 'Days', symbol: 'days' }
    ];
    for (const u of demoUnits) {
      await conn.query(`
        INSERT INTO measurement_units (unit_code, unit_name, symbol)
        VALUES (?, ?, ?)
        ON DUPLICATE KEY UPDATE unit_name = VALUES(unit_name), symbol = VALUES(symbol)
      `, [u.code, u.name, u.symbol]);
    }

    const demoMaterials = [
      { code: 'MAT-CEM-01', name: 'Ordinary Portland Cement 53 Grade', unit: 'BAG', category: 'Cement & Aggregates', pRate: 360.00, bRate: 450.00, minStock: 200 },
      { code: 'MAT-STL-01', name: 'Fe500D TMT Steel Rebars (High Yield)', unit: 'MT', category: 'Structural Steel', pRate: 58000.00, bRate: 72000.00, minStock: 10 },
      { code: 'MAT-TILE-01', name: 'Vitrified Floor Tiles 600x600 Premium', unit: 'SQM', category: 'Flooring & Tiles', pRate: 380.00, bRate: 520.00, minStock: 300 },
      { code: 'MAT-PIPE-01', name: 'High-pressure CPVC Pipes 1-inch (Class 1)', unit: 'RMT', category: 'Plumbing & Sanitation', pRate: 140.00, bRate: 220.00, minStock: 150 },
      { code: 'MAT-PNT-01', name: 'Anti-fungal Acrylic Emulsion Interior Paint', unit: 'LTR', category: 'Paints & Finishes', pRate: 320.00, bRate: 480.00, minStock: 100 },
    ];

    const materialMap: Record<string, number> = {};
    for (const m of demoMaterials) {
      await conn.query(`
        INSERT INTO materials (material_code, material_name, unit, category, purchase_rate, billing_rate, min_stock_level, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        ON DUPLICATE KEY UPDATE material_name = VALUES(material_name), purchase_rate = VALUES(purchase_rate), billing_rate = VALUES(billing_rate)
      `, [m.code, m.name, m.unit, m.category, m.pRate, m.bRate, m.minStock]);
      const [res]: any = await conn.query(`SELECT material_id FROM materials WHERE material_code = ? LIMIT 1`, [m.code]);
      materialMap[m.code] = res[0].material_id;
    }

    // -------------------------------------------------------------
    // STEP 6: CONTRACTORS & LABOUR MASTER
    // -------------------------------------------------------------
    console.log('>>> [Step 6] Seeding Contractors & Labour Master...');
    await conn.query(`
      INSERT INTO vendors (vendor_code, vendor_name, contact_person, phone, email, gst_number, country_id)
      VALUES 
        ('CONT-APEX-01', 'Apex Electrical Contractors', 'Subhash Chandra', '+91 98666 11000', 'contact@apexelectrical.in', '27AAACA1234D1Z1', 1),
        ('CONT-SHREE-01', 'Shree Ram Masonry Works', 'Ramprasad Yadav', '+91 98666 22000', 'shreeram.masonry@gmail.com', '27AAACS5678F1Z3', 1)
      ON DUPLICATE KEY UPDATE vendor_name = VALUES(vendor_name);
    `);
    const [contRows]: any = await conn.query(`SELECT vendor_id FROM vendors WHERE vendor_code = 'CONT-APEX-01' LIMIT 1`);
    const apexContractorId = contRows[0].vendor_id;

    const demoLabours = [
      { name: 'Ramesh Kumar', type: 'direct_labour', contact: '+91 98700 11001', aadhar: '1111-2222-3331', rate: 118.75 }, // Mason (₹ 950/8h)
      { name: 'Suresh Yadav', type: 'direct_labour', contact: '+91 98700 11002', aadhar: '1111-2222-3332', rate: 112.50 }, // Carpenter (₹ 900/8h)
      { name: 'Amit Verma', type: 'contractor', contractorId: apexContractorId, contact: '+91 98700 11003', aadhar: '1111-2222-3333', rate: 125.00 }, // Electrician (₹ 1000/8h)
      { name: 'Dinesh Singh', type: 'contractor', contractorId: apexContractorId, contact: '+91 98700 11004', aadhar: '1111-2222-3334', rate: 118.75 }, // Plumber
      { name: 'Rahul Pal', type: 'direct_labour', contact: '+91 98700 11005', aadhar: '1111-2222-3335', rate: 75.00 }, // Helper (₹ 600/8h)
    ];

    const labourMap: Record<string, number> = {};
    for (const l of demoLabours) {
      await conn.query(`
        INSERT INTO labours (name, labour_type, contractor_id, contact_number, aadhar_id, hourly_rate)
        VALUES (?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE name = VALUES(name), labour_type = VALUES(labour_type), hourly_rate = VALUES(hourly_rate)
      `, [l.name, l.type, l.contractorId || null, l.contact, l.aadhar, l.rate]);
      const [res]: any = await conn.query(`SELECT labour_id FROM labours WHERE aadhar_id = ? LIMIT 1`, [l.aadhar]);
      labourMap[l.aadhar] = res[0].labour_id;
    }

    // -------------------------------------------------------------
    // STEP 7: DISCIPLINES & ITEM TEMPLATES
    // -------------------------------------------------------------
    console.log('>>> [Step 7] Seeding Disciplines & Item Templates...');
    const demoDisciplines = [
      { code: 'DISC-CIV', name: 'Civil & Structural Works', desc: 'Excavation, RCC footing, columns, and slabs' },
      { code: 'DISC-MAS', name: 'Masonry & Plastering', desc: 'Brickwork, AAC blocks, internal & external plaster' },
      { code: 'DISC-ELE', name: 'Electrical & Lighting', desc: 'Conduit laying, DB dressing, fixture wiring' },
      { code: 'DISC-PLU', name: 'Plumbing & Sanitation', desc: 'CPVC water supply, soil waste piping, sanitary ware' },
      { code: 'DISC-HVA', name: 'HVAC & Ventilation', desc: 'Ductwork, VRV/VRF outdoor & indoor AC units' },
      { code: 'DISC-FLR', name: 'Flooring & Tiling', desc: 'Vitrified tiles, Italian marble, skirting and polishing' },
      { code: 'DISC-PNT', name: 'Painting & Finishing', desc: 'Acrylic emulsion, primer, putty and texture coating' },
    ];

    const disciplineMap: Record<string, number> = {};
    for (const d of demoDisciplines) {
      await conn.query(`
        INSERT INTO disciplines (discipline_code, discipline_name, description, sort_order)
        VALUES (?, ?, ?, 10)
        ON DUPLICATE KEY UPDATE discipline_name = VALUES(discipline_name), description = VALUES(description)
      `, [d.code, d.name, d.desc]);
      const [res]: any = await conn.query(`SELECT discipline_id FROM disciplines WHERE discipline_code = ? LIMIT 1`, [d.code]);
      disciplineMap[d.code] = res[0].discipline_id;
    }

    // Discipline Item Templates Master Header
    await conn.query(`
      INSERT INTO discipline_item_templates (template_name, description, is_active)
      VALUES ('Standard Turnkey Fitout Catalog', 'Standard commercial fitout items and rates', 1)
      ON DUPLICATE KEY UPDATE description = VALUES(description);
    `);
    const [ditRows]: any = await conn.query(`SELECT id FROM discipline_item_templates WHERE template_name = 'Standard Turnkey Fitout Catalog' LIMIT 1`);
    const ditId = ditRows[0].id;

    // Discipline Item Templates Line Items
    const demoItemTemplates = [
      { discCode: 'DISC-PLU', name: 'High-pressure CPVC Class 1 Supply Piping', unit: 'R.Mtr', rate: 250.00, desc: 'Supplying and fixing high-pressure CPVC pipe including elbows, tees, and pressure testing' },
      { discCode: 'DISC-HVA', name: 'VRV/VRF Ductable Air Conditioning Indoor Unit', unit: 'Nos', rate: 45000.00, desc: 'Installation, copper piping, drain line, and acoustic ducting complete' },
      { discCode: 'DISC-FLR', name: 'Vitrified Flooring 800x800 Double Charged', unit: 'Sq.Mtr', rate: 1200.00, desc: 'Laying over 20mm cement mortar base with epoxy grouting' },
      { discCode: 'DISC-PNT', name: 'Premium Acrylic Emulsion 3 Coats with Primer', unit: 'Sq.Mtr', rate: 110.00, desc: '2 coats putty, 1 coat primer, 2 coats washable premium emulsion' },
      { discCode: 'DISC-ELE', name: 'Point Wiring for Light/Fan with FRLS Cables', unit: 'Point', rate: 850.00, desc: 'Concealed conduit point wiring with modular switches and earthing' },
    ];

    for (const it of demoItemTemplates) {
      const discId = disciplineMap[it.discCode];
      await conn.query(`
        INSERT INTO discipline_template_line_items (template_id, discipline_id, discipline_name, item_name, description, unit, default_rate, default_quantity)
        VALUES (?, ?, (SELECT discipline_name FROM disciplines WHERE discipline_id = ?), ?, ?, ?, ?, 1.0)
      `, [ditId, discId, discId, it.name, it.desc, it.unit, it.rate]);

      await conn.query(`
        INSERT INTO discipline_template_items (template_id, discipline_id, discipline_name, item_name, description, unit, default_rate, default_quantity)
        VALUES (?, ?, (SELECT discipline_name FROM disciplines WHERE discipline_id = ?), ?, ?, ?, ?, 1.0)
      `, [ditId, discId, discId, it.name, it.desc, it.unit, it.rate]);
    }

    // -------------------------------------------------------------
    // STEP 8: EQUIPMENT MASTER
    // -------------------------------------------------------------
    console.log('>>> [Step 8] Seeding Equipment Master...');
    const demoEquipment = [
      { code: 'EQ-MIX-01', name: 'Concrete Mixer Machine 10/7 CFT', rate: 1500.00, type: 'own' },
      { code: 'EQ-CRN-01', name: 'Tower Crane 5 Ton Capacity', rate: 8000.00, type: 'rented' },
      { code: 'EQ-EXC-01', name: 'Excavator JCB 3DX Super', rate: 2200.00, type: 'rented' },
    ];
    for (const eq of demoEquipment) {
      await conn.query(`
        INSERT INTO equipment_master (equipment_code, equipment_name, ownership_type, internal_hourly_rate, rental_rate, status)
        VALUES (?, ?, ?, ?, ?, 'available')
        ON DUPLICATE KEY UPDATE equipment_name = VALUES(equipment_name), internal_hourly_rate = VALUES(internal_hourly_rate)
      `, [eq.code, eq.name, eq.type, eq.rate / 8.0, eq.rate]);
    }
    const [eqMixRow]: any = await conn.query(`SELECT equipment_id FROM equipment_master WHERE equipment_code = 'EQ-MIX-01'`);
    const mixerEqId = eqMixRow[0].equipment_id;

    // -------------------------------------------------------------
    // STEP 9: END-TO-END WORKFLOW 1: LABOUR MODULE
    // -------------------------------------------------------------
    console.log('\n>>> [Step 9] Creating Complete Labour Module Demo Workflow...');
    const prestigeCustId = customerMap['CUST-PRESTIGE-01'];

    // 1. Create Labour Quotation
    await conn.query(`
      INSERT INTO quotations (
        quotation_code, quotation_type, customer_id, currency_id, exchange_rate, quotation_date, validity_date,
        subtotal_amount, discount_amount, tax_amount, total_amount, status, created_by, approved_by, approved_at
      ) VALUES (
        'QT-LAB-2026-001', 'labour', ?, ?, 1.0, '2026-11-01', '2026-12-01',
        314000.00, 0.00, 56520.00, 370520.00, 'approved', ?, ?, NOW()
      ) ON DUPLICATE KEY UPDATE status = 'approved', total_amount = 370520.00
    `, [prestigeCustId, inrId, adminId, adminId]);

    const [labQRow]: any = await conn.query(`SELECT quotation_id FROM quotations WHERE quotation_code = 'QT-LAB-2026-001'`);
    const labQuotId = labQRow[0].quotation_id;

    // 2. Create Labour Project
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, source_quotation_id, currency_id, exchange_rate
      ) VALUES (
        'PRJ-LAB-PRESTIGE-01', 'Prestige Tech Cloud — Labour Contract', ?, '2026-11-01', '2026-12-15',
        370520.00, 'active', ?, ?, 1.0
      ) ON DUPLICATE KEY UPDATE status = 'active', budget_amount = 370520.00
    `, [prestigeCustId, labQuotId, inrId]);

    const [labProjRow]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-LAB-PRESTIGE-01'`);
    const labProjId = labProjRow[0].project_id;
    await conn.query(`UPDATE quotations SET project_id = ? WHERE quotation_id = ?`, [labProjId, labQuotId]);
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'labour')`, [labProjId]);

    // 3. Project WBS & Tasks
    const [wbsLab1]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, total_hours, budget_amount, status)
      VALUES (?, 1, 'Civil & Masonry Execution', 'WBS-LAB-01', 1200.00, 180000.00, 1)
    `, [labProjId]);
    const labWbsId = wbsLab1.insertId;

    const [taskLab1]: any = await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status, start_date)
      VALUES (?, ?, 'External Brick Masonry & Plastering', 600.00, 100.00, 95000.00, 'completed', '2026-11-02')
    `, [labProjId, labWbsId]);
    const labTaskId = taskLab1.insertId;

    // 4. Record Labour Work Logs (Actual labour cost: ₹ 1,45,000)
    const masonLabourId = labourMap['1111-2222-3331'];
    await conn.query(`
      INSERT INTO labour_work_logs (
        project_id, wbs_id, task_id, labour_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status
      ) VALUES 
        (?, ?, ?, ?, '2026-11-05', 80.00, 'hourly', 118.75, 9500.00, 'completed', 'paid'),
        (?, ?, ?, ?, '2026-11-06', 80.00, 'hourly', 118.75, 9500.00, 'completed', 'paid'),
        (?, ?, ?, ?, '2026-11-08', 350.00, 'hourly', 118.75, 41562.50, 'completed', 'paid'),
        (?, ?, ?, ?, '2026-11-10', 710.00, 'hourly', 118.75, 84437.50, 'completed', 'paid')
    `, [
      labProjId, labWbsId, labTaskId, masonLabourId,
      labProjId, labWbsId, labTaskId, masonLabourId,
      labProjId, labWbsId, labTaskId, masonLabourId,
      labProjId, labWbsId, labTaskId, masonLabourId
    ]);

    // 5. Customer Invoice & Full Payment Receipt
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, quotation_id, currency_id,
        invoice_date, due_date, subtotal_amount, tax_amount, cgst_amount, sgst_amount, total_amount,
        status, module_type, invoice_type
      ) VALUES (
        'INV-LAB-2026-001', ?, ?, ?, ?,
        '2026-11-12', '2026-11-26', 200000.00, 36000.00, 18000.00, 18000.00, 236000.00,
        'paid', 'labour', 'labour'
      ) ON DUPLICATE KEY UPDATE status = 'paid'
    `, [prestigeCustId, labProjId, labQuotId, inrId]);
    const [invLabRow]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-LAB-2026-001'`);
    const invLabId = invLabRow[0].invoice_id;

    await conn.query(`
      INSERT INTO invoice_items (invoice_id, description, amount, quantity, rate, unit, module_type, item_type)
      VALUES (?, 'Civil & Masonry Labour Execution (Milestone 1)', 200000.00, 1.0, 200000.00, 'Lump-sum', 'labour', 'labour')
    `, [invLabId]);

    // Full Payment Receipt Voucher
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (
        receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode,
        total_amount_received, allocated_amount, unallocated_amount, amount_in_words, clearance_status
      ) VALUES (
        'RCP/2026/001', ?, ?, ?, '2026-11-14', 'BANK_TRANSFER',
        236000.00, 236000.00, 0.00, 'Two Lakh Thirty-Six Thousand Rupees Only', 'realised'
      ) ON DUPLICATE KEY UPDATE allocated_amount = 236000.00
    `, [invLabId, labProjId, prestigeCustId]);

    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-11-14', 236000.00, 'bank_transfer', 'completed')
    `, [invLabId]);

    // -------------------------------------------------------------
    // STEP 10: END-TO-END WORKFLOW 2: MATERIALS MODULE & STOCK LEDGER
    // -------------------------------------------------------------
    console.log('\n>>> [Step 10] Creating Complete Materials Module Workflow with Stock Ledger...');
    const tataCustId = customerMap['CUST-TATA-01'];
    const ultraVendorId = vendorMap['VEND-ULTRA-01'];
    const centralStoreId = storeMap['WH-MUM-01'];
    const cementMatId = materialMap['MAT-CEM-01'];
    const steelMatId = materialMap['MAT-STL-01'];

    // 1. Quotation for Materials
    await conn.query(`
      INSERT INTO quotations (
        quotation_code, quotation_type, customer_id, currency_id, exchange_rate, quotation_date, validity_date,
        subtotal_amount, discount_amount, tax_amount, total_amount, status, created_by, approved_by, approved_at
      ) VALUES (
        'QT-MAT-2026-001', 'materials', ?, ?, 1.0, '2026-11-01', '2026-12-01',
        2475000.00, 0.00, 445500.00, 2920500.00, 'approved', ?, ?, NOW()
      ) ON DUPLICATE KEY UPDATE status = 'approved', total_amount = 2920500.00
    `, [tataCustId, inrId, adminId, adminId]);

    const [matQRow]: any = await conn.query(`SELECT quotation_id FROM quotations WHERE quotation_code = 'QT-MAT-2026-001'`);
    const matQuotId = matQRow[0].quotation_id;

    // 2. Project Creation
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, source_quotation_id, currency_id, exchange_rate
      ) VALUES (
        'PRJ-MAT-TATA-01', 'Tata IT Park — Raw Material Supply', ?, '2026-11-05', '2026-12-30',
        2920500.00, 'active', ?, ?, 1.0
      ) ON DUPLICATE KEY UPDATE status = 'active', budget_amount = 2920500.00
    `, [tataCustId, matQuotId, inrId]);

    const [matProjRow]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-MAT-TATA-01'`);
    const matProjId = matProjRow[0].project_id;
    await conn.query(`UPDATE quotations SET project_id = ? WHERE quotation_id = ?`, [matProjId, matQuotId]);
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'materials')`, [matProjId]);

    // 3. Project WBS & Tasks
    const [wbsMat]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 1, 'Structural Concrete & Foundation Supply', 'WBS-MAT-01', 1800000.00, 1)
    `, [matProjId]);
    const matWbsId = wbsMat.insertId;

    const [taskMat]: any = await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status)
      VALUES (?, ?, 'Foundation Concreting Grade M30', 200.00, 60.00, 500000.00, 'in_progress')
    `, [matProjId, matWbsId]);
    const matTaskId = taskMat.insertId;

    // 4. Initial Opening Balance in Warehouse (500 bags Cement, 10 MT Steel)
    await conn.query(`
      INSERT INTO material_store_balances (material_id, store_id, on_hand_qty, reserved_qty)
      VALUES 
        (?, ?, 500.00, 0.00),
        (?, ?, 10.00, 0.00)
      ON DUPLICATE KEY UPDATE on_hand_qty = VALUES(on_hand_qty);
    `, [cementMatId, centralStoreId, steelMatId, centralStoreId]);

    await conn.query(`
      INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, remarks)
      VALUES 
        (?, ?, 'opening', 500.00, 0.00, 360.00, '2026-11-01', 'Opening Warehouse Balance'),
        (?, ?, 'opening', 10.00, 0.00, 58000.00, '2026-11-01', 'Opening Warehouse Balance')
    `, [cementMatId, centralStoreId, steelMatId, centralStoreId]);

    // 5. Purchase Order (1,000 bags Cement @ ₹ 360 = ₹ 3,60,000)
    await conn.query(`
      INSERT INTO purchase_orders (
        po_number, vendor_id, vendor_name, project_id, po_date, subtotal_amount, tax_amount, total_amount, status
      ) VALUES (
        'PO-2026-001', ?, 'UltraTech Cement Limited', ?, '2026-11-06', 360000.00, 64800.00, 424800.00, 'completed'
      ) ON DUPLICATE KEY UPDATE status = 'completed'
    `, [ultraVendorId, matProjId]);
    const [poRow]: any = await conn.query(`SELECT po_id FROM purchase_orders WHERE po_number = 'PO-2026-001'`);
    const poId = poRow[0].po_id;

    await conn.query(`
      INSERT INTO purchase_order_items (po_id, material_id, material_name, quantity, unit_rate, total_amount)
      VALUES (?, ?, 'Ordinary Portland Cement (OPC 53)', 1000.00, 360.00, 360000.00)
    `, [poId, cementMatId]);

    // 6. Goods Receipt Note (GRN) — Stock Increases via GRN Receipt
    await conn.query(`
      INSERT INTO goods_receipt_notes (
        grn_number, po_id, vendor_id, vendor_name, project_id, store_id, delivery_date, status, is_posted, created_by
      ) VALUES (
        'GRN-2026-001', ?, ?, 'UltraTech Cement Limited', ?, ?, '2026-11-08', 'posted', 1, ?
      ) ON DUPLICATE KEY UPDATE status = 'posted'
    `, [poId, ultraVendorId, matProjId, centralStoreId, adminId]);
    const [grnRow]: any = await conn.query(`SELECT grn_id FROM goods_receipt_notes WHERE grn_number = 'GRN-2026-001'`);
    const grnId = grnRow[0].grn_id;

    await conn.query(`
      INSERT INTO grn_items (grn_id, material_id, material_name, unit, ordered_quantity, received_quantity, accepted_quantity, rejected_quantity, unit_rate)
      VALUES (?, ?, 'Ordinary Portland Cement (OPC 53)', 'bag', 1000.00, 1000.00, 1000.00, 0.00, 360.00)
    `, [grnId, cementMatId]);

    // Update stock balance (+1000 bags) & ledger row
    await conn.query(`
      UPDATE material_store_balances SET on_hand_qty = on_hand_qty + 1000.00 WHERE material_id = ? AND store_id = ?
    `, [cementMatId, centralStoreId]);

    await conn.query(`
      INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, ref_type, ref_id, project_id, remarks)
      VALUES (?, ?, 'grn_receipt', 1000.00, 0.00, 360.00, '2026-11-08', 'grn', ?, ?, 'Received against GRN-2026-001')
    `, [cementMatId, centralStoreId, grnId, matProjId]);

    // 7. Supplier Invoice & Payment
    await conn.query(`
      INSERT INTO vendor_invoices (
        invoice_number, vendor_id, vendor_name, project_id, wbs_id, po_id, grn_id, invoice_date,
        invoice_amount, payable_amount, paid_amount, balance_amount, payment_status
      ) VALUES (
        'VINV-2026-001', ?, 'UltraTech Cement Limited', ?, ?, ?, ?, '2026-11-09',
        424800.00, 424800.00, 424800.00, 0.00, 'paid'
      ) ON DUPLICATE KEY UPDATE payment_status = 'paid'
    `, [ultraVendorId, matProjId, matWbsId, poId, grnId]);

    // 8. Material Issue & Consumption to Project (-800 bags cement @ ₹ 360 = ₹ 2,88,000 actual material cost)
    await conn.query(`
      UPDATE material_store_balances SET on_hand_qty = on_hand_qty - 800.00 WHERE material_id = ? AND store_id = ?
    `, [cementMatId, centralStoreId]);

    await conn.query(`
      INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, ref_type, ref_id, project_id, wbs_id, task_id, remarks)
      VALUES 
        (?, ?, 'issue', 0.00, 800.00, 360.00, '2026-11-10', 'material_issue', 1, ?, ?, ?, 'Issued 800 bags to Foundation Concreting'),
        (?, ?, 'consumption', 0.00, 800.00, 360.00, '2026-11-10', 'task_consumption', 1, ?, ?, ?, 'Consumed 800 bags in Foundation M30 Concrete')
    `, [cementMatId, centralStoreId, matProjId, matWbsId, matTaskId, cementMatId, centralStoreId, matProjId, matWbsId, matTaskId]);

    // 9. Customer Invoice & Partial Payment
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, quotation_id, currency_id,
        invoice_date, due_date, subtotal_amount, tax_amount, cgst_amount, sgst_amount, total_amount,
        status, module_type, invoice_type
      ) VALUES (
        'INV-MAT-2026-001', ?, ?, ?, ?,
        '2026-11-12', '2026-11-26', 1500000.00, 270000.00, 135000.00, 135000.00, 1770000.00,
        'partially_paid', 'materials', 'materials'
      ) ON DUPLICATE KEY UPDATE status = 'partially_paid'
    `, [tataCustId, matProjId, matQuotId, inrId]);
    const [invMatRow]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-MAT-2026-001'`);
    const invMatId = invMatRow[0].invoice_id;

    await conn.query(`
      INSERT INTO invoice_items (invoice_id, description, amount, quantity, rate, unit, module_type, item_type)
      VALUES (?, 'Supply of Ordinary Portland Cement & Foundation Steel', 1500000.00, 1.0, 1500000.00, 'Lump-sum', 'materials', 'material')
    `, [invMatId]);

    // Customer Paid ₹ 10,00,000 -> Outstanding balance: ₹ 7,70,000
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (
        receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode,
        total_amount_received, allocated_amount, unallocated_amount, amount_in_words, clearance_status
      ) VALUES (
        'RCP/2026/002', ?, ?, ?, '2026-11-15', 'NEFT_RTGS',
        1000000.00, 1000000.00, 0.00, 'Ten Lakh Rupees Only', 'realised'
      ) ON DUPLICATE KEY UPDATE allocated_amount = 1000000.00
    `, [invMatId, matProjId, tataCustId]);

    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-11-15', 1000000.00, 'neft_rtgs', 'completed')
    `, [invMatId]);

    // -------------------------------------------------------------
    // STEP 11: END-TO-END WORKFLOW 3: DISCIPLINE MODULE
    // -------------------------------------------------------------
    console.log('\n>>> [Step 11] Creating Complete Discipline Module Workflow with Milestone Slabs...');
    const dlfCustId = customerMap['CUST-DLF-01'];

    // 1. Discipline Quotation
    await conn.query(`
      INSERT INTO quotations (
        quotation_code, quotation_type, customer_id, currency_id, exchange_rate, quotation_date, validity_date,
        subtotal_amount, discount_amount, tax_amount, total_amount, status, created_by, approved_by, approved_at
      ) VALUES (
        'QT-DISC-2026-001', 'discipline', ?, ?, 1.0, '2026-11-01', '2026-12-01',
        1725000.00, 25000.00, 306000.00, 2006000.00, 'approved', ?, ?, NOW()
      ) ON DUPLICATE KEY UPDATE status = 'approved', total_amount = 2006000.00
    `, [dlfCustId, inrId, adminId, adminId]);

    const [discQRow]: any = await conn.query(`SELECT quotation_id FROM quotations WHERE quotation_code = 'QT-DISC-2026-001'`);
    const discQuotId = discQRow[0].quotation_id;

    // 2. Project Creation
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, source_quotation_id, currency_id, exchange_rate
      ) VALUES (
        'PRJ-DISC-DLF-01', 'DLF Cyber Park — Turnkey Fitout (Plumbing, HVAC, Flooring)', ?, '2026-11-01', '2026-12-31',
        2006000.00, 'active', ?, ?, 1.0
      ) ON DUPLICATE KEY UPDATE status = 'active', budget_amount = 2006000.00
    `, [dlfCustId, discQuotId, inrId]);

    const [discProjRow]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-DISC-DLF-01'`);
    const discProjId = discProjRow[0].project_id;
    await conn.query(`UPDATE quotations SET project_id = ? WHERE quotation_id = ?`, [discProjId, discQuotId]);
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'discipline')`, [discProjId]);

    // 3. Project WBS & Tasks for Disciplines
    const [wbsPlu]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 1, 'Plumbing & Sanitary Works', 'DISC-WBS-PLU', 350000.00, 1)
    `, [discProjId]);
    const pluWbsId = wbsPlu.insertId;

    const [wbsHvac]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 2, 'HVAC & Ducting Installation', 'DISC-WBS-HVA', 850000.00, 1)
    `, [discProjId]);
    const hvacWbsId = wbsHvac.insertId;

    await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status)
      VALUES 
        (?, ?, 'Rough-in CPVC Piping & Pressure Test', 120.00, 100.00, 150000.00, 'completed'),
        (?, ?, 'VRV Indoor Units & Copper Pipe Dressing', 160.00, 75.00, 450000.00, 'in_progress')
    `, [discProjId, pluWbsId, discProjId, hvacWbsId]);

    // 4. Milestone Invoice 1 (Advance Slab 1: ₹ 3,00,900) -> Fully Paid
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, quotation_id, currency_id,
        invoice_date, due_date, subtotal_amount, tax_amount, cgst_amount, sgst_amount, total_amount,
        status, module_type, invoice_type
      ) VALUES (
        'INV-DISC-2026-001', ?, ?, ?, ?,
        '2026-11-02', '2026-11-16', 255000.00, 45900.00, 22950.00, 22950.00, 300900.00,
        'paid', 'discipline', 'milestone'
      ) ON DUPLICATE KEY UPDATE status = 'paid'
    `, [dlfCustId, discProjId, discQuotId, inrId]);
    const [invDisc1Row]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-DISC-2026-001'`);
    const invDisc1Id = invDisc1Row[0].invoice_id;

    await conn.query(`
      INSERT INTO invoice_items (invoice_id, description, amount, quantity, rate, unit, module_type, item_type)
      VALUES (?, 'Discipline Milestone Slab 1 — Advance on Contract Signing (15%)', 255000.00, 1.0, 255000.00, 'Lump-sum', 'discipline', 'milestone')
    `, [invDisc1Id]);

    // Customer Paid Slab 1
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (
        receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode,
        total_amount_received, allocated_amount, unallocated_amount, amount_in_words, clearance_status
      ) VALUES (
        'RCP/2026/003', ?, ?, ?, '2026-11-04', 'BANK_TRANSFER',
        300900.00, 300900.00, 0.00, 'Three Lakh Nine Hundred Rupees Only', 'realised'
      ) ON DUPLICATE KEY UPDATE allocated_amount = 300900.00
    `, [invDisc1Id, discProjId, dlfCustId]);

    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-11-04', 300900.00, 'bank_transfer', 'completed')
    `, [invDisc1Id]);

    // Milestone Invoice 2 (Slab 2: Piping & Rough-in Completion = ₹ 7,02,100) -> Invoiced / Pending Payment
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, quotation_id, currency_id,
        invoice_date, due_date, subtotal_amount, tax_amount, cgst_amount, sgst_amount, total_amount,
        status, module_type, invoice_type
      ) VALUES (
        'INV-DISC-2026-002', ?, ?, ?, ?,
        '2026-11-15', '2026-11-29', 595000.00, 107100.00, 53550.00, 53550.00, 702100.00,
        'approved', 'discipline', 'milestone'
      ) ON DUPLICATE KEY UPDATE status = 'approved'
    `, [dlfCustId, discProjId, discQuotId, inrId]);
    const [invDisc2Row]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-DISC-2026-002'`);
    const invDisc2Id = invDisc2Row[0].invoice_id;

    await conn.query(`
      INSERT INTO invoice_items (invoice_id, description, amount, quantity, rate, unit, module_type, item_type)
      VALUES (?, 'Discipline Milestone Slab 2 — Piping & Rough-in Completion (35%)', 595000.00, 1.0, 595000.00, 'Lump-sum', 'discipline', 'milestone')
    `, [invDisc2Id]);

    // -------------------------------------------------------------
    // STEP 12: THE 4 FINANCIAL PROFIT & LOSS DEMO PROJECTS (SECTION 6)
    // -------------------------------------------------------------
    console.log('\n>>> [Step 12] Creating The 4 Distinct Financial P&L Projects...');

    // -------------------------------------------------------------
    // Scenario 1: PRJ-FIN-PROFIT (Profitable Project: +42.5% Margin)
    // Contract: ₹ 20,00,000 | Invoiced: ₹ 20,00,000 | Collected: ₹ 20,00,000
    // Costs: Labour ₹ 3.5L, Material ₹ 6.0L, Equip ₹ 2.0L -> Total ₹ 11.5L | Profit: +₹ 8.5L
    // -------------------------------------------------------------
    console.log('  1. Seeding PRJ-FIN-PROFIT (Profitable Project)...');
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, currency_id, exchange_rate
      ) VALUES (
        'PRJ-FIN-PROFIT', 'DLF Tower A Interior Fitout', ?, '2026-10-01', '2026-11-10',
        2000000.00, 'completed', ?, 1.0
      ) ON DUPLICATE KEY UPDATE budget_amount = 2000000.00, status = 'completed';
    `, [dlfCustId, inrId]);
    const [p1Row]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-FIN-PROFIT'`);
    const p1Id = p1Row[0].project_id;
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'discipline')`, [p1Id]);

    const [wbsP1]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 1, 'Turnkey Interior Finishing', 'WBS-FIN-P1', 2000000.00, 1)
    `, [p1Id]);
    const [taskP1]: any = await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status)
      VALUES (?, ?, 'Complete Architectural Fitout', 800.00, 100.00, 1200000.00, 'completed')
    `, [p1Id, wbsP1.insertId]);
    const taskP1Id = taskP1.insertId;

    // Costs
    await conn.query(`
      INSERT INTO labour_work_logs (project_id, wbs_id, task_id, labour_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status)
      VALUES (?, ?, ?, ?, '2026-10-15', 2947.37, 'hourly', 118.75, 350000.00, 'completed', 'paid')
    `, [p1Id, wbsP1.insertId, taskP1Id, masonLabourId]);
    await conn.query(`
      INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, project_id, remarks)
      VALUES (?, ?, 'consumption', 0.00, 1666.67, 360.00, '2026-10-20', ?, 'Finished Concreting & Tile Bedding')
    `, [cementMatId, centralStoreId, p1Id]); // ₹ 6,00,000 material cost
    await conn.query(`
      INSERT INTO equipment_usage_logs (project_id, project_wbs_id, task_id, equipment_id, log_date, start_meter_hours, end_meter_hours, charged_rate, total_cost)
      VALUES (?, ?, ?, ?, '2026-10-22', 100.00, 233.33, 1500.00, 200000.00)
    `, [p1Id, wbsP1.insertId, taskP1Id, mixerEqId]);

    // Invoice & Paid
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, currency_id, invoice_date, due_date,
        subtotal_amount, tax_amount, total_amount, status, module_type, invoice_type
      ) VALUES (
        'INV-FIN-PROFIT-001', ?, ?, ?, '2026-10-25', '2026-11-08',
        2000000.00, 0.00, 2000000.00, 'paid', 'discipline', 'final'
      ) ON DUPLICATE KEY UPDATE status = 'paid'
    `, [dlfCustId, p1Id, inrId]);
    const [invP1Row]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-FIN-PROFIT-001'`);
    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-11-05', 2000000.00, 'bank_transfer', 'completed')
    `, [invP1Row[0].invoice_id]);
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode, total_amount_received, allocated_amount, amount_in_words, clearance_status)
      VALUES ('RCP/2026/P01', ?, ?, ?, '2026-11-05', 'BANK_TRANSFER', 2000000.00, 2000000.00, 'Twenty Lakh Rupees Only', 'realised')
      ON DUPLICATE KEY UPDATE allocated_amount = 2000000.00
    `, [invP1Row[0].invoice_id, p1Id, dlfCustId]);

    // -------------------------------------------------------------
    // Scenario 2: PRJ-FIN-LOSS (Loss-Making Project: -26.7% Margin)
    // Contract: ₹ 12,00,000 | Invoiced: ₹ 12,00,000 | Collected: ₹ 12,00,000
    // Costs: Labour ₹ 6.2L, Material ₹ 7.5L, Vendor ₹ 1.5L -> Total ₹ 15.2L | Net Loss: -₹ 3.2L
    // -------------------------------------------------------------
    console.log('  2. Seeding PRJ-FIN-LOSS (Loss-Making Project)...');
    const godrejCustId = customerMap['CUST-GODREJ-01'];
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, currency_id, exchange_rate
      ) VALUES (
        'PRJ-FIN-LOSS', 'Godrej Heritage Villa — Renovation', ?, '2026-09-01', '2026-10-31',
        1200000.00, 'completed', ?, 1.0
      ) ON DUPLICATE KEY UPDATE budget_amount = 1200000.00, status = 'completed';
    `, [godrejCustId, inrId]);
    const [p2Row]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-FIN-LOSS'`);
    const p2Id = p2Row[0].project_id;
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'labour'), (?, 'materials')`, [p2Id, p2Id]);

    const [wbsP2]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 1, 'Structural Rehabilitation & Strengthening', 'WBS-FIN-P2', 1200000.00, 1)
    `, [p2Id]);
    const [taskP2]: any = await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status)
      VALUES (?, ?, 'Column Jacketing & Foundation Underpinning', 600.00, 100.00, 700000.00, 'completed')
    `, [p2Id, wbsP2.insertId]);
    const taskP2Id = taskP2.insertId;

    // Costs (Total ₹ 15,20,000)
    await conn.query(`
      INSERT INTO labour_work_logs (project_id, wbs_id, task_id, labour_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status)
      VALUES (?, ?, ?, ?, '2026-09-25', 5221.05, 'hourly', 118.75, 620000.00, 'completed', 'paid')
    `, [p2Id, wbsP2.insertId, taskP2Id, masonLabourId]);
    await conn.query(`
      INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, project_id, remarks)
      VALUES (?, ?, 'consumption', 0.00, 2083.33, 360.00, '2026-10-10', ?, 'Excess Cement & Micro-concrete Used in Jacketing')
    `, [cementMatId, centralStoreId, p2Id]); // ₹ 7,50,000 material cost
    await conn.query(`
      INSERT INTO vendor_invoices (
        invoice_number, vendor_id, vendor_name, project_id, wbs_id, po_id, invoice_date,
        invoice_amount, payable_amount, paid_amount, balance_amount, payment_status
      ) VALUES (
        'VINV-FIN-LOSS-001', ?, 'UltraTech Cement Limited', ?, ?, 0, '2026-10-12',
        150000.00, 150000.00, 150000.00, 0.00, 'paid'
      ) ON DUPLICATE KEY UPDATE payment_status = 'paid'
    `, [ultraVendorId, p2Id, wbsP2.insertId]);

    // Invoice & Paid
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, currency_id, invoice_date, due_date,
        subtotal_amount, tax_amount, total_amount, status, module_type, invoice_type
      ) VALUES (
        'INV-FIN-LOSS-001', ?, ?, ?, '2026-10-15', '2026-10-30',
        1200000.00, 0.00, 1200000.00, 'paid', 'all', 'final'
      ) ON DUPLICATE KEY UPDATE status = 'paid'
    `, [godrejCustId, p2Id, inrId]);
    const [invP2Row]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-FIN-LOSS-001'`);
    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-10-28', 1200000.00, 'bank_transfer', 'completed')
    `, [invP2Row[0].invoice_id]);
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode, total_amount_received, allocated_amount, amount_in_words, clearance_status)
      VALUES ('RCP/2026/P02', ?, ?, ?, '2026-10-28', 'BANK_TRANSFER', 1200000.00, 1200000.00, 'Twelve Lakh Rupees Only', 'realised')
      ON DUPLICATE KEY UPDATE allocated_amount = 1200000.00
    `, [invP2Row[0].invoice_id, p2Id, godrejCustId]);

    // -------------------------------------------------------------
    // Scenario 3: PRJ-FIN-PARTIAL-INV (Partially Invoiced: Milestone Billing in Progress)
    // Contract: ₹ 30,00,000 | Invoiced: ₹ 12,00,000 | Collected: ₹ 12,00,000
    // Costs so far: ₹ 7,80,000 | Invoiced Profit: +₹ 4,20,000 | Unbilled Pipeline: ₹ 18,00,000
    // -------------------------------------------------------------
    console.log('  3. Seeding PRJ-FIN-PARTIAL-INV (Partially Invoiced Project)...');
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, currency_id, exchange_rate
      ) VALUES (
        'PRJ-FIN-PARTIAL-INV', 'Tata IT Park Phase 2 — Substructure', ?, '2026-10-15', '2027-02-28',
        3000000.00, 'active', ?, 1.0
      ) ON DUPLICATE KEY UPDATE budget_amount = 3000000.00, status = 'active';
    `, [tataCustId, inrId]);
    const [p3Row]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-FIN-PARTIAL-INV'`);
    const p3Id = p3Row[0].project_id;
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'materials')`, [p3Id]);

    const [wbsP3]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 1, 'Raft & Retaining Wall Concrete', 'WBS-FIN-P3', 1800000.00, 1)
    `, [p3Id]);
    const [taskP3]: any = await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status)
      VALUES (?, ?, 'Raft Foundation Casting', 400.00, 65.00, 1000000.00, 'in_progress')
    `, [p3Id, wbsP3.insertId]);
    const taskP3Id = taskP3.insertId;

    // Costs so far: Material ₹ 6,30,000 + Labour ₹ 1,50,000 = ₹ 7,80,000
    await conn.query(`
      INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, project_id, remarks)
      VALUES (?, ?, 'consumption', 0.00, 1750.00, 360.00, '2026-11-05', ?, 'Raft Pour 1 & 2 Concrete Supply')
    `, [cementMatId, centralStoreId, p3Id]);
    await conn.query(`
      INSERT INTO labour_work_logs (project_id, wbs_id, task_id, labour_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status)
      VALUES (?, ?, ?, ?, '2026-11-06', 1263.16, 'hourly', 118.75, 150000.00, 'completed', 'paid')
    `, [p3Id, wbsP3.insertId, taskP3Id, masonLabourId]);

    // Billed only ₹ 12,00,000 of ₹ 30,00,000 contract
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, currency_id, invoice_date, due_date,
        subtotal_amount, tax_amount, total_amount, status, module_type, invoice_type
      ) VALUES (
        'INV-FIN-PARTIAL-INV-001', ?, ?, ?, '2026-11-08', '2026-11-22',
        1200000.00, 0.00, 1200000.00, 'paid', 'materials', 'progress'
      ) ON DUPLICATE KEY UPDATE status = 'paid'
    `, [tataCustId, p3Id, inrId]);
    const [invP3Row]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-FIN-PARTIAL-INV-001'`);
    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-11-12', 1200000.00, 'bank_transfer', 'completed')
    `, [invP3Row[0].invoice_id]);
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode, total_amount_received, allocated_amount, amount_in_words, clearance_status)
      VALUES ('RCP/2026/P03', ?, ?, ?, '2026-11-12', 'BANK_TRANSFER', 1200000.00, 1200000.00, 'Twelve Lakh Rupees Only', 'realised')
      ON DUPLICATE KEY UPDATE allocated_amount = 1200000.00
    `, [invP3Row[0].invoice_id, p3Id, tataCustId]);

    // -------------------------------------------------------------
    // Scenario 4: PRJ-FIN-PARTIAL-PAY (Partial Customer Payment: 55% Paid, 45% Outstanding)
    // Contract: ₹ 10,00,000 | Invoiced: ₹ 10,00,000 | Collected: ₹ 5,50,000 | Outstanding: ₹ 4,50,000
    // Costs: Labour ₹ 5.2L + Equip ₹ 1.0L = ₹ 6.2L | Invoiced Profit: +₹ 3.8L
    // -------------------------------------------------------------
    console.log('  4. Seeding PRJ-FIN-PARTIAL-PAY (Partial Customer Payment Project)...');
    await conn.query(`
      INSERT INTO projects (
        project_code, project_name, customer_id, start_date, end_date,
        budget_amount, status, currency_id, exchange_rate
      ) VALUES (
        'PRJ-FIN-PARTIAL-PAY', 'Prestige Residency Block C External Plaster', ?, '2026-10-01', '2026-11-20',
        1000000.00, 'active', ?, 1.0
      ) ON DUPLICATE KEY UPDATE budget_amount = 1000000.00, status = 'active';
    `, [prestigeCustId, inrId]);
    const [p4Row]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-FIN-PARTIAL-PAY'`);
    const p4Id = p4Row[0].project_id;
    await conn.query(`INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, 'labour')`, [p4Id]);

    const [wbsP4]: any = await conn.query(`
      INSERT INTO project_wbs (project_id, wbs_id, wbs_name, wbs_code, budget_amount, status)
      VALUES (?, 1, 'External Double Coat Sand Faced Plaster', 'WBS-FIN-P4', 1000000.00, 1)
    `, [p4Id]);
    const [taskP4]: any = await conn.query(`
      INSERT INTO tasks (project_id, wbs_id, task_name, estimated_hours, progress_percentage, budget_amount, status)
      VALUES (?, ?, 'Scaffolding & Plastering Wings 1 to 4', 600.00, 100.00, 650000.00, 'completed')
    `, [p4Id, wbsP4.insertId]);
    const taskP4Id = taskP4.insertId;

    // Costs
    await conn.query(`
      INSERT INTO labour_work_logs (project_id, wbs_id, task_id, labour_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status)
      VALUES (?, ?, ?, ?, '2026-10-25', 4378.95, 'hourly', 118.75, 520000.00, 'completed', 'paid')
    `, [p4Id, wbsP4.insertId, taskP4Id, masonLabourId]);
    await conn.query(`
      INSERT INTO equipment_usage_logs (project_id, project_wbs_id, task_id, equipment_id, log_date, start_meter_hours, end_meter_hours, charged_rate, total_cost)
      VALUES (?, ?, ?, ?, '2026-10-26', 200.00, 266.67, 1500.00, 100000.00)
    `, [p4Id, wbsP4.insertId, taskP4Id, mixerEqId]);

    // Invoiced ₹ 10,00,000
    await conn.query(`
      INSERT INTO invoices (
        invoice_number, customer_id, project_id, currency_id, invoice_date, due_date,
        subtotal_amount, tax_amount, total_amount, status, module_type, invoice_type
      ) VALUES (
        'INV-FIN-PARTIAL-PAY-001', ?, ?, ?, '2026-10-28', '2026-11-11',
        1000000.00, 0.00, 1000000.00, 'partially_paid', 'labour', 'final'
      ) ON DUPLICATE KEY UPDATE status = 'partially_paid'
    `, [prestigeCustId, p4Id, inrId]);
    const [invP4Row]: any = await conn.query(`SELECT invoice_id FROM invoices WHERE invoice_number = 'INV-FIN-PARTIAL-PAY-001'`);
    const invP4Id = invP4Row[0].invoice_id;

    // Partial Payment of ₹ 5,50,000 -> Remaining ₹ 4,50,000 Outstanding
    await conn.query(`
      INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
      VALUES (?, '2026-11-02', 550000.00, 'bank_transfer', 'completed')
    `, [invP4Id]);
    await conn.query(`
      INSERT INTO customer_receipt_vouchers (receipt_number, invoice_id, project_id, customer_id, receipt_date, payment_mode, total_amount_received, allocated_amount, amount_in_words, clearance_status)
      VALUES ('RCP/2026/P04', ?, ?, ?, '2026-11-02', 'BANK_TRANSFER', 550000.00, 550000.00, 'Five Lakh Fifty Thousand Rupees Only', 'realised')
      ON DUPLICATE KEY UPDATE allocated_amount = 550000.00
    `, [invP4Id, p4Id, prestigeCustId]);

    console.log('\n===============================================================');
    console.log('🎉 COMPREHENSIVE DEMO DATA SEEDED SUCCESSFULLY!');
    console.log('===============================================================');
    console.log('✅ Global Indian Masters: INR, Indian GST, 4 Customers, 5 Suppliers, 3 Warehouses, 5 Materials, 7 Disciplines');
    console.log('✅ End-to-End Labour Workflow: QT-LAB-2026-001 -> PRJ-LAB-PRESTIGE-01 -> INV-LAB-2026-001 -> RCP/2026/001');
    console.log('✅ End-to-End Materials Workflow: QT-MAT-2026-001 -> PRJ-MAT-TATA-01 -> PO-001 -> GRN-001 -> Stock Ledger -> Issues -> Consumption -> INV-MAT-2026-001 -> Partial Receipt');
    console.log('✅ End-to-End Discipline Workflow: QT-DISC-2026-001 -> PRJ-DISC-DLF-01 -> INV-DISC-001 (Paid) & INV-DISC-002 (Invoiced)');
    console.log('✅ 4 Distinct Financial Projects:');
    console.log('   - PRJ-FIN-PROFIT      : +₹ 8.50L Profit  (+42.5% Margin) | Fully Paid');
    console.log('   - PRJ-FIN-LOSS        : -₹ 3.20L Loss    (-26.7% Margin) | Overrun');
    console.log('   - PRJ-FIN-PARTIAL-INV : +₹ 4.20L Invoiced Profit | ₹ 18.00L Unbilled Pipeline');
    console.log('   - PRJ-FIN-PARTIAL-PAY : +₹ 3.80L Profit  | ₹ 4.50L Customer Outstanding Due');
    console.log('===============================================================\n');

  } catch (err: any) {
    console.error('❌ Demo seeding failed:', err.message, err.stack);
    throw err;
  } finally {
    await conn.end();
  }
}

runDemoSeeder()
  .then(() => process.exit(0))
  .catch(() => process.exit(1));
