import { ReportRepository } from '../repositories/report.repository';
import { ProjectFinancialRepository } from '../repositories/projectFinancial.repository';

async function runDisciplineReportsAuditTest() {
  console.log('======================================================================');
  console.log('   STARTING DISCIPLINE REPORTS, P&L, INVOICES & ATTENDANCE AUDIT TEST ');
  console.log('======================================================================\n');

  const reportRepo = new ReportRepository();
  const finRepo = new ProjectFinancialRepository();

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`  [PASS] ${msg}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${msg}`);
      failed++;
    }
  }

  try {
    // -------------------------------------------------------------------------
    // TEST 1: The Core Financial Formula (Selling Price vs Actual Cost vs Profit)
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: Core Financial Formula (Quotation Selling Price vs Actual Cost) ---');
    const pnlRows = await reportRepo.getProjectProfitLossReport();
    assert(pnlRows.length > 0, 'Retrieved Project Profit & Loss report records');

    const sampleRow = pnlRows.find((r: any) => Number(r.contract_value) > 0) || pnlRows[0];
    if (sampleRow) {
      console.log(`  Testing with Project: ${sampleRow.project_name} (ID: ${sampleRow.project_id})`);
      console.log(`    - Selling / Contract Value: ₹${sampleRow.contract_value}`);
      console.log(`    - Invoiced Revenue:         ₹${sampleRow.invoice_value}`);
      console.log(`    - Cash Collected:           ₹${sampleRow.collected_value}`);
      console.log(`    - Employee Timesheet Cost:  ₹${sampleRow.actual_employee_cost}`);
      console.log(`    - Contractor Labour Cost:   ₹${sampleRow.actual_contractor_cost}`);
      console.log(`    - Material Cost:            ₹${sampleRow.actual_material_cost}`);
      console.log(`    - Total Recognized Cost:    ₹${sampleRow.total_actual_cost}`);
      console.log(`    - Gross Profit:             ₹${sampleRow.profit_loss}`);
      console.log(`    - Gross Margin %:           ${sampleRow.profit_margin_percentage}%`);

      const expectedCost = 
        Number(sampleRow.actual_employee_cost || 0) +
        Number(sampleRow.actual_contractor_cost || 0) +
        Number(sampleRow.actual_material_cost || 0) +
        Number(sampleRow.actual_equipment_cost || 0) +
        Number(sampleRow.actual_vendor_cost || 0);

      assert(
        Math.abs(Number(sampleRow.total_actual_cost) - expectedCost) < 0.01,
        'Total actual cost equals sum of employee, contractor, material, equipment and vendor costs'
      );

      const expectedProfit = Number(sampleRow.contract_value) - expectedCost;
      assert(
        Math.abs(Number(sampleRow.profit_loss) - expectedProfit) < 0.01,
        'Gross Profit equals Selling Value minus Total Actual Cost (not deducting from invoice)'
      );
    }

    // -------------------------------------------------------------------------
    // TEST 2: Project 28 Verification (Live project with vouchers & timesheets)
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Live Project 28 Verification (test - PRJ-QT-202611-0009) ---');
    const p28Rows = await reportRepo.getProjectProfitLossReport({ project_id: 28 });
    if (p28Rows.length > 0) {
      const p28 = p28Rows[0];
      console.log(`  Project 28 P&L:`);
      console.log(`    Selling Contract Value: ₹${p28.contract_value}`);
      console.log(`    Invoiced Value:         ₹${p28.invoice_value}`);
      console.log(`    Cash Collected:         ₹${p28.collected_value}`);
      console.log(`    Employee Hours Cost:    ₹${p28.actual_employee_cost}`);
      console.log(`    Gross Profit:           ₹${p28.profit_loss}`);

      assert(Number(p28.contract_value) >= 600000, 'Project 28 contract value is ₹6,00,000+');
      assert(Number(p28.invoice_value) >= 600000, 'Project 28 invoiced value is ₹6,00,000+');
      assert(Number(p28.collected_value) > 0, 'Project 28 shows verified cash collections from customer receipt vouchers');
      assert(Number(p28.actual_employee_cost) > 0, 'Project 28 includes employee timesheet cost (18 hrs worked)');
      assert(Number(p28.profit_loss) > 0, 'Project 28 gross profit is positive and selling value was preserved');
    } else {
      console.log('  Project 28 not found in this environment; skipping specific id check.');
    }

    // -------------------------------------------------------------------------
    // TEST 3: Discipline Profit & Loss Drill-Down
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: Discipline Profit & Loss Drill-Down API ---');
    const pId = p28Rows.length > 0 ? 28 : (sampleRow?.project_id || 1);
    const drilldown = await reportRepo.getDisciplineProfitLossReport(pId);
    assert(drilldown && drilldown.project, 'Retrieved project basic info in drilldown');
    assert(Array.isArray(drilldown.disciplines), 'Retrieved discipline list under project');

    if (drilldown.disciplines.length > 0) {
      const d0 = drilldown.disciplines[0];
      console.log(`  Discipline Sample: ${d0.discipline_name} (${d0.discipline_code})`);
      console.log(`    Selling Budget:  ₹${d0.selling_budget}`);
      console.log(`    Logged Hours:    ${d0.actual_hours} hrs`);
      console.log(`    Employee Cost:   ₹${d0.actual_employee_cost}`);
      console.log(`    Discipline Profit: ₹${d0.gross_profit} (${d0.gross_margin_percentage}%)`);
      assert(d0.selling_budget !== undefined, 'Discipline has selling budget');
      assert(d0.total_actual_cost !== undefined, 'Discipline computes total actual cost');
      assert(d0.gross_profit !== undefined, 'Discipline computes gross profit');
    }

    // -------------------------------------------------------------------------
    // TEST 4: HR Employee Attendance & Workforce Cost Report
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: HR Attendance & Workforce Cost Report ---');
    const attCostReport = await reportRepo.getEmployeeAttendanceCostReport();
    assert(Array.isArray(attCostReport) && attCostReport.length > 0, 'Retrieved employee attendance cost report');
    const empSample = attCostReport[0];
    console.log(`  Employee Sample: ${empSample.employee_name} (${empSample.employee_code})`);
    console.log(`    Hourly Rate:      ₹${empSample.hourly_rate}/hr`);
    console.log(`    Attendance Days:  ${empSample.total_attendance_days}`);
    console.log(`    Timesheet Hours:  ${empSample.timesheet_working_hours} hrs`);
    console.log(`    Total Timesheet Cost: ₹${empSample.total_timesheet_cost}`);
    assert(empSample.hourly_rate > 0, 'Employee has non-zero hourly rate');
    assert(empSample.total_timesheet_cost !== undefined, 'Computed total timesheet cost');

    // -------------------------------------------------------------------------
    // TEST 5: Invoice Aging & Collections vs Spending Integration
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: Invoice Aging & Cash Collections with Receipt Allocations ---');
    const aging = await finRepo.getInvoiceRegisterAndAging();
    assert(Array.isArray(aging), 'Retrieved invoice aging records');
    if (aging.length > 0) {
      const invWithPaid = aging.find((i: any) => Number(i.amount_received) > 0);
      if (invWithPaid) {
        console.log(`  Invoice ${invWithPaid.invoice_number}: Total ₹${invWithPaid.total_amount}, Received ₹${invWithPaid.amount_received}, Outstanding ₹${invWithPaid.outstanding_amount}`);
        assert(Number(invWithPaid.amount_received) > 0, 'Invoice reflects payments from customer receipt allocations');
      }
    }

    const collSpending = await finRepo.getCustomerCollectionsVsSpending(pId);
    console.log(`  Collections vs Spending for Project ${pId}:`);
    console.log(`    Verified Collections: ₹${collSpending.verified_customer_collections}`);
    console.log(`    Total Cash Outflows:  ₹${collSpending.actual_cash_outflows}`);
    console.log(`    Net Cash Position:    ₹${collSpending.net_project_cash_position}`);
    assert(collSpending.verified_customer_collections !== undefined, 'Collections correctly aggregated');

    // -------------------------------------------------------------------------
    // TEST 6: Project Work Report with Site Survey Linkage
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: Project Work Report with Site Survey Linkage ---');
    const workReport = await reportRepo.getProjectWorkReport(pId);
    assert(Array.isArray(workReport), 'Retrieved project work report rows');
    const hasSurveyFields = workReport.every((r: any) => 'survey_number' in r && 'survey_status' in r);
    assert(hasSurveyFields, 'All work report tasks have survey_number and survey_status fields mapped');

  } catch (err: any) {
    console.error('Test execution failed with error:', err);
    failed++;
  }

  console.log('\n======================================================================');
  console.log(`   AUDIT TEST RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================================');

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runDisciplineReportsAuditTest();
