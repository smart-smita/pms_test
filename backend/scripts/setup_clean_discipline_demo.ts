import { dbPool } from '../src/config/db';
import bcrypt from 'bcrypt';

export async function setupCleanDisciplineDemo() {
  console.log('=====================================================');
  console.log('🧹 CLEANING DISCIPLINE TEST DATA & SEEDING MULTI-CUSTOMER DEMO');
  console.log('=====================================================\n');

  const conn = await dbPool.getConnection();

  try {
    await conn.beginTransaction();
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');

    // 1. Identify test discipline projects to clear (exclude foundation labour/materials PRJ 1, 2)
    const [testProjects]: any = await conn.query(
      `SELECT project_id, project_code, project_name FROM projects 
       WHERE project_id > 3 OR project_code LIKE 'PRJ-TEST-%' OR project_code LIKE 'PRJ-DISC-%' OR project_code LIKE 'PRJ-AUTO-%' OR project_code LIKE 'PRJ-QUO-%' OR project_code LIKE 'FML-DISC-%' OR project_code LIKE 'PRJ-QT-%' OR project_code LIKE 'MC-PRJ-%' OR project_code LIKE 'PRJ-MC-%'`
    );

    const projectIds = testProjects.map((p: any) => p.project_id);
    console.log(`Found ${projectIds.length} test project(s) to remove.`);

    if (projectIds.length > 0) {
      const pList = projectIds.join(',');
      
      // Clear all child financial & execution records of test projects
      await conn.query(`DELETE FROM receipt_allocations WHERE receipt_id IN (SELECT receipt_id FROM customer_receipt_vouchers WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM customer_receipt_vouchers WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM invoice_payments WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM invoice_item_sources WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM invoices WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM payment_slabs WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM discipline_demand_items WHERE demand_id IN (SELECT demand_id FROM discipline_demands WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM discipline_demands WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM site_survey_photos WHERE survey_id IN (SELECT survey_id FROM site_surveys WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM site_surveys WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM customer_co_applicants WHERE project_customer_id IN (SELECT id FROM project_customers WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM project_customers WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM project_allocations WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM timesheets WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM task_assignments WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM tasks WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM project_wbs WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM project_modules WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM project_taxes WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM project_terms_snapshots WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM project_terms_templates WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM planning WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM quotation_disciplines WHERE quotation_id IN (SELECT quotation_id FROM quotations WHERE project_id IN (${pList}))`);
      await conn.query(`DELETE FROM quotations WHERE project_id IN (${pList})`);
      await conn.query(`DELETE FROM projects WHERE project_id IN (${pList})`);
      console.log('✓ Successfully purged test discipline projects and all associated child entities.');
    }

    // Clean test/junk customers
    await conn.query(`DELETE FROM customer_portal_accounts WHERE customer_id IN (SELECT customer_id FROM customers WHERE customer_code LIKE 'CUST-37%' OR customer_name LIKE 'ssss testing%' OR customer_name LIKE '%test%')`);
    await conn.query(`DELETE FROM customers WHERE customer_code LIKE 'CUST-37%' OR customer_name LIKE 'ssss testing%' OR customer_name LIKE '%test%'`);
    console.log('✓ Purged test/junk customer records.');

    // 2. Ensure Category in allocation_categories
    let categoryId: number;
    const [catRows]: any = await conn.query(`SELECT id FROM allocation_categories WHERE category_name = 'Residential Apartments' LIMIT 1`);
    if (catRows.length > 0) {
      categoryId = catRows[0].id;
    } else {
      const [catIns]: any = await conn.query(
        `INSERT INTO allocation_categories (category_code, category_name, description, status) 
         VALUES ('RES-APT', 'Residential Apartments', 'Luxury residential apartments and flats', 'active')`
      );
      categoryId = catIns.insertId;
    }
    console.log(`✓ Allocation Category: Residential Apartments (ID: ${categoryId})`);

    // 3. Ensure Flagship Demo Customers
    // Customer A: Al Futtaim Group
    let custAId: number;
    const [cARows]: any = await conn.query(`SELECT customer_id FROM customers WHERE customer_code = 'CUST-ALFUTTAIM-01' LIMIT 1`);
    if (cARows.length > 0) {
      custAId = cARows[0].customer_id;
    } else {
      const [cIns]: any = await conn.query(
        `INSERT INTO customers (customer_code, customer_name, contact_person, email, contact_number, country_id, currency_id, city, address, status)
         VALUES ('CUST-ALFUTTAIM-01', 'Al Futtaim Developments LLC', 'Tariq Al Futtaim', 'commercial@alfuttaim-demo.ae', '+971 4 208 5000', 1, 1, 'Dubai', 'Festival City Tower, Dubai, UAE', 'active')`
      );
      custAId = cIns.insertId;
    }

    // Customer B: Sobha Realty
    let custBId: number;
    const [cBRows]: any = await conn.query(`SELECT customer_id FROM customers WHERE customer_code = 'CUST-SOBHA-01' LIMIT 1`);
    if (cBRows.length > 0) {
      custBId = cBRows[0].customer_id;
    } else {
      const [cIns]: any = await conn.query(
        `INSERT INTO customers (customer_code, customer_name, contact_person, email, contact_number, country_id, currency_id, city, address, status)
         VALUES ('CUST-SOBHA-01', 'Sobha Realty LLC', 'Rajiv Menon', 'accounts@sobharealty-demo.ae', '+971 4 423 3000', 1, 1, 'Dubai', 'Sobha Hartland, Nad Al Sheba, Dubai, UAE', 'active')`
      );
      custBId = cIns.insertId;
    }
    console.log(`✓ Customers verified: Al Futtaim (ID: ${custAId}), Sobha Realty (ID: ${custBId})`);

    // Customer Portal for Al Futtaim
    const hashedPassword = await bcrypt.hash('Demo@1234', 10);
    const [cpaRows]: any = await conn.query(`SELECT id FROM customer_portal_accounts WHERE customer_id = ?`, [custAId]);
    if (cpaRows.length === 0) {
      await conn.query(
        `INSERT INTO customer_portal_accounts (customer_id, login_identifier, password_hash, role_id, status)
         VALUES (?, 'ALFUTTAIM-01', ?, 2544, 'active')`,
        [custAId, hashedPassword]
      );
      console.log('✓ Provisioned Customer Portal account for Al Futtaim (ALFUTTAIM-01 / Demo@1234)');
    }

    // 4. Create Flagship Multi-Customer Project: Green Valley Residency
    const [prjIns]: any = await conn.query(
      `INSERT INTO projects (
        project_code, project_name, customer_management_type, customer_id, project_type_id, 
        country_id, currency_id, status, start_date, end_date, budget_amount, 
        approved_quotation_value, project_address, note
      ) VALUES (
        'PRJ-MC-VALLEY-01', 'Green Valley Residency', 'multiple_customers', NULL, 12,
        1, 1, 'active', '2026-11-01', '2027-10-31', 813750.00,
        813750.00, 'Plot 104, Business Bay, Dubai, UAE', 'Turnkey Multi-Customer Residential Development with Discipline Execution'
      )`
    );
    const projectId = prjIns.insertId;
    console.log(`✓ Created Flagship Multi-Customer Project: Green Valley Residency (ID: ${projectId})`);

    // Add module
    await conn.query(`INSERT INTO project_modules (project_id, module_type) VALUES (?, 'discipline')`, [projectId]);

    // 5. Create 3 Inventory Allocations / Units
    // Unit 1: Flat 101 (Allocated to Al Futtaim)
    const [u1Ins]: any = await conn.query(
      `INSERT INTO project_allocations (
        project_id, category_id, category_label, allocation_code, allocation_name, 
        unit_symbol, quantity_or_size, base_rate, base_value,
        attributes_json, status, notes
      ) VALUES (
        ?, ?, 'Residential', 'FLAT-101', 'Executive 1BHK Suite - Flat 101',
        'Sq.Ft', 650.00, 500.00, 325000.00,
        ?, 'allocated', 'Allocated to Al Futtaim Developments LLC'
      )`,
      [projectId, categoryId, JSON.stringify({ unit_type: 'flat', configuration: '1 BHK', floor: '1st Floor' })]
    );
    const alloc1Id = u1Ins.insertId;

    // Unit 2: Flat 102 (Allocated to Sobha Realty)
    const [u2Ins]: any = await conn.query(
      `INSERT INTO project_allocations (
        project_id, category_id, category_label, allocation_code, allocation_name, 
        unit_symbol, quantity_or_size, base_rate, base_value,
        attributes_json, status, notes
      ) VALUES (
        ?, ?, 'Residential', 'FLAT-102', 'Luxury 2BHK Suite - Flat 102',
        'Sq.Ft', 900.00, 500.00, 450000.00,
        ?, 'allocated', 'Allocated to Sobha Realty LLC'
      )`,
      [projectId, categoryId, JSON.stringify({ unit_type: 'flat', configuration: '2 BHK', floor: '1st Floor' })]
    );
    const alloc2Id = u2Ins.insertId;

    // Unit 3: Flat 201 (Available)
    await conn.query(
      `INSERT INTO project_allocations (
        project_id, category_id, category_label, allocation_code, allocation_name, 
        unit_symbol, quantity_or_size, base_rate, base_value,
        attributes_json, status, notes
      ) VALUES (
        ?, ?, 'Residential', 'FLAT-201', 'Premium 3BHK Penthouse - Flat 201',
        'Sq.Ft', 1300.00, 500.00, 650000.00,
        ?, 'available', 'Unallocated inventory ready for client agreement'
      )`,
      [projectId, categoryId, JSON.stringify({ unit_type: 'flat', configuration: '3 BHK', floor: '2nd Floor' })]
    );
    console.log('✓ Created 3 Project Allocations (Flat 101, Flat 102, Flat 201).');

    // 6. Create Customer Agreements (project_customers)
    // Customer 1 Agreement
    const [pc1Ins]: any = await conn.query(
      `INSERT INTO project_customers (
        project_id, customer_id, allocation_id, unit_number, booking_date, agreement_date,
        base_amount, agreement_value, discount_amount, tax_percentage, status,
        remarks
      ) VALUES (
        ?, ?, ?, 'Flat 101', '2026-11-01', '2026-11-05',
        325000.00, 341250.00, 0.00, 5.00, 'active',
        'Official commercial allotment agreement'
      )`,
      [projectId, custAId, alloc1Id]
    );
    const pc1Id = pc1Ins.insertId;

    // Co-applicant for Customer 1
    await conn.query(
      `INSERT INTO customer_co_applicants (project_customer_id, co_applicant_name, relationship, id_type, id_number, contact_number, email)
       VALUES (?, 'Fatima Al Futtaim', 'Partner / Co-Owner', 'Emirates ID', '784-1985-1234567-1', '+971 50 123 4567', 'fatima.futtaim@alfuttaim-demo.ae')`,
      [pc1Id]
    );

    // Customer 2 Agreement
    const [pc2Ins]: any = await conn.query(
      `INSERT INTO project_customers (
        project_id, customer_id, allocation_id, unit_number, booking_date, agreement_date,
        base_amount, agreement_value, discount_amount, tax_percentage, status,
        remarks
      ) VALUES (
        ?, ?, ?, 'Flat 102', '2026-11-03', '2026-11-08',
        450000.00, 472500.00, 0.00, 5.00, 'active',
        'Sobha Realty commercial agreement'
      )`,
      [projectId, custBId, alloc2Id]
    );
    const pc2Id = pc2Ins.insertId;
    console.log('✓ Created 2 Customer Agreements with co-applicant.');

    // 7. Quotations for Each Customer
    // Quotation A
    const [q1Ins]: any = await conn.query(
      `INSERT INTO quotations (
        quotation_code, quotation_date, validity_date, customer_id, project_id, project_customer_id, allocation_id,
        new_project_name, quotation_type, total_amount, subtotal_amount, discount_amount, tax_amount,
        status, currency_id, terms_conditions
      ) VALUES (
        'QT-MC-VALLEY-001', '2026-11-05', '2027-01-31', ?, ?, ?, ?,
        'Green Valley Residency - Flat 101', 'discipline', 341250.00, 325000.00, 0.00, 16250.00,
        'approved', 1, 'Standard UAE FIDIC commercial terms for residential unit fitout.'
      )`,
      [custAId, projectId, pc1Id, alloc1Id]
    );
    const q1Id = q1Ins.insertId;

    // Quotation B
    const [q2Ins]: any = await conn.query(
      `INSERT INTO quotations (
        quotation_code, quotation_date, validity_date, customer_id, project_id, project_customer_id, allocation_id,
        new_project_name, quotation_type, total_amount, subtotal_amount, discount_amount, tax_amount,
        status, currency_id, terms_conditions
      ) VALUES (
        'QT-MC-VALLEY-002', '2026-11-08', '2027-02-28', ?, ?, ?, ?,
        'Green Valley Residency - Flat 102', 'discipline', 472500.00, 450000.00, 0.00, 22500.00,
        'approved', 1, 'Sobha Realty commercial terms.'
      )`,
      [custBId, projectId, pc2Id, alloc2Id]
    );
    const q2Id = q2Ins.insertId;

    // Link quotations back to project_customers
    await conn.query(`UPDATE project_customers SET quotation_id = ? WHERE id = ?`, [q1Id, pc1Id]);
    await conn.query(`UPDATE project_customers SET quotation_id = ? WHERE id = ?`, [q2Id, pc2Id]);

    // Quotation disciplines
    await conn.query(
      `INSERT INTO quotation_disciplines (quotation_id, discipline_id, discipline_name, planned_hours, amount, status, wbs_type, module_type)
       VALUES (?, 1, 'Civil Works', 120, 150000.00, 'active', 'discipline', 'discipline'),
              (?, 4, 'HVAC & Air Conditioning', 80, 100000.00, 'active', 'discipline', 'discipline'),
              (?, 2, 'Electrical Installation', 60, 75000.00, 'active', 'discipline', 'discipline')`,
      [q1Id, q1Id, q1Id]
    );
    console.log('✓ Created 2 Approved Customer Quotations with Disciplines.');

    // 8. Payment Slabs for Customer 1 (Total: 341,250.00)
    // Slab 1: 10% (34,125.00)
    const [s1Ins]: any = await conn.query(
      `INSERT INTO payment_slabs (
        project_id, project_customer_id, allocation_id, quotation_id, slab_name, percentage,
        calculated_amount, base_amount, tax_amount, paid_amount, status, is_invoiced, trigger_type, sort_order
      ) VALUES (
        ?, ?, ?, ?, 'Booking Advance (10%)', 10.00,
        34125.00, 32500.00, 1625.00, 34125.00, 'paid', 1, 'manual', 1
      )`,
      [projectId, pc1Id, alloc1Id, q1Id]
    );
    const slab1Id = s1Ins.insertId;

    // Slab 2: 30% (102,375.00)
    const [s2Ins]: any = await conn.query(
      `INSERT INTO payment_slabs (
        project_id, project_customer_id, allocation_id, quotation_id, slab_name, percentage,
        calculated_amount, base_amount, tax_amount, paid_amount, status, is_invoiced, trigger_type, sort_order
      ) VALUES (
        ?, ?, ?, ?, 'Foundation & Structure (30%)', 30.00,
        102375.00, 97500.00, 4875.00, 0.00, 'billed', 1, 'milestone', 2
      )`,
      [projectId, pc1Id, alloc1Id, q1Id]
    );
    const slab2Id = s2Ins.insertId;

    // Slab 3: 40% (136,500.00)
    await conn.query(
      `INSERT INTO payment_slabs (
        project_id, project_customer_id, allocation_id, quotation_id, slab_name, percentage,
        calculated_amount, base_amount, tax_amount, paid_amount, status, is_invoiced, trigger_type, sort_order
      ) VALUES (
        ?, ?, ?, ?, 'Fitout & MEP Disciplines (40%)', 40.00,
        136500.00, 130000.00, 6500.00, 0.00, 'pending', 0, 'milestone', 3
      )`,
      [projectId, pc1Id, alloc1Id, q1Id]
    );

    // Slab 4: 20% (68,250.00)
    await conn.query(
      `INSERT INTO payment_slabs (
        project_id, project_customer_id, allocation_id, quotation_id, slab_name, percentage,
        calculated_amount, base_amount, tax_amount, paid_amount, status, is_invoiced, trigger_type, sort_order
      ) VALUES (
        ?, ?, ?, ?, 'Final Testing & Handover (20%)', 20.00,
        68250.00, 65000.00, 3250.00, 0.00, 'pending', 0, 'completion', 4
      )`,
      [projectId, pc1Id, alloc1Id, q1Id]
    );

    // Payment Slabs for Customer 2 (Total: 472,500.00)
    // Slab B1: 15% (70,875.00)
    const [sB1Ins]: any = await conn.query(
      `INSERT INTO payment_slabs (
        project_id, project_customer_id, allocation_id, quotation_id, slab_name, percentage,
        calculated_amount, base_amount, tax_amount, paid_amount, status, is_invoiced, trigger_type, sort_order
      ) VALUES (
        ?, ?, ?, ?, 'Booking Advance (15%)', 15.00,
        70875.00, 67500.00, 3375.00, 0.00, 'billed', 1, 'manual', 1
      )`,
      [projectId, pc2Id, alloc2Id, q2Id]
    );
    const slabB1Id = sB1Ins.insertId;

    await conn.query(
      `INSERT INTO payment_slabs (
        project_id, project_customer_id, allocation_id, quotation_id, slab_name, percentage,
        calculated_amount, base_amount, tax_amount, paid_amount, status, is_invoiced, trigger_type, sort_order
      ) VALUES 
      (?, ?, ?, ?, 'Superstructure & Framing (35%)', 35.00, 165375.00, 157500.00, 7875.00, 0.00, 'pending', 0, 'milestone', 2),
      (?, ?, ?, ?, 'Architectural & Interior (30%)', 30.00, 141750.00, 135000.00, 6750.00, 0.00, 'pending', 0, 'milestone', 3),
      (?, ?, ?, ?, 'Handover & Keys (20%)', 20.00, 94500.00, 90000.00, 4500.00, 0.00, 'pending', 0, 'completion', 4)`,
      [projectId, pc2Id, alloc2Id, q2Id, projectId, pc2Id, alloc2Id, q2Id, projectId, pc2Id, alloc2Id, q2Id]
    );
    console.log('✓ Created 4 Slabs for Customer 1 and 4 Slabs for Customer 2.');

    // 9. Invoices & Receipts
    // Customer 1 Invoice 1 (Paid Advance: 34,125.00)
    const [inv1Ins]: any = await conn.query(
      `INSERT INTO invoices (
        invoice_number, project_id, customer_id, project_customer_id, allocation_id, quotation_id, slab_id,
        invoice_date, due_date, subtotal_amount, gross_amount, taxable_amount, tax_amount, discount_amount, total_amount,
        status, currency_id, invoice_type, billing_frequency
      ) VALUES (
        'INV-MC-VALLEY-001', ?, ?, ?, ?, ?, ?,
        '2026-11-06', '2026-11-20', 32500.00, 32500.00, 32500.00, 1625.00, 0.00, 34125.00,
        'paid', 1, 'milestone', 'milestone'
      )`,
      [projectId, custAId, pc1Id, alloc1Id, q1Id, slab1Id]
    );
    const inv1Id = inv1Ins.insertId;

    await conn.query(
      `INSERT INTO invoice_items (invoice_id, description, quantity, rate, amount, tax_percentage, tax_amount, module_type)
       VALUES (?, 'Milestone 1: Booking Advance (10%) - Flat 101', 1.00, 32500.00, 34125.00, 5.00, 1625.00, 'discipline')`,
      [inv1Id]
    );

    // Customer 1 Invoice 2 (Billed Foundation: 102,375.00, Unpaid)
    const [inv2Ins]: any = await conn.query(
      `INSERT INTO invoices (
        invoice_number, project_id, customer_id, project_customer_id, allocation_id, quotation_id, slab_id,
        invoice_date, due_date, subtotal_amount, gross_amount, taxable_amount, tax_amount, discount_amount, total_amount,
        status, currency_id, invoice_type, billing_frequency
      ) VALUES (
        'INV-MC-VALLEY-002', ?, ?, ?, ?, ?, ?,
        '2026-11-20', '2026-12-05', 97500.00, 97500.00, 97500.00, 4875.00, 0.00, 102375.00,
        'approved', 1, 'milestone', 'milestone'
      )`,
      [projectId, custAId, pc1Id, alloc1Id, q1Id, slab2Id]
    );
    const inv2Id = inv2Ins.insertId;

    await conn.query(
      `INSERT INTO invoice_items (invoice_id, description, quantity, rate, amount, tax_percentage, tax_amount, module_type)
       VALUES (?, 'Milestone 2: Foundation & Structure (30%) - Flat 101', 1.00, 97500.00, 102375.00, 5.00, 4875.00, 'discipline')`,
      [inv2Id]
    );

    // Customer 2 Invoice 1 (Billed Advance: 70,875.00, Unpaid)
    const [inv3Ins]: any = await conn.query(
      `INSERT INTO invoices (
        invoice_number, project_id, customer_id, project_customer_id, allocation_id, quotation_id, slab_id,
        invoice_date, due_date, subtotal_amount, gross_amount, taxable_amount, tax_amount, discount_amount, total_amount,
        status, currency_id, invoice_type, billing_frequency
      ) VALUES (
        'INV-MC-VALLEY-003', ?, ?, ?, ?, ?, ?,
        '2026-11-10', '2026-11-25', 67500.00, 67500.00, 67500.00, 3375.00, 0.00, 70875.00,
        'approved', 1, 'milestone', 'milestone'
      )`,
      [projectId, custBId, pc2Id, alloc2Id, q2Id, slabB1Id]
    );
    const inv3Id = inv3Ins.insertId;

    await conn.query(
      `INSERT INTO invoice_items (invoice_id, description, quantity, rate, amount, tax_percentage, tax_amount, module_type)
       VALUES (?, 'Milestone 1: Booking Advance (15%) - Flat 102', 1.00, 67500.00, 70875.00, 5.00, 3375.00, 'discipline')`,
      [inv3Id]
    );

    // Customer Receipt Voucher for Customer 1 (Paid 34,125.00)
    const [crvIns]: any = await conn.query(
      `INSERT INTO customer_receipt_vouchers (
        receipt_number, project_id, project_customer_id, allocation_id, customer_id, receipt_date,
        payment_mode, instrument_reference, total_amount_received, allocated_amount, unallocated_amount,
        amount_in_words, remarks, currency_id
      ) VALUES (
        'CRV-MC-2026-0001', ?, ?, ?, ?, '2026-11-08',
        'bank_transfer', 'DXB-WIRE-88901', 34125.00, 34125.00, 0.00,
        'Thirty-Four Thousand One Hundred Twenty-Five Dirhams Only',
        'Booking advance payment received via Emirates NBD Wire Transfer', 1
      )`,
      [projectId, pc1Id, alloc1Id, custAId]
    );
    const receiptId = crvIns.insertId;

    await conn.query(
      `INSERT INTO receipt_allocations (receipt_id, invoice_id, slab_id, allocated_amount)
       VALUES (?, ?, ?, 34125.00)`,
      [receiptId, inv1Id, slab1Id]
    );
    console.log('✓ Created 3 Invoices and 1 Customer Receipt Voucher.');

    // 10. Project Disciplines (project_wbs), Execution Tasks, and Timesheets
    const [wbs1Ins]: any = await conn.query(
      `INSERT INTO project_wbs (
        project_id, wbs_id, wbs_code, wbs_name, discipline_name, wbs_type, unit,
        planned_quantity, rate, total_hours, budget_amount, actual_hours, progress_percent,
        start_date, end_date, actual_start_date, actual_end_date, status, display_order
      ) VALUES 
      (?, 1, 'DISC-ARCH-01', 'Architectural & Space Planning', 'Architectural & Space Planning', 'discipline', 'Hours', 48.00, 1666.67, 48.00, 80000.00, 48.00, 100.00, '2026-11-02', '2026-11-15', '2026-11-02', '2026-11-15', 1, 1),
      (?, 1, 'DISC-CIVIL-01', 'Civil Works & RCC Structure', 'Civil Works & RCC Structure', 'discipline', 'Hours', 120.00, 1250.00, 120.00, 150000.00, 120.00, 100.00, '2026-11-05', '2026-11-20', '2026-11-05', '2026-11-20', 1, 2),
      (?, 4, 'DISC-MEP-HVAC', 'HVAC & Mechanical Systems', 'HVAC & Mechanical Systems', 'discipline', 'Hours', 80.00, 1250.00, 80.00, 100000.00, 40.00, 50.00, '2026-11-10', '2026-11-30', '2026-11-10', NULL, 1, 3),
      (?, 1, 'DISC-ELEC-01', 'Electrical Infrastructure', 'Electrical Infrastructure', 'discipline', 'Hours', 60.00, 1250.00, 60.00, 75000.00, 15.00, 25.00, '2026-11-15', '2026-12-05', '2026-11-15', NULL, 1, 4)`,
      [projectId, projectId, projectId, projectId]
    );
    const archWbsId = wbs1Ins.insertId;
    const civilWbsId = archWbsId + 1;

    const [t1Ins]: any = await conn.query(
      `INSERT INTO tasks (
        project_id, wbs_id, task_name, start_date, target_date, estimated_hours,
        budget_amount, actual_cost, progress_percentage, status, priority, description
      ) VALUES (
        ?, ?, 'Architectural & Space Fitout Planning', '2026-11-02', '2026-11-15', 48.00,
        80000.00, 15000.00, 100, 'completed', 'high', 'Execution of complete architectural design drawings for Flat 101'
      )`,
      [projectId, archWbsId]
    );
    const t1Id = t1Ins.insertId;

    const [t2Ins]: any = await conn.query(
      `INSERT INTO tasks (
        project_id, wbs_id, task_name, start_date, target_date, estimated_hours,
        budget_amount, actual_cost, progress_percentage, status, priority, description
      ) VALUES (
        ?, ?, 'RCC Structure Reinforcement & Shuttering', '2026-11-05', '2026-11-20', 120.00,
        150000.00, 17500.00, 100, 'completed', 'high', 'Structural RCC execution verified on-site'
      )`,
      [projectId, civilWbsId]
    );
    const t2Id = t2Ins.insertId;

    // Log verified timesheets for completed tasks
    await conn.query(
      `INSERT INTO timesheets (project_id, wbs_id, task_id, employee_id, log_date, working_hours, comment, rate_snapshot, cost)
       VALUES 
       (?, ?, ?, 89, '2026-11-10', 48.00, 'Architectural fitout execution & technical space planning approved', 312.50, 15000.00),
       (?, ?, ?, 90, '2026-11-18', 120.00, 'Structural RCC reinforcement & shuttering completed on site', 145.83, 17500.00)`,
      [projectId, archWbsId, t1Id, projectId, civilWbsId, t2Id]
    );

    // Assign workers to tasks
    await conn.query(
      `INSERT INTO task_assignments (task_id, employee_id) VALUES (?, 89), (?, 90)`,
      [t1Id, t2Id]
    );

    // Site Survey
    const [ssIns]: any = await conn.query(
      `INSERT INTO site_surveys (
        project_id, customer_id, survey_code, survey_date, comments, remarks, status, conducted_by
      ) VALUES (
        ?, ?, 'SRV-MC-VALLEY-001', '2026-11-18',
        'Quality inspection completed. 100% architectural and structural compliance verified.',
        'Ready for billing', 'completed', 1
      )`,
      [projectId, custAId]
    );
    const surveyId = ssIns.insertId;

    await conn.query(
      `INSERT INTO site_survey_photos (survey_id, file_path, caption)
       VALUES (?, '/uploads/surveys/demo_inspection_photo.jpg', 'Structural RCC inspection complete')`,
      [surveyId]
    );

    // Customer Demand against completed work
    const [dmdIns]: any = await conn.query(
      `INSERT INTO discipline_demands (
        demand_number, project_id, project_customer_id, allocation_id, customer_id, quotation_id, survey_id,
        demand_type, unit_number, basic_value, taxable_amount, tax_percentage, total_tax_amount, grand_total, now_pay_amount,
        currency_id, status, remarks
      ) VALUES (
        'DEM-MC-VALLEY-001', ?, ?, ?, ?, ?, ?,
        'survey_completion_demand', 'Flat 101', 32500.00, 32500.00, 5.00, 1625.00, 34125.00, 34125.00,
        1, 'invoiced', 'Demand against completed structural milestone with photographic evidence'
      )`,
      [projectId, pc1Id, alloc1Id, custAId, q1Id, surveyId]
    );
    const demandId = dmdIns.insertId;

    await conn.query(
      `INSERT INTO discipline_demand_items (demand_id, task_id, item_name, description, unit, approved_quantity, approved_rate, amount, completion_percentage)
       VALUES (?, ?, 'Architectural & Space Fitout Planning', 'Architectural drawings and space fitout planning', 'Sets', 1.00, 15000.00, 15000.00, 100.00),
              (?, ?, 'RCC Structure Reinforcement & Shuttering', 'Structural columns and reinforcement casting', 'Sets', 1.00, 17500.00, 17500.00, 100.00)`,
      [demandId, t1Id, demandId, t2Id]
    );
    console.log('✓ Created Site Survey and Completed-Work Demand with Photographic Evidence.');

    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    await conn.commit();

    console.log('\n=====================================================');
    console.log('🎉 1-ENTRY MULTI-CUSTOMER DEMO SEEDED SUCCESSFULLY!');
    console.log('=====================================================');
    console.log(`📌 Project: Green Valley Residency (PRJ-MC-VALLEY-01) [ID: ${projectId}]`);
    console.log(`📌 Type: Multi-Customer (multiple_customers)`);
    console.log(`📌 Allocations: 3 (Flat 101 - Allocated, Flat 102 - Allocated, Flat 201 - Available)`);
    console.log(`📌 Customer 1: Al Futtaim Developments LLC (Agreed: AED 341,250 | Paid: AED 34,125 | Out: AED 102,375)`);
    console.log(`📌 Customer 2: Sobha Realty LLC (Agreed: AED 472,500 | Billed: AED 70,875 | Out: AED 70,875)`);
    console.log(`📌 Consolidated Portfolio: Agreed AED 813,750 | Invoiced AED 207,375 | Paid AED 34,125 | Outstanding AED 173,250`);
    console.log(`📌 Customer Portal Login: ALFUTTAIM-01 / Demo@1234`);
    console.log('=====================================================\n');

  } catch (err) {
    await conn.rollback();
    await conn.query('SET FOREIGN_KEY_CHECKS = 1').catch(() => {});
    console.error('❌ Failed to setup clean demo:', err);
    throw err;
  } finally {
    conn.release();
  }
}

if (require.main === module) {
  setupCleanDisciplineDemo()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
