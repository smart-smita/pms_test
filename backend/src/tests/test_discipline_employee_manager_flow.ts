import { dbPool } from '../config/db';
import { ProjectService } from '../services/project.service';
import { TaskService } from '../services/task.service';
import { TimesheetService } from '../services/timesheet.service';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASSED: ${message}`);
}

async function runDisciplineFlowTests() {
  console.log('========================================================');
  console.log('🚀 TESTING DISCIPLINE EMPLOYEE, MANAGER, AND TASK FLOW');
  console.log('========================================================\n');

  const timestamp = Date.now().toString().slice(-4);
  const projectService = new ProjectService();
  const taskService = new TaskService();
  const timesheetService = new TimesheetService();

  try {
    // 1. Employee Creation Check
    console.log('--- 1. Testing Employee Creation for Discipline ---');
    const [existingEmps]: any = await dbPool.execute("SELECT employee_id, name FROM employees WHERE status = 'active' LIMIT 3");
    let emp1Id = existingEmps[0]?.employee_id;
    let emp2Id = existingEmps[1]?.employee_id;

    if (!emp1Id || !emp2Id) {
      const [insertRes]: any = await dbPool.execute(
        `INSERT INTO employees (employee_code, name, email, role_id, status, created_at)
         VALUES ('EMP-TEST-A${timestamp}', 'TestEmpA Discipline', 'empA${timestamp}@example.com', 3, 'active', NOW())`
      );
      emp1Id = insertRes.insertId;
      const [insertRes2]: any = await dbPool.execute(
        `INSERT INTO employees (employee_code, name, email, role_id, status, created_at)
         VALUES ('EMP-TEST-B${timestamp}', 'TestEmpB Discipline', 'empB${timestamp}@example.com', 3, 'active', NOW())`
      );
      emp2Id = insertRes2.insertId;
    }
    assert(Boolean(emp1Id && emp2Id), `Have 2 employees for testing: ${emp1Id}, ${emp2Id}`);

    // 2. Project Creation with Manager Assignment
    console.log('\n--- 2. Testing Project Creation with Manager Assignment ---');
    const managerId = emp1Id;
    const projectResult: any = await projectService.createProject({
      project_name: `Discipline Hospital Project ${timestamp}`,
      project_code: `PRJ-DISC-${timestamp}`,
      client_name: 'Metro Healthcare Group',
      contact_person: 'Dr. Vikram',
      contact_phone: '9876543210',
      contact_email: `metro${timestamp}@health.com`,
      project_type: 'Hospital',
      status: 'active',
      start_date: '2026-11-20',
      work_category: 'discipline',
      project_manager_id: managerId,
    });

    const projectId = projectResult.id || projectResult.project_id;
    assert(Boolean(projectId), `Project created with ID: ${projectId}`);

    // Verify projects table has project_manager_id
    const [pRows]: any = await dbPool.execute('SELECT project_id, project_manager_id FROM projects WHERE project_id = ?', [projectId]);
    assert(pRows.length > 0 && Number(pRows[0].project_manager_id) === Number(managerId), `Project saved project_manager_id = ${managerId}`);

    // Verify manager_projects has mapping
    const [mpRows]: any = await dbPool.execute('SELECT * FROM manager_projects WHERE manager_id = ? AND project_id = ?', [managerId, projectId]);
    assert(mpRows.length > 0, `manager_projects table contains mapping for manager ${managerId} -> project ${projectId}`);

    // 3. Multi-Employee Task Assignment
    console.log('\n--- 3. Testing Task Creation with Multiple Assigned Employees ---');
    // First ensure there's a discipline quotation item or dummy task row
    const taskResult: any = await taskService.createTask({
      project_id: projectId,
      task_name: `HVAC Ducting & Electrical Wiring ${timestamp}`,
      task_code: `TSK-${timestamp}`,
      estimated_hours: 40,
      planned_cost: 25000,
      status: 'pending',
      assigned_employee_ids: [emp1Id, emp2Id],
    });

    const taskId = taskResult.id || taskResult.task_id;
    assert(Boolean(taskId), `Task created with ID: ${taskId}`);

    // Verify task_assignments has both employees
    const [assignedRows]: any = await dbPool.execute(
      'SELECT employee_id FROM task_assignments WHERE task_id = ? ORDER BY employee_id ASC',
      [taskId]
    );
    const assignedIds = assignedRows.map((r: any) => Number(r.employee_id));
    assert(assignedIds.includes(Number(emp1Id)), `task_assignments has employee ${emp1Id}`);
    assert(assignedIds.includes(Number(emp2Id)), `task_assignments has employee ${emp2Id}`);

    // 4. Time Log Management under Task
    console.log('\n--- 4. Testing Employee Working Hours Log under Task ---');
    const timesheetEntry = await timesheetService.createTimesheet({
      project_id: projectId,
      task_id: taskId,
      employee_id: emp1Id,
      log_date: '2026-11-20',
      working_hours: 8,
      comment: 'Installed primary ducts and cabling',
    } as any);

    assert(Boolean(timesheetEntry), 'Timesheet logged successfully for Discipline task');

    // Check task history / metrics
    const [tsRows]: any = await dbPool.execute(
      'SELECT timesheet_id, working_hours FROM timesheets WHERE task_id = ?',
      [taskId]
    );
    assert(tsRows.length > 0, `Timesheet record exists for task ${taskId}`);
    assert(Number(tsRows[0].working_hours) === 8, 'Regular working hours matches 8');

    console.log('\n========================================================');
    console.log('🎉 ALL DISCIPLINE EMPLOYEE, MANAGER & TASK TESTS PASSED');
    console.log('========================================================');
  } catch (err) {
    console.error('Test run failed:', err);
    process.exit(1);
  } finally {
    await dbPool.end();
  }
}

runDisciplineFlowTests();

