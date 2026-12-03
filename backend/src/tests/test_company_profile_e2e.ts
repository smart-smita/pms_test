import assert from 'assert';
import { dbPool } from '../config/db';
import { CompanyProfileService } from '../services/companyProfile.service';

async function run() {
  console.log('🧪 Running Centralized Company Profile & Branch E2E Verification...');

  const original = await CompanyProfileService.getActiveProfile();
  let createdBranchId: number | null = null;
  let createdBankId: number | null = null;
  const testInvoiceId = 999991;

  try {
    // 1. Upsert main company profile
    const profile = await CompanyProfileService.upsertProfile({
      company_name: 'ABC Construction Pvt. Ltd.',
      display_name: 'ABC Construction Pvt. Ltd.',
      legal_name: 'ABC Construction Private Limited',
      primary_email: 'hq@abcconstruction.com',
      phone: '+91 20 1122 3344',
      city: 'Pune',
      state: 'Maharashtra',
      country: 'India',
      country_code: 'IN',
      tax_details: { gstin: '27AAACA1234F1Z5', pan: 'AAACA1234F' },
      branding_settings: { primary_color: '#1e3a8a', default_font: 'Helvetica' },
    }, 1);
    assert.strictEqual(profile.company_name, 'ABC Construction Pvt. Ltd.');

    // 2. Create a branch with partial overrides (phone omitted -> must fall back to main company)
    const branch = await CompanyProfileService.createLocation({
      company_id: profile.profile_id,
      location_name: 'Mumbai Branch',
      location_code: 'BOM-TEST',
      email: 'mumbai@abcconstruction.com',
      city: 'Mumbai',
      tax_details: { gstin: '27AAACA1234F2Z4' },
      status: 'active',
    }, 1);
    createdBranchId = branch.location_id;

    // 3. Create a bank account
    const bank = await CompanyProfileService.createBankAccount({
      company_id: profile.profile_id,
      location_id: branch.location_id,
      bank_name: 'HDFC Bank',
      account_holder: 'ABC Construction Pvt. Ltd.',
      account_number: '50200012345678',
      ifsc_code: 'HDFC0000123',
      is_default: true,
      status: 'active',
    }, 1);
    createdBankId = bank.bank_account_id;

    // 4. Resolve context for branch and verify inheritance + overrides
    const ctx = await CompanyProfileService.getResolvedContext({ locationId: branch.location_id, bankAccountId: bank.bank_account_id });
    assert.strictEqual(ctx.effective.company_name, 'ABC Construction Pvt. Ltd.');
    assert.strictEqual(ctx.effective.email, 'mumbai@abcconstruction.com');
    assert.strictEqual(ctx.effective.phone, '+91 20 1122 3344', 'Missing branch phone should fall back to main company profile');
    assert.strictEqual(ctx.effective.gstin, '27AAACA1234F2Z4');

    // 5. Placeholder resolution
    const rendered = CompanyProfileService.resolvePlaceholders('{{company.name}} | {{branch.name}} | {{bank.name}}', ctx);
    assert.strictEqual(rendered, 'ABC Construction Pvt. Ltd. | Mumbai Branch | HDFC Bank');

    // 6. Historical snapshot preservation
    await CompanyProfileService.saveDocumentSnapshot('invoice', testInvoiceId, ctx);
    await CompanyProfileService.upsertProfile({ company_name: 'ABC Global Infra Ltd.', display_name: 'ABC Global Infra Ltd.' }, 1);
    const snap = await CompanyProfileService.getDocumentSnapshot('invoice', testInvoiceId);
    assert.ok(snap, 'Snapshot should exist');
    assert.strictEqual(snap!.effective.company_name, 'ABC Construction Pvt. Ltd.', 'Old finalized snapshot must not change when company name updates');

    console.log('✅ All Centralized Company Profile, Branch Fallback, Placeholder & Snapshot tests PASSED!');
  } finally {
    await dbPool.query(`DELETE FROM document_company_snapshots WHERE document_type = 'invoice' AND document_id = ?`, [testInvoiceId]).catch(() => {});
    if (createdBankId) await dbPool.query(`DELETE FROM company_bank_accounts WHERE bank_account_id = ?`, [createdBankId]).catch(() => {});
    if (createdBranchId) await dbPool.query(`DELETE FROM company_locations WHERE location_id = ?`, [createdBranchId]).catch(() => {});
    if (original) {
      await CompanyProfileService.upsertProfile(original, 1).catch(() => {});
    }
    await dbPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
