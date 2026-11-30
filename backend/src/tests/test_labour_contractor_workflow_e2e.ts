import { dbPool } from '../config/db';
import { QuotationRepository } from '../repositories/quotation.repository';
import { PlanningRepository } from '../repositories/planning.repository';
import { LabourPaymentService } from '../services/labourPayment.service';
import { DemandService } from '../services/demand.service';
import { ReportService } from '../services/report.service';
import { generateQuotationPDFBuffer } from '../utils/pdfGenerator';

async function runLabourContractorE2E() {
  console.log('======================================================================');
  console.log('🧪 LABOUR & CONTRACTOR COMPLETE WORKFLOW E2E TEST');
  console.log('======================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(cond: boolean, name: string, details?: any) {
    if (cond) {
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${name}`, details ? JSON.stringify(details) : '');
      failed++;
    }
  }

  const ts = Date.now().toString().slice(-6);
  let createdProjectId = 0;
  let createdQuotationId = 0;
  let createdTemplateId = 0;
  let createdPlanningId = 0;

  try {
    // Pick existing customer, currency, tax, discipline, labour, contractor
    const [custs]: any = await dbPool.query(`SELECT customer_id, customer_name FROM customers LIMIT 1`);
    const [curs]: any = await dbPool.query(`SELECT currency_id, currency_code, symbol FROM currencies WHERE currency_code = 'INR' LIMIT 1`);
    const [discs]: any = await dbPool.query(`SELECT discipline_id, discipline_name FROM disciplines LIMIT 1`);
    const [directLabs]: any = await dbPool.query(`SELECT labour_id, name FROM labours WHERE labour_type != 'contractor' AND is_deleted = 0 LIMIT 1`);
    const [contractors]: any = await dbPool.query(`SELECT labour_id, name FROM labours WHERE labour_type = 'contractor' AND is_deleted = 0 LIMIT 1`);
    const [emps]: any = await dbPool.query(`SELECT employee_id FROM employees LIMIT 1`);

    const customerId = custs[0]?.customer_id || 1;
    const currencyId = curs[0]?.currency_id || 1;
    const disciplineId = discs[0]?.discipline_id || 1;
    const disciplineName = discs[0]?.discipline_name || 'Civil Works';
    const directLabourId = directLabs[0]?.labour_id || null;
    const contractorId = contractors[0]?.labour_id || directLabourId;
    const userId = emps[0]?.employee_id || 1;

    // 1. Create Labour + Contractor Combined Template
    const tplCode = `TPL-E2E-${ts}`;
    const [tplRes]: any = await dbPool.query(
      `INSERT INTO labour_discipline_templates (template_code, template_name, template_mode, currency_id, status, created_by)
       VALUES (?, ?, 'labour_contractor', ?, 1, ?)`,
      [tplCode, `E2E Labour & Contractor Template ${ts}`, currencyId, userId]
    );
    createdTemplateId = tplRes.insertId;
    await dbPool.query(
      `INSERT INTO labour_discipline_template_items (template_id, item_category, discipline_id, discipline_name, labour_id, labour_role, labour_type, contract_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
       VALUES
       (?, 'labour', ?, ?, ?, 'Mason Crew', 'direct_labour', 'quantity_rate', 5, 20, 'Days', 1000, 20000, 1),
       (?, 'contractor', ?, ?, ?, 'ABC Civil Contractor', 'contractor', 'quantity_rate', 1, 500, 'Sq.Ft.', 80, 40000, 2)`,
      [createdTemplateId, disciplineId, disciplineName, directLabourId, createdTemplateId, disciplineId, disciplineName, contractorId]
    );
    assert(createdTemplateId > 0, 'TC-01: Labour + Contractor combined template created');

    // 2. Create Demo Project
    const [projRes]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, customer_id, currency_id, status)
       VALUES (?, ?, ?, ?, 'active')`,
      [`PRJ-LC-${ts}`, `Demo Labour & Contractor Project ${ts}`, customerId, currencyId]
    );
    createdProjectId = projRes.insertId;
    await dbPool.query(`INSERT INTO project_modules (project_id, module_type) VALUES (?, 'labour')`, [createdProjectId]);
    assert(createdProjectId > 0, 'TC-02: Demo Labour & Contractor project created');

    // 3. Create Combined Quotation (Labour 20,000 + Contractor 40,000 = 60,000, Tax 18% = 10,800, Total = 70,800)
    const createdQuoteRes: any = await QuotationRepository.create(
      {
        quotation_code: `QT-LC-${ts}`,
        customer_id: customerId,
        project_id: createdProjectId,
        quotation_date: new Date().toISOString().slice(0, 10),
        currency_id: currencyId,
        quotation_type: 'labour',
        labour_sub_mode: 'labour_contractor',
        subtotal_amount: 60000,
        discount_amount: 0,
        tax_percentage: 18,
        tax_amount: 10800,
        total_amount: 70800,
        status: 'approved',
      } as any,
      [
        {
          discipline_id: disciplineId,
          discipline_name: disciplineName,
          wbs_type: 'labour',
          quantity: 1,
          rate: 60000,
          amount: 60000,
          labours: [
            {
              labour_id: directLabourId,
              labour_name: 'Mason Crew',
              labour_type: 'direct_labour',
              worker_count: 5,
              hours: 20,
              unit: 'Days',
              rate: 1000,
              amount: 20000,
            },
          ],
          contractors: [
            {
              contractor_id: contractorId,
              contractor_name: 'ABC Civil Contractor',
              contract_type: 'quantity_rate',
              work_description: 'Masonry Work',
              quantity: 500,
              unit: 'Sq.Ft.',
              rate: 80,
              amount: 40000,
            },
          ],
        } as any,
      ],
      userId
    );
    createdQuotationId = Number(createdQuoteRes?.quotation_id || createdQuoteRes);

    const loadedQuote = await QuotationRepository.getById(createdQuotationId);
    assert(
      loadedQuote !== null &&
        loadedQuote.disciplines[0].labours.length === 1 &&
        loadedQuote.disciplines[0].contractors.length === 1,
      'TC-03: Quotation saved and loaded with separate Labour & Contractor arrays'
    );

    const pdfBuf = await generateQuotationPDFBuffer(loadedQuote);
    assert(Buffer.isBuffer(pdfBuf) && pdfBuf.length > 1000, 'TC-04: Labour & Contractor Quotation PDF generated', { size: pdfBuf.length });

    // 4. Planning Integration
    const createdPlanRes: any = await PlanningRepository.createFromQuotation(createdQuotationId, userId);
    createdPlanningId = Number(createdPlanRes?.id || createdPlanRes);
    const [planRows]: any = await dbPool.query(
      `SELECT costing_category, SUM(amount) AS total FROM planning_wbs_labour WHERE planning_id = ? GROUP BY costing_category`,
      [createdPlanningId]
    );
    const planLab = Number(planRows.find((r: any) => r.costing_category === 'labour')?.total || 0);
    const planCont = Number(planRows.find((r: any) => r.costing_category === 'contractor')?.total || 0);
    assert(planLab === 20000 && planCont === 40000, 'TC-05: Planning carried over Labour (20,000) and Contractor (40,000) separately', { planLab, planCont });

    // 5. Task + Actual Costs (Direct Labour Work Log + Contractor Bill with Retention)
    const [taskRes]: any = await dbPool.query(
      `INSERT INTO tasks (project_id, discipline_id, task_name, status, progress_percentage, budget_amount)
       VALUES (?, ?, 'E2E Masonry Execution', 'completed', 100, 60000)`,
      [createdProjectId, disciplineId]
    );
    const taskId = taskRes.insertId;

    if (directLabourId) {
      await dbPool.query(
        `INSERT INTO labour_work_logs (labour_id, project_id, task_id, work_date, total_working_hours, rate_type, rate, amount, work_status, payment_status)
         VALUES (?, ?, ?, CURDATE(), 10, 'daily', 1000, 10000, 'completed', 'pending')`,
        [directLabourId, createdProjectId, taskId]
      );
    }

    const paySvc = new LabourPaymentService();
    const bill = await paySvc.createPayment({
      labour_id: contractorId || 1,
      payment_category: 'contractor_bill',
      bill_number: `CB-${ts}`,
      project_id: createdProjectId,
      task_id: taskId,
      payment_date: new Date().toISOString().slice(0, 10),
      gross_amount: 25000,
      retention_amount: 2500,
      advance_deduction: 0,
      other_deduction: 0,
      measured_qty: 312.5,
      contract_rate: 80,
      created_by: userId,
    });
    assert(Number(bill.total_amount) === 22500, 'TC-06: Contractor Bill calculated net payable (25,000 - 2,500 retention = 22,500)', { net: bill.total_amount });
    await paySvc.updateStatus(bill.payment_id, 'paid', 'E2E Test Paid');

    // 6. Demand -> Invoice Flow
    const demandSvc = new DemandService();
    const demandRes = await demandSvc.createSurveyCompletionDemand(
      {
        project_id: createdProjectId,
        customer_id: customerId,
        quotation_id: createdQuotationId,
        discipline_id: disciplineId,
        work_description: 'E2E Completed Labour & Contractor Scope',
        items: [
          {
            task_id: taskId,
            item_name: 'E2E Masonry Execution',
            unit: 'Lot',
            approved_quantity: 1,
            approved_rate: 60000,
          },
        ],
      },
      userId
    );
    assert(demandRes.demand_id > 0, 'TC-07: Demand created for completed task', { demand_id: demandRes.demand_id });
    await demandSvc.approveDemand(demandRes.demand_id, userId);
    const invRes = await demandSvc.generateInvoiceForDemand(demandRes.demand_id, userId);
    assert(invRes.invoice_id > 0, 'TC-08: Demand converted to Invoice cleanly', { invoice_id: invRes.invoice_id });

    // 7. Labour & Contractor Report & P&L Reconciliation
    const reportSvc = new ReportService();
    const summary = await reportSvc.getLabourContractorSummary({ projectId: createdProjectId });
    const projRow = summary.projects[0];
    assert(
      projRow &&
        projRow.labour_quoted === 20000 &&
        projRow.contractor_quoted === 40000 &&
        projRow.actual_contractor_cost === 25000 &&
        projRow.contractor_paid === 22500 &&
        projRow.invoiced_revenue_ex_tax === 60000,
      'TC-09: Labour & Contractor P&L Report reconciles quoted, actual, paid, and ex-tax revenue',
      projRow
    );

    console.log('\n======================================================================');
    console.log(`📊 TEST SUMMARY: ${passed} Passed | ${failed} Failed`);
    console.log('======================================================================');
  } finally {
    // Clean up demo records created by this test so DB stays clean
    if (createdProjectId) {
      await dbPool.query(`DELETE FROM invoices WHERE project_id = ?`, [createdProjectId]);
      await dbPool.query(`DELETE FROM discipline_demands WHERE project_id = ?`, [createdProjectId]);
      await dbPool.query(`DELETE FROM labour_payments WHERE project_id = ?`, [createdProjectId]);
      await dbPool.query(`DELETE FROM labour_work_logs WHERE project_id = ?`, [createdProjectId]);
      await dbPool.query(`DELETE FROM tasks WHERE project_id = ?`, [createdProjectId]);
      if (createdPlanningId) {
        await dbPool.query(`DELETE FROM planning_wbs_labour WHERE planning_id = ?`, [createdPlanningId]);
        await dbPool.query(`DELETE FROM planning WHERE id = ?`, [createdPlanningId]);
      }
      if (createdQuotationId) {
        await dbPool.query(`DELETE FROM quotation_wbs_labour WHERE quotation_id = ?`, [createdQuotationId]);
        await dbPool.query(`DELETE FROM quotations WHERE quotation_id = ?`, [createdQuotationId]);
      }
      await dbPool.query(`DELETE FROM project_modules WHERE project_id = ?`, [createdProjectId]);
      await dbPool.query(`DELETE FROM projects WHERE project_id = ?`, [createdProjectId]);
    }
    if (createdTemplateId) {
      await dbPool.query(`DELETE FROM labour_discipline_templates WHERE id = ?`, [createdTemplateId]);
    }
    await dbPool.end();
  }
}

runLabourContractorE2E().catch((err) => {
  console.error('Fatal E2E test error:', err);
  process.exit(1);
});
