import { dbPool } from '../config/db';
import { DemandService } from '../services/demand.service';
import { ProjectService } from '../services/project.service';
import { TaskService } from '../services/task.service';
import { SiteSurveyRepository } from '../repositories/siteSurvey.repository';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASSED: ${message}`);
}

async function runDemandEmailAndWorkflowTest() {
  console.log('========================================================');
  console.log('🚀 TESTING DISCIPLINE DEMAND WORKFLOW & SMTP EMAIL DISPATCH');
  console.log('========================================================\n');

  const timestamp = Date.now().toString().slice(-4);
  const demandService = DemandService.getInstance();
  const projectService = new ProjectService();
  const taskService = new TaskService();

  try {
    // 1. Fetch or create a test project
    console.log('--- 1. Setting Up Project and Customer ---');
    const [custRows]: any = await dbPool.execute('SELECT customer_id, customer_name, email FROM customers LIMIT 1');
    const customerId = custRows[0]?.customer_id || 1;

    const projectResult: any = await projectService.createProject({
      project_name: `FM Logistics Discipline Hub ${timestamp}`,
      project_code: `FML-DISC-${timestamp}`,
      client_name: 'FM Logistics Customer',
      contact_person: 'Smita Tikone',
      contact_email: 'smita.tikone@unitglo.com',
      project_type: 'Commercial Logistics Center',
      status: 'active',
      start_date: '2026-11-20',
      work_category: 'discipline',
      customer_id: customerId,
    });
    const projectId = projectResult.id || projectResult.project_id;
    assert(Boolean(projectId), `Project created with ID: ${projectId}`);

    // 2. Create Completed Task representing completed work
    console.log('\n--- 2. Creating 100% Completed Work Task ---');
    const taskResult: any = await taskService.createTask({
      project_id: projectId,
      task_name: `Electrical Trunking & HVAC Ducting Phase ${timestamp}`,
      task_code: `TSK-COMP-${timestamp}`,
      estimated_hours: 80,
      planned_cost: 180000,
      status: 'completed',
      progress_percentage: 100,
    });
    const taskId = taskResult.id || taskResult.task_id;
    assert(Boolean(taskId), `Completed work task created with ID: ${taskId}`);

    // Update task to completed in DB
    await dbPool.execute(
      "UPDATE tasks SET status = 'completed', progress_percentage = 100 WHERE task_id = ?",
      [taskId]
    );

    // 3. Create Site Survey Report with Photos
    console.log('\n--- 3. Setting Up Site Survey Inspection Report ---');
    const surveyCode = `SRV-DEMO-${timestamp}`;
    const [srvRes]: any = await dbPool.execute(
      `INSERT INTO site_surveys (
        survey_code, report_number, project_id, customer_id, survey_date,
        conducted_by, prepared_by_name, verified_by_name, endorsed_by_name,
        document_number, revision_number, observations, location_details, status, created_at
      ) VALUES (?, ?, ?, ?, NOW(), 1, 'Site Engineer', 'QA Head', 'Project Director', 'PLN-03-F04', 'R1', 'Verified completed HVAC ducting and cable trays on-site', 'Bay 4 Mezzanine', 'completed', NOW())`,
      [surveyCode, `PL1348PR-${timestamp}`, projectId, customerId]
    );
    const surveyId = srvRes.insertId;
    assert(Boolean(surveyId), `Site survey created with ID: ${surveyId}`);

    // 4. Create Demand with Site Survey (Completed Work Items)
    console.log('\n--- 4. Creating Payment Demand for Completed Work ---');
    const demand = await demandService.createSurveyCompletionDemand(
      {
        project_id: projectId,
        customer_id: customerId,
        quotation_id: 1,
        existing_survey_id: surveyId,
        work_description: 'Civil and MEP executed milestone',
        remarks: 'Milestone payment demand for completed warehouse MEP ducting',
        previously_paid_amount: 0,
        items: [
          {
            task_id: taskId,
            item_name: `Electrical Trunking & HVAC Ducting Phase ${timestamp}`,
            description: 'Fully installed and certified cable trays & ducting',
            unit: 'Lot',
            approved_quantity: 1,
            approved_rate: 180000,
            completion_percentage: 100,
          },
        ],
      },
      1
    );

    const demandId = demand.demand_id;
    assert(Boolean(demandId), `Demand created with ID: ${demandId}, Number: ${demand.demand_number}`);
    assert(Number(demand.basic_value) === 180000, 'Basic value matches completed work ₹180,000');
    assert(Number(demand.grand_total) === 212400, 'Grand total matches ₹212,400 (with 18% GST)');
    assert(Number(demand.now_pay_amount) === 212400, 'Now Pay Amount matches ₹212,400');
    assert(Number(demand.pending_balance_amount) === 212400, 'Pending balance matches ₹212,400');

    // 5. Send Demo Email to smita.tikone@unitglo.com WITH Site Survey Report PDF
    console.log('\n--- 5. Sending Demand Email to smita.tikone@unitglo.com WITH Site Survey Report ---');
    const emailResultWithSurvey = await demandService.sendDemandEmail(
      demandId,
      {
        recipient_email: 'smita.tikone@unitglo.com',
        subject: `Payment Demand Note & Progress Report #${demand.demand_number} - FM Logistics`,
        message: 'Dear Smita, please find attached the Payment Demand Note along with the certified photographic site survey report for completed warehouse works.',
        include_demand_note: true,
        include_survey_report: true,
        include_invoice: false,
      },
      1
    );
    assert(emailResultWithSurvey.success, 'Email dispatched successfully with Site Survey Report attached');
    console.log(`✅ Mail 1 sent. Attachments count: ${emailResultWithSurvey.attachment_count}`);

    // 6. Send Demo Email to smita.tikone@unitglo.com WITHOUT Site Survey Report PDF
    console.log('\n--- 6. Sending Demand Email WITHOUT Site Survey Report ---');
    const emailResultWithoutSurvey = await demandService.sendDemandEmail(
      demandId,
      {
        recipient_email: 'smita.tikone@unitglo.com',
        subject: `Payment Demand Note #${demand.demand_number} (Clean Financials) - FM Logistics`,
        message: 'Dear Smita, please find attached the clean Payment Demand Note.',
        include_demand_note: true,
        include_survey_report: false,
        include_invoice: false,
      },
      1
    );
    assert(emailResultWithoutSurvey.success, 'Email dispatched successfully without Site Survey Report');
    console.log(`✅ Mail 2 sent. Attachments count: ${emailResultWithoutSurvey.attachment_count}`);

    // 7. Test Customer Payment Receipt recording against Demand
    console.log('\n--- 7. Recording Customer Payment Receipt ---');
    const paymentResult = await demandService.recordPayment(
      demandId,
      {
        received_amount: 80000,
        payment_method: 'bank_transfer',
        reference_number: `UTR-${timestamp}`,
        notes: 'Part-payment received via NEFT',
      },
      1
    );
    assert(paymentResult.success, 'Payment receipt recorded');
    assert(paymentResult.new_status === 'partially_paid', 'Demand status updated to partially_paid');
    assert(paymentResult.paid_amount === 80000, 'Paid amount is ₹80,000');
    assert(paymentResult.pending_balance === 132400, 'Remaining pending balance is ₹132,400');

    console.log('\n========================================================');
    console.log('🎉 ALL DEMAND WORKFLOW & SMTP EMAIL TESTS PASSED 100%');
    console.log('========================================================');
  } catch (err) {
    console.error('❌ Test failed:', err);
    process.exit(1);
  } finally {
    await dbPool.end();
  }
}

runDemandEmailAndWorkflowTest();
