import { dbPool } from '../config/db';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';

async function runMultiQuotationFullFlowE2E() {
  console.log('======================================================================');
  console.log('🧪 MULTI-QUOTATION FULL FLOW E2E TEST (DISCIPLINE, HOURS, COST, SLABS, MULTI-CUSTOMER)');
  console.log('======================================================================\n');

  let passed = 0;
  let failed = 0;
  const assert = (cond: boolean, name: string, details?: any) => {
    if (cond) {
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${name}`, details ? JSON.stringify(details) : '');
      failed++;
    }
  };

  const ts = Date.now().toString().slice(-6);
  let projectId = 0;
  let q1Id = 0;
  let q2Id = 0;
  let q3PendingId = 0;
  let extraQId = 0;
  let plan2Id = 0;
  let plan3Id = 0;

  try {
    const [custs]: any = await dbPool.query(`SELECT customer_id FROM customers LIMIT 2`);
    const custA = custs[0]?.customer_id || 1;
    const custB = custs[1]?.customer_id || custA;
    const [curs]: any = await dbPool.query(`SELECT currency_id FROM currencies LIMIT 1`);
    const curId = curs[0]?.currency_id || 1;
    const [emps]: any = await dbPool.query(`SELECT employee_id FROM employees LIMIT 1`);
    const empId = emps[0]?.employee_id || 1;

    // 1. Create Project (multi-customer capable, survey required)
    const [pRes]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, customer_id, currency_id, status, require_survey_before_invoice, customer_management_type)
       VALUES (?, ?, ?, ?, 'active', 1, 'multiple_customers')`,
      [`PRJ-MQ-${ts}`, `Multi-Quote E2E ${ts}`, custA, curId]
    );
    projectId = pRes.insertId;

    // 2. Create Q1 (Approved, 100,000, Slabs 30/40/30)
    const [q1Res]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, customer_id, project_id, quotation_date, currency_id, quotation_type, subtotal_amount, tax_percentage, tax_amount, total_amount, status, is_extra)
       VALUES (?, ?, ?, CURDATE(), ?, 'discipline', 100000, 0, 0, 100000, 'approved', 0)`,
      [`QT-MQ1-${ts}`, custA, projectId, curId]
    );
    q1Id = q1Res.insertId;
    await WorkspaceBillingService.saveQuotationSlabs(q1Id, [
      { slab_name: 'Q1 Advance 30%', percentage: 30, trigger_type: 'completion_percent' },
      { slab_name: 'Q1 Mid 40%', percentage: 40, trigger_type: 'completion_percent' },
      { slab_name: 'Q1 Final 30%', percentage: 30, trigger_type: 'completion_percent' },
    ]);

    // 3. Create Q2 (Approved + Planning Approved, 50,000, Slabs 50/50)
    const [q2Res]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, customer_id, project_id, quotation_date, currency_id, quotation_type, subtotal_amount, tax_percentage, tax_amount, total_amount, status, is_extra)
       VALUES (?, ?, ?, CURDATE(), ?, 'discipline', 50000, 0, 0, 50000, 'approved', 0)`,
      [`QT-MQ2-${ts}`, custA, projectId, curId]
    );
    q2Id = q2Res.insertId;
    const [pl2Res]: any = await dbPool.query(
      `INSERT INTO planning (quotation_id, project_id, customer_id, status) VALUES (?, ?, ?, 'approved')`,
      [q2Id, projectId, custA]
    );
    plan2Id = pl2Res.insertId;
    await WorkspaceBillingService.saveQuotationSlabs(q2Id, [
      { slab_name: 'Q2 Phase 1 (50%)', percentage: 50, trigger_type: 'completion_percent' },
      { slab_name: 'Q2 Phase 2 (50%)', percentage: 50, trigger_type: 'completion_percent' },
    ]);

    // 4. Create Q3 (Approved quotation, but Planning is DRAFT -> must be EXCLUDED from project approved totals & slabs)
    const [q3Res]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, customer_id, project_id, quotation_date, currency_id, quotation_type, subtotal_amount, tax_percentage, tax_amount, total_amount, status, is_extra)
       VALUES (?, ?, ?, CURDATE(), ?, 'discipline', 80000, 0, 0, 80000, 'approved', 0)`,
      [`QT-MQ3-PEND-${ts}`, custA, projectId, curId]
    );
    q3PendingId = q3Res.insertId;
    const [pl3Res]: any = await dbPool.query(
      `INSERT INTO planning (quotation_id, project_id, customer_id, status) VALUES (?, ?, ?, 'draft')`,
      [q3PendingId, projectId, custA]
    );
    plan3Id = pl3Res.insertId;
    await WorkspaceBillingService.saveQuotationSlabs(q3PendingId, [
      { slab_name: 'Q3 Pending 100%', percentage: 100, trigger_type: 'completion_percent' },
    ]);

    // 5. Add Disciplines + Tasks + Timesheet Hours & Costing per quotation
    const d1 = await WorkspaceBillingService.addQuotationDiscipline(q1Id, {
      discipline_name: 'Architectural Design',
      amount: 100000,
      planned_hours: 40,
    });
    const d2 = await WorkspaceBillingService.addQuotationDiscipline(q2Id, {
      discipline_name: 'MEP Engineering',
      amount: 50000,
      planned_hours: 20,
    });

    const t1 = await WorkspaceBillingService.addTaskToQuotationDiscipline(q1Id, d1.id, {
      task_name: 'Concept Drawings',
      estimated_hours: 40,
      budget_amount: 10000,
      employee_ids: [empId],
    });
    const t2 = await WorkspaceBillingService.addTaskToQuotationDiscipline(q2Id, d2.id, {
      task_name: 'HVAC Layout',
      estimated_hours: 20,
      budget_amount: 5000,
      employee_ids: [empId],
    });

    await dbPool.query(
      `INSERT INTO timesheets (project_id, task_id, employee_id, log_date, working_hours, cost)
       VALUES (?, ?, ?, CURDATE(), 12.5, 2500), (?, ?, ?, CURDATE(), 8.0, 1600)`,
      [projectId, t1.task_id, empId, projectId, t2.task_id, empId]
    );

    const q1Progress = await WorkspaceBillingService.getQuotationDisciplinesProgress(q1Id);
    const q2Progress = await WorkspaceBillingService.getQuotationDisciplinesProgress(q2Id);
    assert(
      q1Progress.disciplines.length === 1 &&
        q1Progress.disciplines[0].discipline_name === 'Architectural Design' &&
        Number(q1Progress.disciplines[0].actual_hours) === 12.5 &&
        Number(q1Progress.disciplines[0].actual_cost) === 2500,
      'Q1 discipline, hours (12.5h), and cost (2,500) strictly isolated',
      q1Progress.disciplines[0]
    );
    assert(
      q2Progress.disciplines.length === 1 &&
        q2Progress.disciplines[0].discipline_name === 'MEP Engineering' &&
        Number(q2Progress.disciplines[0].actual_hours) === 8 &&
        Number(q2Progress.disciplines[0].actual_cost) === 1600,
      'Q2 discipline, hours (8.0h), and cost (1,600) strictly isolated',
      q2Progress.disciplines[0]
    );

    // 6. Verify Project Overview Summary excludes Q3 (pending planning) and aggregates Q1 + Q2
    const overview = await WorkspaceBillingService.getProjectOverviewSummary(projectId);
    assert(
      overview.approved_quotations.length === 2 &&
        overview.pending_quotations.length === 1 &&
        Number(overview.financials.grand_total_value) === 150000 &&
        Number(overview.financials.total_actual_cost) === 4100,
      'Overview includes Q1+Q2 (150,000), excludes Q3 (planning draft), and totals actual cost = 4,100',
      {
        approved: overview.approved_quotations.length,
        pending: overview.pending_quotations.length,
        grand: overview.financials.grand_total_value,
        cost: overview.financials.total_actual_cost,
      }
    );

    // 7. Site survey certified at 40% -> verify All-Quotation Slabs eligibility
    const [srvRes]: any = await dbPool.query(
      `INSERT INTO site_surveys (survey_code, project_id, quotation_id, customer_id, survey_date, conducted_by, status)
       VALUES (?, ?, ?, ?, CURDATE(), ?, 'completed')`,
      [`SRV-MQ-${ts}`, projectId, q1Id, custA, empId]
    );
    await WorkspaceBillingService.verifySiteSurvey(srvRes.insertId, 40);

    const allSlabs = await WorkspaceBillingService.getProjectAllSlabsStatus(projectId);
    const eligibleCodes = allSlabs.slabs.filter((s: any) => s.is_eligible).map((s: any) => `${s.quotation_code}:${s.slab_name}`);
    assert(
      allSlabs.slabs.length === 5 &&
        !allSlabs.slabs.some((s: any) => Number(s.quotation_id) === q3PendingId) &&
        eligibleCodes.length === 1 &&
        eligibleCodes[0].includes('Q1 Advance 30%'),
      'All-Quotation Slabs shows Q1+Q2 (5 slabs), excludes Q3, and at 40% certified only Q1 30% is Eligible',
      { totalSlabs: allSlabs.slabs.length, eligibleCodes }
    );

    // 8. Verify raising demand on Q3 (draft planning) is blocked by backend
    const [q3SlabRows]: any = await dbPool.query(`SELECT id FROM payment_slabs WHERE quotation_id = ? LIMIT 1`, [q3PendingId]);
    let blockedQ3 = false;
    try {
      await WorkspaceBillingService.createDemandFromSlab({ quotation_id: q3PendingId, slab_id: q3SlabRows[0].id });
    } catch {
      blockedQ3 = true;
    }
    assert(blockedQ3, 'Demand creation blocked for quotation whose planning is still draft');

    // 9. Add Extra Quotation with reason -> appears immediately in All-Quotation Slabs
    const ext = await WorkspaceBillingService.createExtraQuotation(q1Id, {
      extra_reason: 'Additional foundation work',
      subtotal_amount: 20000,
      tax_percentage: 0,
      slab_name: 'Extra Foundation 100%',
    });
    extraQId = ext.quotation_id;
    const allSlabsAfterExtra = await WorkspaceBillingService.getProjectAllSlabsStatus(projectId);
    const extraSlab = allSlabsAfterExtra.slabs.find((s: any) => Number(s.quotation_id) === extraQId);
    assert(
      Boolean(extraSlab) && extraSlab.is_extra === true && extraSlab.extra_reason === 'Additional foundation work',
      'Extra quotation & slab with reason appears in All-Quotation Slabs',
      extraSlab
    );

    // 10. Multi-customer agreement split (Cust A = 60,000, Cust B = 40,000)
    await dbPool.query(
      `INSERT INTO project_customers (project_id, customer_id, agreement_value, is_deleted)
       VALUES (?, ?, 60000, 0), (?, ?, 40000, 0)`,
      [projectId, custA, projectId, custB]
    );
    const slabsA = await WorkspaceBillingService.getQuotationSlabsStatus(q1Id, custA);
    const slabsB = await WorkspaceBillingService.getQuotationSlabsStatus(q1Id, custB);
    assert(
      Number(slabsA.slabs[0].computed_amount) === 18000 && Number(slabsB.slabs[0].computed_amount) === 12000,
      'Multi-customer Q1 30% slab computes Cust A = 18,000 and Cust B = 12,000',
      { a: slabsA.slabs[0].computed_amount, b: slabsB.slabs[0].computed_amount }
    );

    // 11. Raise Demand -> Generate Invoice -> Record Receipt -> Verify Paid & Overview Financials
    const dem: any = await WorkspaceBillingService.createDemandFromSlab({
      quotation_id: q1Id,
      slab_id: slabsA.slabs[0].id,
      customer_id: custA,
    });
    const inv = await WorkspaceBillingService.createInvoiceFromDemandWithTemplates(dem.demand?.demand_id || dem.demand_id, {});
    await dbPool.query(
      `INSERT INTO invoice_payments (invoice_id, amount, payment_date, payment_method, reference_number)
       VALUES (?, ?, CURDATE(), 'Bank Transfer', ?)`,
      [inv.invoice_id, inv.total_amount || 18000, `RCPT-${ts}`]
    );
    const slabsAAfterPay = await WorkspaceBillingService.getQuotationSlabsStatus(q1Id, custA);
    const overviewAfterPay = await WorkspaceBillingService.getProjectOverviewSummary(projectId);
    assert(
      slabsAAfterPay.slabs[0].computed_status === 'Paid' &&
        Number(overviewAfterPay.financials.total_invoiced) >= 18000 &&
        Number(overviewAfterPay.financials.total_received) >= 18000,
      'Demand -> Invoice -> Receipt marks Q1 Slab 1 Paid and updates Overview invoiced/received totals',
      {
        slabStatus: slabsAAfterPay.slabs[0].computed_status,
        invoiced: overviewAfterPay.financials.total_invoiced,
        received: overviewAfterPay.financials.total_received,
      }
    );
  } finally {
    // Cleanup all test data
    if (projectId) {
      await dbPool.query(`DELETE FROM invoice_payments WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id = ?)`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id = ?)`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM invoices WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM discipline_demands WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM site_surveys WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM timesheets WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM tasks WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM project_billing_events WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM project_customers WHERE project_id = ?`, [projectId]).catch(() => {});
      if (plan2Id || plan3Id) {
        await dbPool.query(`DELETE FROM planning WHERE id IN (?, ?)`, [plan2Id || 0, plan3Id || 0]).catch(() => {});
      }
      await dbPool.query(`DELETE FROM payment_slabs WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM quotation_disciplines WHERE quotation_id IN (?, ?, ?, ?)`, [q1Id || 0, q2Id || 0, q3PendingId || 0, extraQId || 0]).catch(() => {});
      await dbPool.query(`DELETE FROM quotations WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM projects WHERE project_id = ?`, [projectId]).catch(() => {});
    }
    await dbPool.end();
  }

  console.log(`\n======================================================================`);
  console.log(`📊 MULTI-QUOTATION FULL FLOW SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log(`======================================================================`);
  process.exit(failed > 0 ? 1 : 0);
}

runMultiQuotationFullFlowE2E().catch((e) => {
  console.error(e);
  process.exit(1);
});
