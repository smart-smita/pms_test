import { InvoiceTemplateService } from '../services/invoiceTemplate.service';
import { dbPool } from '../config/db';
import assert from 'assert';

export async function testLiveProjectInvoicesApi() {
  console.log('\n===============================================================');
  console.log('🧪 TESTING PROJECT INVOICE TEMPLATE PREVIEW & SWITCHER');
  console.log('===============================================================\n');

  const templateService = new InvoiceTemplateService();

  // Find an existing invoice in the database to test preview
  const [invoices]: any = await dbPool.query(`SELECT invoice_id, invoice_number, project_id, customer_id, total_amount FROM invoices ORDER BY invoice_id DESC LIMIT 1`);
  
  if (invoices.length === 0) {
    console.log('No existing invoice found in DB to test preview.');
    return;
  }

  const invoice = invoices[0];
  console.log(`Testing with Invoice ID: ${invoice.invoice_id} (${invoice.invoice_number})`);

  // 1. Get Live Preview using default resolved template
  console.log('1. Fetching default live preview...');
  const previewData = await templateService.getInvoiceLivePreview(invoice.invoice_id);
  assert(previewData !== null, 'Live preview data must be returned');
  assert(previewData.invoice !== undefined, 'Invoice metadata must exist');
  assert(previewData.template !== null && previewData.template !== undefined, 'Template structure must exist');
  console.log(`   ✅ Default Preview Loaded: Template "${previewData.template.template_name}", Currency: ${previewData.invoice.currency_symbol || '₹'}`);

  // 2. Test switching to UAE Template (template_id: 4)
  console.log('2. Switching preview to UAE VAT Template (Template ID 4)...');
  const uaePreview = await templateService.getInvoiceLivePreview(invoice.invoice_id, 4);
  assert(uaePreview.template !== null, 'UAE Template must exist');
  assert.strictEqual(uaePreview.template.template_id, 4);
  assert(uaePreview.template.template_name.includes('UAE'), 'Must load UAE template');
  console.log(`   ✅ Switched to UAE Template: "${uaePreview.template.template_name}"`);

  // 3. Test switching to UK Template (template_id: 6)
  console.log('3. Switching preview to UK VAT Template (Template ID 6)...');
  const ukPreview = await templateService.getInvoiceLivePreview(invoice.invoice_id, 6);
  assert(ukPreview.template !== null, 'UK Template must exist');
  assert.strictEqual(ukPreview.template.template_id, 6);
  assert(ukPreview.template.template_name.includes('UK'), 'Must load UK template');
  console.log(`   ✅ Switched to UK Template: "${ukPreview.template.template_name}"`);

  // 4. Test switching to USA Template (template_id: 5)
  console.log('4. Switching preview to US Commercial Template (Template ID 5)...');
  const usaPreview = await templateService.getInvoiceLivePreview(invoice.invoice_id, 5);
  assert(usaPreview.template !== null, 'US Template must exist');
  assert.strictEqual(usaPreview.template.template_id, 5);
  assert(usaPreview.template.template_name.includes('US'), 'Must load US template');
  console.log(`   ✅ Switched to US Template: "${usaPreview.template.template_name}"`);

  // 5. Test switching to India Labour Template (template_id: 1)
  console.log('5. Switching preview to India Labour Template (Template ID 1)...');
  const inLabourPreview = await templateService.getInvoiceLivePreview(invoice.invoice_id, 1);
  assert(inLabourPreview.template !== null, 'India Template must exist');
  assert.strictEqual(inLabourPreview.template.template_id, 1);
  assert(inLabourPreview.template.template_name.includes('India'), 'Must load India template');
  console.log(`   ✅ Switched to India Labour Template: "${inLabourPreview.template.template_name}"`);

  console.log('\n---------------------------------------------------------------');
  console.log('🎉 ALL PROJECT INVOICE TEMPLATE PREVIEW & SWITCH TESTS PASSED!');
  console.log('---------------------------------------------------------------\n');
}

if (require.main === module) {
  testLiveProjectInvoicesApi()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
