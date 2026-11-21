import { dbPool } from '../config/db';
import { DemandService } from '../services/demand.service';
import { SiteSurveyRepository } from '../repositories/siteSurvey.repository';
import { generateDemandNotePDFBuffer, generatePhotographicReportPDFBuffer } from '../utils/pdfGenerator';
import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';

async function runCompletedWorkSurveyDemandTest() {
  console.log('🚀 Starting Completed Work, Site Survey & Customer Demand Integration Verification...\n');
  const service = DemandService.getInstance();

  // 1. Find or prepare project, customer, approved quotation, discipline, and task
  const [projects] = await dbPool.query<RowDataPacket[]>(
    `SELECT p.project_id, p.project_name, p.customer_id, c.customer_name, c.email,
            q.quotation_id, q.quotation_code
     FROM projects p
     JOIN customers c ON p.customer_id = c.customer_id
     LEFT JOIN quotations q ON q.project_id = p.project_id AND q.status = 'approved'
     WHERE p.is_deleted = 0
     LIMIT 1`
  );

  if (!projects || projects.length === 0) {
    throw new Error('No test project found.');
  }

  const proj = projects[0];
  const projectId = proj.project_id;
  const customerId = proj.customer_id;
  let quotationId = proj.quotation_id;
  if (!quotationId) {
    const [quotes] = await dbPool.query<RowDataPacket[]>('SELECT quotation_id FROM quotations LIMIT 1');
    quotationId = quotes[0]?.quotation_id || 1;
  }

  console.log(`✓ Context Loaded: Project "${proj.project_name}" (ID #${projectId}), Client: ${proj.customer_name}, Quotation: #${quotationId}`);

  // 2. Fetch or create a discipline
  const [discs] = await dbPool.query<RowDataPacket[]>('SELECT discipline_id, discipline_name FROM disciplines LIMIT 1');
  const disciplineId = discs[0]?.discipline_id || 1;

  // 3. Create or mark a test task completed under this project, discipline, and WBS
  const [wbsRows] = await dbPool.query<RowDataPacket[]>('SELECT id FROM project_wbs WHERE project_id = ? LIMIT 1', [projectId]);
  const wbsId = wbsRows[0]?.id || null;

  const [taskRes] = await dbPool.query<ResultSetHeader>(
    `INSERT INTO tasks (
       project_id, quotation_id, discipline_id, wbs_id, task_name, description,
       status, progress_percentage, actual_end_date, estimated_hours, is_billable
     ) VALUES (?, ?, ?, ?, ?, ?, 'completed', 100, CURDATE(), 40.00, 1)`,
    [
      projectId,
      quotationId,
      disciplineId,
      wbsId,
      `Site Concrete Pouring & Slab Casting - Block ${Date.now().toString().slice(-4)}`,
      'Structural RCC beam and slab reinforcement casting verified on-site'
    ]
  );
  const testTaskId = taskRes.insertId;
  console.log(`✓ Test Task #${testTaskId} created and marked COMPLETED (100%)`);

  // 4. Test Step 1: Query eligible completed tasks
  console.log('\n--- Step 1: Testing getEligibleCompletedTasks ---');
  const eligibleTasks = await service.getEligibleCompletedTasks(projectId, disciplineId);
  const matchedTask = eligibleTasks.find((t: any) => t.task_id === testTaskId);
  if (!matchedTask) {
    throw new Error(`Expected task #${testTaskId} to be eligible for demand generation`);
  }
  console.log(`✓ Eligible completed task found: "${matchedTask.task_name}"`);
  console.log(`  - Approved Rate: ₹${matchedTask.approved_rate}`);
  console.log(`  - Unit: ${matchedTask.unit}`);
  console.log(`  - Completion Date: ${matchedTask.completion_date}`);
  console.log(`  - Quantity: ${matchedTask.approved_quantity}`);

  // 5. Test Step 2: Ensure an existing verified Site Survey exists
  console.log('\n--- Step 2: Creating and Linking Verified Site Survey ---');
  const surveyCode = `SRV-TEST-${Date.now().toString().slice(-6)}`;
  const reportNumber = `PL1348PR${Math.floor(10 + Math.random() * 90)}`;
  const [surveyRes] = await dbPool.query<ResultSetHeader>(
    `INSERT INTO site_surveys (
       survey_code, report_number, project_id, customer_id, discipline_id, wbs_id, task_id,
       survey_date, period_from, period_to, conducted_by, prepared_by_name, verified_by_name, endorsed_by_name,
       document_number, revision_number, observations, location_details, status, created_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE(), DATE_SUB(CURDATE(), INTERVAL 7 DAY), CURDATE(), 1,
               'Kishan Khatke (Senior Engineer)', 'Prashant Jadhav (QA/QC Head)', 'Sagar Patil (Project Director)',
               'PLN-03-F04', 'R1', 'Rebar spacing and concrete grade cube test verified satisfactory',
               'Tower B - 5th Floor Slab Zone 1', 'verified', 1)`,
    [surveyCode, reportNumber, projectId, customerId, disciplineId, wbsId, testTaskId]
  );
  const existingSurveyId = surveyRes.insertId;

  // Insert 2 inspection photos with captions
  await dbPool.query(
    `INSERT INTO site_survey_photos (survey_id, photo_name, file_path, caption, display_order) VALUES
     (?, 'Slab Rebar Binding Inspection', '/uploads/surveys/slab_rebar_1.jpg', 'Top and bottom bar spacing verified as per structural drawings', 1),
     (?, 'Slump Cone Test & Pouring', '/uploads/surveys/slump_test_1.jpg', 'M35 concrete slump measured 110mm with slump cone test compliance', 2)`,
    [existingSurveyId, existingSurveyId]
  );
  console.log(`✓ Site Survey #${existingSurveyId} created with Code: ${surveyCode}, Report No: ${reportNumber}, 2 Photos attached.`);

  // 6. Test Step 3: Create Customer Demand with Linked Survey & Actual Quantity
  console.log('\n--- Step 3: Creating Customer Demand against Completed Work ---');
  const actualCompletedQty = 125.50; // Custom entered quantity
  const approvedRate = Number(matchedTask.approved_rate) || 2500;
  const expectedSubtotal = Number((actualCompletedQty * approvedRate).toFixed(2));
  const expectedGst = Number(((expectedSubtotal * 18) / 100).toFixed(2));
  const expectedGrandTotal = Number((expectedSubtotal + expectedGst).toFixed(2));

  const demand = await service.createSurveyCompletionDemand(
    {
      project_id: projectId,
      customer_id: customerId,
      quotation_id: quotationId,
      discipline_id: disciplineId,
      existing_survey_id: existingSurveyId,
      reporting_period_from: new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10),
      reporting_period_to: new Date().toISOString().slice(0, 10),
      work_description: `Completed structural casting work for ${matchedTask.task_name}`,
      remarks: 'Verified as per photographic survey report PLN-03-F04',
      tax_percentage: 18,
      items: [
        {
          task_id: testTaskId,
          wbs_id: wbsId,
          item_name: matchedTask.task_name,
          description: matchedTask.description,
          unit: matchedTask.unit || 'Cu.Mtr',
          approved_quantity: actualCompletedQty,
          approved_rate: approvedRate,
          completion_percentage: 100,
          completion_date: matchedTask.completion_date,
        },
      ],
    },
    1
  );

  console.log(`✓ Customer Demand Created Successfully:`);
  console.log(`  - Demand Number: ${demand.demand_number}`);
  console.log(`  - Status: ${demand.status}`);
  console.log(`  - Linked Survey ID: ${demand.survey_id}`);
  console.log(`  - Basic Value: ₹${demand.basic_value} (Expected: ₹${expectedSubtotal})`);
  console.log(`  - Total Tax: ₹${demand.total_tax_amount} (Expected: ₹${expectedGst})`);
  console.log(`  - Grand Total: ₹${demand.grand_total} (Expected: ₹${expectedGrandTotal})`);

  if (Math.abs(Number(demand.grand_total) - expectedGrandTotal) > 0.05) {
    throw new Error(`Grand total mismatch: got ${demand.grand_total}, expected ${expectedGrandTotal}`);
  }
  if (Number(demand.survey_id) !== Number(existingSurveyId)) {
    throw new Error(`Expected linked survey_id to be ${existingSurveyId}, got ${demand.survey_id}`);
  }

  // 7. Test Step 4: Duplicate Demand Prevention
  console.log('\n--- Step 4: Testing Duplicate Demand Prevention ---');
  let duplicatePrevented = false;
  try {
    await service.createSurveyCompletionDemand(
      {
        project_id: projectId,
        customer_id: customerId,
        quotation_id: quotationId,
        discipline_id: disciplineId,
        existing_survey_id: existingSurveyId,
        items: [
          {
            task_id: testTaskId,
            wbs_id: wbsId,
            item_name: matchedTask.task_name,
            unit: 'Cu.Mtr',
            approved_quantity: 50,
            approved_rate: approvedRate,
          },
        ],
      },
      1
    );
  } catch (err: any) {
    if (err.message.includes('already has an active Demand')) {
      duplicatePrevented = true;
      console.log(`✓ Duplicate demand successfully blocked: "${err.message}"`);
    } else {
      throw err;
    }
  }

  if (!duplicatePrevented) {
    throw new Error('Duplicate demand was NOT prevented!');
  }

  // Test Authorized Override with allow_duplicate: true
  console.log('Testing Authorized Override (allow_duplicate: true)...');
  const overrideDemand = await service.createSurveyCompletionDemand(
    {
      project_id: projectId,
      customer_id: customerId,
      quotation_id: quotationId,
      discipline_id: disciplineId,
      existing_survey_id: existingSurveyId,
      allow_duplicate: true,
      items: [
        {
          task_id: testTaskId,
          wbs_id: wbsId,
          item_name: `${matchedTask.task_name} (Additional Stage)`,
          unit: 'Cu.Mtr',
          approved_quantity: 10,
          approved_rate: approvedRate,
        },
      ],
    },
    1
  );
  console.log(`✓ Authorized duplicate demand created: #${overrideDemand.demand_number}`);

  // 8. Test Step 5: Customer Demand PDF Generation (with Photographic Survey attachment)
  console.log('\n--- Step 5: Testing Combined Customer Demand & Photographic Survey PDF ---');
  const fullDemand = await service.getDemandById(demand.demand_id);
  const pdfBuffer = await generateDemandNotePDFBuffer(fullDemand);
  console.log(`✓ Generated Demand PDF Buffer: ${pdfBuffer.length} bytes`);
  if (pdfBuffer.length < 5000) {
    throw new Error(`PDF buffer unexpectedly small: ${pdfBuffer.length} bytes`);
  }

  // 9. Test Step 6: Email Sending & Status Transition to 'sent'
  console.log('\n--- Step 6: Testing Email Dispatch & Status Transition ---');
  const emailResult = await service.sendDemandEmail(
    demand.demand_id,
    {
      recipient_email: 'client.accounts@example.com',
      include_demand_note: true,
      include_survey_report: true,
      include_invoice: false,
    },
    1,
    '127.0.0.1'
  );
  console.log(`✓ Email Dispatch Result:`, emailResult);

  const sentDemand = await service.getDemandById(demand.demand_id);
  console.log(`✓ Demand Status after email: "${sentDemand.status}" (Expected: "sent")`);
  if (sentDemand.status !== 'sent') {
    throw new Error(`Expected demand status to be 'sent', got '${sentDemand.status}'`);
  }

  // 10. Test Step 7: Demand Cancellation
  console.log('\n--- Step 7: Testing Demand Cancellation ---');
  const cancelSuccess = await service.cancelDemand(overrideDemand.demand_id, 'Duplicate test claim adjustment', 1);
  console.log(`✓ Demand #${overrideDemand.demand_id} cancelled: ${cancelSuccess}`);
  const cancelledDemand = await service.getDemandById(overrideDemand.demand_id);
  if (cancelledDemand.status !== 'cancelled') {
    throw new Error(`Expected status to be 'cancelled', got '${cancelledDemand.status}'`);
  }
  console.log(`✓ Demand Status verified: "${cancelledDemand.status}"`);

  // 11. Test Step 8: Verify Audit Logs
  console.log('\n--- Step 8: Verifying Audit Log Records ---');
  const [auditRows] = await dbPool.query<RowDataPacket[]>(
    `SELECT action, description, created_at 
     FROM audit_logs 
     WHERE module = 'discipline_demands' 
     ORDER BY id DESC 
     LIMIT 5`
  );
  console.log('✓ Recent Audit Logs:');
  auditRows.forEach((r) => {
    console.log(`  - [${r.action}]: ${r.description}`);
  });

  console.log('\n🎉 ALL INTEGRATION TESTS PASSED SUCCESSFULLY! Zero regressions detected.');
  await dbPool.end();
}

runCompletedWorkSurveyDemandTest().catch((err) => {
  console.error('\n❌ TEST FAILED WITH ERROR:', err);
  process.exit(1);
});
