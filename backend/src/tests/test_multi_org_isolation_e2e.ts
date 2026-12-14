import 'dotenv/config';
import { dbPool } from '../config/db';

const BASE = 'http://localhost:5000/api/v1';

async function api(path: string, method = 'GET', token?: string, body?: any) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json: any = await res.json().catch(() => ({}));
  return { status: res.status, ...json };
}

async function main() {
  const ts = Date.now().toString().slice(-5);
  const [saRows]: any = await dbPool.query(
    `SELECT e.employee_code, e.email FROM employees e JOIN roles r ON e.role_id = r.role_id WHERE r.role_name = 'Super Admin' AND e.is_deleted = 0 LIMIT 1`
  );
  const saCode = saRows?.[0]?.employee_code || 'SUPERADMIN';
  const saEmail = saRows?.[0]?.email || 'superadmin@pms.com';

  // Ensure known password for Super Admin in local test
  const bcrypt = (await import('bcrypt')).default;
  const saHash = await bcrypt.hash('Admin@123', 10);
  await dbPool.query(`UPDATE employees SET password_hash = ? WHERE employee_code = ?`, [saHash, saCode]);

  const saLogin = await api('/auth/login', 'POST', undefined, { employee_code: saCode, password: 'Admin@123' });
  if (!saLogin.success) throw new Error(`Superadmin login failed: ${saLogin.message}`);
  const saToken = saLogin.data.accessToken;

  // Create Org 1 & Org 2
  const org1Email = `admin.alpha.${ts}@demo.com`;
  const org2Email = `admin.beta.${ts}@demo.com`;
  const org1Res = await api('/company-profile/organizations', 'POST', saToken, {
    company_name: `Alpha Construction ${ts}`,
    short_name: `ALPHA-${ts}`,
    country: 'India',
    admin_name: 'Alpha Client Admin',
    admin_email: org1Email,
    admin_password: 'Password@123',
  });
  const org2Res = await api('/company-profile/organizations', 'POST', saToken, {
    company_name: `Beta Infrastructure ${ts}`,
    short_name: `BETA-${ts}`,
    country: 'UAE',
    admin_name: 'Beta Client Admin',
    admin_email: org2Email,
    admin_password: 'Password@123',
  });
  if (!org1Res.success || !org2Res.success) throw new Error('Failed to create demo organizations');

  // Login as Admin 1 & Admin 2
  const org1Code = `ORG${org1Res.data.profile_id}-ADM1`;
  const org2Code = `ORG${org2Res.data.profile_id}-ADM1`;
  const a1Login = await api('/auth/login', 'POST', undefined, { employee_code: org1Code, password: 'Password@123' });
  const a2Login = await api('/auth/login', 'POST', undefined, { employee_code: org2Code, password: 'Password@123' });
  const a1Token = a1Login.data.accessToken;
  const a2Token = a2Login.data.accessToken;

  // Create Customer 1 & Customer 2
  const c1 = await api('/customers', 'POST', a1Token, {
    customer_name: `Alpha Customer ${ts}`,
    email: `cust1.${ts}@alpha.com`,
    phone: '9876543210',
    country_id: 1,
  });
  const c2 = await api('/customers', 'POST', a2Token, {
    customer_name: `Beta Customer ${ts}`,
    email: `cust2.${ts}@beta.com`,
    phone: '9876543211',
    country_id: 2,
  });

  // Create Project 1 & Project 2
  const p1 = await api('/projects', 'POST', a1Token, {
    project_name: `Alpha Tower ${ts}`,
    project_code: `PRJ-A-${ts}`,
    customer_id: c1.data?.customer_id,
    start_date: '2026-12-11',
    end_date: '2027-06-30',
    status: 'active',
  });
  const p2 = await api('/projects', 'POST', a2Token, {
    project_name: `Beta Marina ${ts}`,
    project_code: `PRJ-B-${ts}`,
    customer_id: c2.data?.customer_id,
    start_date: '2026-12-11',
    end_date: '2027-06-30',
    status: 'active',
  });

  const p1Id = p1.data?.project_id;
  const p2Id = p2.data?.project_id;

  // Isolation checks
  const a1Projects = await api('/projects', 'GET', a1Token);
  const a2Projects = await api('/projects', 'GET', a2Token);
  const a1CrossProj = await api(`/projects/${p2Id}`, 'GET', a1Token);
  const a2CrossProj = await api(`/projects/${p1Id}`, 'GET', a2Token);
  const saOrgs = await api('/company-profile/organizations', 'GET', saToken);

  console.log('--- MULTI-ORG E2E RESULTS ---');
  console.log('Org 1 Created:', org1Res.data);
  console.log('Org 2 Created:', org2Res.data);
  console.log('Admin 1 sees Org 1 Project:', a1Projects.data?.some((p: any) => p.project_id === p1Id));
  console.log('Admin 1 sees Org 2 Project (expect false):', a1Projects.data?.some((p: any) => p.project_id === p2Id));
  console.log('Admin 2 sees Org 2 Project:', a2Projects.data?.some((p: any) => p.project_id === p2Id));
  console.log('Admin 2 sees Org 1 Project (expect false):', a2Projects.data?.some((p: any) => p.project_id === p1Id));
  console.log('Admin 1 IDOR -> Org 2 Project HTTP:', a1CrossProj.status);
  console.log('Admin 2 IDOR -> Org 1 Project HTTP:', a2CrossProj.status);
  console.log('Superadmin Orgs Count:', saOrgs.data?.length);
  console.log('Credentials:', { saEmail, org1Email, org2Email, password: 'Password@123' });

  await dbPool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
