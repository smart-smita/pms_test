import { dbPool } from '../config/db';

async function inspect() {
  const [roles]: any = await dbPool.query('SELECT role_id, role_name FROM roles ORDER BY role_id');
  console.log('Roles:', roles);
  
  const [empCount]: any = await dbPool.query('SELECT r.role_name, COUNT(e.employee_id) as cnt FROM employees e JOIN roles r ON e.role_id = r.role_id GROUP BY r.role_name');
  console.log('Employees per role:', empCount);

  const [permModules]: any = await dbPool.query('SELECT module, COUNT(*) as cnt FROM permissions GROUP BY module');
  console.log('Permission modules in DB:', permModules.map((p: any) => `${p.module} (${p.cnt})`));

  const [mgrProj]: any = await dbPool.query('SELECT COUNT(*) as cnt FROM manager_projects');
  const [taskAssign]: any = await dbPool.query('SELECT COUNT(*) as cnt FROM task_assignments');
  const [mgrEmp]: any = await dbPool.query('SELECT COUNT(*) as cnt FROM manager_employees');
  console.log('manager_projects rows:', mgrProj[0].cnt);
  console.log('task_assignments rows:', taskAssign[0].cnt);
  console.log('manager_employees rows:', mgrEmp[0].cnt);

  // Check roles assigned to test users
  const [testUsers]: any = await dbPool.query(
    `SELECT e.employee_id, e.employee_code, e.name, r.role_name, e.assigned_project_id 
     FROM employees e 
     JOIN roles r ON e.role_id = r.role_id 
     WHERE e.employee_code IN ('SUPERADMIN001', 'ADMIN001', 'MGR001', 'EMP001')`
  );
  console.log('Test users:', testUsers);

  // Check manager_projects for MGR001
  const mgr = testUsers.find((u: any) => u.employee_code === 'MGR001');
  if (mgr) {
    const [mp]: any = await dbPool.query('SELECT * FROM manager_projects WHERE manager_id = ?', [mgr.employee_id]);
    console.log(`MGR001 (id ${mgr.employee_id}) assigned projects:`, mp.map((x: any) => x.project_id));
  }

  // Check task_assignments for EMP001
  const emp = testUsers.find((u: any) => u.employee_code === 'EMP001');
  if (emp) {
    const [ta]: any = await dbPool.query('SELECT ta.*, t.task_name, t.project_id FROM task_assignments ta JOIN tasks t ON ta.task_id = t.task_id WHERE ta.employee_id = ?', [emp.employee_id]);
    console.log(`EMP001 (id ${emp.employee_id}) assigned tasks:`, ta.map((x: any) => ({ task_id: x.task_id, task_name: x.task_name, project_id: x.project_id })));
  }

  await dbPool.end();
}

inspect().catch(console.error);
