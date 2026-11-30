import { dbPool } from '../config/db';
import { SiteSurveyTemplateRepository } from '../repositories/siteSurveyTemplate.repository';
import { InvoiceTemplateRepository } from '../repositories/invoiceTemplate.repository';
import { generateInvoicePDFBuffer, generateSiteSurveyPDFBuffer } from '../utils/pdfGenerator';

async function runTemplateE2E() {
  console.log('======================================================================');
  console.log('🧪 DYNAMIC SITE SURVEY & INVOICE TEMPLATES E2E TEST');
  console.log('======================================================================\n');

  let passed = 0;
  let failed = 0;
  const assert = (cond: boolean, name: string, details?: any) => {
    if (cond) {
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  ❌ [FAIL] ${name}`, details || '');
      failed++;
    }
  };

  try {
    // 1. Verify 8 Site Survey Templates
    const surveyTemplates = await SiteSurveyTemplateRepository.getAll({ is_active: true });
    assert(surveyTemplates.length >= 8, `TC-01: At least 8 active Site Survey Templates seeded (found ${surveyTemplates.length})`);

    const [surveys]: any = await dbPool.query(`SELECT * FROM site_surveys LIMIT 1`);
    const sampleSurvey = surveys[0] || {
      survey_id: 1,
      survey_code: 'SRV-TEST',
      project_name: 'Demo Project',
      project_code: 'PRJ-01',
      survey_date: '2026-11-30',
      photos: [],
    };

    for (const tpl of surveyTemplates.slice(0, 8)) {
      const buf = await generateSiteSurveyPDFBuffer({ ...sampleSurvey, template_snapshot: tpl });
      assert(Buffer.isBuffer(buf) && buf.toString('utf8', 0, 5) === '%PDF-', `TC-02: Survey PDF generated for "${tpl.template_name}" (${tpl.design_style})`);
    }

    // 2. Verify 8 Invoice Designs
    const invRepo = new InvoiceTemplateRepository();
    const invTemplates = await invRepo.getAllTemplates({ is_active: true, document_type: 'invoice' });
    const requiredStyles = [
      'classic_corporate',
      'modern_professional',
      'minimal_clean',
      'premium_business',
      'construction',
      'tax_gst',
      'detailed_service',
      'elegant_colored',
    ];
    const foundStyles = new Set(invTemplates.map((t) => t.design_style));
    assert(
      requiredStyles.every((s) => foundStyles.has(s)),
      'TC-03: All 8 ready-made Invoice Designs present in invoice_templates'
    );

    const [invoices]: any = await dbPool.query(`SELECT * FROM invoices LIMIT 1`);
    const sampleInv: any = invoices[0] || {
      invoice_id: 1,
      invoice_number: 'INV-TEST-001',
      customer_id: 1,
      project_id: 1,
      currency_id: 1,
      invoice_date: '2026-11-30',
      due_date: '2026-12-30',
      subtotal_amount: 10000,
      tax_amount: 1800,
      total_amount: 11800,
      status: 'approved',
      items: [{ description: 'Civil Foundation Work', quantity: 1, rate: 10000, amount: 10000 }],
    };

    for (const style of requiredStyles) {
      const tpl = invTemplates.find((t) => t.design_style === style);
      const buf = await generateInvoicePDFBuffer({ ...sampleInv, template_snapshot: tpl });
      assert(Buffer.isBuffer(buf) && buf.toString('utf8', 0, 5) === '%PDF-', `TC-04: Invoice PDF generated for "${style}"`);
    }

    console.log('\n======================================================================');
    console.log(`📊 TEST SUMMARY: ${passed} Passed | ${failed} Failed`);
    console.log('======================================================================');
  } finally {
    await dbPool.end();
  }
}

runTemplateE2E().catch((err) => {
  console.error('Fatal template E2E error:', err);
  process.exit(1);
});

