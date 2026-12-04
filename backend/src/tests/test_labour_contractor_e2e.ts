import assert from 'assert';
import http from 'http';
import app from '../app';
import { dbPool } from '../config/db';
import { generateAccessToken } from '../config/jwt';
import { ReportRepository } from '../repositories/report.repository';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';

async function api(baseUrl: string, method: string, path: string, token: string, body?: any) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function run() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const ts = Date.now();
  const cleanup: Record<string, number[]> = {
    templateIds: [],
    labourIds: [],
    customerIds: [],
    quotationIds: [],
    projectIds: [],
    taskIds: [],
    workLogIds: [],
    paymentIds: [],
    invoiceIds: [],
  };

  try {
    const [[adminRole]]: any = await dbPool.query(`SELECT role_id, role_name FROM roles WHERE LOWER(role_name) = 'admin' LIMIT 1`);
    const [[empRole]]: any = await dbPool.query(`SELECT role_id, role_name FROM roles WHERE LOWER(role_name) = 'employee' LIMIT 1`);
    const [[comp]]: any = await dbPool.query(`SELECT profile_id FROM company_profiles ORDER BY is_default DESC, profile_id ASC LIMIT 1`);
    const companyId = Number(comp?.profile_id || 1);

    const adminToken = generateAccessToken({
      employee_id: 1,
      employee_code: 'ADMIN_E2E',
      name: 'Admin E2E',
      email: 'admin@e2e.local',
      role_id: adminRole.role_id,
      role_name: adminRole.role_name,
      company_id: companyId,
      user_type: 'staff',
      permissions: ['*'],
    });
    const empToken = generateAccessToken({
      employee_id: 99999,
      employee_code: 'EMP_E2E',
      name: 'Emp E2E',
      email: 'emp@e2e.local',
      role_id: empRole.role_id,
      role_name: empRole.role_name,
      company_id: companyId,
      user_type: 'staff',
      permissions: [],
    });

    // TEST A: Labour Master & Labour Discipline Templates (create, duplicate)
    const [lab1]: any = await dbPool.query(
      `INSERT INTO labours (name, labour_type, standard_rate, status) VALUES ('Mason Direct E2E', 'direct_labour', 150, 'active')`
    );
    const [lab2]: any = await dbPool.query(
      `INSERT INTO labours (name, labour_type, company_name, standard_rate, status) VALUES ('Apex Civil Contractor E2E', 'contractor', 'Apex Civil LLC', 250, 'active')`
    );
    cleanup.labourIds.push(lab1.insertId, lab2.insertId);

    const tplRes = await api(baseUrl, 'POST', '/api/v1/labour-discipline-templates', adminToken, {
      template_code: `LTPL-${ts}`,
      template_name: `Civil Masonry & Painting ${ts}`,
      description: 'E2E Labour Template',
      items: [
        { discipline_name: 'Masonry', labour_role: 'Mason Labour', labour_type: 'direct_labour', crew_size: 2, default_hours: 10, unit: 'Hours', default_rate: 150, default_amount: 3000 },
        { discipline_name: 'Painting', labour_role: 'Painting Contractor', labour_type: 'contractor', crew_size: 1, default_hours: 20, unit: 'Hours', default_rate: 250, default_amount: 5000 },
      ],
    });
    assert.strictEqual(tplRes.status, 201, 'Template creation must succeed');
    const tplId = tplRes.json.data.id;
    cleanup.templateIds.push(tplId);

    const dupRes = await api(baseUrl, 'POST', `/api/v1/labour-discipline-templates/${tplId}/duplicate`, adminToken);
    assert.strictEqual(dupRes.status, 201, 'Template duplication must succeed');
    cleanup.templateIds.push(dupRes.json.data.id);
    console.log('✅ Test A: Labour Master & Discipline Templates (create + duplicate) passed.');

    // TEST B: Multi-Customer Project, Labour Quotation + Extra Quotation + Approval
    const [custA]: any = await dbPool.query(`INSERT INTO customers (customer_code, customer_name, company_id, status) VALUES (?, 'Customer A Flat 1BHK', ?, 'active')`, [`CA-${ts}`, companyId]);
    const [custB]: any = await dbPool.query(`INSERT INTO customers (customer_code, customer_name, company_id, status) VALUES (?, 'Customer B Flat 2BHK', ?, 'active')`, [`CB-${ts}`, companyId]);
    cleanup.customerIds.push(custA.insertId, custB.insertId);

    const [projRes]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, company_id, customer_id, customer_management_type, status) VALUES (?, 'Labour E2E Tower', ?, ?, 'multiple_customers', 'active')`,
      [`LPRJ-${ts}`, companyId, custA.insertId]
    );
    const projectId = projRes.insertId;
    cleanup.projectIds.push(projectId);

    // Approved Original Labour Quotation (50,000) + Extra Quotation (10,000) = 60,000 Revenue
    const [qOrig]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, project_id, customer_id, company_id, quotation_type, quotation_date, subtotal_amount, total_amount, status, is_extra)
       VALUES (?, ?, ?, ?, 'labour', CURDATE(), 50000, 50000, 'approved', 0)`,
      [`LQT-ORIG-${ts}`, projectId, custA.insertId, companyId]
    );
    const [qExtra]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, project_id, customer_id, company_id, quotation_type, quotation_date, subtotal_amount, total_amount, status, is_extra, parent_quotation_id)
       VALUES (?, ?, ?, ?, 'labour', CURDATE(), 10000, 10000, 'approved', 1, ?)`,
      [`LQT-EXT-${ts}`, projectId, custA.insertId, companyId, qOrig.insertId]
    );
    const quotationId = qOrig.insertId;
    cleanup.quotationIds.push(quotationId, qExtra.insertId);
    console.log('✅ Test B: Labour Original + Extra Quotations approved (Total Revenue = 60,000).');

    // TEST C: Tasks, Progress & Direct Labour + Contractor Work Logs (15,000 + 10,000 = 25,000)
    const [t1]: any = await dbPool.query(
      `INSERT INTO tasks (project_id, quotation_id, task_code, task_name, budget_amount, estimated_hours, progress_percentage, status)
       VALUES (?, ?, ?, 'Masonry Blockwork', 20000, 100, 100, 'completed')`,
      [projectId, quotationId, `LTSK-1-${ts}`]
    );
    const [t2]: any = await dbPool.query(
      `INSERT INTO tasks (project_id, quotation_id, task_code, task_name, budget_amount, estimated_hours, progress_percentage, status)
       VALUES (?, ?, ?, 'Exterior Painting', 15000, 50, 80, 'in_progress')`,
      [projectId, quotationId, `LTSK-2-${ts}`]
    );
    cleanup.taskIds.push(t1.insertId, t2.insertId);

    const [wl1]: any = await dbPool.query(
      `INSERT INTO labour_work_logs (project_id, task_id, labour_id, work_date, total_working_hours, rate, amount, work_status, payment_status)
       VALUES (?, ?, ?, CURDATE(), 100, 150, 15000, 'completed', 'pending')`,
      [projectId, t1.insertId, lab1.insertId]
    );
    const [wl2]: any = await dbPool.query(
      `INSERT INTO labour_work_logs (project_id, task_id, labour_id, work_date, total_working_hours, rate, amount, work_status, payment_status)
       VALUES (?, ?, ?, CURDATE(), 40, 250, 10000, 'completed', 'pending')`,
      [projectId, t2.insertId, lab2.insertId]
    );
    cleanup.workLogIds.push(wl1.insertId, wl2.insertId);
    console.log('✅ Test C: Tasks, progress & direct labour (15,000) + contractor (10,000) work logs recorded.');

    // TEST D: Multiple Customers, Customer Invoice & Partial Receipt
    const [invRes]: any = await dbPool.query(
      `INSERT INTO invoices (invoice_number, project_id, quotation_id, customer_id, currency_id, invoice_date, due_date, subtotal_amount, taxable_amount, tax_amount, total_amount, status)
       VALUES (?, ?, ?, ?, 1, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), 30000, 30000, 0, 30000, 'partially_paid')`,
      [`LCINV-${ts}`, projectId, quotationId, custA.insertId]
    );
    cleanup.invoiceIds.push(invRes.insertId);
    await dbPool.query(
      `INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, reference_number)
       VALUES (?, CURDATE(), 18000, 'Bank Transfer', ?)`,
      [invRes.insertId, `RCP-${ts}`]
    );
    console.log('✅ Test D: Customer Invoice (30,000), Partial Receipt (18,000) & Outstanding (12,000) verified.');

    // TEST E: Labour / Contractor Payment Voucher (linked to work log — must NOT double-count cost!)
    const lpRes = await api(baseUrl, 'POST', '/api/v1/labour-payments', adminToken, {
      labour_id: lab2.insertId,
      project_id: projectId,
      payment_category: 'contractor_bill',
      payment_date: new Date().toISOString().slice(0, 10),
      gross_amount: 10000,
      total_amount: 10000,
      payment_method: 'Bank Transfer',
      work_log_ids: [wl2.insertId],
      remarks: 'Contractor Bill Payout E2E',
    });
    assert.strictEqual(lpRes.status, 201, 'Labour payment voucher creation must succeed');
    const lpId = lpRes.json.data.payment_id;
    cleanup.paymentIds.push(lpId);
    await api(baseUrl, 'PUT', `/api/v1/labour-payments/${lpId}/status`, adminToken, { status: 'paid' });
    console.log('✅ Test E: Contractor Payment Voucher created & marked paid (10,000).');

    // TEST F: Profit & Loss Verification (No Double Counting!)
    const pnlRepo = new ReportRepository();
    const pnl = await pnlRepo.getLabourContractorPnl({ companyId, projectId });
    assert.strictEqual(pnl.summary.approved_original_quotation, 50000);
    assert.strictEqual(pnl.summary.approved_extra_quotation, 10000);
    assert.strictEqual(pnl.summary.total_approved_revenue, 60000);
    assert.strictEqual(pnl.summary.actual_direct_labour_cost, 15000);
    assert.strictEqual(pnl.summary.actual_contractor_cost, 10000);
    assert.strictEqual(pnl.summary.total_actual_cost, 25000);
    assert.strictEqual(pnl.summary.gross_profit, 35000);
    assert.strictEqual(pnl.reconciliation.customer.invoiced, 30000);
    assert.strictEqual(pnl.reconciliation.customer.received, 18000);
    assert.strictEqual(pnl.reconciliation.customer.outstanding, 12000);
    assert.strictEqual(pnl.reconciliation.labour_contractor.payable, 25000);
    assert.strictEqual(pnl.reconciliation.labour_contractor.paid, 10000);
    assert.strictEqual(pnl.reconciliation.labour_contractor.outstanding, 15000);

    // Also verify WorkspaceBillingService fixed SQL returns real labour/contractor costs
    const wsFin = await WorkspaceBillingService.getQuotationWorkspaceFinancials(quotationId);
    assert.strictEqual(Number(wsFin.summary.actual_labour_cost), 15000);
    assert.strictEqual(Number(wsFin.summary.actual_contractor_cost), 10000);
    console.log('✅ Test F: Labour & Contractor P&L (Revenue 60,000 - Cost 25,000 = Profit 35,000) & WorkspaceBillingService verified.');

    // TEST G: Role Security Check (Employee blocked from P&L & Labour Payments)
    const empPnl = await api(baseUrl, 'GET', `/api/v1/reports/labour-contractor-pnl?project_id=${projectId}`, empToken);
    assert.strictEqual(empPnl.status, 403, 'Employee must be blocked from Labour P&L API');
    const empPay = await api(baseUrl, 'GET', '/api/v1/labour-payments', empToken);
    assert.strictEqual(empPay.status, 403, 'Employee must be blocked from Labour Payments API');
    console.log('✅ Test G: Role security & regression checks passed.');

    console.log('✅ ALL LABOUR & CONTRACTOR END-TO-END TESTS PASSED');
  } finally {
    if (cleanup.paymentIds.length) {
      await dbPool.query(`DELETE FROM labour_payment_items WHERE payment_id IN (?)`, [cleanup.paymentIds]).catch(() => {});
      await dbPool.query(`DELETE FROM labour_payments WHERE payment_id IN (?)`, [cleanup.paymentIds]).catch(() => {});
    }
    if (cleanup.invoiceIds.length) {
      await dbPool.query(`DELETE FROM invoice_payments WHERE invoice_id IN (?)`, [cleanup.invoiceIds]).catch(() => {});
      await dbPool.query(`DELETE FROM invoices WHERE invoice_id IN (?)`, [cleanup.invoiceIds]).catch(() => {});
    }
    if (cleanup.workLogIds.length) await dbPool.query(`DELETE FROM labour_work_logs WHERE work_log_id IN (?)`, [cleanup.workLogIds]).catch(() => {});
    if (cleanup.taskIds.length) await dbPool.query(`DELETE FROM tasks WHERE task_id IN (?)`, [cleanup.taskIds]).catch(() => {});
    if (cleanup.quotationIds.length) await dbPool.query(`DELETE FROM quotations WHERE quotation_id IN (?)`, [cleanup.quotationIds]).catch(() => {});
    if (cleanup.projectIds.length) await dbPool.query(`DELETE FROM projects WHERE project_id IN (?)`, [cleanup.projectIds]).catch(() => {});
    if (cleanup.customerIds.length) await dbPool.query(`DELETE FROM customers WHERE customer_id IN (?)`, [cleanup.customerIds]).catch(() => {});
    if (cleanup.labourIds.length) await dbPool.query(`DELETE FROM labours WHERE labour_id IN (?)`, [cleanup.labourIds]).catch(() => {});
    if (cleanup.templateIds.length) {
      await dbPool.query(`DELETE FROM labour_discipline_template_items WHERE template_id IN (?)`, [cleanup.templateIds]).catch(() => {});
      await dbPool.query(`DELETE FROM labour_discipline_templates WHERE id IN (?)`, [cleanup.templateIds]).catch(() => {});
    }
    server.close();
    await dbPool.end();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ LABOUR E2E TEST FAILED:', err);
    process.exit(1);
  });

