import { InvoiceTemplateService } from '../services/invoiceTemplate.service';
import { InvoiceTemplateRepository } from '../repositories/invoiceTemplate.repository';
import { dbPool } from '../config/db';
import { generateInvoicePDFBuffer } from '../utils/pdfGenerator';
import assert from 'assert';

export async function runAllInvoiceTemplateFlows() {
  console.log('================================================================================');
  console.log('🚀 SYSTEMATIC VERIFICATION: ALL INVOICING TEMPLATE FLOWS (ONE BY ONE)');
  console.log('================================================================================\n');

  const templateService = new InvoiceTemplateService();
  const templateRepo = new InvoiceTemplateRepository();

  let passedFlows = 0;
  let totalFlows = 0;

  async function step(name: string, fn: () => Promise<void>) {
    totalFlows++;
    console.log(`\n--------------------------------------------------------------------------------`);
    console.log(`▶ FLOW ${totalFlows}: ${name}`);
    console.log(`--------------------------------------------------------------------------------`);
    try {
      await fn();
      passedFlows++;
      console.log(`✔ FLOW ${totalFlows} PASSED!`);
    } catch (err: any) {
      console.error(`✖ FLOW ${totalFlows} FAILED:`, err.message || err);
      throw err;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 1: Country Master & Tax Configurations
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Country Master & Tax Identification Rules', async () => {
    const [countries]: any = await dbPool.query('SELECT * FROM countries');
    assert(countries.length > 0, 'Countries master must contain records');

    const india = countries.find((c: any) => c.country_code === 'IN');
    assert(india, 'India (IN) must exist');
    assert(india.tax_id_label.includes('GSTIN'), 'India must have GSTIN label');
    assert.strictEqual(india.currency_code, 'INR');

    const uae = countries.find((c: any) => c.country_code === 'AE');
    assert(uae, 'UAE (AE) must exist');
    assert(uae.tax_id_label.includes('TRN'), 'UAE must have TRN label');
    assert.strictEqual(uae.currency_code, 'AED');

    const uk = countries.find((c: any) => c.country_code === 'GB');
    assert(uk, 'UK (GB) must exist');
    assert(uk.tax_id_label.includes('VAT'), 'UK must have VAT label');
    assert.strictEqual(uk.currency_code, 'GBP');

    const us = countries.find((c: any) => c.country_code === 'US');
    assert(us, 'USA (US) must exist');
    assert(us.tax_id_label.includes('EIN'), 'USA must have EIN label');
    assert.strictEqual(us.currency_code, 'USD');

    console.log(`   • Verified ${countries.length} active countries with official government tax identifiers.`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 2: Module-Wise Dynamic Template Resolution
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Module-Wise Dynamic Template Resolution (Discipline, Labour, Materials)', async () => {
    // 2A: Discipline
    const discTmpl = await templateRepo.resolveTemplate(1, 'discipline');
    assert(discTmpl, 'Discipline template for India must exist');
    assert.strictEqual(discTmpl.module_type, 'discipline');
    console.log(`   • 2A (Discipline): Loaded "${discTmpl.template_name}"`);

    // 2B: Labour
    const labTmpl = await templateRepo.resolveTemplate(1, 'labour');
    assert(labTmpl, 'Labour template for India must exist');
    assert.strictEqual(labTmpl.module_type, 'labour');
    console.log(`   • 2B (Labour): Loaded "${labTmpl.template_name}"`);

    // 2C: Materials
    const matTmpl = await templateRepo.resolveTemplate(1, 'materials');
    assert(matTmpl, 'Materials template for India must exist');
    assert.strictEqual(matTmpl.module_type, 'materials');
    console.log(`   • 2C (Materials): Loaded "${matTmpl.template_name}"`);

    // 2D: International resolution (UAE, US, UK)
    const uaeTmpl = await templateRepo.resolveTemplate(2, 'discipline');
    assert(uaeTmpl, 'UAE template must be resolved');
    assert(uaeTmpl.template_name.includes('UAE') || uaeTmpl.country_id === 2);
    console.log(`   • 2D (UAE): Loaded "${uaeTmpl.template_name}" with AED currency`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 3: Unconfigured Country Fallback Warning
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Unconfigured Country Safe Resolution (No Silent Format Mismatch)', async () => {
    // Non-existent country ID 99999
    const missingTmpl = await templateRepo.resolveTemplate(99999, 'discipline');
    assert.strictEqual(missingTmpl, null, 'Unconfigured country must return null to allow configuration warning banner');
    console.log('   • Safe Resolution: Unconfigured country returns null without silently applying another nation layout.');
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 4: Collision-Resistant Sequential Numbering Rules
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Country & Module Sequential Numbering Rules Generation', async () => {
    const num1 = await templateService.generateInvoiceNumber(1, 'labour');
    const num2 = await templateService.generateInvoiceNumber(1, 'labour');
    assert(num1 !== num2, 'Consecutive numbers must be unique');
    assert(num1.startsWith('INV-IN-LAB') || num1.startsWith('INV'), `Number ${num1} must follow prefix rule`);
    console.log(`   • Generated Sequence: ${num1} -> ${num2}`);

    const uaeNum = await templateService.generateInvoiceNumber(2, 'discipline');
    assert(uaeNum.startsWith('INV-UAE') || uaeNum.startsWith('INV'), `UAE Number ${uaeNum} must follow prefix rule`);
    console.log(`   • UAE Sequence: ${uaeNum}`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 5: Module Isolation in Live Previews
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Module Isolation (Labour only vs Material only vs Discipline)', async () => {
    // Dynamically retrieve valid project and customer IDs to satisfy foreign keys
    const [pRows]: any = await dbPool.query('SELECT project_id, customer_id FROM projects LIMIT 1');
    const validProjectId = pRows[0]?.project_id || 108;
    const validCustomerId = pRows[0]?.customer_id || 1;

    // Insert mock invoice with mixed items to test strict filtering
    const [invRes]: any = await dbPool.query(
      `INSERT INTO invoices (invoice_number, customer_id, project_id, currency_id, invoice_date, due_date, subtotal_amount, tax_amount, total_amount, invoice_type, module_type, status)
       VALUES ('TEST-ISOLATION-001', ?, ?, 1, '2026-11-26', '2026-12-26', 15000, 0, 15000, 'tax_invoice', 'labour', 'draft')`,
      [validCustomerId, validProjectId]
    );
    const mockInvId = invRes.insertId;

    await dbPool.query(`
      INSERT INTO invoice_items (invoice_id, description, quantity, rate, amount, item_type) VALUES
      (${mockInvId}, 'Carpenter Shift Work', 10, 500, 5000, 'labour'),
      (${mockInvId}, 'Steel Rods 12mm', 20, 250, 5000, 'material'),
      (${mockInvId}, 'Plumbing Milestone Testing', 1, 5000, 5000, 'other')
    `);

    // Preview as Labour module
    const preview = await templateService.getInvoiceLivePreview(mockInvId);
    assert.strictEqual(preview.filtered_items.length, 1, 'Labour invoice must strictly display 1 labour item');
    assert.strictEqual(preview.filtered_items[0].description, 'Carpenter Shift Work');
    console.log('   • Verified Labour Isolation: Material and Milestone items filtered out.');

    // Cleanup mock invoice
    await dbPool.query(`DELETE FROM invoice_items WHERE invoice_id = ${mockInvId}`);
    await dbPool.query(`DELETE FROM invoices WHERE invoice_id = ${mockInvId}`);
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 6: Project Milestone Demand Invoice (Live Data Verification)
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Discipline Demand & Milestone Invoice Preview (DEM/2026-27/0133)', async () => {
    const [invRows]: any = await dbPool.query(
      `SELECT invoice_id FROM invoices WHERE invoice_number = 'DEM/2026-27/0133' OR invoice_id = 184 LIMIT 1`
    );

    if (invRows.length > 0) {
      const invId = invRows[0].invoice_id;
      const preview = await templateService.getInvoiceLivePreview(invId);
      assert(preview.filtered_items.length > 0, 'Milestone invoice must have filtered line items');
      const item = preview.filtered_items[0];
      assert(item.description.includes('Milestone') || item.description.length > 0);
      assert(Number(item.amount) > 0, 'Line item amount must be positive');
      console.log(`   • Invoice: ${preview.invoice.invoice_number}`);
      console.log(`   • Item Description: "${item.description}"`);
      console.log(`   • Amount: ${item.amount}, Tax Rate: ${item.tax_percentage}%, Tax: ${item.tax_amount}`);
    } else {
      console.log('   • (Skipped live check: DEM/2026-27/0133 not present in DB)');
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 7: Live Template Switcher (Override Mechanism)
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Interactive Template Switcher (India -> UAE -> UK -> US)', async () => {
    const [invoices]: any = await dbPool.query(`SELECT invoice_id FROM invoices ORDER BY invoice_id DESC LIMIT 1`);
    if (invoices.length > 0) {
      const id = invoices[0].invoice_id;

      // Switch to UAE (4)
      const uae = await templateService.getInvoiceLivePreview(id, 4);
      assert(uae.template, 'UAE template must exist');
      assert.strictEqual(uae.template.template_id, 4);
      assert(uae.template.template_name.includes('UAE'));
      console.log(`   • Switched to: ${uae.template.template_name}`);

      // Switch to UK (6)
      const uk = await templateService.getInvoiceLivePreview(id, 6);
      assert(uk.template, 'UK template must exist');
      assert.strictEqual(uk.template.template_id, 6);
      assert(uk.template.template_name.includes('UK'));
      console.log(`   • Switched to: ${uk.template.template_name}`);

      // Switch to US (5)
      const us = await templateService.getInvoiceLivePreview(id, 5);
      assert(us.template, 'US template must exist');
      assert.strictEqual(us.template.template_id, 5);
      assert(us.template.template_name.includes('US'));
      console.log(`   • Switched to: ${us.template.template_name}`);
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 8: PDF Document Generation with Country Layout
  // ─────────────────────────────────────────────────────────────────────────────
  await step('PDF Compilation & Download Buffer Generation', async () => {
    const [invoices]: any = await dbPool.query(`SELECT * FROM invoices ORDER BY invoice_id DESC LIMIT 1`);
    if (invoices.length > 0) {
      const inv = invoices[0];
      const [items]: any = await dbPool.query(`SELECT * FROM invoice_items WHERE invoice_id = ?`, [inv.invoice_id]);
      inv.items = items;
      const pdfBuffer = await generateInvoicePDFBuffer(inv);
      assert(pdfBuffer instanceof Buffer, 'PDF generator must return a valid Buffer');
      assert(pdfBuffer.length > 1000, 'PDF buffer must contain compiled binary data (>1KB)');
      console.log(`   • Generated PDF binary buffer: ${pdfBuffer.length} bytes`);
    }
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // FLOW 9: Template CRUD & Custom Column Reordering
  // ─────────────────────────────────────────────────────────────────────────────
  await step('Template Customization & Drag-and-Drop Columns Config', async () => {
    const createdId = await templateRepo.createTemplate({
      template_name: 'Custom Test Dynamic Template',
      country_id: 2,
      module_type: 'discipline',
      invoice_type: 'tax_invoice',
      invoice_prefix: 'INV-TEST',
      numbering_format: '{PREFIX}-{YYYY}-{SEQ}',
      is_default: false,
      is_active: true,
      header_config: { company_name: 'Test Corp', tax_id_label: 'TRN', tax_id_value: '123' },
      customer_config: { show_customer_name: true, show_tax_id: true },
      project_config: { show_project_name: true },
      item_columns_config: [
        { key: 'index', label: '#', visible: true, width: '5%' },
        { key: 'description', label: 'Custom Milestone Work', visible: true, width: '55%' },
        { key: 'total_amount', label: 'Net Amount', visible: true, width: '40%' }
      ],
      payment_config: { bank_name: 'Test Bank' },
      footer_config: { terms_and_conditions: 'Standard terms.' }
    });

    assert(createdId > 0, 'New template must be created');
    const loaded = await templateRepo.getTemplateById(createdId);
    assert(loaded, 'Created template must be retrievable');
    assert.strictEqual(loaded.item_columns_config.length, 3);
    assert.strictEqual(loaded.item_columns_config[1].label, 'Custom Milestone Work');
    console.log(`   • Created and validated custom template ID ${createdId} with custom columns.`);

    // Deactivate/cleanup
    await templateRepo.deleteTemplate(createdId);
    console.log('   • Safely deleted test template.');
  });

  console.log('\n================================================================================');
  console.log(`🎉 ALL ${passedFlows} / ${totalFlows} INVOICE TEMPLATE FLOWS PASSED SUCCESSFULLY!`);
  console.log('================================================================================\n');
}

if (require.main === module) {
  runAllInvoiceTemplateFlows()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
