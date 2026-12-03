import http from 'http';
import assert from 'assert';
import app from '../app';
import { dbPool } from '../config/db';
import { generateAccessToken } from '../config/jwt';

async function request(baseUrl: string, method: string, path: string, token?: string, body?: any) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

async function run() {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const createdCompanyIds: number[] = [];
  const createdProjectIds: number[] = [];
  const createdTaskIds: number[] = [];
  const createdEmpIds: number[] = [];

  try {
    const [[superRole]]: any = await dbPool.query(`SELECT role_id, role_name FROM roles WHERE LOWER(role_name) IN ('super admin','superadmin') LIMIT 1`);
    const [[adminRole]]: any = await dbPool.query(`SELECT role_id, role_name FROM roles WHERE LOWER(role_name) = 'admin' LIMIT 1`);
    const [[mgrRole]]: any = await dbPool.query(`SELECT role_id, role_name FROM roles WHERE LOWER(role_name) = 'manager' LIMIT 1`);
    const [[empRole]]: any = await dbPool.query(`SELECT role_id, role_name FROM roles WHERE LOWER(role_name) = 'employee' LIMIT 1`);

    assert(superRole && adminRole && mgrRole && empRole, 'Core roles must exist');

    // Create 2 isolated companies
    const [c1]: any = await dbPool.query(
      `INSERT INTO company_profiles (company_name, status) VALUES ('RBAC Test Co A', 'active')`
    );
    const [c2]: any = await dbPool.query(
      `INSERT INTO company_profiles (company_name, status) VALUES ('RBAC Test Co B', 'active')`
    );
    const companyA = c1.insertId;
    const companyB = c2.insertId;
    createdCompanyIds.push(companyA, companyB);

    // Create test employees for Admin A, Manager A, Employee A
    const [eAdmin]: any = await dbPool.query(
      `INSERT INTO employees (employee_code, name, email, password_hash, role_id, company_id, status) VALUES (?, 'RBAC Admin A', ?, 'hash', ?, ?, 'active')`,
      [`RBAC_ADM_${Date.now()}`, `rbac_adm_${Date.now()}@test.local`, adminRole.role_id, companyA]
    );
    const [eMgr]: any = await dbPool.query(
      `INSERT INTO employees (employee_code, name, email, password_hash, role_id, company_id, status) VALUES (?, 'RBAC Mgr A', ?, 'hash', ?, ?, 'active')`,
      [`RBAC_MGR_${Date.now()}`, `rbac_mgr_${Date.now()}@test.local`, mgrRole.role_id, companyA]
    );
    const [eEmp]: any = await dbPool.query(
      `INSERT INTO employees (employee_code, name, email, password_hash, role_id, company_id, status) VALUES (?, 'RBAC Emp A', ?, 'hash', ?, ?, 'active')`,
      [`RBAC_EMP_${Date.now()}`, `rbac_emp_${Date.now()}@test.local`, empRole.role_id, companyA]
    );
    createdEmpIds.push(eAdmin.insertId, eMgr.insertId, eEmp.insertId);

    // Create Projects: A1 (assigned to Mgr A), A2 (unassigned in Co A), B1 (in Co B)
    const ts = Date.now();
    const [pA1]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, company_id, project_manager_id, status) VALUES (?, 'RBAC Proj A1', ?, ?, 'active')`,
      [`RBAC-A1-${ts}`, companyA, eMgr.insertId]
    );
    const [pA2]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, company_id, status) VALUES (?, 'RBAC Proj A2', ?, 'active')`,
      [`RBAC-A2-${ts}`, companyA]
    );
    const [pB1]: any = await dbPool.query(
      `INSERT INTO projects (project_code, project_name, company_id, status) VALUES (?, 'RBAC Proj B1', ?, 'active')`,
      [`RBAC-B1-${ts}`, companyB]
    );
    const projA1 = pA1.insertId;
    const projA2 = pA2.insertId;
    const projB1 = pB1.insertId;
    createdProjectIds.push(projA1, projA2, projB1);

    await dbPool.query(`INSERT IGNORE INTO manager_projects (manager_id, project_id) VALUES (?, ?)`, [eMgr.insertId, projA1]);

    // Create Tasks: T1 (assigned to Emp A), T2 (unassigned) in Proj A1
    const [t1Res]: any = await dbPool.query(
      `INSERT INTO tasks (project_id, task_name, status) VALUES (?, 'RBAC Task 1', 'in_progress')`,
      [projA1]
    );
    const [t2Res]: any = await dbPool.query(
      `INSERT INTO tasks (project_id, task_name, status) VALUES (?, 'RBAC Task 2', 'in_progress')`,
      [projA1]
    );
    const task1 = t1Res.insertId;
    const task2 = t2Res.insertId;
    createdTaskIds.push(task1, task2);
    await dbPool.query(`INSERT IGNORE INTO task_assignments (task_id, employee_id) VALUES (?, ?)`, [task1, eEmp.insertId]);

    // Mint JWTs
    const superToken = generateAccessToken({
      employee_id: 999999,
      employee_code: 'SUPER_TEST',
      name: 'Super Admin',
      email: 'super@test.local',
      role_id: superRole.role_id,
      role_name: superRole.role_name,
      company_id: null,
      user_type: 'staff',
      permissions: ['*'],
    });
    const adminToken = generateAccessToken({
      employee_id: eAdmin.insertId,
      employee_code: 'ADM_TEST',
      name: 'Admin A',
      email: 'adm@test.local',
      role_id: adminRole.role_id,
      role_name: adminRole.role_name,
      company_id: companyA,
      user_type: 'staff',
      permissions: [],
    });
    const mgrToken = generateAccessToken({
      employee_id: eMgr.insertId,
      employee_code: 'MGR_TEST',
      name: 'Mgr A',
      email: 'mgr@test.local',
      role_id: mgrRole.role_id,
      role_name: mgrRole.role_name,
      company_id: companyA,
      user_type: 'staff',
      permissions: [],
    });
    const empToken = generateAccessToken({
      employee_id: eEmp.insertId,
      employee_code: 'EMP_TEST',
      name: 'Emp A',
      email: 'emp@test.local',
      role_id: empRole.role_id,
      role_name: empRole.role_name,
      company_id: companyA,
      user_type: 'staff',
      permissions: [],
    });

    // 1. Unauthenticated checks
    const unauth1 = await request(baseUrl, 'GET', '/test-reports');
    assert.strictEqual(unauth1.status, 401, '/test-reports must require JWT');
    const unauth2 = await request(baseUrl, 'GET', '/api/v1/documents');
    assert.strictEqual(unauth2.status, 401, '/api/v1/documents must require JWT');
    console.log('✅ Unauthenticated endpoints blocked (401).');

    // 2. Super Admin checks
    const saSettings = await request(baseUrl, 'GET', '/api/v1/settings/work-category/impact', superToken);
    assert.strictEqual(saSettings.status, 200, 'Super Admin can access global settings');
    const saProjB = await request(baseUrl, 'GET', `/api/v1/projects/${projB1}`, superToken);
    assert.strictEqual(saProjB.status, 200, 'Super Admin can access any company project');
    const saRoles = await request(baseUrl, 'GET', '/api/v1/roles', superToken);
    assert.strictEqual(saRoles.status, 200, 'Super Admin can list roles');
    console.log('✅ Super Admin cross-company & global settings access verified.');

    // 3. Admin (Company A) checks
    const admProjA = await request(baseUrl, 'GET', `/api/v1/projects/${projA1}`, adminToken);
    assert.strictEqual(admProjA.status, 200, 'Admin can access own company project');
    const admProjB = await request(baseUrl, 'GET', `/api/v1/projects/${projB1}`, adminToken);
    assert.strictEqual(admProjB.status, 403, 'Admin CANNOT access another company project');
    const admGlobal = await request(baseUrl, 'GET', '/api/v1/settings/work-category/impact', adminToken);
    assert.strictEqual(admGlobal.status, 403, 'Admin CANNOT access global settings');
    const admEditSuper = await request(baseUrl, 'PUT', `/api/v1/roles/${superRole.role_id}/permissions`, adminToken, { permission_ids: [] });
    assert.strictEqual(admEditSuper.status, 403, 'Admin CANNOT edit Super Admin role');
    const admCreateSuper = await request(baseUrl, 'POST', '/api/v1/employees', adminToken, {
      employee_code: `BAD_SA_${ts}`,
      name: 'Fake SA',
      email: `fakesa_${ts}@test.local`,
      password: 'Password@123',
      role_id: superRole.role_id,
    });
    assert.strictEqual(admCreateSuper.status, 403, 'Admin CANNOT create Super Admin user');
    console.log('✅ Admin company isolation & privilege escalation blocks verified.');

    // 4. Manager checks
    const mgrProjA1 = await request(baseUrl, 'GET', `/api/v1/projects/${projA1}`, mgrToken);
    assert.strictEqual(mgrProjA1.status, 200, 'Manager can access assigned project');
    const mgrProjA2 = await request(baseUrl, 'GET', `/api/v1/projects/${projA2}`, mgrToken);
    assert.strictEqual(mgrProjA2.status, 403, 'Manager CANNOT access unassigned project');
    const mgrProjB1 = await request(baseUrl, 'GET', `/api/v1/projects/${projB1}`, mgrToken);
    assert.strictEqual(mgrProjB1.status, 403, 'Manager CANNOT access other company project');
    const mgrRoles = await request(baseUrl, 'GET', '/api/v1/roles', mgrToken);
    assert.strictEqual(mgrRoles.status, 403, 'Manager CANNOT access role management');
    const mgrVendorInv = await request(baseUrl, 'POST', `/api/v1/quotations/1/slabs/1/vendor-invoice`, mgrToken, {});
    assert.strictEqual(mgrVendorInv.status, 403, 'Manager CANNOT create vendor invoice without permission');
    console.log('✅ Manager project isolation & financial permission gates verified.');

    // 5. Employee checks
    const empTask1 = await request(baseUrl, 'GET', `/api/v1/tasks/${task1}`, empToken);
    assert.strictEqual(empTask1.status, 200, 'Employee can access assigned task');
    const empTask2 = await request(baseUrl, 'GET', `/api/v1/tasks/${task2}`, empToken);
    assert.strictEqual(empTask2.status, 403, 'Employee CANNOT access unassigned task');
    const empQuotes = await request(baseUrl, 'GET', '/api/v1/quotations', empToken);
    assert.strictEqual(empQuotes.status, 403, 'Employee CANNOT access quotations');
    const empInvoices = await request(baseUrl, 'GET', '/api/v1/invoices', empToken);
    assert.strictEqual(empInvoices.status, 403, 'Employee CANNOT access invoices');
    const empReports = await request(baseUrl, 'GET', '/api/v1/reports/project-profit-loss', empToken);
    assert.strictEqual(empReports.status, 403, 'Employee CANNOT access P&L reports');
    const empVendorPdf = await request(baseUrl, 'GET', '/api/v1/quotations/vendor-invoices/1/pdf', empToken);
    assert.strictEqual(empVendorPdf.status, 403, 'Employee CANNOT download vendor invoice PDF');
    console.log('✅ Employee task isolation & financial/PDF restrictions verified.');

    console.log('✅ ALL RBAC & DATA ISOLATION E2E TESTS PASSED');
  } finally {
    if (createdTaskIds.length) await dbPool.query(`DELETE FROM task_assignments WHERE task_id IN (?)`, [createdTaskIds]).catch(() => {});
    if (createdTaskIds.length) await dbPool.query(`DELETE FROM tasks WHERE task_id IN (?)`, [createdTaskIds]).catch(() => {});
    if (createdProjectIds.length) await dbPool.query(`DELETE FROM manager_projects WHERE project_id IN (?)`, [createdProjectIds]).catch(() => {});
    if (createdProjectIds.length) await dbPool.query(`DELETE FROM projects WHERE project_id IN (?)`, [createdProjectIds]).catch(() => {});
    if (createdEmpIds.length) await dbPool.query(`DELETE FROM employees WHERE employee_id IN (?)`, [createdEmpIds]).catch(() => {});
    if (createdCompanyIds.length) await dbPool.query(`DELETE FROM company_profiles WHERE profile_id IN (?)`, [createdCompanyIds]).catch(() => {});
    server.close();
    await dbPool.end();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ RBAC E2E TEST FAILED:', err);
    process.exit(1);
  });

