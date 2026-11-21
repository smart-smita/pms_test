import { AuthService } from '../services/auth.service';
import { dbPool } from '../config/db';
import http from 'http';
import app from '../app';

let server: http.Server;
let baseUrl = '';

async function startServer(): Promise<void> {
  return new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = (server.address() as any).port;
      baseUrl = `http://127.0.0.1:${port}/api/v1`;
      console.log(`Test server running at ${baseUrl}`);
      resolve();
    });
  });
}

async function stopServer(): Promise<void> {
  return new Promise((resolve) => {
    if (server) server.close(() => resolve());
    else resolve();
  });
}

async function apiCall(endpoint: string, options: { method?: string; token?: string; accessToken?: string; body?: any } = {}) {
  const method = options.method || 'GET';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const tok = options.token || options.accessToken;
  if (tok) headers['Authorization'] = `Bearer ${tok}`;

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const status = res.status;
  let json: any = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }
  return { status, data: json };
}

async function runRBACTestSuite() {
  console.log('========================================================================');
  console.log('🧪 COMPREHENSIVE DISCIPLINE RBAC VERIFICATION TEST SUITE');
  console.log('========================================================================\n');

  await startServer();
  const authService = new AuthService();

  // 1. Authenticate All 4 Roles
  console.log('--- Step 1: Authenticating All 4 Test Roles ---');
  const superAuth = await authService.login('SUPERADMIN001', 'Admin@123');
  const adminAuth = await authService.login('ADMIN001', 'Admin@123');
  const mgrAuth = await authService.login('MGR001', 'Manager@123');
  const empAuth = await authService.login('EMP001', 'Employee@123');

  console.log('  ✓ Super Admin token generated for:', superAuth.user.name, `(Role ID: ${superAuth.user.role_id})`);
  console.log('  ✓ Admin token generated for:', adminAuth.user.name, `(Role ID: ${adminAuth.user.role_id})`);
  console.log('  ✓ Manager token generated for:', mgrAuth.user.name, `(Role ID: ${mgrAuth.user.role_id})`);
  console.log('  ✓ Employee token generated for:', empAuth.user.name, `(Role ID: ${empAuth.user.role_id})`);

  // Ensure MGR001 has assigned project 28 and NOT project 24
  await dbPool.query('DELETE FROM manager_projects WHERE manager_id = ?', [mgrAuth.user.employee_id]);
  await dbPool.query('INSERT INTO manager_projects (manager_id, project_id) VALUES (?, 28)', [mgrAuth.user.employee_id]);
  await dbPool.query('UPDATE projects SET project_manager_id = 99999 WHERE project_id = 24');
  await dbPool.query('UPDATE projects SET project_manager_id = ? WHERE project_id = 28', [mgrAuth.user.employee_id]);

  // Ensure EMP001 has assigned task in project 24, but not in unassigned test project 999
  const [empTasks]: any = await dbPool.query(
    'SELECT task_id, project_id FROM tasks WHERE project_id = 24 LIMIT 1'
  );
  const assignedTaskId = empTasks[0]?.task_id || 36;
  await dbPool.query('INSERT IGNORE INTO task_assignments (task_id, employee_id) VALUES (?, ?)', [
    assignedTaskId,
    empAuth.user.employee_id,
  ]);

  // ───────────────────────────────────────────────────────────────────────────
  // TEST SUITE A: SUPER ADMIN
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 2: Testing Super Admin Permissions ---');
  // Super Admin can access Settings
  const saSettings = await apiCall('/settings/company', { token: superAuth.accessToken });
  console.log(`  [Super Admin] GET /settings/company -> HTTP ${saSettings.status} (Expected: 200)`);
  if (saSettings.status !== 200) throw new Error('FAIL: Super Admin denied access to Settings');

  // Super Admin can access Masters
  const saMasters = await apiCall('/masters/countries', { token: superAuth.accessToken });
  console.log(`  [Super Admin] GET /masters/countries -> HTTP ${saMasters.status} (Expected: 200)`);
  if (saMasters.status !== 200) throw new Error('FAIL: Super Admin denied access to Masters');

  // Super Admin sees all projects
  const saProjects = await apiCall('/projects', { token: superAuth.accessToken });
  console.log(`  [Super Admin] GET /projects -> HTTP ${saProjects.status}, count: ${saProjects.data?.data?.length || 0}`);
  if (saProjects.status !== 200) throw new Error('FAIL: Super Admin denied access to Projects');

  // Super Admin can access Quotations
  const saQuotes = await apiCall('/quotations', { token: superAuth.accessToken });
  console.log(`  [Super Admin] GET /quotations -> HTTP ${saQuotes.status} (Expected: 200)`);
  if (saQuotes.status !== 200) throw new Error('FAIL: Super Admin denied access to Quotations');
  console.log('  ✅ PASS: Super Admin has full unrestricted access.');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST SUITE B: ADMIN
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 3: Testing Admin Permissions & Restrictions ---');
  // Admin CANNOT access Settings (Strict Requirement)
  const admSettings = await apiCall('/settings/company', { token: adminAuth.accessToken });
  console.log(`  [Admin] GET /settings/company -> HTTP ${admSettings.status} (Expected: 403)`);
  if (admSettings.status !== 403) throw new Error(`FAIL: Admin was not blocked from Settings! Status: ${admSettings.status}`);
  console.log('  ✓ Admin successfully blocked from Settings.');

  // Admin can access Masters
  const admMasters = await apiCall('/masters/countries', { token: adminAuth.accessToken });
  console.log(`  [Admin] GET /masters/countries -> HTTP ${admMasters.status} (Expected: 200)`);
  if (admMasters.status !== 200) throw new Error('FAIL: Admin denied access to Masters');

  // Admin can access all projects
  const admProjects = await apiCall('/projects', { token: adminAuth.accessToken });
  console.log(`  [Admin] GET /projects -> HTTP ${admProjects.status}, count: ${admProjects.data?.data?.length || 0}`);
  if (admProjects.status !== 200) throw new Error('FAIL: Admin denied access to Projects');

  // Admin can access Quotations
  const admQuotes = await apiCall('/quotations', { token: adminAuth.accessToken });
  console.log(`  [Admin] GET /quotations -> HTTP ${admQuotes.status} (Expected: 200)`);
  if (admQuotes.status !== 200) throw new Error('FAIL: Admin denied access to Quotations');
  console.log('  ✅ PASS: Admin has full Discipline access, strictly blocked from Settings.');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST SUITE C: MANAGER
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 4: Testing Manager Scope & Restrictions ---');
  // Manager CANNOT access Settings
  const mgrSettings = await apiCall('/settings/company', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /settings/company -> HTTP ${mgrSettings.status} (Expected: 403)`);
  if (mgrSettings.status !== 403) throw new Error('FAIL: Manager was not blocked from Settings');

  // Manager CANNOT access global Masters
  const mgrMasters = await apiCall('/masters/countries', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /masters/countries -> HTTP ${mgrMasters.status} (Expected: 403)`);
  if (mgrMasters.status !== 403) throw new Error('FAIL: Manager was not blocked from Masters');

  // Manager CANNOT access global Quotations
  const mgrQuotes = await apiCall('/quotations', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /quotations -> HTTP ${mgrQuotes.status} (Expected: 403)`);
  if (mgrQuotes.status !== 403) throw new Error('FAIL: Manager was not blocked from Quotations');

  // Manager projects list only includes assigned project (Project 28)
  const mgrProjects = await apiCall('/projects', { token: mgrAuth.accessToken });
  const mgrProjectIds = (mgrProjects.data?.data || []).map((p: any) => p.project_id);
  console.log(`  [Manager] Accessible Projects:`, mgrProjectIds);
  if (!mgrProjectIds.includes(28)) throw new Error('FAIL: Manager missing assigned project 28');
  if (mgrProjectIds.includes(24)) throw new Error('FAIL: Manager leaked unassigned project 24 in list');

  // Manager CANNOT access unassigned project 24 details
  const mgrUnassigned = await apiCall('/projects/24', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /projects/24 (Unassigned) -> HTTP ${mgrUnassigned.status} (Expected: 403)`);
  if (mgrUnassigned.status !== 403) throw new Error('FAIL: Manager accessed unassigned project details');

  // Manager CAN access assigned project 28 details
  const mgrAssigned = await apiCall('/projects/28', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /projects/28 (Assigned) -> HTTP ${mgrAssigned.status} (Expected: 200)`);
  if (mgrAssigned.status !== 200) throw new Error('FAIL: Manager denied access to assigned project details');

  // Manager CANNOT access unassigned project report
  const mgrUnassignedReport = await apiCall('/reports/discipline-profit-loss/24', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /reports/discipline-profit-loss/24 -> HTTP ${mgrUnassignedReport.status} (Expected: 403)`);
  if (mgrUnassignedReport.status !== 403) throw new Error('FAIL: Manager accessed unassigned project report');

  // Manager CAN access assigned project report
  const mgrAssignedReport = await apiCall('/reports/discipline-profit-loss/28', { token: mgrAuth.accessToken });
  console.log(`  [Manager] GET /reports/discipline-profit-loss/28 -> HTTP ${mgrAssignedReport.status} (Expected: 200)`);
  if (mgrAssignedReport.status !== 200) throw new Error('FAIL: Manager denied access to assigned project report');

  console.log('  ✅ PASS: Manager strictly scoped to assigned projects.');

  // ───────────────────────────────────────────────────────────────────────────
  // TEST SUITE D: EMPLOYEE
  // ───────────────────────────────────────────────────────────────────────────
  console.log('\n--- Step 5: Testing Employee Scope & Restrictions ---');
  // Employee CANNOT access global Quotations
  const empQuotes = await apiCall('/quotations', { token: empAuth.accessToken });
  console.log(`  [Employee] GET /quotations -> HTTP ${empQuotes.status} (Expected: 403)`);
  if (empQuotes.status !== 403) throw new Error('FAIL: Employee accessed quotations');

  // Employee CANNOT access global Invoices
  const empInvoices = await apiCall('/invoices', { token: empAuth.accessToken });
  console.log(`  [Employee] GET /invoices -> HTTP ${empInvoices.status} (Expected: 403)`);
  if (empInvoices.status !== 403) throw new Error('FAIL: Employee accessed invoices');

  // Employee CANNOT access global Demands
  const empDemands = await apiCall('/demands', { token: empAuth.accessToken });
  console.log(`  [Employee] GET /demands -> HTTP ${empDemands.status} (Expected: 403)`);
  if (empDemands.status !== 403) throw new Error('FAIL: Employee accessed demands');

  // Employee CANNOT access global Masters
  const empMasters = await apiCall('/masters/countries', { token: empAuth.accessToken });
  console.log(`  [Employee] GET /masters/countries -> HTTP ${empMasters.status} (Expected: 403)`);
  if (empMasters.status !== 403) throw new Error('FAIL: Employee accessed masters');

  // Employee CANNOT access global Reports
  const empReports = await apiCall('/reports/project-work', { token: empAuth.accessToken });
  console.log(`  [Employee] GET /reports/project-work -> HTTP ${empReports.status} (Expected: 403)`);
  if (empReports.status !== 403) throw new Error('FAIL: Employee accessed global reports');

  // Employee CANNOT delete tasks
  const empDeleteTask = await apiCall(`/tasks/${assignedTaskId}`, { method: 'DELETE', token: empAuth.accessToken });
  console.log(`  [Employee] DELETE /tasks/${assignedTaskId} -> HTTP ${empDeleteTask.status} (Expected: 403)`);
  if (empDeleteTask.status !== 403) throw new Error('FAIL: Employee was able to delete task');

  // Employee CANNOT assign workers
  const empAssign = await apiCall(`/tasks/${assignedTaskId}/assign`, {
    method: 'POST',
    token: empAuth.accessToken,
    body: { employee_ids: [1] }
  });
  console.log(`  [Employee] POST /tasks/${assignedTaskId}/assign -> HTTP ${empAssign.status} (Expected: 403)`);
  if (empAssign.status !== 403) throw new Error('FAIL: Employee was able to assign workers');

  // Employee CAN view their assigned task
  const empViewTask = await apiCall(`/tasks/${assignedTaskId}`, { token: empAuth.accessToken });
  console.log(`  [Employee] GET /tasks/${assignedTaskId} -> HTTP ${empViewTask.status} (Expected: 200)`);
  if (empViewTask.status !== 200) throw new Error('FAIL: Employee denied access to assigned task');

  // Employee CAN update status on their assigned task
  const empUpdateStatus = await apiCall(`/tasks/${assignedTaskId}/status`, {
    method: 'PATCH',
    token: empAuth.accessToken,
    body: { status: 'in-progress' }
  });
  console.log(`  [Employee] PATCH /tasks/${assignedTaskId}/status -> HTTP ${empUpdateStatus.status} (Expected: 200)`);
  if (empUpdateStatus.status !== 200) throw new Error('FAIL: Employee could not update task status');

  console.log('  ✅ PASS: Employee strictly restricted to allocated scope with in-task execution allowed.');

  console.log('\n========================================================================');
  console.log('🎉 ALL 4 ROLES PASSED ALL RBAC PERMISSION & SECURITY CHECKS!');
  console.log('========================================================================\n');

  await stopServer();
  await dbPool.end();
  process.exit(0);
}

runRBACTestSuite().catch(async (err) => {
  console.error('\n❌ TEST SUITE FAILED:', err.message);
  await stopServer();
  await dbPool.end();
  process.exit(1);
});
