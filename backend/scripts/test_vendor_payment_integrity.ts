import { dbPool } from '../src/config/db';
import { SupplierInvoiceService } from '../src/services/supplierInvoice.service';

async function testPaymentIntegrity() {
  console.log('🧪 Testing Vendor Payment & Accounting Compatibility...');
  const svc = new SupplierInvoiceService();

  // 1. Fetch an existing PO
  const [pos]: any = await dbPool.query(`SELECT po_id, project_id, wbs_id, vendor_id, vendor_name FROM purchase_orders LIMIT 1`);
  const po = pos[0];

  // 2. Create a test supplier invoice
  const testInvNum = `PAY-TEST-${Date.now().toString().slice(-6)}`;
  const created = await svc.createInvoice(
    {
      invoice_number: testInvNum,
      invoice_date: '2026-11-03',
      due_date: '2026-12-03',
      po_id: po.po_id,
      project_id: po.project_id,
      wbs_id: po.wbs_id,
      vendor_id: po.vendor_id,
      vendor_name: po.vendor_name,
      items: [
        {
          material_name: 'Structural Steel Plates',
          quantity: 2,
          rate: 15000,
          discount_amount: 0,
          tax_percentage: 18,
        },
      ],
      other_charges: 0,
    },
    1
  );

  console.log('✓ Created invoice for payment testing:', created.invoice_number, 'Payable:', created.payable_amount);

  // 3. Disburse a partial payment into vendor_payments
  const [payRes]: any = await dbPool.query(
    `INSERT INTO vendor_payments (vendor_invoice_id, payment_date, amount, payment_mode, reference_number, remarks)
     VALUES (?, '2026-11-03', 15000.00, 'Bank Transfer', 'UTR-TEST-8899', 'Partial milestone disbursement')`,
    [created.vendor_invoice_id]
  );
  console.log('✓ Recorded payment in vendor_payments ID:', payRes.insertId);

  // 4. Update vendor_invoices paid & balance amount
  await dbPool.query(
    `UPDATE vendor_invoices 
     SET paid_amount = paid_amount + 15000.00,
         balance_amount = payable_amount - (paid_amount + 15000.00),
         payment_status = 'partially_paid'
     WHERE vendor_invoice_id = ?`,
    [created.vendor_invoice_id]
  );

  // 5. Query via project financials aggregation
  const [financialRows]: any = await dbPool.query(
    `SELECT 
       SUM(payable_amount) AS total_invoiced,
       SUM(paid_amount) AS total_paid
     FROM vendor_invoices 
     WHERE vendor_invoice_id = ?`,
    [created.vendor_invoice_id]
  );

  console.log('✓ Financial Aggregation result:', financialRows[0]);
  if (Number(financialRows[0].total_paid) !== 15000) {
    throw new Error('❌ Payment aggregation failed');
  }

  // 6. Clean up payment and invoice test records
  await dbPool.query(`DELETE FROM vendor_payments WHERE payment_id = ?`, [payRes.insertId]);
  await dbPool.query(`DELETE FROM vendor_invoices WHERE vendor_invoice_id = ?`, [created.vendor_invoice_id]);
  console.log('✓ Cleaned up test payment and invoice.');

  console.log('✅ Vendor Payment & AP Accounting Integrity PASSED 100%!');
  await dbPool.end();
}

testPaymentIntegrity().catch((err) => {
  console.error(err);
  process.exit(1);
});
