import { dbPool } from '../config/db';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';
import { InvoiceService } from '../services/invoice.service';

async function runAcceptanceTests() {
  console.log('======================================================================');
  console.log('🧪 PROJECT WORKSPACE BILLING ENGINE ACCEPTANCE TESTS');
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
  let quotationId = 0;
  let extraQuotationId = 0;

  try {
    const [custs]: any = await dbPool.query(`SELECT customer_id FROM customers LIMIT 2`);
    const custA = custs[0]?.customer_id || 1;
    const custB = custs[1]?.customer_id || custA;
    const [curs]: any = await dbPool.query(`SELECT currency_id FROM currencies WHERE currency_code = 'INR' LIMIT 1`);
    const curId = curs[0]?.currency_id || 1;
    const [emps]: any = await dbPool.query(`SELECT employee_id FROM employees LIMIT 1`);
    const empId = emps[0]?.employee_id || 1;

    // Create project (require_survey_before_invoice = 1)
    const [pRes]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, customer_id, currency_id, status, require_survey_before_invoice)
       VALUES (?, ?, ?, ?, 'active', 1)`,
      [`PRJ-WS-${ts}`, `Workspace Acceptance ${ts}`, custA, curId]
    );
    projectId = pRes.insertId;

    // Create quotation (10,00,000) with slabs 30/20/20/20/10
    const [qRes]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, customer_id, project_id, quotation_date, currency_id, quotation_type, subtotal_amount, discount_amount, tax_percentage, tax_amount, total_amount, status)
       VALUES (?, ?, ?, CURDATE(), ?, 'discipline', 1000000, 0, 0, 0, 1000000, 'approved')`,
      [`QT-WS-${ts}`, custA, projectId, curId]
    );
    quotationId = qRes.insertId;

    const pcts = [30, 20, 20, 20, 10];
    const slabIds: number[] = [];
    for (let i = 0; i < pcts.length; i++) {
      const [sRes]: any = await dbPool.query(
        `INSERT INTO payment_slabs (quotation_id, project_id, customer_id, slab_name, percentage, calculated_amount, trigger_type, sort_order, status)
         VALUES (?, ?, ?, ?, ?, ?, 'completion_percent', ?, 'pending')`,
        [quotationId, projectId, custA, `Slab ${i + 1}`, pcts[i], (1000000 * pcts[i]) / 100, i + 1]
      );
      slabIds.push(sRes.insertId);
    }

    // Create task at 55% reported progress, while survey is only 40% certified
    await dbPool.query(
      `INSERT INTO tasks (project_id, task_name, status, progress_percentage, budget_amount) VALUES (?, 'Core Structure', 'in-progress', 55, 1000000)`,
      [projectId]
    );
    const [srvRes]: any = await dbPool.query(
      `INSERT INTO site_surveys (survey_code, project_id, customer_id, survey_date, conducted_by, status) VALUES (?, ?, ?, CURDATE(), ?, 'completed')`,
      [`SRV-WS-${ts}`, projectId, custA, empId]
    );
    const surveyId = srvRes.insertId;
    await WorkspaceBillingService.verifySiteSurvey(surveyId, 40, empId);

    // AT-01 & AT-05: Reported 55% vs Certified 40% -> Only Slab 1 (30%) eligible
    const status40 = await WorkspaceBillingService.getQuotationSlabsStatus(quotationId, custA);
    assert(
      status40.metrics.reported_percent === 55 &&
        status40.metrics.certified_percent === 40 &&
        status40.slabs[0].is_eligible === true &&
        status40.slabs[1].is_eligible === false,
      'AT-01 & AT-05: Reported 55% vs Certified 40% -> only Slab 1 (30%) eligible'
    );

    // AT-04: Idempotent demand creation
    const d1 = await WorkspaceBillingService.createDemandFromSlab({ quotation_id: quotationId, slab_id: slabIds[0], customer_id: custA, survey_id: surveyId }, empId);
    const d1Dup = await WorkspaceBillingService.createDemandFromSlab({ quotation_id: quotationId, slab_id: slabIds[0], customer_id: custA, survey_id: surveyId }, empId);
    assert(d1.idempotent === false && d1Dup.idempotent === true, 'AT-04: Duplicate demand prevented (idempotent)');

    // AT-08: Create invoice with template selection
    const [tpls]: any = await dbPool.query(`SELECT template_id FROM invoice_templates LIMIT 1`);
    const inv1 = await WorkspaceBillingService.createInvoiceFromDemandWithTemplates(d1.demand.demand_id, { invoice_template_id: tpls[0]?.template_id }, empId);
    assert(inv1.invoice_id > 0, 'AT-08: Invoice generated from Slab 1 demand with template');

    // AT-09: Cancel invoice -> slab returns to Eligible
    const invSvc = new InvoiceService();
    await invSvc.cancelInvoice(inv1.invoice_id, 'Test reversal', empId);
    const statusAfterCancel = await WorkspaceBillingService.getQuotationSlabsStatus(quotationId, custA);
    assert(statusAfterCancel.slabs[0].is_eligible === true, 'AT-09: Cancelled invoice returns Slab 1 to Eligible');

    // AT-03: Jump certified to 75% -> Slabs 1, 2, 3 eligible (30, 50, 70)
    await WorkspaceBillingService.verifySiteSurvey(surveyId, 75, empId);
    const genAll = await WorkspaceBillingService.generateAllEligibleDemands(projectId, quotationId, custA, empId);
    assert(genAll.generated_count === 3, 'AT-03: Certified 75% generates separate demands for Slabs 1, 2, 3 (cum 30, 50, 70)', { count: genAll.generated_count });

    // AT-06: Multi-customer A=6L, B=4L at 40% -> A=1.8L, B=1.2L
    await dbPool.query(
      `INSERT INTO project_customers (project_id, customer_id, agreement_value, base_amount, status) VALUES (?, ?, 600000, 600000, 'active'), (?, ?, 400000, 400000, 'active')`,
      [projectId, custA, projectId, custB]
    );
    const stA = await WorkspaceBillingService.getQuotationSlabsStatus(quotationId, custA);
    const stB = await WorkspaceBillingService.getQuotationSlabsStatus(quotationId, custB);
    assert(
      stA.slabs[0].computed_amount === 180000 && stB.slabs[0].computed_amount === 120000,
      'AT-06: Multi-customer slab amounts A=1,80,000 and B=1,20,000',
      { a: stA.slabs[0].computed_amount, b: stB.slabs[0].computed_amount }
    );

    // AT-07: Extra quotation + Extra invoice
    const extQ = await WorkspaceBillingService.createExtraQuotation(quotationId, { extra_reason: 'Additional Lobby Cladding', subtotal_amount: 50000, tax_percentage: 0 }, empId);
    extraQuotationId = extQ.quotation_id;
    const extInv = await WorkspaceBillingService.createExtraInvoice({ quotation_id: extraQuotationId, amount: 50000, extra_reason: 'Additional Lobby Cladding' }, empId);
    assert(extInv.is_extra === true && extInv.total_amount === 50000, 'AT-07: Extra quotation and Extra Work invoice created with reason');

    console.log('\n======================================================================');
    console.log(`📊 TEST SUMMARY: ${passed} Passed | ${failed} Failed`);
    console.log('======================================================================');
  } finally {
    if (projectId) {
      await dbPool.query(`DELETE FROM project_billing_events WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM invoices WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM discipline_demands WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM site_surveys WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM tasks WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM payment_slabs WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM project_customers WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM quotations WHERE project_id = ?`, [projectId]);
      await dbPool.query(`DELETE FROM projects WHERE project_id = ?`, [projectId]);
    }
    await dbPool.end();
  }
}

runAcceptanceTests().catch((err) => {
  console.error('Fatal acceptance test error:', err);
  process.exit(1);
});

