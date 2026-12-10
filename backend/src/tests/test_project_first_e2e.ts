import assert from 'assert';
import { dbPool } from '../config/db';
import { ProjectService } from '../services/project.service';
import { VendorService } from '../services/vendor.service';
import { DisciplineAllocationService } from '../services/disciplineAllocation.service';
import { VendorQuotationService } from '../services/vendorQuotation.service';
import { DisciplinePlanService } from '../services/disciplinePlan.service';
import { TaskService } from '../services/task.service';
import { TaskActivityService } from '../services/taskActivity.service';
import { ProjectFirstBillingService } from '../services/projectFirstBilling.service';
import {
  generateVendorQuotationPdfBuffer,
  generateVendorInvoicePdfBuffer,
  generateVendorPaymentVoucherPdfBuffer,
} from '../utils/projectFirstPdf';

async function runTests() {
  const ts = Date.now().toString().slice(-6);
  const projSvc = new ProjectService();
  const vendorSvc = new VendorService();
  const taskSvc = new TaskService();

  let projectId = 0;
  let vendorAId = 0;
  let vendorBId = 0;

  try {
    console.log('=== Test 1: Project Creation (Project-First, no quotation required) ===');
    const createdProj = await projSvc.createProject({
      project_code: `PF-${ts}`,
      project_name: `Project First E2E ${ts}`,
      project_category: 'Commercial Construction',
      currency_id: 1,
      exchange_rate: 1,
      tax_id: 1,
      tax_inclusive: false,
      project_address: '100 Main St',
      billing_address: '200 Billing Ave',
      status: 'active',
      modules: ['labour', 'materials', 'discipline'],
    });
    projectId = createdProj!.project_id;
    assert(projectId > 0, 'Project should be created without quotation');
    console.log('✅ Test 1 Passed: Project ID =', projectId);

    console.log('=== Test 2: Discipline Creation & Duplicate Guard ===');
    const elecDisc: any = await DisciplineAllocationService.createDiscipline(projectId, {
      discipline_name: `Electrical ${ts}`,
      discipline_code: `EL-${ts}`,
      discipline_category: 'MEP',
      work_type: 'Installation',
      work_ownership: 'split',
      budget_amount: 100000,
      total_hours: 200,
      planned_quantity: 500,
      unit: 'Sq.ft',
    }, 1);
    assert(elecDisc?.id > 0, 'Discipline should be created');

    let dupBlocked = false;
    try {
      await DisciplineAllocationService.createDiscipline(projectId, {
        discipline_name: `Electrical ${ts}`,
      }, 1);
    } catch {
      dupBlocked = true;
    }
    assert(dupBlocked, 'Duplicate discipline on same project must be blocked');
    console.log('✅ Test 2 Passed: Discipline created & duplicate blocked');

    console.log('=== Test 3: Multi-Category Vendors, Multiple Vendors on 1 Discipline & Vendor Quotations ===');
    const vA = await vendorSvc.create({
      vendor_code: `VA-${ts}`,
      vendor_name: `Vendor Alpha ${ts}`,
      vendor_type: 'contractor',
      categories: ['discipline', 'labour'],
      opening_balance: 0,
      status: 'active',
    }, 1);
    const vB = await vendorSvc.create({
      vendor_code: `VB-${ts}`,
      vendor_name: `Vendor Beta ${ts}`,
      vendor_type: 'contractor',
      categories: ['discipline', 'materials'],
      opening_balance: 0,
      status: 'active',
    }, 1);
    vendorAId = vA.vendor_id!;
    vendorBId = vB.vendor_id!;
    assert(vA.categories?.includes('discipline') && vA.categories?.includes('labour'), 'Multi-category saved');

    await DisciplineAllocationService.createAllocation(projectId, {
      project_wbs_id: elecDisc.id,
      ownership_type: 'vendor',
      vendor_id: vendorAId,
      scope_description: 'Wiring Work',
      budget_amount: 50000,
    }, 1);
    await DisciplineAllocationService.createAllocation(projectId, {
      project_wbs_id: elecDisc.id,
      ownership_type: 'vendor',
      vendor_id: vendorBId,
      scope_description: 'Lighting Installation',
      budget_amount: 30000,
    }, 1);

    const vqA: any = await VendorQuotationService.create({
      project_id: projectId,
      project_wbs_id: elecDisc.id,
      vendor_id: vendorAId,
      quotation_date: '2026-12-05',
      work_description: 'Wiring Work',
      quantity: 1,
      rate: 50000,
      tax_percentage: 0,
    }, 1);
    const approvedVqA: any = await VendorQuotationService.updateStatus(vqA.id, 'approved', 1);
    assert(approvedVqA.status === 'approved' && Number(approvedVqA.grand_total) === 50000, 'Vendor A quote approved');

    const vqPdf = await generateVendorQuotationPdfBuffer(approvedVqA);
    assert(vqPdf.length > 500, 'Vendor quotation PDF generated');
    console.log('✅ Test 3 Passed: Multi-vendor allocation, separate quote, approval & PDF');

    console.log('=== Test 4 & 5: Self Work, Vendor Planning & 100% Vendor Payment Slabs ===');
    const selfPlan: any = await DisciplinePlanService.createPlan({
      project_id: projectId,
      project_wbs_id: elecDisc.id,
      ownership_type: 'self',
      plan_name: `Self Testing Plan ${ts}`,
      planned_cost: 20000,
    }, 1);
    assert(selfPlan.ownership_type === 'self', 'Self-managed plan created without vendor quotation');

    const vendorPlan: any = await DisciplinePlanService.createPlan({
      project_id: projectId,
      project_wbs_id: elecDisc.id,
      ownership_type: 'vendor',
      vendor_id: vendorAId,
      vendor_quotation_id: approvedVqA.id,
      plan_name: `Vendor A Plan ${ts}`,
      slabs: [
        { slab_name: 'Advance', slab_type: 'percentage', percentage: 20, milestone_name: 'Mobilization' },
        { slab_name: 'Final', slab_type: 'percentage', percentage: 80, milestone_name: 'Completion' },
      ],
    }, 1);
    assert(vendorPlan.slabs.length === 2, 'Vendor payment slabs created');
    assert(Number(vendorPlan.slabs[0].calculated_amount) === 10000, '20% of 50000 = 10000');

    await DisciplinePlanService.achieveMilestone(vendorPlan.slabs[0].id, 1);
    await DisciplinePlanService.approveSlabForPayment(vendorPlan.slabs[0].id, 1);
    console.log('✅ Test 4 & 5 Passed: Self plan + Vendor plan + Milestone gating');

    console.log('=== Test 6 & 7: Module-Wise Tasks, Activity Logs & 3-Level Progress ===');
    const taskDisc: any = await taskSvc.createTask({
      project_id: projectId,
      wbs_id: elecDisc.id,
      module_type: 'discipline',
      ownership_type: 'vendor',
      vendor_id: vendorAId,
      task_name: `Wiring Task ${ts}`,
      required_worker_count: 1,
      estimated_hours: 40,
      status: 'in_progress',
      progress_percentage: 50,
    });
    const logs = await TaskActivityService.getByTask(taskDisc.task_id);
    assert(logs.length >= 1 && logs[0].action_type === 'created', 'Task activity log recorded');

    const progress = await DisciplinePlanService.getProjectProgress(projectId);
    assert(progress.project_summary.total_tasks >= 1, '3-level progress computed');
    console.log('✅ Test 6 & 7 Passed: Module-wise tasks, activity logs & 3-level progress');

    console.log('=== Test 8: Vendor Invoices, Cap Guard, Payments & Vouchers ===');
    const inv1: any = await ProjectFirstBillingService.createVendorInvoiceFromQuotation({
      project_id: projectId,
      wbs_id: elecDisc.id,
      vendor_id: vendorAId,
      vendor_quotation_id: approvedVqA.id,
      vendor_slab_id: vendorPlan.slabs[0].id,
      invoice_number: `VINV-${ts}`,
      invoice_date: '2026-12-05',
      subtotal_amount: 10000,
      tax_percentage: 0,
    }, 1);
    assert(Number(inv1.payable_amount) === 10000, 'Vendor invoice created');

    let capBlocked = false;
    try {
      await ProjectFirstBillingService.createVendorInvoiceFromQuotation({
        project_id: projectId,
        wbs_id: elecDisc.id,
        vendor_id: vendorAId,
        vendor_quotation_id: approvedVqA.id,
        invoice_number: `VINV-OVER-${ts}`,
        invoice_date: '2026-12-05',
        subtotal_amount: 50000,
        tax_percentage: 0,
      }, 1);
    } catch {
      capBlocked = true;
    }
    assert(capBlocked, 'Over-invoicing beyond approved quotation must be blocked');

    const pay1: any = await ProjectFirstBillingService.recordVendorPayment(inv1.vendor_invoice_id, {
      amount: 6000,
      payment_date: '2026-12-05',
      payment_mode: 'Bank Transfer',
      reference_number: `UTR-${ts}`,
    }, 1);
    assert(Number(pay1.remaining_balance) === 4000, 'Partial payment balance updated');

    const viPdf = await generateVendorInvoicePdfBuffer(inv1);
    const vpPdf = await generateVendorPaymentVoucherPdfBuffer(pay1);
    assert(viPdf.length > 500 && vpPdf.length > 500, 'Vendor Invoice & Payment Voucher PDFs generated');

    const ledger = await vendorSvc.getLedger(vendorAId);
    assert(ledger.summary.outstanding_balance === 4000, 'Vendor ledger reflects 10000 - 6000 = 4000');
    console.log('✅ Test 8 Passed: Vendor invoice cap guard, partial payment, PDFs & ledger');

    console.log('=== Test 9: Consolidated Project Overview & P&L ===');
    const overview = await ProjectFirstBillingService.getConsolidatedProjectOverview(projectId);
    assert(overview.cost_summary.approved_discipline_vendor_cost === 50000, 'Overview shows approved vendor cost');
    assert(overview.customer_financial_summary.received_amount === 0, 'Customer financials untouched by vendor payments');
    console.log('✅ Test 9 Passed: Consolidated Overview & Customer Financial Isolation verified');

    console.log('\n🎉 ALL PROJECT-FIRST E2E TESTS PASSED!');
  } finally {
    // Cleanup test records so DB stays clean
    if (projectId) await dbPool.query(`DELETE FROM projects WHERE project_id = ?`, [projectId]).catch(() => {});
    if (vendorAId) await dbPool.query(`DELETE FROM vendors WHERE vendor_id = ?`, [vendorAId]).catch(() => {});
    if (vendorBId) await dbPool.query(`DELETE FROM vendors WHERE vendor_id = ?`, [vendorBId]).catch(() => {});
    await dbPool.end();
  }
}

runTests().catch((err) => {
  console.error('❌ E2E Test Failed:', err);
  process.exit(1);
});
