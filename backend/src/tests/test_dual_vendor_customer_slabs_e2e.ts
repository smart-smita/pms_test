import { dbPool } from '../config/db';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';

async function runDualSlabsE2E() {
  console.log('======================================================================');
  console.log('🧪 DUAL VENDOR-SIDE vs CUSTOMER-SIDE SLABS, CATCH-UP & EXTRA PAYMENT E2E');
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

  try {
    const [custs]: any = await dbPool.query(`SELECT customer_id FROM customers LIMIT 2`);
    const custA = custs[0]?.customer_id || 1;
    const custB = custs[1]?.customer_id || custA;
    const [curs]: any = await dbPool.query(`SELECT currency_id FROM currencies LIMIT 1`);
    const curId = curs[0]?.currency_id || 1;
    const [emps]: any = await dbPool.query(`SELECT employee_id FROM employees LIMIT 1`);
    const empId = emps[0]?.employee_id || 1;

    const [pRes]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, customer_id, currency_id, status, require_survey_before_invoice, customer_management_type)
       VALUES (?, ?, ?, ?, 'active', 1, 'multiple_customers')`,
      [`PRJ-DUAL-${ts}`, `Dual Slabs E2E ${ts}`, custA, curId]
    );
    projectId = pRes.insertId;

    // 1. Vendor-side Quotation (100,000) + Vendor Slabs (50% / 50%) + Vendor Payout
    const [qRes]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, customer_id, project_id, quotation_date, currency_id, quotation_type, subtotal_amount, tax_percentage, tax_amount, total_amount, status, is_extra)
       VALUES (?, ?, ?, CURDATE(), ?, 'discipline', 100000, 0, 0, 100000, 'approved', 0)`,
      [`QT-DUAL-${ts}`, custA, projectId, curId]
    );
    quotationId = qRes.insertId;
    await WorkspaceBillingService.saveQuotationSlabs(quotationId, [
      { slab_name: 'Vendor Mobilization 50%', percentage: 50, trigger_type: 'on_acceptance' },
      { slab_name: 'Vendor Completion 50%', percentage: 50, trigger_type: 'completion_percent' },
    ]);
    const finBefore = await WorkspaceBillingService.getQuotationWorkspaceFinancials(quotationId);
    const vSlab1Id = finBefore.vendor_slabs[0]?.id;
    const vPay = await WorkspaceBillingService.recordVendorSlabPayment(quotationId, vSlab1Id, { amount: 25000, payment_ref: `VP-${ts}` });
    assert(vSlab1Id && Number(vPay.vendor_paid_amount) === 25000, 'Vendor quotation slab payout recorded (25,000 / 50,000)', vPay);

    // 2. Customer-side Project Payment Terms (30 / 20 / 20 / 20 / 10 = 100%)
    await WorkspaceBillingService.saveProjectCustomerSlabs(projectId, [
      { slab_name: 'Booking 30%', percentage: 30, trigger_type: 'completion_percent' },
      { slab_name: 'Stage 2 20%', percentage: 20, trigger_type: 'completion_percent' },
      { slab_name: 'Stage 3 20%', percentage: 20, trigger_type: 'completion_percent' },
      { slab_name: 'Stage 4 20%', percentage: 20, trigger_type: 'completion_percent' },
      { slab_name: 'Handover 10%', percentage: 10, trigger_type: 'completion_percent' },
    ]);
    const custSlabsInit = await WorkspaceBillingService.getProjectCustomerSlabsStatus(projectId);
    assert(
      custSlabsInit.slabs.length === 5 && finBefore.vendor_slabs.length === 2,
      'Customer project slabs (5 terms) kept completely separate from Vendor quotation slabs (2 terms)',
      { custCount: custSlabsInit.slabs.length, vendorCount: finBefore.vendor_slabs.length }
    );

    // 3. Site survey verified at 40% -> only Customer Term 1 (30%) eligible
    const [srvRes]: any = await dbPool.query(
      `INSERT INTO site_surveys (survey_code, project_id, quotation_id, customer_id, survey_date, conducted_by, status)
       VALUES (?, ?, ?, ?, CURDATE(), ?, 'completed')`,
      [`SRV-DUAL-${ts}`, projectId, quotationId, custA, empId]
    );
    await WorkspaceBillingService.verifySiteSurvey(srvRes.insertId, 40, empId);

    const custSlabs40 = await WorkspaceBillingService.getProjectCustomerSlabsStatus(projectId);
    const eligibleCustSlabs = custSlabs40.slabs.filter((s: any) => s.is_eligible);
    assert(
      eligibleCustSlabs.length === 1 && Number(eligibleCustSlabs[0].percentage) === 30,
      'At 40% certified work, only Customer Term 1 (30%) is eligible',
      eligibleCustSlabs.map((s: any) => s.slab_name)
    );

    // Raise demand for Cust A on Term 1
    await WorkspaceBillingService.addProjectCustomerWithCatchup(projectId, {
      customer_id: custA,
      agreement_value: 200000,
      unit_number: 'A-101',
      catchup_mode: 'scheduled_installments',
      generate_catchup_demand: false,
    });
    const demA = await WorkspaceBillingService.createDemandFromCustomerSlab({ project_id: projectId, slab_id: eligibleCustSlabs[0].id, customer_id: custA });
    assert(Number(demA.demand.grand_total) === 60000, 'Customer A Term 1 (30% of 200,000) demand = 60,000', demA.demand);

    // 4. Late-joining Customer B (100,000) added after Term 1 (30%) is already completed -> mandatory 30% catch-up = 30,000
    const joinB = await WorkspaceBillingService.addProjectCustomerWithCatchup(projectId, {
      customer_id: custB,
      agreement_value: 100000,
      unit_number: 'B-202',
      catchup_mode: 'immediate_lump_sum',
      generate_catchup_demand: true,
    });
    assert(
      Number(joinB.completed_terms_percent) === 30 &&
        Number(joinB.completed_catchup_amount) === 30000 &&
        Number(joinB.catchup_demand?.grand_total) === 30000,
      'Late-joining Customer B mandatory catch-up (30% of 100,000 = 30,000) & demand created',
      joinB
    );

    // 5. Customer Extra Payment (30,000) with mandatory reason distributed by agreement_ratio (200k vs 100k -> 20k & 10k)
    const ext = await WorkspaceBillingService.createCustomerExtraPayment(projectId, {
      extra_reason: 'Additional landscaping & boundary wall',
      amount: 30000,
      split_mode: 'agreement_ratio',
    });
    assert(
      ext.created_count === 2 &&
        Number(ext.demands[0].amount) === 20000 &&
        Number(ext.demands[1].amount) === 10000,
      'Extra customer payment (30,000) distributed across Cust A (20,000) & Cust B (10,000) with reason',
      ext
    );
  } finally {
    if (projectId) {
      await dbPool.query(`DELETE FROM discipline_demands WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM site_surveys WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM project_billing_events WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM project_customers WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM payment_slabs WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM quotations WHERE project_id = ?`, [projectId]).catch(() => {});
      await dbPool.query(`DELETE FROM projects WHERE project_id = ?`, [projectId]).catch(() => {});
    }
    await dbPool.end();
  }

  console.log(`\n======================================================================`);
  console.log(`📊 DUAL SLABS E2E SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log(`======================================================================`);
  process.exit(failed > 0 ? 1 : 0);
}

runDualSlabsE2E().catch((e) => {
  console.error(e);
  process.exit(1);
});

