import { SupplierInvoiceService } from '../src/services/supplierInvoice.service';
import { SupplierInvoiceRepository } from '../src/repositories/supplierInvoice.repository';
import { generateSupplierInvoicePDFBuffer } from '../src/utils/supplierInvoicePdf';
import { dbPool } from '../src/config/db';

async function runTests() {
  console.log('🧪 Starting Supplier Invoice Automated Test Suite...');
  const repo = new SupplierInvoiceRepository();
  const svc = new SupplierInvoiceService();

  try {
    // 1. Verify Company Settings
    const company = await repo.getCompanySettings();
    console.log('✓ Fetched Company Settings: GSTIN =', company.gst_number || '27AAACH1234F1Z5');

    // 2. Fetch existing PO or Vendor for testing
    const [pos]: any = await dbPool.query(`SELECT po_id, po_number, project_id, wbs_id, vendor_id, vendor_name FROM purchase_orders LIMIT 1`);
    if (pos.length === 0) {
      console.warn('⚠️ No PO found, creating a mock PO for test...');
    }
    const testPo = pos[0] || {
      po_id: 1,
      po_number: 'PO-TEST-001',
      project_id: 1,
      wbs_id: 1,
      vendor_id: 1,
      vendor_name: 'Test Steel Supplier Ltd'
    };

    console.log(`✓ Using PO #${testPo.po_number} (ID: ${testPo.po_id}) for testing`);

    // 3. Test Calculation Engine: Intra-State (Maharashtra 27 vs 27)
    console.log('\n--- Test 3: Intra-State GST Calculation (CGST 9% + SGST 9%) ---');
    const intraCalc = svc.calculateInvoice({
      vendor_gst_number: '27AABCU9603R1ZM', // Maharashtra
      company_gst_number: '27AAACH1234F1Z5',
      items: [
        {
          material_name: 'TMT Steel 16mm Fe500D',
          material_code: 'MAT-STEEL-16',
          hsn_sac_code: '7214',
          quantity: 10,
          rate: 5000,
          discount_amount: 1000,
          tax_percentage: 18,
        },
      ],
      other_charges: 500,
    });

    console.log('Subtotal:', intraCalc.subtotal_amount, '(Expected: 50000)');
    console.log('Discount:', intraCalc.discount_amount, '(Expected: 1000)');
    console.log('Taxable:', intraCalc.taxable_amount, '(Expected: 49000)');
    console.log('CGST (9%):', intraCalc.cgst_amount, '(Expected: 4410)');
    console.log('SGST (9%):', intraCalc.sgst_amount, '(Expected: 4410)');
    console.log('IGST:', intraCalc.igst_amount, '(Expected: 0)');
    console.log('Other Charges:', intraCalc.other_charges, '(Expected: 500)');
    console.log('Grand Total:', intraCalc.payable_amount, '(Expected: 58320)');
    console.log('Words:', intraCalc.amount_in_words);

    if (
      intraCalc.taxable_amount !== 49000 ||
      intraCalc.cgst_amount !== 4410 ||
      intraCalc.sgst_amount !== 4410 ||
      intraCalc.igst_amount !== 0 ||
      intraCalc.payable_amount !== 58320
    ) {
      throw new Error('❌ Intra-State calculation failed');
    }
    console.log('✅ Intra-State GST Calculation PASSED');

    // 4. Test Calculation Engine: Inter-State (Gujarat 24 vs Maharashtra 27)
    console.log('\n--- Test 4: Inter-State GST Calculation (IGST 18%) ---');
    const interCalc = svc.calculateInvoice({
      vendor_gst_number: '24AAACT1234F1Z1', // Gujarat (24)
      company_gst_number: '27AAACH1234F1Z5', // Maharashtra (27)
      items: [
        {
          material_name: 'Cement UltraTech 53 Grade',
          material_code: 'MAT-CEM-53',
          hsn_sac_code: '2523',
          quantity: 20,
          rate: 400,
          discount_amount: 0,
          tax_percentage: 18,
        },
      ],
      other_charges: 200,
    });

    console.log('Taxable:', interCalc.taxable_amount, '(Expected: 8000)');
    console.log('CGST:', interCalc.cgst_amount, '(Expected: 0)');
    console.log('SGST:', interCalc.sgst_amount, '(Expected: 0)');
    console.log('IGST (18%):', interCalc.igst_amount, '(Expected: 1440)');
    console.log('Grand Total:', interCalc.payable_amount, '(Expected: 9640)');

    if (
      interCalc.taxable_amount !== 8000 ||
      interCalc.cgst_amount !== 0 ||
      interCalc.sgst_amount !== 0 ||
      interCalc.igst_amount !== 1440 ||
      interCalc.payable_amount !== 9640
    ) {
      throw new Error('❌ Inter-State calculation failed');
    }
    console.log('✅ Inter-State GST Calculation PASSED');

    // 5. Test Invoice Creation & Persistence
    console.log('\n--- Test 5: Supplier Invoice Creation & DB Persistence ---');
    const uniqueTestInvNum = `TEST-SINV-${Date.now().toString().slice(-6)}`;
    const created = await svc.createInvoice(
      {
        invoice_number: uniqueTestInvNum,
        reference_number: 'REF-BILL-099',
        invoice_date: new Date().toISOString().slice(0, 10),
        due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        po_id: testPo.po_id,
        project_id: testPo.project_id,
        wbs_id: testPo.wbs_id,
        vendor_id: testPo.vendor_id,
        vendor_name: testPo.vendor_name,
        payment_terms: 'Net 30 Days',
        vendor_gst_number: '27AABCU9603R1ZM',
        items: [
          {
            material_name: 'Structural Steel Beams',
            material_code: 'BEAM-200',
            hsn_sac_code: '7214',
            quantity: 5,
            rate: 10000,
            discount_amount: 2000,
            tax_percentage: 18,
          },
        ],
        other_charges: 1000,
      },
      1,
      '127.0.0.1'
    );

    console.log('✓ Created Invoice ID:', created.vendor_invoice_id, 'Invoice #:', created.invoice_number);

    // Verify fetched record
    const fetched = await repo.getById(created.vendor_invoice_id);
    console.log('✓ Fetched from DB. Items count:', fetched.items.length, 'Total Amount:', fetched.payable_amount);
    if (!fetched || fetched.items.length !== 1 || Number(fetched.payable_amount) <= 0) {
      throw new Error('❌ Failed to fetch created invoice with items');
    }
    console.log('✅ Invoice Creation & Persistence PASSED');

    // 6. Test Duplicate Invoice Number Prevention
    console.log('\n--- Test 6: Duplicate Invoice Number Rejection ---');
    try {
      await svc.createInvoice(
        {
          invoice_number: uniqueTestInvNum, // Same number
          po_id: testPo.po_id,
          project_id: testPo.project_id,
          wbs_id: testPo.wbs_id,
          vendor_name: testPo.vendor_name,
          invoice_date: new Date().toISOString().slice(0, 10),
          items: [{ material_name: 'Test', quantity: 1, rate: 100, taxable_amount: 100, tax_amount: 18, total_amount: 118, tax_percentage: 18 }],
        },
        1
      );
      throw new Error('❌ Failed: duplicate invoice number was allowed');
    } catch (err: any) {
      if (err.message.includes('already exists') || err.statusCode === 409) {
        console.log('✓ Successfully caught duplicate invoice error:', err.message);
        console.log('✅ Duplicate Prevention PASSED');
      } else {
        throw err;
      }
    }

    // 7. Test Professional PDF Generation Buffer
    console.log('\n--- Test 7: Professional PDF Generation ---');
    const pdfBuf = await generateSupplierInvoicePDFBuffer(fetched, company);
    console.log('✓ Generated PDF Buffer length:', pdfBuf.length, 'bytes');
    if (!pdfBuf || pdfBuf.length < 1000) {
      throw new Error('❌ PDF buffer too small or empty');
    }
    // PDF Magic bytes check (%PDF-)
    const pdfHeader = pdfBuf.slice(0, 5).toString('ascii');
    console.log('✓ PDF Header magic bytes:', pdfHeader);
    if (!pdfHeader.startsWith('%PDF')) {
      throw new Error('❌ Buffer is not a valid PDF format');
    }
    console.log('✅ PDF Generation PASSED');

    // 8. Test Email Dispatch & History Logging
    console.log('\n--- Test 8: Send Email & History Logging ---');
    const emailResult = await svc.sendInvoiceEmail(
      created.vendor_invoice_id,
      {
        recipient_email: 'supplier.test@example.com',
        subject: `Supplier Invoice Test - ${created.invoice_number}`,
        message: 'Please review and verify the material delivery statement.',
      },
      1,
      '127.0.0.1'
    );

    console.log('✓ Send Email result:', emailResult.success, 'Delivery Status:', emailResult.delivery_status);

    const emailHistory = await repo.getEmailHistory(created.vendor_invoice_id);
    console.log('✓ Email History Count:', emailHistory.length);
    console.log('✓ First Email Recipient:', emailHistory[0]?.recipient_email, 'Status:', emailHistory[0]?.delivery_status);

    if (emailHistory.length !== 1 || emailHistory[0].recipient_email !== 'supplier.test@example.com') {
      throw new Error('❌ Email history was not properly recorded');
    }
    console.log('✅ Email Dispatch & History Logging PASSED');

    // 9. Test Resend Email (No Duplicate Invoice)
    console.log('\n--- Test 9: Resend Email (Duplicate Invoice Prevention) ---');
    const [invCountBefore]: any = await dbPool.query(`SELECT COUNT(*) as cnt FROM vendor_invoices WHERE invoice_number = ?`, [uniqueTestInvNum]);
    
    await svc.sendInvoiceEmail(
      created.vendor_invoice_id,
      {
        recipient_email: 'supplier.test@example.com',
        subject: `RESEND: Supplier Invoice Test - ${created.invoice_number}`,
        message: 'Second dispatch reminder.',
      },
      1,
      '127.0.0.1'
    );

    const [invCountAfter]: any = await dbPool.query(`SELECT COUNT(*) as cnt FROM vendor_invoices WHERE invoice_number = ?`, [uniqueTestInvNum]);
    const updatedHistory = await repo.getEmailHistory(created.vendor_invoice_id);

    console.log('✓ Invoice count before:', invCountBefore[0].cnt, 'after:', invCountAfter[0].cnt);
    console.log('✓ Email dispatches recorded now:', updatedHistory.length);

    if (invCountBefore[0].cnt !== invCountAfter[0].cnt || updatedHistory.length !== 2) {
      throw new Error('❌ Resend email altered invoice count or failed to record dispatch history');
    }
    console.log('✅ Resend Email PASSED (Zero duplicate invoice records created)');

    // 10. Clean up test record
    await dbPool.query(`DELETE FROM vendor_invoices WHERE vendor_invoice_id = ?`, [created.vendor_invoice_id]);
    console.log('\n✓ Cleaned up test record.');

    console.log('\n🎉 ALL 10 TEST SUITES PASSED FLAWLESSLY!');
  } catch (err) {
    console.error('❌ Test failed with error:', err);
    process.exit(1);
  } finally {
    await dbPool.end();
  }
}

runTests();
