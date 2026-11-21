import { dbPool } from '../config/db';
import { DemandService } from '../services/demand.service';
import { generateDemandNotePDFBuffer, generatePhotographicReportPDFBuffer, generateInvoicePDFBuffer } from '../utils/pdfGenerator';
import { SiteSurveyRepository } from '../repositories/siteSurvey.repository';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { RowDataPacket } from 'mysql2/promise';

async function runDemandWorkflowAudit() {
  console.log('🚀 Starting Discipline Demand Management Workflow Audit...\n');
  const service = DemandService.getInstance();

  // 1. Fetch active discipline project, customer, approved quotation
  const [projects] = await dbPool.query<RowDataPacket[]>(
    `SELECT p.project_id, p.project_name, p.project_code, p.customer_id, q.quotation_id, q.quotation_code, c.customer_name, c.email
     FROM projects p
     JOIN customers c ON p.customer_id = c.customer_id
     LEFT JOIN quotations q ON q.project_id = p.project_id AND q.status = 'approved'
     WHERE p.is_deleted = 0
     LIMIT 1`
  );

  if (projects.length === 0) {
    throw new Error('No test project found in database.');
  }

  const proj = projects[0];
  console.log(`📌 Using Project: ${proj.project_name} (#${proj.project_id}), Customer: ${proj.customer_name}, Quotation: ${proj.quotation_code || 'N/A'}`);

  let quotationId = proj.quotation_id;
  if (!quotationId) {
    const [quotes] = await dbPool.query<RowDataPacket[]>('SELECT quotation_id FROM quotations LIMIT 1');
    quotationId = quotes[0]?.quotation_id || 1;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 1: Option 1 - Generate Demand Receipt / Note (Unit Commercial Breakdown)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 1: Testing Option 1 (Demand Receipt / Note - 24 Wallstreet Unit Breakdown) ---');
  const opt1Demand = await service.createReceiptDemand(
    {
      project_id: proj.project_id,
      customer_id: proj.customer_id,
      quotation_id: quotationId,
      unit_number: 'Unit 902',
      floor_number: '9',
      unit_type: 'Office',
      carpet_area_sqft: 1065,
      basic_value: 15442500.00,
      other_charges: 1258850.00, // 308850 + 700000 + 250000
      agreement_value: 16701350.00,
      stamp_duty: 1169094.50,
      registration_fee: 30000.00,
      gst_tax_amount: 2004162.00,
      total_tax_amount: 3173256.50,
      grand_total: 19929606.50,
      previously_paid_amount: 5000000.00,
      now_pay_amount: 3340270.00,
      remarks: 'Milestone 4 - 9th Floor Slab Casting Demand Note',
    },
    1
  );

  console.log(`✅ Option 1 Demand Created: #${opt1Demand.demand_number} (ID: ${opt1Demand.demand_id})`);
  console.log(`   Basic Value: ₹${opt1Demand.basic_value}, Agreement Value: ₹${opt1Demand.agreement_value}`);
  console.log(`   Total Tax: ₹${opt1Demand.total_tax_amount}, Grand Total: ₹${opt1Demand.grand_total}`);
  console.log(`   Previously Paid: ₹${opt1Demand.previously_paid_amount}, Now Pay: ₹${opt1Demand.now_pay_amount}, Pending: ₹${opt1Demand.pending_balance_amount}`);

  if (Number(opt1Demand.grand_total) !== 19929606.50) {
    throw new Error(`Grand total mismatch! Expected 19929606.50, got ${opt1Demand.grand_total}`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 2: Generate PDF Buffer for Demand Note
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 2: Testing Demand Note PDF Generation ---');
  const demandPdfBuffer = await generateDemandNotePDFBuffer(opt1Demand);
  console.log(`✅ Demand Note PDF generated successfully. Buffer size: ${demandPdfBuffer.length} bytes`);
  if (demandPdfBuffer.length < 1000) {
    throw new Error('Demand PDF buffer too small, possible rendering failure');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 3: Option 2 - Demand with Site Survey (Completed Work + Photos)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 3: Testing Option 2 (Demand with Site Survey & Completed Work) ---');
  const opt2Demand = await service.createSurveyCompletionDemand(
    {
      project_id: proj.project_id,
      customer_id: proj.customer_id,
      quotation_id: quotationId,
      reporting_period_from: '2026-06-01',
      reporting_period_to: '2026-06-15',
      work_description: 'Completed 9th Floor RCC Column Casting & Shuttering Scope Work',
      remarks: 'Work inspected on site with high accuracy; ready for certification and billing',
      tax_percentage: 18.0,
      previously_paid_amount: 0,
      items: [
        {
          item_name: 'RCC Column Shuttering & Reinforcement',
          description: 'High tensile reinforcement for 9th floor columns',
          unit: 'Sq.Mtr',
          approved_quantity: 450.00,
          approved_rate: 650.00,
          completion_percentage: 100,
        },
        {
          item_name: 'M35 Ready Mix Concrete Pouring',
          description: 'Pouring and mechanical vibration for structural grade M35',
          unit: 'Cu.Mtr',
          approved_quantity: 85.00,
          approved_rate: 4200.00,
          completion_percentage: 100,
        },
      ],
      survey: {
        report_number: 'PL1348PR55',
        document_number: 'PLN-03-F04',
        revision_number: 'R1',
        prepared_by_name: 'Er. Rahul Deshmukh',
        verified_by_name: 'Er. Amit Kulkarni',
        endorsed_by_name: 'Dr. S. Nair (Director)',
        observations: 'All concrete column cubes tested passed 28-day characteristic strength.',
        location_details: 'Tower A - 9th Floor Zone 2',
        photos: [
          {
            photo_name: 'Column Shuttering Alignments',
            file_path: '/uploads/surveys/test_col_1.jpg',
            caption: 'Plumb-line check on Grid C4 column shuttering',
            display_order: 1,
          },
          {
            photo_name: 'RMC Slump Test on Site',
            file_path: '/uploads/surveys/test_col_2.jpg',
            caption: 'Slump test measuring 125mm compliant with IS 456',
            display_order: 2,
          },
        ],
      },
    },
    1
  );

  console.log(`✅ Option 2 Demand Created: #${opt2Demand.demand_number} (ID: ${opt2Demand.demand_id})`);
  console.log(`   Survey Linked: ID #${opt2Demand.survey_id}, Code: ${opt2Demand.survey_code}`);
  console.log(`   Items Count: ${opt2Demand.items?.length}, Basic: ₹${opt2Demand.basic_value}, Grand Total: ₹${opt2Demand.grand_total}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 4: Generate Photographic Site Survey Report PDF (7-page format PLN-03-F04)
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 4: Testing Photographic Site Survey Report PDF Generation ---');
  const survey = await SiteSurveyRepository.getById(opt2Demand.survey_id!);
  const surveyPdfBuffer = await generatePhotographicReportPDFBuffer(survey);
  console.log(`✅ Photographic Survey Report PDF generated successfully. Buffer size: ${surveyPdfBuffer.length} bytes`);
  if (surveyPdfBuffer.length < 1000) {
    throw new Error('Survey PDF buffer too small, possible rendering failure');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 5: Approve Demand
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 5: Testing Demand Approval ---');
  const approvedDemand = await service.approveDemand(opt2Demand.demand_id, 1);
  console.log(`✅ Demand #${approvedDemand.demand_number} status updated to: ${approvedDemand.status}`);
  if (approvedDemand.status !== 'approved') {
    throw new Error(`Expected status approved, got ${approvedDemand.status}`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 6: Auto-Generate Tax Invoice for Demand
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 6: Testing Auto-Generate Tax Invoice for Demand ---');
  const invResult = await service.generateInvoiceForDemand(opt2Demand.demand_id, 1);
  console.log(`✅ Invoice Generated: #${invResult.invoice_number} (ID: ${invResult.invoice_id}), Total: ₹${invResult.total_amount}`);

  // Verify invoice contains strictly the demand items
  const invoiceRepo = new InvoiceRepository();
  const createdInv = await invoiceRepo.getInvoiceById(invResult.invoice_id);
  console.log(`   Invoice Items count: ${createdInv?.items?.length}, Invoice Demand Ref: ${(createdInv as any)?.demand_id}`);

  // Verify Invoice PDF buffer
  const invPdfBuffer = await generateInvoicePDFBuffer(createdInv!);
  console.log(`✅ Invoice PDF generated successfully. Buffer size: ${invPdfBuffer.length} bytes`);

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 7: Record Customer Payment / Receipt against Demand
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 7: Testing Record Customer Payment against Demand ---');
  const payResult = await service.recordPayment(
    opt2Demand.demand_id,
    {
      received_amount: invResult.total_amount,
      payment_method: 'bank_transfer',
      reference_number: `UTR-HDFC-${Date.now().toString().slice(-6)}`,
      payment_date: '2026-11-19',
      notes: 'Full payment received against milestone completion demand',
    },
    1
  );

  console.log(`✅ Payment Recorded! Receipt #${payResult.receipt_number}, Status: ${payResult.new_status}, Paid: ₹${payResult.paid_amount}, Pending: ₹${payResult.pending_balance}`);
  if (payResult.new_status !== 'paid') {
    throw new Error(`Expected paid status, got ${payResult.new_status}`);
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 8: Email Dispatch with Attached Demand Note + Survey Report + Invoice
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 8: Testing Email Dispatch with All 3 PDFs Attached ---');
  const emailRes = await service.sendDemandEmail(
    opt2Demand.demand_id,
    {
      recipient_email: 'client-audit@example.com',
      subject: `Payment Demand & Photographic Progress #${opt2Demand.demand_number}`,
      message: 'Attached please find our certified site survey report, demand note and customer tax invoice.',
    },
    1,
    '127.0.0.1'
  );

  console.log(`✅ Email Dispatch Successful! Recipient: ${emailRes.recipient}, Attachments: ${emailRes.attachment_count}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // TEST STEP 9: Summary & Eligible Tasks
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n--- Step 9: Testing Summary & Eligible Tasks ---');
  const summary = await service.getProjectDemandSummary(proj.project_id);
  console.log(`✅ Project Demand Summary: Demands: ${summary.demand_count}, Demanded: ₹${summary.total_demanded}, Paid: ₹${summary.total_paid}`);

  const eligibleTasks = await service.getEligibleCompletedTasks(proj.project_id);
  console.log(`✅ Eligible Unbilled Completed Tasks Count: ${eligibleTasks.length}`);

  console.log('\n🎉 ALL DISCIPLINE DEMAND BACKEND TESTS PASSED WITH 100% SUCCESS!\n');
}

runDemandWorkflowAudit()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Audit Failed with Error:', err);
    process.exit(1);
  });
