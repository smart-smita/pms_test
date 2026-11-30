"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.setupCleanLabourDemo = setupCleanLabourDemo;
const db_1 = require("../src/config/db");
async function setupCleanLabourDemo() {
    console.log('=====================================================');
    console.log('🧹 CLEANING & SEEDING LABOUR MODULE DEMO DATA');
    console.log('=====================================================\n');
    const conn = await db_1.dbPool.getConnection();
    try {
        await conn.beginTransaction();
        await conn.query('SET FOREIGN_KEY_CHECKS = 0');
        // 1. Identify previous test labour projects/quotations to clean
        const [testLabourProjects] = await conn.query(`SELECT project_id, project_code, project_name FROM projects 
       WHERE project_code LIKE 'PRJ-LAB-%' OR project_name LIKE '%Sobha Crystal Towers%'`);
        const projectIds = testLabourProjects.map((p) => p.project_id);
        console.log(`Found ${projectIds.length} previous test labour project(s) to remove.`);
        if (projectIds.length > 0) {
            const pList = projectIds.join(',');
            await conn.query(`DELETE FROM receipt_allocations WHERE receipt_id IN (SELECT receipt_id FROM customer_receipt_vouchers WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM customer_receipt_vouchers WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM invoice_payments WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM invoices WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM payment_slabs WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM timesheets WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM labour_work_logs WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM task_dependencies WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id IN (${pList})) OR predecessor_task_id IN (SELECT task_id FROM tasks WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM task_assignments WHERE task_id IN (SELECT task_id FROM tasks WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM tasks WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM project_wbs WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM project_modules WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM project_taxes WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM planning WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM quotation_wbs_labour WHERE quotation_id IN (SELECT quotation_id FROM quotations WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM quotation_taxes WHERE quotation_id IN (SELECT quotation_id FROM quotations WHERE project_id IN (${pList}))`);
            await conn.query(`DELETE FROM quotations WHERE project_id IN (${pList})`);
            await conn.query(`DELETE FROM projects WHERE project_id IN (${pList})`);
            console.log('✓ Cleared previous labour project and child execution data.');
        }
        // Clean any orphaned labour quotations
        const [orphanQuotations] = await conn.query(`SELECT quotation_id FROM quotations WHERE quotation_code LIKE 'QT-LAB-%'`);
        if (orphanQuotations.length > 0) {
            const qList = orphanQuotations.map((q) => q.quotation_id).join(',');
            await conn.query(`DELETE FROM quotation_wbs_labour WHERE quotation_id IN (${qList})`);
            await conn.query(`DELETE FROM quotation_taxes WHERE quotation_id IN (${qList})`);
            await conn.query(`DELETE FROM payment_slabs WHERE quotation_id IN (${qList})`);
            await conn.query(`DELETE FROM quotations WHERE quotation_id IN (${qList})`);
            console.log(`✓ Cleared ${orphanQuotations.length} orphaned labour quotation(s).`);
        }
        // 2. Ensure Client / Customer Exists (Sobha Contracting LLC)
        let customerId;
        const [existingCust] = await conn.query(`SELECT customer_id FROM customers WHERE customer_code = 'CUST-SOBHA-01' LIMIT 1`);
        if (existingCust.length > 0) {
            customerId = existingCust[0].customer_id;
            await conn.query(`UPDATE customers SET 
           customer_name = 'Sobha Realty & Contracting LLC',
           contact_person = 'Karim Al-Sayed',
           email = 'contracts@sobha.ae',
           contact_number = '+971 4 456 7890',
           address = 'Sobha Hartland, Nad Al Sheba 1, Dubai, UAE',
           country_id = 2,
           status = 'active'
         WHERE customer_id = ?`, [customerId]);
            console.log(`✓ Verified existing customer: Sobha Contracting LLC (ID: ${customerId})`);
        }
        else {
            const [newCust] = await conn.query(`INSERT INTO customers (
           customer_name, customer_code, contact_person, email, contact_number, 
           address, country_id, status, created_at
         ) VALUES (
           'Sobha Realty & Contracting LLC', 'CUST-SOBHA-01', 'Karim Al-Sayed', 
           'contracts@sobha.ae', '+971 4 456 7890', 'Sobha Hartland, Nad Al Sheba 1, Dubai, UAE', 
           2, 'active', NOW()
         )`);
            customerId = newCust.insertId;
            console.log(`✓ Created customer: Sobha Contracting LLC (ID: ${customerId})`);
        }
        // 3. Ensure Currencies and Taxes
        // UAE VAT 5% (tax_id 2 or find tax with 5%)
        let taxId = 2;
        const [taxRows] = await conn.query(`SELECT tax_id, tax_percentage FROM taxes WHERE tax_percentage = 5.00 LIMIT 1`);
        if (taxRows.length > 0)
            taxId = taxRows[0].tax_id;
        const currencyId = 3; // AED
        // 4. Create Labour Quotation
        const quotationCode = 'QT-LAB-2026-0001';
        const baseSubtotal = 92800.00;
        const taxAmount = 4640.00; // 5%
        const totalAmount = 97440.00;
        const [qRes] = await conn.query(`INSERT INTO quotations (
         quotation_code, quotation_type, customer_id, currency_id, exchange_rate,
         quotation_date, validity_date, description, subtotal_amount, tax_amount, total_amount,
         base_currency_amount, status, revision_number, created_by, approved_by, approved_at,
         is_deleted, tax_id, tax_type, planning_required, billing_frequency, created_at
       ) VALUES (
         ?, 'labour', ?, ?, 1.000000,
         '2026-11-01', '2026-12-31', 'Turnkey Specialized Civil, MEP & Finishing Labour Force for Sobha Crystal Towers',
         ?, ?, ?, ?, 'approved', 1, 1, 1, NOW(),
         0, ?, 'VAT', 1, 'milestone', NOW()
       )`, [quotationCode, customerId, currencyId, baseSubtotal, taxAmount, totalAmount, totalAmount, taxId]);
        const quotationId = qRes.insertId;
        console.log(`✓ Created Labour Quotation: ${quotationCode} (ID: ${quotationId})`);
        // Insert Quotation Tax
        await conn.query(`INSERT INTO quotation_taxes (quotation_id, tax_id, tax_name, tax_percentage, taxable_amount, tax_amount)
       VALUES (?, ?, 'UAE VAT (5%)', 5.00, ?, ?)`, [quotationId, taxId, baseSubtotal, taxAmount]);
        // Insert 5 Specialized Labour Roles in quotation_wbs_labour
        const labourRoles = [
            { role: 'Senior Project / Site Engineer', hours: 160, rate: 120.00, amount: 19200.00 },
            { role: 'Master Mason / Shuttering Foreman', hours: 240, rate: 75.00, amount: 18000.00 },
            { role: 'Structural Steel Fabricator & Welder', hours: 200, rate: 80.00, amount: 16000.00 },
            { role: 'Certified Electrical Technician', hours: 180, rate: 70.00, amount: 12600.00 },
            { role: 'General Construction Labour Crew (4 Person Crew)', hours: 600, rate: 45.00, amount: 27000.00 },
        ];
        for (const lr of labourRoles) {
            await conn.query(`INSERT INTO quotation_wbs_labour (
           quotation_id, labour_name, labour_type, hours, rate, amount, created_at
         ) VALUES (?, ?, 'contractor', ?, ?, ?, NOW())`, [quotationId, lr.role, lr.hours, lr.rate, lr.amount]);
        }
        console.log(`✓ Added 5 specialized labour crew roles to quotation.`);
        // 5. Create Project Linked to Quotation
        const projectCode = 'PRJ-LAB-SOBHA-01';
        const projectName = 'Sobha Crystal Towers — Turnkey Labour Force';
        const [projRes] = await conn.query(`INSERT INTO projects (
         project_code, project_name, customer_id, currency_id,
         start_date, end_date, budget_amount, approved_quotation_value,
         source_quotation_id, customer_management_type, status, is_deleted, created_at
       ) VALUES (
         ?, ?, ?, ?,
         '2026-11-01', '2027-04-30', ?, ?,
         ?, 'single_customer', 'active', 0, NOW()
       )`, [projectCode, projectName, customerId, currencyId, totalAmount, totalAmount, quotationId]);
        const projectId = projRes.insertId;
        // Link project back to quotation
        await conn.query(`UPDATE quotations SET project_id = ? WHERE quotation_id = ?`, [projectId, quotationId]);
        // Insert project module
        await conn.query(`INSERT INTO project_modules (project_id, module_type, created_at)
       VALUES (?, 'labour', NOW())`, [projectId]);
        console.log(`✓ Created Labour Project: ${projectCode} (ID: ${projectId})`);
        // 6. Payment Slabs / Milestones (Linked to Quotation & Project)
        const slabs = [
            {
                name: 'Advance Mobilization & Workforce Deployment (20%)',
                percentage: 20.00,
                base_amount: 18560.00,
                tax_amount: 928.00,
                total_amount: 19488.00,
                order: 1,
            },
            {
                name: 'Structural Masonry & MEP Conduiting Completion (50%)',
                percentage: 50.00,
                base_amount: 46400.00,
                tax_amount: 2320.00,
                total_amount: 48720.00,
                order: 2,
            },
            {
                name: 'Final Detailing, Testing & Snagging Handover (30%)',
                percentage: 30.00,
                base_amount: 27840.00,
                tax_amount: 1392.00,
                total_amount: 29232.00,
                order: 3,
            },
        ];
        const slabIds = [];
        for (const s of slabs) {
            const [slabRes] = await conn.query(`INSERT INTO payment_slabs (
           project_id, quotation_id, slab_name, percentage, base_amount, tax_amount, calculated_amount,
           module_type, sort_order, is_deleted, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'labour', ?, 0, NOW())`, [projectId, quotationId, s.name, s.percentage, s.base_amount, s.tax_amount, s.total_amount, s.order]);
            slabIds.push(slabRes.insertId);
        }
        console.log(`✓ Configured 3 milestone payment slabs (Total: AED ${totalAmount.toLocaleString()}).`);
        // 7. Work Breakdown Structure (WBS)
        const wbsData = [
            { id: 1, name: 'Site Mobilization & Safety Setup', code: 'WBS-01', hours: 160, budget: 19200.00 },
            { id: 2, name: 'Structural Masonry & Steel Fixing', code: 'WBS-02', hours: 440, budget: 34000.00 },
            { id: 3, name: 'MEP Conduiting & Electricals', code: 'WBS-03', hours: 180, budget: 12600.00 },
            { id: 4, name: 'Final Detailing, Clean-up & Handover', code: 'WBS-04', hours: 600, budget: 27000.00 },
        ];
        const wbsIds = [];
        for (const w of wbsData) {
            const [wRes] = await conn.query(`INSERT INTO project_wbs (
           project_id, wbs_id, wbs_name, wbs_code, total_hours, budget_amount,
           start_date, end_date, wbs_type, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, '2026-11-01', '2027-04-30', 'labour', NOW())`, [projectId, w.id, w.name, w.code, w.hours, w.budget]);
            wbsIds.push(wRes.insertId);
        }
        console.log(`✓ Created 4 WBS structures.`);
        // 8. Tasks & Strict Sequential Dependencies
        const taskData = [
            {
                name: 'Task 1: Site Mobilization & HSE Induction',
                wbs_id: wbsIds[0],
                hours: 160,
                budget: 19200.00,
                status: 'completed',
                progress: 100,
                start: '2026-11-01',
                end: '2026-11-15',
            },
            {
                name: 'Task 2: Structural Masonry & Steel Fixing',
                wbs_id: wbsIds[1],
                hours: 440,
                budget: 34000.00,
                status: 'completed',
                progress: 100,
                start: '2026-11-16',
                end: '2026-12-15',
            },
            {
                name: 'Task 3: MEP Conduiting & Electrical Wiring',
                wbs_id: wbsIds[2],
                hours: 180,
                budget: 12600.00,
                status: 'in_progress',
                progress: 60,
                start: '2026-12-16',
                end: '2027-01-15',
            },
            {
                name: 'Task 4: Final Detailing, Testing & Handover',
                wbs_id: wbsIds[3],
                hours: 600,
                budget: 27000.00,
                status: 'pending',
                progress: 0,
                start: '2027-01-16',
                end: '2027-04-30',
            },
        ];
        const taskIds = [];
        for (const t of taskData) {
            const [tRes] = await conn.query(`INSERT INTO tasks (
           project_id, wbs_id, task_name, estimated_hours, budget_amount,
           status, progress_percentage, start_date, target_date, priority, is_deleted, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'high', 0, NOW())`, [projectId, t.wbs_id, t.name, t.hours, t.budget, t.status, t.progress, t.start, t.end]);
            taskIds.push(tRes.insertId);
        }
        // Insert Task Dependencies: Task 2 depends on Task 1, Task 3 on Task 2, Task 4 on Task 3
        await conn.query(`INSERT INTO task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days, created_at)
       VALUES 
         (?, ?, 'FS', 0, NOW()),
         (?, ?, 'FS', 0, NOW()),
         (?, ?, 'FS', 0, NOW())`, [taskIds[1], taskIds[0], taskIds[2], taskIds[1], taskIds[3], taskIds[2]]);
        console.log(`✓ Created 4 tasks with finish_to_start dependencies.`);
        // 9. Ensure Contractor Labours & Direct Employees Exist for Cost Tracking
        const [empRows] = await conn.query(`SELECT employee_id FROM employees WHERE is_deleted = 0 LIMIT 2`);
        const emp1 = empRows[0]?.employee_id || 1;
        const emp2 = empRows[1]?.employee_id || 1;
        // Check / create labours for contractor work
        let labId1;
        let labId2;
        let labId3;
        const [existingLabs] = await conn.query(`SELECT labour_id FROM labours WHERE is_deleted = 0 LIMIT 3`);
        if (existingLabs.length >= 3) {
            labId1 = existingLabs[0].labour_id;
            labId2 = existingLabs[1].labour_id;
            labId3 = existingLabs[2].labour_id;
        }
        else {
            const [l1] = await conn.query(`INSERT INTO labours (name, labour_type, contact_number, status, is_deleted, hourly_rate)
         VALUES ('Steel Fixing Crew A', 'contractor', '+971501112233', 'active', 0, 45.00)`);
            const [l2] = await conn.query(`INSERT INTO labours (name, labour_type, contact_number, status, is_deleted, hourly_rate)
         VALUES ('Electrical Crew B', 'contractor', '+971502223344', 'active', 0, 45.00)`);
            const [l3] = await conn.query(`INSERT INTO labours (name, labour_type, contact_number, status, is_deleted, hourly_rate)
         VALUES ('General Masonry Crew C', 'contractor', '+971503334455', 'active', 0, 25.00)`);
            labId1 = l1.insertId;
            labId2 = l2.insertId;
            labId3 = l3.insertId;
        }
        // Assign employees to tasks
        await conn.query(`INSERT INTO task_assignments (task_id, employee_id, planned_hours, assigned_at)
       VALUES (?, ?, 160.00, NOW()), (?, ?, 240.00, NOW())`, [taskIds[0], emp1, taskIds[1], emp2]);
        // 10. Actual Direct Employee Timesheets (Total: AED 20,000.00)
        // Engineer on Task 1: 160 hrs @ AED 65/hr = AED 10,400.00
        await conn.query(`INSERT INTO timesheets (
         project_id, wbs_id, task_id, employee_id, log_date, working_hours, rate_snapshot, cost, comment, is_deleted, created_at
       ) VALUES (?, ?, ?, ?, '2026-11-10', 160.00, 65.00, 10400.00, 'Site engineer full mobilization oversight and safety certification', 0, NOW())`, [projectId, wbsIds[0], taskIds[0], emp1]);
        // Mason Supervisor on Task 2: 240 hrs @ AED 40/hr = AED 9,600.00
        await conn.query(`INSERT INTO timesheets (
         project_id, wbs_id, task_id, employee_id, log_date, working_hours, rate_snapshot, cost, comment, is_deleted, created_at
       ) VALUES (?, ?, ?, ?, '2026-12-05', 240.00, 40.00, 9600.00, 'Supervision of masonry blockwork and steel shuttering alignment', 0, NOW())`, [projectId, wbsIds[1], taskIds[1], emp2]);
        console.log(`✓ Logged Direct Employee Timesheets: AED 20,000.00 (400 hours).`);
        // 11. Actual Contractor Labour Logs (Total: AED 19,750.00)
        // Steel fixing: 200 hrs @ AED 45 = AED 9,000.00
        await conn.query(`INSERT INTO labour_work_logs (
         labour_id, project_id, wbs_id, task_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status, is_deleted, created_at
       ) VALUES (?, ?, ?, ?, '2026-11-25', 200.00, 'hourly', 45.00, 9000.00, 'completed', 'paid', 0, NOW())`, [labId1, projectId, wbsIds[1], taskIds[1]]);
        // Electrical crew: 100 hrs @ AED 45 = AED 4,500.00
        await conn.query(`INSERT INTO labour_work_logs (
         labour_id, project_id, wbs_id, task_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status, is_deleted, created_at
       ) VALUES (?, ?, ?, ?, '2026-12-20', 100.00, 'hourly', 45.00, 4500.00, 'completed', 'approved', 0, NOW())`, [labId2, projectId, wbsIds[2], taskIds[2]]);
        // General labourers: 250 hrs @ AED 25 = AED 6,250.00
        await conn.query(`INSERT INTO labour_work_logs (
         labour_id, project_id, wbs_id, task_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status, is_deleted, created_at
       ) VALUES (?, ?, ?, ?, '2026-12-10', 250.00, 'hourly', 25.00, 6250.00, 'completed', 'paid', 0, NOW())`, [labId3, projectId, wbsIds[1], taskIds[1]]);
        console.log(`✓ Logged Contractor Labour Work: AED 19,750.00 (550 hours).`);
        console.log(`👉 TOTAL RECOGNIZED LABOUR COST: AED 39,750.00 (Zero materials, Zero equipment).`);
        // 12. Automated Invoicing (2 Milestone Invoices)
        // Invoice 1: Advance Mobilization 20% = AED 19,488.00
        const inv1Num = 'INV-LAB-2026-0001';
        const [inv1Res] = await conn.query(`INSERT INTO invoices (
         invoice_number, customer_id, project_id, quotation_id, slab_id,
         currency_id, invoice_type, module_type, invoice_date, due_date,
         subtotal_amount, tax_id, tax_rate, tax_amount, total_amount, gross_amount,
         status, created_by, created_at
       ) VALUES (
         ?, ?, ?, ?, ?,
         ?, 'labour', 'labour', '2026-11-05', '2026-11-20',
         18560.00, ?, 5.00, 928.00, 19488.00, 19488.00,
         'approved', 1, NOW()
       )`, [inv1Num, customerId, projectId, quotationId, slabIds[0], currencyId, taxId]);
        const inv1Id = inv1Res.insertId;
        await conn.query(`INSERT INTO invoice_items (
         invoice_id, description, quantity, rate, amount, item_type, module_type, task_id
       ) VALUES (?, 'Milestone 1 (20%): Advance Mobilization & Workforce Induction', 1.00, 18560.00, 18560.00, 'labour', 'labour', ?)`, [inv1Id, taskIds[0]]);
        // Invoice 2: Structural Masonry 50% = AED 48,720.00
        const inv2Num = 'INV-LAB-2026-0002';
        const [inv2Res] = await conn.query(`INSERT INTO invoices (
         invoice_number, customer_id, project_id, quotation_id, slab_id,
         currency_id, invoice_type, module_type, invoice_date, due_date,
         subtotal_amount, tax_id, tax_rate, tax_amount, total_amount, gross_amount,
         status, created_by, created_at
       ) VALUES (
         ?, ?, ?, ?, ?,
         ?, 'labour', 'labour', '2026-12-16', '2026-12-31',
         46400.00, ?, 5.00, 2320.00, 48720.00, 48720.00,
         'approved', 1, NOW()
       )`, [inv2Num, customerId, projectId, quotationId, slabIds[1], currencyId, taxId]);
        const inv2Id = inv2Res.insertId;
        await conn.query(`INSERT INTO invoice_items (
         invoice_id, description, quantity, rate, amount, item_type, module_type, task_id
       ) VALUES (?, 'Milestone 2 (50%): Structural Masonry & MEP Conduiting Completed Scope', 1.00, 46400.00, 46400.00, 'labour', 'labour', ?)`, [inv2Id, taskIds[1]]);
        console.log(`✓ Generated 2 Automated Labour Invoices: Total Billed = AED 68,208.00`);
        // 13. Customer Payment Receipts (Receipt Vouchers)
        // Receipt 1: Full Payment of Invoice 1 = AED 19,488.00
        const rcp1Num = 'RCP-LAB-2026-0001';
        const [rcp1Res] = await conn.query(`INSERT INTO customer_receipt_vouchers (
         receipt_number, receipt_date, project_id, customer_id, invoice_id,
         total_amount_received, allocated_amount, unallocated_amount, payment_mode, instrument_reference, bank_name,
         amount_towards_av, amount_towards_gst, amount_in_words, clearance_status, is_cancelled, created_at
       ) VALUES (
         ?, '2026-11-12', ?, ?, ?,
         19488.00, 19488.00, 0.00, 'bank_transfer', 'FT-DXB-998811', 'Emirates NBD',
         18560.00, 928.00, 'Nineteen Thousand Four Hundred Eighty Eight Dirhams', 'realised', 0, NOW()
       )`, [rcp1Num, projectId, customerId, inv1Id]);
        const rcp1Id = rcp1Res.insertId;
        await conn.query(`INSERT INTO receipt_allocations (
         receipt_id, invoice_id, customer_id, allocated_amount, method, module_type, created_at
       ) VALUES (?, ?, ?, 19488.00, 'direct_invoice', 'labour', NOW())`, [rcp1Id, inv1Id, customerId]);
        // Update Invoice 1 to paid
        await conn.query(`UPDATE invoices SET status = 'paid' WHERE invoice_id = ?`, [inv1Id]);
        // Receipt 2: Partial Payment of Invoice 2 = AED 30,000.00
        const rcp2Num = 'RCP-LAB-2026-0002';
        const av2 = +(30000.00 / 1.05).toFixed(2);
        const tax2 = +(30000.00 - av2).toFixed(2);
        const [rcp2Res] = await conn.query(`INSERT INTO customer_receipt_vouchers (
         receipt_number, receipt_date, project_id, customer_id, invoice_id,
         total_amount_received, allocated_amount, unallocated_amount, payment_mode, instrument_reference, bank_name,
         amount_towards_av, amount_towards_gst, amount_in_words, clearance_status, is_cancelled, created_at
       ) VALUES (
         ?, '2026-12-22', ?, ?, ?,
         30000.00, 30000.00, 0.00, 'bank_transfer', 'FT-DXB-999452', 'First Abu Dhabi Bank (FAB)',
         ?, ?, 'Thirty Thousand Dirhams', 'realised', 0, NOW()
       )`, [rcp2Num, projectId, customerId, inv2Id, av2, tax2]);
        const rcp2Id = rcp2Res.insertId;
        await conn.query(`INSERT INTO receipt_allocations (
         receipt_id, invoice_id, customer_id, allocated_amount, method, module_type, created_at
       ) VALUES (?, ?, ?, 30000.00, 'direct_invoice', 'labour', NOW())`, [rcp2Id, inv2Id, customerId]);
        // Update Invoice 2 to partially_paid
        await conn.query(`UPDATE invoices SET status = 'partially_paid' WHERE invoice_id = ?`, [inv2Id]);
        console.log(`✓ Processed 2 Customer Receipts: Total Collected = AED 49,488.00`);
        await conn.commit();
        await conn.query('SET FOREIGN_KEY_CHECKS = 1');
        console.log('\n=====================================================');
        console.log('✅ LABOUR DEMO DATA GENERATION COMPLETED SUCCESSFULLY');
        console.log('=====================================================');
        console.log(`• Customer:        Sobha Realty & Contracting LLC`);
        console.log(`• Project:         Sobha Crystal Towers — Turnkey Labour Force (ID: ${projectId})`);
        console.log(`• Quotation:       ${quotationCode} (AED ${totalAmount.toLocaleString()})`);
        console.log(`• Contract Value:  AED ${totalAmount.toLocaleString()}`);
        console.log(`• Billed Invoices: AED 68,208.00 (2 Invoices)`);
        console.log(`• Collected Cash:  AED 49,488.00 (2 Receipts)`);
        console.log(`• Actual Cost:     AED 39,750.00 (100% Direct Labour, 0% Materials)`);
        console.log(`• Profit (Contract): AED ${(totalAmount - 39750).toLocaleString()} (59.2% margin)`);
        console.log('=====================================================\n');
        return {
            projectId,
            quotationId,
            customerId,
            inv1Id,
            inv2Id,
        };
    }
    catch (error) {
        await conn.rollback();
        await conn.query('SET FOREIGN_KEY_CHECKS = 1');
        console.error('❌ Error during labour demo setup:', error);
        throw error;
    }
    finally {
        conn.release();
    }
}
if (require.main === module) {
    setupCleanLabourDemo()
        .then(() => process.exit(0))
        .catch((err) => {
        console.error(err);
        process.exit(1);
    });
}
