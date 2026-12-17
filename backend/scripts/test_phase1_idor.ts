import assert from 'assert';
import { resolveCompanyId, assertOrgOwnership, nextOrgDocumentNumber } from '../src/utils/tenancy';
import { dbPool } from '../src/config/db';

async function run() {
  // 1. Non-Super-Admin cannot spoof company_id
  const org16User = { role_name: 'Client Admin', company_id: 16 };
  assert.strictEqual(resolveCompanyId(org16User, 1), 16, 'Client Admin must be locked to company_id 16');

  // 2. Super Admin can target any company_id
  const superUser = { role_name: 'Super Admin', company_id: null };
  assert.strictEqual(resolveCompanyId(superUser, 1), 1, 'Super Admin can target company_id 1');

  // 3. Cross-tenant IDOR check: Org 16 cannot access Org 1's project
  const [org1Proj]: any = await dbPool.execute(
    `SELECT project_id FROM projects WHERE company_id = 1 LIMIT 1`
  );
  if (org1Proj.length > 0) {
    const allowed = await assertOrgOwnership('projects', 'project_id', org1Proj[0].project_id, 16);
    assert.strictEqual(allowed, false, 'Org 16 must NOT own Org 1 project');
  }

  // 4. Per-org numbering series
  const doc1 = await nextOrgDocumentNumber(16, 'INV', 'INV-16');
  const doc2 = await nextOrgDocumentNumber(16, 'INV', 'INV-16');
  assert.notStrictEqual(doc1, doc2, 'Sequential org document numbers must increment');

  console.log(JSON.stringify({ success: true, phase: 1, sample_numbers: [doc1, doc2] }));
  process.exit(0);
}

run().catch((err) => {
  console.error('Phase 1 IDOR Test Failed:', err);
  process.exit(1);
});

