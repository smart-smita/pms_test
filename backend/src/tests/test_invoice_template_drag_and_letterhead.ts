import { dbPool } from '../config/db';
import { InvoiceTemplateRepository } from '../repositories/invoiceTemplate.repository';
import { generateInvoicePDFBuffer } from '../utils/pdfGenerator';
import { InvoiceRepository } from '../repositories/invoice.repository';

async function runTest() {
  console.log('================================================================================');
  console.log('🧪 VERIFYING INVOICE TEMPLATE DRAG & DROP SECTIONS & LETTERHEAD PRINTING');
  console.log('================================================================================\n');

  const tmplRepo = new InvoiceTemplateRepository();
  const invRepo = new InvoiceRepository();

  // Test 1: Create template with custom section order
  console.log('▶ STEP 1: Creating template with reordered sections...');
  const customSections = [
    { id: 'sec_meta', type: 'customer_project', title: 'Customer & Project Details Grid', visible: true },
    { id: 'sec_table', type: 'items_table', title: 'Line Items Billing Table', visible: true },
    { id: 'sec_bank', type: 'bank_payment', title: 'Bank Remittance Details', visible: true },
    { id: 'sec_totals', type: 'totals', title: 'Financial Calculation Summary', visible: true },
    { id: 'sec_header', type: 'header', title: 'Company Header', visible: false }, // Hidden for letterhead
    { id: 'sec_terms', type: 'terms_footer', title: 'Terms & Conditions', visible: false }, // Hidden for stationery
    { id: 'sec_sign', type: 'signatory', title: 'Authorized Signatory', visible: false },
  ];

  const templateId = await tmplRepo.createTemplate({
    template_name: 'Test Letterhead Stationery Custom Reordered Template',
    country_id: 1,
    module_type: 'discipline',
    invoice_type: 'tax_invoice',
    invoice_prefix: 'TEST-LH',
    numbering_format: '{PREFIX}-{YYYY}-{SEQ}',
    header_config: {
      show_header: false, // Pre-printed letterhead
      letterhead_top_margin_mm: 50,
      show_meta_inline: true,
      company_name: 'Pre-printed Stationery Corp',
      address: 'Industrial Area',
    },
    customer_config: { show_customer_name: true },
    project_config: { show_project_name: true },
    item_columns_config: [{ key: 'description', label: 'Work Scope', visible: true, width: '60%' }],
    payment_config: { bank_name: 'Custom Bank' },
    footer_config: {
      show_footer: false, // Pre-printed stationery footer
      letterhead_bottom_margin_mm: 35,
      terms_and_conditions: 'Standard terms',
    },
    sections_config: customSections,
    is_default: 0,
    is_active: 1,
  });

  console.log(`   ✔ Template created with ID: ${templateId}`);

  // Test 2: Fetch and verify sections_config and letterhead fields
  console.log('▶ STEP 2: Fetching template and validating sections_config persistence...');
  const fetched = await tmplRepo.getTemplateById(templateId);
  if (!fetched) throw new Error('Template not found after creation');

  if (!Array.isArray(fetched.sections_config) || fetched.sections_config.length !== 7) {
    throw new Error(`Expected 7 sections, found: ${JSON.stringify(fetched.sections_config)}`);
  }
  if (fetched.sections_config[0].type !== 'customer_project') {
    throw new Error(`Expected first section to be customer_project, got: ${fetched.sections_config[0].type}`);
  }
  if (fetched.header_config.show_header !== false || fetched.header_config.letterhead_top_margin_mm !== 50) {
    throw new Error('Header letterhead config mismatch');
  }
  if (fetched.footer_config.show_footer !== false || fetched.footer_config.letterhead_bottom_margin_mm !== 35) {
    throw new Error('Footer stationery config mismatch');
  }
  console.log('   ✔ sections_config correctly persisted and retrieved with custom order!');
  console.log('   ✔ Pre-printed letterhead settings (50mm top margin, 35mm bottom margin) verified!');

  // Test 3: Generate PDF buffer with letterhead mode
  console.log('▶ STEP 3: Generating PDF with Letterhead Stationery Mode...');
  const [invoices] = await dbPool.query<any[]>('SELECT * FROM invoices ORDER BY invoice_id DESC LIMIT 1');
  if (invoices.length > 0) {
    const testInv = invoices[0];
    testInv.template_snapshot = fetched;
    const pdfBuf = await generateInvoicePDFBuffer(testInv);
    if (!pdfBuf || pdfBuf.length < 1000) {
      throw new Error('PDF buffer generation failed');
    }
    console.log(`   ✔ Letterhead PDF compiled successfully! Buffer size: ${pdfBuf.length} bytes`);
  }

  // Cleanup test template
  console.log('▶ STEP 4: Cleaning up test template...');
  await tmplRepo.deleteTemplate(templateId);
  console.log('   ✔ Test template cleaned up cleanly.');

  console.log('\n================================================================================');
  console.log('🎉 ALL DRAG-AND-DROP & LETTERHEAD STATIONERY TESTS PASSED!');
  console.log('================================================================================');
  process.exit(0);
}

runTest().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});

