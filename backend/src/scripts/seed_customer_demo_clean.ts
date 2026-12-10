import { dbPool } from '../config/db';

async function run() {
  const conn = await dbPool.getConnection();
  try {
    console.log('1. Clearing existing transactional data (preserving Masters & Templates)...');
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    const tablesToClear = [
      'invoice_payments',
      'invoices',
      'discipline_demands',
      'site_surveys',
      'vendor_payments',
      'vendor_invoices',
      'vendor_payment_slabs',
      'discipline_plans',
      'vendor_quotations',
      'planning_task_dependencies',
      'planning_tasks',
      'planning_wbs',
      'planning',
      'task_activity_logs',
      'task_assignments',
      'tasks',
      'quotation_disciplines',
      'payment_slabs',
      'quotations',
      'project_customers',
      'project_allocations',
      'project_wbs',
      'projects',
    ];
    for (const tbl of tablesToClear) {
      await conn.query(`DELETE FROM ${tbl}`).catch(() => {});
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    // Lookup Masters dynamically
    const [empRows]: any = await conn.query(`SELECT employee_id FROM employees WHERE status = 'active' ORDER BY employee_id ASC LIMIT 1`);
    const userId = empRows[0]?.employee_id || 1;

    const [uaeRows]: any = await conn.query(`SELECT country_id FROM countries WHERE UPPER(country_code) = 'AE' OR LOWER(country_name) LIKE '%uae%' LIMIT 1`);
    const uaeId = uaeRows[0]?.country_id || 1;

    const [indRows]: any = await conn.query(`SELECT country_id FROM countries WHERE UPPER(country_code) = 'IN' OR LOWER(country_name) LIKE '%india%' LIMIT 1`);
    const indId = indRows[0]?.country_id || 1;

    const [aedRows]: any = await conn.query(`SELECT currency_id FROM currencies WHERE UPPER(currency_code) = 'AED' LIMIT 1`);
    const aedId = aedRows[0]?.currency_id || 1;

    const [inrRows]: any = await conn.query(`SELECT currency_id FROM currencies WHERE UPPER(currency_code) = 'INR' LIMIT 1`);
    const inrId = inrRows[0]?.currency_id || 1;

    const [custRows]: any = await conn.query(`SELECT customer_id, customer_name FROM customers ORDER BY customer_id ASC LIMIT 3`);
    const cust1 = custRows[0]?.customer_id || 1;
    const cust2 = custRows[1]?.customer_id || cust1;

    const [vendRows]: any = await conn.query(`SELECT vendor_id, vendor_name FROM vendors ORDER BY vendor_id ASC LIMIT 1`);
    const vendId = vendRows[0]?.vendor_id || 1;

    const [wbsMasterRows]: any = await conn.query(`SELECT id FROM work_breakdown_structures ORDER BY id ASC LIMIT 1`);
    const wbsMasterId = wbsMasterRows[0]?.id || 1;

    const [uaeInvTpl]: any = await conn.query(`SELECT template_id FROM invoice_templates WHERE (country_id = ? OR country_id IS NULL) AND is_active = 1 LIMIT 1`, [uaeId]);
    const [indInvTpl]: any = await conn.query(`SELECT template_id FROM invoice_templates WHERE (country_id = ? OR country_id IS NULL) AND is_active = 1 LIMIT 1`, [indId]);
    const [uaeRecTpl]: any = await conn.query(`SELECT template_id FROM receipt_templates WHERE (country_id = ? OR country_id IS NULL) AND receipt_type = 'customer_receipt' AND is_active = 1 LIMIT 1`, [uaeId]);
    const [indRecTpl]: any = await conn.query(`SELECT template_id FROM receipt_templates WHERE (country_id = ? OR country_id IS NULL) AND receipt_type = 'customer_receipt' AND is_active = 1 LIMIT 1`, [indId]);
    const [uaeSrvTpl]: any = await conn.query(`SELECT template_id FROM site_survey_templates WHERE (country_id = ? OR country_id IS NULL) AND is_active = 1 LIMIT 1`, [uaeId]);
    const [indSrvTpl]: any = await conn.query(`SELECT template_id FROM site_survey_templates WHERE (country_id = ? OR country_id IS NULL) AND is_active = 1 LIMIT 1`, [indId]);

    console.log('2. Seeding Project 1 (Single Customer — UAE / AED)...');
    const [p1Res]: any = await conn.query(
      `INSERT INTO projects (
         project_code, project_name, customer_id, customer_management_type,
         country_id, currency_id, budget_amount, start_date, end_date, status
       ) VALUES ('PRJ-DEMO-UAE-01', 'Dubai Marina Tower Fitout (Single Customer)', ?, 'single_customer', ?, ?, 1000000, '2026-12-01', '2027-03-31', 'active')`,
      [cust1, uaeId, aedId]
    );
    const p1Id = p1Res.insertId;

    // Disciplines under Project 1
    const [pw1Res]: any = await conn.query(
      `INSERT INTO project_wbs (project_id, wbs_id, wbs_code, wbs_name, discipline_name, wbs_type, unit, planned_quantity, rate, budget_amount, total_hours, start_date, end_date, status)
       VALUES (?, ?, 'DSP-CIV', 'Civil & Structural Works', 'Civil & Structural Works', 'discipline', 'L.S', 1, 700000, 700000, 400, '2026-12-01', '2027-02-28', 1)`,
      [p1Id, wbsMasterId]
    );
    const pw1Id = pw1Res.insertId;

    const [pw2Res]: any = await conn.query(
      `INSERT INTO project_wbs (project_id, wbs_id, wbs_code, wbs_name, discipline_name, wbs_type, unit, planned_quantity, rate, budget_amount, total_hours, start_date, end_date, status)
       VALUES (?, ?, 'DSP-MEP', 'MEP & Electrical Works', 'MEP & Electrical Works', 'discipline', 'L.S', 1, 300000, 300000, 160, '2026-12-01', '2027-03-31', 1)`,
      [p1Id, wbsMasterId]
    );
    const pw2Id = pw2Res.insertId;

    // Quotation under Project 1
    const [q1Res]: any = await conn.query(
      `INSERT INTO quotations (
         quotation_code, project_id, customer_id, currency_id,
         quotation_date, subtotal_amount, tax_percentage, tax_amount, total_amount,
         quotation_type, status, created_by
       ) VALUES ('QT-DEMO-UAE-01', ?, ?, ?, '2026-12-01', 952380.95, 5, 47619.05, 1000000, 'discipline', 'approved', ?)`,
      [p1Id, cust1, aedId, userId]
    );
    const q1Id = q1Res.insertId;

    const [qd1Res]: any = await conn.query(
      `INSERT INTO quotation_disciplines (quotation_id, project_id, discipline_name, unit, quantity, rate, amount, planned_hours, start_date, end_date, status)
       VALUES (?, ?, 'Civil & Structural Works', 'L.S', 1, 700000, 700000, 400, '2026-12-01', '2027-02-28', 'active')`,
      [q1Id, p1Id]
    );
    const qd1Id = qd1Res.insertId;
    await conn.query(`UPDATE project_wbs SET quotation_discipline_id = ? WHERE id = ?`, [qd1Id, pw1Id]);

    // Quotation Payment Slabs (3 slabs = 100%)
    const [s1Res]: any = await conn.query(
      `INSERT INTO payment_slabs (project_id, quotation_id, slab_name, percentage, required_progress_percentage, sort_order)
       VALUES (?, ?, 'Advance Mobilization', 20, 0, 1)`,
      [p1Id, q1Id]
    );
    const s1Id = s1Res.insertId;
    await conn.query(
      `INSERT INTO payment_slabs (project_id, quotation_id, slab_name, percentage, required_progress_percentage, sort_order)
       VALUES (?, ?, 'Mid-Progress Milestone', 40, 50, 2), (?, ?, 'Final Handover', 40, 100, 3)`,
      [p1Id, q1Id, p1Id, q1Id]
    );

    // Compulsory Planning for Quotation 1
    const [pl1Res]: any = await conn.query(
      `INSERT INTO planning (project_id, quotation_id, new_project_name, start_date, end_date, total_budget, status, created_by)
       VALUES (?, ?, 'Dubai Marina Tower Fitout', '2026-12-01', '2027-03-31', 700000, 'approved', ?)`,
      [p1Id, q1Id, userId]
    );
    const pl1Id = pl1Res.insertId;
    const [plWbs1Res]: any = await conn.query(
      `INSERT INTO planning_wbs (planning_id, wbs_name, wbs_code, wbs_type, quotation_discipline_id, budget_amount, planned_hours, start_date, end_date)
       VALUES (?, 'Civil & Structural Works', 'DSP-CIV', 'discipline', ?, 700000, 400, '2026-12-01', '2027-02-28')`,
      [pl1Id, qd1Id]
    );
    const plWbs1Id = plWbs1Res.insertId;

    // 2 Quotation-Linked Tasks + 1 Own Internal Task
    await conn.query(
      `INSERT INTO planning_tasks (planning_wbs_id, task_name, task_code, start_date, end_date, duration, planned_hours, planned_labour_cost, status)
       VALUES (?, 'Foundation & Piling Execution', 'TSK-UAE-01', '2026-12-01', '2026-12-20', 20, 200, 350000, 'completed'),
              (?, 'Core & Slab Casting', 'TSK-UAE-02', '2026-12-21', '2027-02-28', 45, 200, 350000, 'in-progress')`,
      [plWbs1Id, plWbs1Id]
    );
    await conn.query(
      `INSERT INTO tasks (project_id, quotation_id, quotation_discipline_id, wbs_id, task_code, task_name, estimated_hours, budget_amount, start_date, target_date, progress_percentage, approved_progress_percentage, progress_approval_status, status)
       VALUES (?, ?, ?, ?, 'TSK-UAE-01', 'Foundation & Piling Execution', 200, 350000, '2026-12-01', '2026-12-20', 100, 100, 'approved', 'completed'),
              (?, ?, ?, ?, 'TSK-UAE-02', 'Core & Slab Casting', 200, 350000, '2026-12-21', '2027-02-28', 50, 50, 'approved', 'in-progress'),
              (?, NULL, NULL, ?, 'TSK-OWN-01', 'Internal QA & Site Supervision (Own Task)', 40, 25000, '2026-12-05', '2026-12-15', 100, 100, 'approved', 'completed')`,
      [p1Id, q1Id, qd1Id, pw1Id, p1Id, q1Id, qd1Id, pw1Id, p1Id, pw2Id]
    );

    // Vendor Quotation + Vendor Slabs + Vendor Invoice + Vendor Payment Receipt
    const [vq1Res]: any = await conn.query(
      `INSERT INTO vendor_quotations (project_id, project_wbs_id, vendor_id, quotation_number, quotation_date, subtotal_amount, tax_percentage, tax_amount, grand_total, status, created_by)
       VALUES (?, ?, ?, 'VQ-DEMO-UAE-01', '2026-12-01', 500000, 5, 25000, 525000, 'approved', ?)`,
      [p1Id, pw1Id, vendId, userId]
    );
    const vq1Id = vq1Res.insertId;
    const [dp1Res]: any = await conn.query(
      `INSERT INTO discipline_plans (project_id, project_wbs_id, ownership_type, vendor_id, vendor_quotation_id, plan_name, planned_cost, estimated_hours, status, created_by)
       VALUES (?, ?, 'vendor', ?, ?, 'Civil Subcontractor Plan', 525000, 400, 'active', ?)`,
      [p1Id, pw1Id, vendId, vq1Id, userId]
    );
    const dp1Id = dp1Res.insertId;
    const [vs1Res]: any = await conn.query(
      `INSERT INTO vendor_payment_slabs (project_id, vendor_quotation_id, vendor_id, slab_name, milestone_name, slab_type, percentage, calculated_amount, paid_amount, is_milestone_achieved, approved_for_payment, status, sort_order)
       VALUES (?, ?, ?, 'Advance 20%', 'Mobilization', 'percentage', 20, 105000, 105000, 1, 1, 'paid', 1)`,
      [p1Id, vq1Id, vendId]
    );
    const vs1Id = vs1Res.insertId;
    await conn.query(
      `INSERT INTO vendor_payment_slabs (project_id, vendor_quotation_id, vendor_id, slab_name, milestone_name, slab_type, percentage, calculated_amount, paid_amount, is_milestone_achieved, approved_for_payment, status, sort_order)
       VALUES (?, ?, ?, 'Progress 50%', 'Structure Complete', 'percentage', 50, 262500, 0, 0, 0, 'pending', 2)`,
      [p1Id, vq1Id, vendId]
    );
    const [vi1Res]: any = await conn.query(
      `INSERT INTO vendor_invoices (project_id, vendor_id, vendor_name, vendor_quotation_id, vendor_slab_id, discipline_plan_id, wbs_id, invoice_number, invoice_date, invoice_amount, subtotal_amount, taxable_amount, tax_percentage, tax_amount, payable_amount, paid_amount, balance_amount, payment_status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'VINV-DEMO-01', '2026-12-05', 105000, 100000, 100000, 5, 5000, 105000, 105000, 0, 'paid', ?)`,
      [p1Id, vendId, vendRows[0]?.vendor_name || 'Demo Vendor', vq1Id, vs1Id, dp1Id, pw1Id, userId]
    );
    await conn.query(
      `INSERT INTO vendor_payments (vendor_id, vendor_invoice_id, payment_date, amount, payment_mode, receipt_template_id, created_by)
       VALUES (?, ?, '2026-12-06', 105000, 'Bank Transfer', ?, ?)`,
      [vendId, vi1Res.insertId, uaeRecTpl[0]?.template_id || null, userId]
    );

    // Site Survey + Demand + Customer Invoice + Customer Receipt for Project 1
    await conn.query(
      `INSERT INTO site_surveys (survey_code, project_id, quotation_id, template_id, survey_date, conducted_by, certified_percent, status, created_by)
       VALUES ('SRV-DEMO-UAE-01', ?, ?, ?, '2026-12-06', ?, 75, 'verified', ?)`,
      [p1Id, q1Id, uaeSrvTpl[0]?.template_id || null, userId, userId]
    );
    const [dem1Res]: any = await conn.query(
      `INSERT INTO discipline_demands (demand_number, project_id, quotation_id, slab_id, customer_id, certified_percent, demand_type, basic_value, taxable_amount, grand_total, now_pay_amount, pending_balance_amount, status, created_by)
       VALUES ('DEM-DEMO-UAE-01', ?, ?, ?, ?, 75, 'survey_completion_demand', 190476.19, 190476.19, 200000, 200000, 0, 'invoiced', ?)`,
      [p1Id, q1Id, s1Id, cust1, userId]
    );
    const [inv1Res]: any = await conn.query(
      `INSERT INTO invoices (invoice_number, project_id, quotation_id, demand_id, slab_id, customer_id, currency_id, template_id, invoice_date, due_date, subtotal_amount, tax_amount, total_amount, status, created_by)
       VALUES ('INV-DEMO-UAE-01', ?, ?, ?, ?, ?, ?, ?, '2026-12-06', '2027-01-05', 190476.19, 9523.81, 200000, 'paid', ?)`,
      [p1Id, q1Id, dem1Res.insertId, s1Id, cust1, aedId, uaeInvTpl[0]?.template_id || null, userId]
    );
    await conn.query(
      `INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, reference_number, receipt_template_id)
       VALUES (?, '2026-12-07', 200000, 'Bank Transfer', 'UTR-UAE-200K', ?)`,
      [inv1Res.insertId, uaeRecTpl[0]?.template_id || null]
    );

    console.log('3. Seeding Project 2 (Multiple Customers — India / INR)...');
    const [p2Res]: any = await conn.query(
      `INSERT INTO projects (
         project_code, project_name, customer_id, customer_management_type,
         country_id, currency_id, budget_amount, start_date, end_date, status
       ) VALUES ('PRJ-DEMO-IN-01', 'Greenfield Villas Phase 1 (Multi-Customer)', NULL, 'multiple_customers', ?, ?, 2500000, '2026-12-01', '2027-06-30', 'active')`,
      [indId, inrId]
    );
    const p2Id = p2Res.insertId;

    await conn.query(
      `INSERT INTO project_customers (project_id, customer_id, unit_number, base_amount, agreement_value, catchup_mode, status, booking_date, created_by, is_deleted)
       VALUES (?, ?, 'Villa A-101', 1500000, 1500000, 'immediate_lump_sum', 'active', '2026-12-01', ?, 0),
              (?, ?, 'Villa A-102', 1000000, 1000000, 'immediate_lump_sum', 'active', '2026-12-02', ?, 0)`,
      [p2Id, cust1, userId, p2Id, cust2, userId]
    );

    await conn.query(
      `INSERT INTO site_surveys (survey_code, project_id, template_id, survey_date, conducted_by, certified_percent, status, created_by)
       VALUES ('SRV-DEMO-IN-01', ?, ?, '2026-12-07', ?, 30, 'verified', ?)`,
      [p2Id, indSrvTpl[0]?.template_id || null, userId, userId]
    );

    const [inv2Res]: any = await conn.query(
      `INSERT INTO invoices (invoice_number, project_id, customer_id, currency_id, template_id, invoice_date, due_date, subtotal_amount, tax_amount, total_amount, status, created_by)
       VALUES ('INV-DEMO-IN-01', ?, ?, ?, ?, '2026-12-07', '2027-01-06', 317796.61, 57203.39, 375000, 'paid', ?)`,
      [p2Id, cust1, inrId, indInvTpl[0]?.template_id || null, userId]
    );
    await conn.query(
      `INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, reference_number, receipt_template_id)
       VALUES (?, '2026-12-08', 375000, 'Bank Transfer', 'UTR-IN-375K', ?)`,
      [inv2Res.insertId, indRecTpl[0]?.template_id || null]
    );

    console.log('✅ Clean customer demo data seeded successfully!');
    console.log(`   - Project 1 (Single Customer UAE): ID ${p1Id} (${'PRJ-DEMO-UAE-01'})`);
    console.log(`   - Project 2 (Multi-Customer India): ID ${p2Id} (${'PRJ-DEMO-IN-01'})`);
  } finally {
    conn.release();
    await dbPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Demo seed failed:', err);
  process.exit(1);
});
