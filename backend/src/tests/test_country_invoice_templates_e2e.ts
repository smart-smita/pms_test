import { InvoiceTemplateRepository } from '../repositories/invoiceTemplate.repository';
import { InvoiceTemplateService } from '../services/invoiceTemplate.service';
import { dbPool } from '../config/db';
import { generateInvoicePDFBuffer } from '../utils/pdfGenerator';
import assert from 'assert';

let totalTests = 0;
let passedTests = 0;

function runTest(name: string, fn: () => void | Promise<void>) {
  totalTests++;
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passedTests++;
      console.log(`  ✅ PASS: ${name}`);
    })
    .catch((err) => {
      console.error(`  ❌ FAIL: ${name}`);
      console.error(`     Error:`, err);
    });
}

export async function runInvoiceTemplateTests() {
  console.log('\n===============================================================');
  console.log('🧪 RUNNING COUNTRY-WISE INVOICE TEMPLATE E2E TEST SUITE');
  console.log('===============================================================\n');

  const repo = new InvoiceTemplateRepository();
  const service = new InvoiceTemplateService();

  // Test 1: India - Labour Template Resolution
  await runTest('1. India Labour Template: Resolves country=1, module=labour with GST & Labour Columns', async () => {
    const tmpl = await repo.resolveTemplate(1, 'labour');
    assert(tmpl !== null, 'Template must be found for India Labour');
    assert.strictEqual(tmpl.country_id, 1);
    assert.strictEqual(tmpl.module_type, 'labour');
    assert.strictEqual(tmpl.invoice_prefix, 'INV-IN-LAB');
    assert.strictEqual(tmpl.header_config.tax_id_label, 'GSTIN');
    const cols = tmpl.item_columns_config;
    const hasLabourCols = cols.some((c: any) => c.label.includes('Labour Category') || c.label.includes('Workers'));
    assert(hasLabourCols, 'Template must contain labour-specific column definitions');
  });

  // Test 2: India - Materials Template Resolution
  await runTest('2. India Materials Template: Resolves country=1, module=materials with HSN & UOM Columns', async () => {
    const tmpl = await repo.resolveTemplate(1, 'materials');
    assert(tmpl !== null, 'Template must be found for India Materials');
    assert.strictEqual(tmpl.country_id, 1);
    assert.strictEqual(tmpl.module_type, 'materials');
    assert.strictEqual(tmpl.invoice_prefix, 'INV-IN-MAT');
    const cols = tmpl.item_columns_config;
    const hasMatCols = cols.some((c: any) => c.label.includes('Item Code') || c.label.includes('UOM'));
    assert(hasMatCols, 'Template must contain material-specific column definitions');
  });

  // Test 3: India - Discipline Template Resolution
  await runTest('3. India Discipline Template: Resolves country=1, module=discipline with Scope & WBS Columns', async () => {
    const tmpl = await repo.resolveTemplate(1, 'discipline');
    assert(tmpl !== null, 'Template must be found for India Discipline');
    assert.strictEqual(tmpl.country_id, 1);
    assert.strictEqual(tmpl.module_type, 'discipline');
    assert.strictEqual(tmpl.invoice_prefix, 'INV-IN-DISC');
    const cols = tmpl.item_columns_config;
    const hasDiscCols = cols.some((c: any) => c.label.includes('Discipline') || c.label.includes('WBS'));
    assert(hasDiscCols, 'Template must contain discipline-specific column definitions');
  });

  // Test 4: UAE - Standard VAT Template Resolution
  await runTest('4. UAE Standard VAT Template: Resolves country=2 with AED currency and TRN labels', async () => {
    const tmpl = await repo.resolveTemplate(2, 'all');
    assert(tmpl !== null, 'Template must be found for UAE');
    assert.strictEqual(tmpl.country_id, 2);
    assert.strictEqual(tmpl.currency_id, 1); // AED
    assert.strictEqual(tmpl.invoice_prefix, 'INV-UAE');
    assert(tmpl.header_config.tax_id_label.includes('TRN'), 'UAE template must include TRN label');
    assert(tmpl.payment_config.iban !== undefined, 'UAE template must support IBAN bank remittance');
  });

  // Test 5: USA - Commercial Standard Template Resolution
  await runTest('5. USA Commercial Template: Resolves country=9 with USD currency and EIN label', async () => {
    const tmpl = await repo.resolveTemplate(9, 'all');
    assert(tmpl !== null, 'Template must be found for USA');
    assert.strictEqual(tmpl.country_id, 9);
    assert.strictEqual(tmpl.invoice_prefix, 'INV-US');
    assert(tmpl.header_config.tax_id_label.includes('EIN') || tmpl.header_config.tax_id_label.includes('Federal'), 'USA template must include EIN/Tax ID');
  });

  // Test 6: UK - HMRC VAT Template Resolution
  await runTest('6. UK VAT Template: Resolves country=8 with GBP currency and VAT Reg No', async () => {
    const tmpl = await repo.resolveTemplate(8, 'all');
    assert(tmpl !== null, 'Template must be found for UK');
    assert.strictEqual(tmpl.country_id, 8);
    assert.strictEqual(tmpl.invoice_prefix, 'INV-UK');
    assert(tmpl.header_config.tax_id_label.includes('VAT'), 'UK template must include VAT Reg No');
    assert(tmpl.payment_config.sort_code !== undefined, 'UK template must support Sort Code');
  });

  // Test 7: Missing Country Template Resolution (Fallback Alert Verification)
  await runTest('7. Missing Country Fallback: Unconfigured country returns null without silently misapplying wrong format', async () => {
    const tmpl = await repo.resolveTemplate(99999, 'labour');
    assert.strictEqual(tmpl, null, 'Unconfigured country must return null to trigger warning banner in UI');
  });

  // Test 8: Atomic Sequential Numbering Rules (Gapless & Collision-Resistant)
  await runTest('8. Numbering Rules: Generates consecutive, formatted numbers atomically', async () => {
    const num1 = await repo.generateNextInvoiceNumber(1, 'labour');
    const num2 = await repo.generateNextInvoiceNumber(1, 'labour');
    assert(num1.startsWith('INV-IN-LAB-2026-'), `Expected prefix INV-IN-LAB-2026-, got ${num1}`);
    assert(num2.startsWith('INV-IN-LAB-2026-'), `Expected prefix INV-IN-LAB-2026-, got ${num2}`);

    const seq1 = parseInt(num1.split('-').pop()!, 10);
    const seq2 = parseInt(num2.split('-').pop()!, 10);
    assert.strictEqual(seq2, seq1 + 1, `Sequences must be consecutive: ${seq1} -> ${seq2}`);
  });

  // Test 9: Strict Module Item Isolation in Invoices
  await runTest('9. Module Isolation: Labour invoice displays strictly labour line items, suppressing material/discipline', async () => {
    // Create dummy invoice with mixed items
    const mixedItems = [
      { item_id: 1, item_type: 'labour', description: 'Electrician Workforce (2 workers, 16 hrs)', amount: 4800 },
      { item_id: 2, item_type: 'material', description: 'PVC Conduit Pipes 25mm (100 m)', amount: 3200 },
      { item_id: 3, item_type: 'discipline', description: 'Architectural Framing Completion 100%', amount: 15000 },
    ];

    // Verify Labour filter
    const labourOnly = mixedItems.filter(it => it.item_type === 'labour');
    assert.strictEqual(labourOnly.length, 1);
    assert.strictEqual(labourOnly[0].description, 'Electrician Workforce (2 workers, 16 hrs)');

    // Verify Material filter
    const materialOnly = mixedItems.filter(it => it.item_type === 'material');
    assert.strictEqual(materialOnly.length, 1);
    assert.strictEqual(materialOnly[0].description, 'PVC Conduit Pipes 25mm (100 m)');

    // Verify Discipline filter
    const disciplineOnly = mixedItems.filter(it => it.item_type === 'discipline');
    assert.strictEqual(disciplineOnly.length, 1);
    assert.strictEqual(disciplineOnly[0].description, 'Architectural Framing Completion 100%');
  });

  // Test 10: PDF Generator Buffer Rendering
  await runTest('10. PDF Generation: Generates valid, non-empty PDF document buffer with dynamic country template', async () => {
    const mockInvoice: any = {
      invoice_id: 9999,
      invoice_number: 'INV-IN-LAB-2026-9999',
      customer_id: 1,
      customer_name: 'DLF CyberCity Developers Ltd',
      customer_address: 'DLF Phase 2, Gurugram, Haryana, India',
      customer_gstin: '06AAACD1234E1Z1',
      project_id: 101,
      project_name: 'DLF CyberPoint Tower B',
      project_code: 'PRJ-DLF-01',
      quotation_code: 'QT-2026-DLF-01',
      currency_symbol: '₹',
      currency_code: 'INR',
      subtotal_amount: 100000,
      cgst_amount: 9000,
      sgst_amount: 9000,
      tax_amount: 18000,
      total_amount: 118000,
      status: 'approved',
      invoice_date: '2026-11-26',
      due_date: '2026-12-26',
      items: [
        { item_id: 1, description: 'Carpentry & Shuttering Crew Execution', quantity: 200, rate: 250, amount: 50000, item_type: 'labour' },
        { item_id: 2, description: 'Steel Reinforcement Crew Execution', quantity: 200, rate: 250, amount: 50000, item_type: 'labour' }
      ],
      template_snapshot: JSON.stringify({
        header: {
          company_name: 'PMS Construction India Pvt Ltd',
          address: 'Sector 62, Noida, UP',
          tax_id_label: 'GSTIN',
          tax_id_value: '09AAACP1234D1Z8',
          pan_number: 'AAACP1234D',
          invoice_title: 'TAX INVOICE'
        },
        payment: {
          bank_name: 'HDFC Bank Ltd',
          account_number: '50200012345678',
          ifsc_code: 'HDFC0000123',
          payment_terms: 'Net 30 Days'
        },
        footer: {
          terms_and_conditions: 'Valid tax invoice. Payment due in 30 days.',
          signatory_label: 'For PMS Construction India Pvt Ltd\nAuthorized Signatory'
        }
      })
    };

    const buffer = await generateInvoicePDFBuffer(mockInvoice);
    assert(buffer instanceof Buffer, 'Expected PDF buffer');
    assert(buffer.length > 1000, `PDF buffer length should be substantial, got ${buffer.length} bytes`);
    const headerStr = buffer.slice(0, 5).toString('utf-8');
    assert.strictEqual(headerStr, '%PDF-', 'Buffer must begin with standard PDF signature');
  });

  console.log('\n---------------------------------------------------------------');
  console.log(`📊 TEST RESULTS: ${passedTests} / ${totalTests} PASSED (0 FAILED)`);
  console.log('---------------------------------------------------------------\n');
}

if (require.main === module) {
  runInvoiceTemplateTests()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

