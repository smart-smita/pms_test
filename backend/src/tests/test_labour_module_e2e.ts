import { dbPool } from '../config/db';
import { setupCleanLabourDemo } from '../scripts/setup_clean_labour_demo';
import { ReportRepository } from '../repositories/report.repository';

async function runLabourModuleE2ETests() {
  console.log('=====================================================');
  console.log('🧪 RUNNING LABOUR MODULE END-TO-END VERIFICATION SUITE');
  console.log('=====================================================\n');

  let passedTests = 0;
  let failedTests = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    if (condition) {
      console.log(`  ✅ [PASS] ${testName}`);
      passedTests++;
    } else {
      console.error(`  ❌ [FAIL] ${testName}`, details ? `\nDetails: ${JSON.stringify(details, null, 2)}` : '');
      failedTests++;
    }
  }

  try {
    // 1. Setup fresh demo data
    console.log('Step 1: Initializing pristine Labour demo data...');
    const setupResult = await setupCleanLabourDemo();
    const projectId = setupResult.projectId;
    const quotationId = setupResult.quotationId;
    const customerId = setupResult.customerId;
    assert(projectId > 0, 'TC-LAB-01: Demo data cleanly initialized with valid project ID');

    // 2. Test TC-LAB-02: Quotation & Project Linkage
    console.log('\nStep 2: Testing Quotation & Project Configuration...');
    const [qRows]: any = await dbPool.query(
      `SELECT q.*, cur.symbol AS currency_symbol 
       FROM quotations q 
       LEFT JOIN currencies cur ON q.currency_id = cur.currency_id
       WHERE q.quotation_id = ?`,
      [quotationId]
    );
    const quotation = qRows[0];
    assert(quotation.quotation_type === 'labour', 'TC-LAB-02A: Quotation type is strictly "labour"');
    assert(quotation.status === 'approved', 'TC-LAB-02B: Quotation is in "approved" status');
    assert(Number(quotation.total_amount) === 97440.00, 'TC-LAB-02C: Quotation total amount is AED 97,440.00', { total: quotation.total_amount });

    const [projRows]: any = await dbPool.query(
      `SELECT p.*, pm.module_type 
       FROM projects p 
       LEFT JOIN project_modules pm ON p.project_id = pm.project_id
       WHERE p.project_id = ?`,
      [projectId]
    );
    const project = projRows[0];
    assert(project.module_type === 'labour', 'TC-LAB-02D: Project module is strictly "labour"');
    assert(Number(project.source_quotation_id) === quotationId, 'TC-LAB-02E: Project is correctly linked to source quotation');
    assert(Number(project.budget_amount) === 97440.00, 'TC-LAB-02F: Project contract budget matches approved quotation');

    // 3. Test TC-LAB-03: Tasks & Dependency Chain
    console.log('\nStep 3: Testing Tasks & Sequential Dependency Graph...');
    const [tasks]: any = await dbPool.query(
      `SELECT task_id, task_name, estimated_hours AS planned_hours, budget_amount, status 
       FROM tasks WHERE project_id = ? ORDER BY task_id ASC`,
      [projectId]
    );
    assert(tasks.length === 4, 'TC-LAB-03A: 4 dedicated labour tasks created', { count: tasks.length });

    const [deps]: any = await dbPool.query(
      `SELECT td.*, t.task_name, pt.task_name AS predecessor_name
       FROM task_dependencies td
       JOIN tasks t ON td.task_id = t.task_id
       JOIN tasks pt ON td.predecessor_task_id = pt.task_id
       WHERE t.project_id = ?`,
      [projectId]
    );
    assert(deps.length === 3, 'TC-LAB-03B: 3 finish-to-start dependencies established', { count: deps.length });
    assert(deps.every((d: any) => d.dependency_type === 'FS'), 'TC-LAB-03C: All dependencies are "FS" (finish_to_start)');

    // 4. Test TC-LAB-04 & TC-LAB-05: Timesheets, Contractor Work Logs & Cost Isolation
    console.log('\nStep 4: Testing Labour Cost Aggregation & Strict Zero-Material Isolation...');
    const [empTimesheetSum]: any = await dbPool.query(
      `SELECT COALESCE(SUM(cost), 0) AS total_emp_cost, COALESCE(SUM(working_hours), 0) AS total_emp_hours 
       FROM timesheets WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );
    const empCost = Number(empTimesheetSum[0].total_emp_cost);
    const empHours = Number(empTimesheetSum[0].total_emp_hours);
    assert(empCost === 20000.00, 'TC-LAB-04A: Direct Employee Labour cost is AED 20,000.00', { empCost });
    assert(empHours === 400.00, 'TC-LAB-04B: Direct Employee Logged Hours is 400.00 hrs', { empHours });

    const [contractorLogSum]: any = await dbPool.query(
      `SELECT COALESCE(SUM(amount), 0) AS total_contractor_cost, COALESCE(SUM(total_working_hours), 0) AS total_contractor_hours
       FROM labour_work_logs WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );
    const contractorCost = Number(contractorLogSum[0].total_contractor_cost);
    const contractorHours = Number(contractorLogSum[0].total_contractor_hours);
    assert(contractorCost === 19750.00, 'TC-LAB-04C: Contractor Crew Labour cost is AED 19,750.00', { contractorCost });
    assert(contractorHours === 550.00, 'TC-LAB-04D: Contractor Crew Logged Hours is 550.00 hrs', { contractorHours });

    const totalLabourCost = empCost + contractorCost;
    assert(totalLabourCost === 39750.00, 'TC-LAB-04E: Total Recognized Labour Cost is AED 39,750.00 (950 hrs total)', { totalLabourCost });

    // Check material & discipline pollution
    const [matUsage]: any = await dbPool.query(
      `SELECT COALESCE(SUM(qty_out * rate), 0) AS ledger_mat,
              (SELECT COALESCE(SUM(amount), 0) FROM task_used_materials WHERE project_id = ?) AS task_mat
       FROM stock_ledger WHERE project_id = ?`,
      [projectId, projectId]
    );
    const totalMat = Number(matUsage[0].ledger_mat) + Number(matUsage[0].task_mat);
    assert(totalMat === 0, 'TC-LAB-05A: Strict Zero Material Cost for Labour project (AED 0.00)', { totalMat });

    const [demands]: any = await dbPool.query(
      `SELECT COUNT(*) AS demand_count FROM discipline_demands WHERE project_id = ?`,
      [projectId]
    );
    assert(Number(demands[0].demand_count) === 0, 'TC-LAB-05B: Zero discipline demands present for Labour project', { count: demands[0].demand_count });

    // 5. Test TC-LAB-06: Invoicing Flow
    console.log('\nStep 5: Testing Automated Invoicing Flow...');
    const [invoices]: any = await dbPool.query(
      `SELECT invoice_id, invoice_number, invoice_type, module_type, subtotal_amount, tax_amount, total_amount, status
       FROM invoices WHERE project_id = ? AND status != 'cancelled' ORDER BY invoice_id ASC`,
      [projectId]
    );
    assert(invoices.length === 2, 'TC-LAB-06A: Exactly 2 milestone invoices generated', { count: invoices.length });
    assert(invoices.every((i: any) => i.invoice_type === 'labour' && i.module_type === 'labour'), 'TC-LAB-06B: All invoices have type="labour" & module="labour"');

    const inv1 = invoices[0];
    const inv2 = invoices[1];
    assert(Number(inv1.total_amount) === 19488.00 && inv1.status === 'paid', 'TC-LAB-06C: Invoice 1 (20% Advance) is AED 19,488.00 and status="paid"', inv1);
    assert(Number(inv2.total_amount) === 48720.00 && inv2.status === 'partially_paid', 'TC-LAB-06D: Invoice 2 (50% Milestone) is AED 48,720.00 and status="partially_paid"', inv2);

    const totalInvoiced = invoices.reduce((sum: number, i: any) => sum + Number(i.total_amount), 0);
    assert(totalInvoiced === 68208.00, 'TC-LAB-06E: Total Billed Revenue is AED 68,208.00 (70% of project contract)', { totalInvoiced });

    // 6. Test TC-LAB-07: Receipts & Tax Breakdown
    console.log('\nStep 6: Testing Customer Receipts & VAT Split...');
    const [receipts]: any = await dbPool.query(
      `SELECT receipt_id, receipt_number, total_amount_received AS amount, amount_towards_av, amount_towards_gst, clearance_status, payment_mode
       FROM customer_receipt_vouchers WHERE project_id = ? AND is_cancelled = 0 ORDER BY receipt_id ASC`,
      [projectId]
    );
    assert(receipts.length === 2, 'TC-LAB-07A: 2 customer receipt vouchers registered', { count: receipts.length });

    const rcp1 = receipts[0];
    const rcp2 = receipts[1];
    assert(Number(rcp1.amount) === 19488.00 && Number(rcp1.amount_towards_av) === 18560.00 && Number(rcp1.amount_towards_gst) === 928.00,
      'TC-LAB-07B: Receipt 1 correctly splits base (AED 18,560) and 5% VAT (AED 928)', rcp1);
    assert(Number(rcp2.amount) === 30000.00, 'TC-LAB-07C: Receipt 2 records partial collection of AED 30,000.00', rcp2);

    const totalCollected = receipts.reduce((sum: number, r: any) => sum + Number(r.amount), 0);
    assert(totalCollected === 49488.00, 'TC-LAB-07D: Total Cash Collected is AED 49,488.00', { totalCollected });

    // 7. Test TC-LAB-08: Profit & Loss Engine
    console.log('\nStep 7: Testing Project Profit & Loss Repository Calculation...');
    const reportRepo = new ReportRepository();
    const pnlRows = await reportRepo.getProjectProfitLossReport({ module_type: 'labour', project_id: projectId });
    assert(pnlRows.length === 1, 'TC-LAB-08A: P&L Report returns exactly 1 Labour project row', { count: pnlRows.length });

    const pnl = pnlRows[0];
    assert(Number(pnl.contract_value) === 97440.00, 'TC-LAB-08B: Recognized Contract Value is AED 97,440.00', { contract_value: pnl.contract_value });
    assert(Number(pnl.invoice_value) === 68208.00, 'TC-LAB-08C: Invoiced Revenue is AED 68,208.00', { invoice_value: pnl.invoice_value });
    assert(Number(pnl.collected_value) === 49488.00, 'TC-LAB-08D: Collected Cash is AED 49,488.00', { collected_value: pnl.collected_value });
    assert(Number(pnl.actual_labour_cost) === 39750.00, 'TC-LAB-08E: Actual Labour Cost is AED 39,750.00', { actual_labour_cost: pnl.actual_labour_cost });
    assert(Number(pnl.actual_material_cost) === 0.00, 'TC-LAB-08F: Actual Material Cost is strictly 0.00 in Labour module', { actual_material_cost: pnl.actual_material_cost });
    assert(Number(pnl.total_actual_cost) === 39750.00, 'TC-LAB-08G: Total Recognized Cost equals Labour Cost (AED 39,750.00)', { total_actual_cost: pnl.total_actual_cost });

    const expectedContractProfit = 97440.00 - 39750.00; // 57690.00
    assert(Number(pnl.profit_loss) === expectedContractProfit, `TC-LAB-08H: Net Contract Profit is AED ${expectedContractProfit.toLocaleString()} (Margin: ${pnl.profit_margin_percentage}%)`, {
      profit_loss: pnl.profit_loss,
      margin: pnl.profit_margin_percentage
    });

    console.log('\n=====================================================');
    console.log(`📊 TEST SUITE SUMMARY: ${passedTests} PASSED, ${failedTests} FAILED`);
    console.log('=====================================================');

    if (failedTests > 0) {
      throw new Error(`${failedTests} test(s) failed in Labour Module E2E Suite`);
    }
  } catch (error) {
    console.error('Test execution encountered fatal error:', error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

if (require.main === module) {
  runLabourModuleE2ETests();
}
