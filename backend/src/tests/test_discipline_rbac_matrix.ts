import http from 'http';
import app from '../app';
import { dbPool } from '../config/db';
import { generateAccessToken } from '../config/jwt';

async function runRbacMatrixTests() {
  console.log('==============================================================================');
  console.log('STARTING: Discipline Module - Complete Role-Based Access Control (RBAC) Matrix');
  console.log('==============================================================================');

  let passedCount = 0;
  let totalCount = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    totalCount++;
    if (condition) {
      console.log(`✅ [PASS] Case ${totalCount}: ${testName}`);
      passedCount++;
    } else {
      console.error(`❌ [FAIL] Case ${totalCount}: ${testName}`);
      if (details) console.error('   Details:', details);
      throw new Error(`Assertion failed for: ${testName}`);
    }
  }

  // 1. Ensure Manager 88 is assigned to Project 28 in manager_projects
  await dbPool.execute(`INSERT IGNORE INTO manager_projects (manager_id, project_id) VALUES (88, 28)`);

  // 2. Generate valid JWT tokens for each role
  const superAdminToken = generateAccessToken({
    employee_id: 5,
    company_id: 1,
    first_name: 'Super',
    last_name: 'Admin',
    email: 'superadmin@gap-tm.com',
    role_id: 4,
    role_name: 'Super Admin',
    department_name: 'Executive',
    permissions: ['*'],
  } as any);

  const adminToken = generateAccessToken({
    employee_id: 1,
    company_id: 1,
    first_name: 'Admin',
    last_name: 'User',
    email: 'admin@htco.com',
    role_id: 1,
    role_name: 'Admin',
    department_name: 'Operations',
    permissions: ['*'],
  } as any);

  const managerToken = generateAccessToken({
    employee_id: 88,
    company_id: 1,
    first_name: 'Rajesh',
    last_name: 'Sharma',
    email: 'rajesh.sharma@azurebuildcon.com',
    role_id: 2,
    role_name: 'Manager',
    department_name: 'Projects',
    permissions: ['projects:view', 'projects:update', 'tasks:view', 'tasks:update', 'demands:view', 'reports:view', 'timesheets:view'],
  } as any);

  const employeeToken = generateAccessToken({
    employee_id: 89,
    company_id: 1,
    first_name: 'Vikram',
    last_name: 'Patel',
    email: 'vikram.patel@azurebuildcon.com',
    role_id: 3,
    role_name: 'Employee',
    department_name: 'Site Operations',
    permissions: ['projects:view', 'tasks:view', 'tasks:update', 'timesheets:view', 'timesheets:create', 'site_surveys:view', 'site_surveys:create'],
  } as any);

  // 3. Start ephemeral server
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  async function apiGet(path: string, token: string) {
    const res = await fetch(`${baseUrl}${path}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
    });
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      // not json
    }
    return { status: res.status, ok: res.ok, data };
  }

  async function apiPost(path: string, token: string, body: any) {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    let data = null;
    try {
      data = await res.json();
    } catch (e) {
      // not json
    }
    return { status: res.status, ok: res.ok, data };
  }

  try {
    // --------------------------------------------------------------------------
    // A. SUPER ADMIN: Unrestricted Access to Everything (Including Settings)
    // --------------------------------------------------------------------------
    console.log('\n--- Group A: Super Admin Full Access ---');

    const saSettings = await apiGet('/api/v1/settings/company', superAdminToken);
    assert(saSettings.status === 200, 'Super Admin can access Settings (/api/v1/settings/company)');

    const saMasters = await apiGet('/api/v1/masters/project-types', superAdminToken);
    assert(saMasters.status === 200, 'Super Admin can access Masters (/api/v1/masters/project-types)');

    const saQuotations = await apiGet('/api/v1/quotations', superAdminToken);
    assert(saQuotations.status === 200, 'Super Admin can access Quotations (/api/v1/quotations)');

    const saDemands = await apiGet('/api/v1/demands', superAdminToken);
    assert(saDemands.status === 200, 'Super Admin can access Demands (/api/v1/demands)');

    const saProjects = await apiGet('/api/v1/projects', superAdminToken);
    assert(saProjects.status === 200 && Array.isArray(saProjects.data?.data), 'Super Admin can access All Projects');

    const saReports = await apiGet('/api/v1/reports/project-work', superAdminToken);
    assert(saReports.status === 200, 'Super Admin can access Global Reports');

    // --------------------------------------------------------------------------
    // B. ADMIN: Full Access to Discipline Module, EXCEPT Settings (HTTP 403)
    // --------------------------------------------------------------------------
    console.log('\n--- Group B: Admin Access (Settings Blocked) ---');

    const admSettingsCompany = await apiGet('/api/v1/settings/company', adminToken);
    assert(admSettingsCompany.status === 403, 'Admin is BLOCKED from Settings Company (HTTP 403)', admSettingsCompany);

    const admSettingsEmail = await apiGet('/api/v1/settings/email', adminToken);
    assert(admSettingsEmail.status === 403, 'Admin is BLOCKED from Settings Email (HTTP 403)', admSettingsEmail);

    const admSettingsSysConfig = await apiGet('/api/v1/settings/system-config', adminToken);
    assert(admSettingsSysConfig.status === 403, 'Admin is BLOCKED from Settings System-Config (HTTP 403)', admSettingsSysConfig);

    const admMasters = await apiGet('/api/v1/masters/project-types', adminToken);
    assert(admMasters.status === 200, 'Admin can access Masters (/api/v1/masters/project-types)');

    const admQuotations = await apiGet('/api/v1/quotations', adminToken);
    assert(admQuotations.status === 200, 'Admin can access Quotations (/api/v1/quotations)');

    const admDemands = await apiGet('/api/v1/demands', adminToken);
    assert(admDemands.status === 200, 'Admin can access Demands (/api/v1/demands)');

    const admProjects = await apiGet('/api/v1/projects', adminToken);
    assert(admProjects.status === 200, 'Admin can access Projects');

    const admReports = await apiGet('/api/v1/reports/project-work', adminToken);
    assert(admReports.status === 200, 'Admin can access Reports');

    // --------------------------------------------------------------------------
    // C. MANAGER: Access ONLY to Project-Related Options (No Settings, Masters, Quotations)
    // --------------------------------------------------------------------------
    console.log('\n--- Group C: Manager Scoped Access ---');

    const mgrSettings = await apiGet('/api/v1/settings/company', managerToken);
    assert(mgrSettings.status === 403, 'Manager is BLOCKED from Settings (HTTP 403)');

    const mgrMasters = await apiPost('/api/v1/masters/project-types', managerToken, { type_name: 'Unauthorized Project Type' });
    assert(mgrMasters.status === 403, 'Manager is BLOCKED from global Masters management (HTTP 403)');

    const mgrQuotations = await apiGet('/api/v1/quotations', managerToken);
    assert(mgrQuotations.status === 403, 'Manager is BLOCKED from global Quotations (HTTP 403)');

    const mgrProjects = await apiGet('/api/v1/projects', managerToken);
    assert(mgrProjects.status === 200 && Array.isArray(mgrProjects.data?.data), 'Manager can access Projects list');
    const mgrHasProject28 = mgrProjects.data?.data?.some((p: any) => p.project_id === 28);
    assert(mgrHasProject28, 'Manager sees allocated Project 28 in project list');

    const mgrProject28 = await apiGet('/api/v1/projects/28', managerToken);
    assert(mgrProject28.status === 200, 'Manager can access assigned Project 28 details');

    const mgrUnallocatedProj = await apiGet('/api/v1/projects/99999', managerToken);
    assert(mgrUnallocatedProj.status === 403 || mgrUnallocatedProj.status === 404, 'Manager is forbidden from unallocated project (HTTP 403/404)');

    const mgrDemands = await apiGet('/api/v1/demands', managerToken);
    assert(mgrDemands.status === 200, 'Manager can access project Demands');

    // --------------------------------------------------------------------------
    // D. EMPLOYEE: Access ONLY to Allocated Projects & Assigned Tasks
    // --------------------------------------------------------------------------
    console.log('\n--- Group D: Employee Scoped Access ---');

    const empSettings = await apiGet('/api/v1/settings/company', employeeToken);
    assert(empSettings.status === 403, 'Employee is BLOCKED from Settings (HTTP 403)');

    const empMasters = await apiPost('/api/v1/masters/project-types', employeeToken, { type_name: 'Unauthorized Project Type' });
    assert(empMasters.status === 403, 'Employee is BLOCKED from Masters management (HTTP 403)');

    const empQuotations = await apiGet('/api/v1/quotations', employeeToken);
    assert(empQuotations.status === 403, 'Employee is BLOCKED from Quotations (HTTP 403)');

    const empDemands = await apiGet('/api/v1/demands', employeeToken);
    assert(empDemands.status === 403, 'Employee is BLOCKED from Demands (HTTP 403)');

    const empGlobalReports = await apiGet('/api/v1/reports/project-work', employeeToken);
    assert(empGlobalReports.status === 403, 'Employee is BLOCKED from Global Reports Hub (HTTP 403)');

    const empPnlReport = await apiGet('/api/v1/reports/project-profit-loss', employeeToken);
    assert(empPnlReport.status === 403, 'Employee is BLOCKED from Financial P&L Reports (HTTP 403)');

    const empProjects = await apiGet('/api/v1/projects', employeeToken);
    assert(empProjects.status === 200 && Array.isArray(empProjects.data?.data), 'Employee can access allocated Projects list');
    const empHasProject28 = empProjects.data?.data?.some((p: any) => p.project_id === 28);
    assert(empHasProject28, 'Employee sees allocated Project 28');

    const empTasks = await apiGet('/api/v1/tasks?project_id=28', employeeToken);
    assert(empTasks.status === 200 && Array.isArray(empTasks.data?.data), 'Employee can access assigned tasks for project');
    const hasAssignedTask = empTasks.data?.data?.some((t: any) => t.task_id === 52 || t.task_id === 53);
    assert(hasAssignedTask, 'Employee tasks list contains assigned Task 52/53');

    const empAssignedTask = await apiGet('/api/v1/tasks/52', employeeToken);
    assert(empAssignedTask.status === 200, 'Employee can view assigned Task 52 details');

    const empUnassignedTask = await apiGet('/api/v1/tasks/99999', employeeToken);
    assert(empUnassignedTask.status === 403 || empUnassignedTask.status === 404, 'Employee is forbidden from unassigned task (HTTP 403/404)');

    console.log('\n==============================================================================');
    console.log(`RBAC MATRIX TEST COMPLETE: ${passedCount}/${totalCount} tests passed.`);
    console.log('==============================================================================');
  } finally {
    server.close();
  }
}

runRbacMatrixTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('Fatal error during RBAC Matrix test:', err);
    process.exit(1);
  });
