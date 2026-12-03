import assert from 'assert';
import { dbPool } from '../config/db';
import { QuotationVendorBillingRepository } from '../repositories/quotationVendorBilling.repository';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';

async function run() {
  console.log('--- E2E: Quotation-Wise Vendor Slab Invoices, Receipts & P&L ---');

  // Find an existing quotation with payment slabs and a project
  const [qRows]: any = await dbPool.query(
    `SELECT q.quotation_id, q.quotation_code, q.project_id, q.total_amount
     FROM quotations q
     JOIN payment_slabs ps ON ps.quotation_id = q.quotation_id AND (ps.is_deleted = 0 OR ps.is_deleted IS NULL)
     WHERE q.is_deleted = 0 AND q.project_id IS NOT NULL
     GROUP BY q.quotation_id
     HAVING COUNT(ps.id) >= 1
     ORDER BY q.quotation_id DESC
     LIMIT 1`
  );

  if (!qRows.length) {
    throw new Error('No quotation with payment_slabs found in DB for E2E test');
  }
  const q = qRows[0];
  console.log(`Using Quotation ${q.quotation_code} (ID: ${q.quotation_id}, Project: ${q.project_id}, Total: ${q.total_amount})`);

  // Snapshot customer-side counts before test to guarantee strict separation
  const [custInvBefore]: any = await dbPool.query(`SELECT COUNT(*) AS cnt FROM invoices WHERE project_id = ?`, [q.project_id]);
  const [custRcpBefore]: any = await dbPool.query(`SELECT COUNT(*) AS cnt FROM customer_receipt_vouchers WHERE project_id = ?`, [q.project_id]);

  // 1. Fetch vendor slabs
  const billingBefore = await QuotationVendorBillingRepository.getQuotationVendorBilling(q.quotation_id);
  assert(billingBefore.slabs.length >= 1, 'Expected at least 1 payment slab');

  // Find a slab without an invoice yet (or create a temp test slab if all invoiced)
  let targetSlab = billingBefore.slabs.find((s: any) => !s.invoice);
  let createdTempSlabId: number | null = null;
  if (!targetSlab) {
    const [insSlab]: any = await dbPool.query(
      `INSERT INTO payment_slabs (project_id, quotation_id, scope_type, slab_name, percentage, calculated_amount, sort_order, is_deleted)
       VALUES (?, ?, 'vendor_quotation', 'E2E Temp Slab', 10.00, 1000.00, 99, 0)`,
      [q.project_id, q.quotation_id]
    );
    createdTempSlabId = insSlab.insertId;
    const reloaded = await QuotationVendorBillingRepository.getQuotationVendorBilling(q.quotation_id);
    targetSlab = reloaded.slabs.find((s: any) => s.id === createdTempSlabId);
  }
  assert(targetSlab, 'Target slab must exist');

  let createdInvId: number | null = null;
  const createdPayIds: number[] = [];

  try {
    // 2. Generate Vendor Slab Invoice
    const inv = await QuotationVendorBillingRepository.generateVendorSlabInvoice(q.quotation_id, targetSlab.id, {
      invoice_date: new Date().toISOString().slice(0, 10),
      notes: 'E2E Test Slab Invoice',
    });
    createdInvId = inv.vendor_invoice_id;
    assert(inv.invoice_number.startsWith('VINV/'), 'Invoice number must start with VINV/');
    console.log(`Generated Vendor Invoice: ${inv.invoice_number} (Payable: ${inv.payable_amount})`);

    // 3. Verify duplicate slab invoice prevention
    let dupBlocked = false;
    try {
      await QuotationVendorBillingRepository.generateVendorSlabInvoice(q.quotation_id, targetSlab.id, {});
    } catch (err: any) {
      dupBlocked = err.statusCode === 409;
    }
    assert(dupBlocked, 'Duplicate invoice for same slab must return 409');

    // 4. Record partial payment
    const payable = Number(inv.payable_amount);
    const partialAmt = Math.round((payable * 0.4) * 100) / 100;
    const remAmt = Math.round((payable - partialAmt) * 100) / 100;

    const p1 = await QuotationVendorBillingRepository.recordVendorInvoicePayment(inv.vendor_invoice_id, {
      amount: partialAmt,
      payment_mode: 'Bank Transfer',
      reference_number: 'E2E-REF-1',
    });
    createdPayIds.push(p1.payment_id);
    assert.strictEqual(p1.payment_status, 'partially_paid', 'Status must be partially_paid');
    assert(p1.receipt_number.startsWith('VRCP/'), 'Receipt number must start with VRCP/');
    console.log(`Recorded Partial Payment: ${p1.receipt_number} (${partialAmt}), Remaining: ${p1.remaining_balance}`);

    // 5. Record remaining payment
    const p2 = await QuotationVendorBillingRepository.recordVendorInvoicePayment(inv.vendor_invoice_id, {
      amount: remAmt,
      payment_mode: 'Cheque',
      reference_number: 'E2E-REF-2',
    });
    createdPayIds.push(p2.payment_id);
    assert.strictEqual(p2.payment_status, 'paid', 'Status must be paid after full settlement');
    assert(p2.remaining_balance <= 0.01, 'Remaining balance must be 0');
    console.log(`Recorded Final Payment: ${p2.receipt_number} (${remAmt}), Status: ${p2.payment_status}`);

    // 6. Verify PDF data loaders
    const invPdfData = await QuotationVendorBillingRepository.getVendorInvoiceForPdf(inv.vendor_invoice_id);
    const rcpPdfData = await QuotationVendorBillingRepository.getVendorReceiptForPdf(p1.payment_id);
    assert(invPdfData && invPdfData.invoice_number === inv.invoice_number, 'Invoice PDF data loaded');
    assert(rcpPdfData && rcpPdfData.receipt_number === p1.receipt_number, 'Receipt PDF data loaded');

    // 7. Verify exact Vendor-Side P&L & Consolidated P&L
    const fin = await WorkspaceBillingService.getQuotationWorkspaceFinancials(q.quotation_id);
    assert(fin.vendor_pnl, 'vendor_pnl must be present');
    assert(fin.consolidated_project_pnl, 'consolidated_project_pnl must be present');
    assert(fin.vendor_reconciliation, 'vendor_reconciliation must be present');
    const expectedProfit = Math.round((fin.vendor_pnl.total_approved_contract_value - fin.vendor_pnl.total_actual_execution_cost) * 100) / 100;
    assert(Math.abs(fin.vendor_pnl.gross_profit - expectedProfit) <= 0.01, 'Gross profit must equal Approved Contract Value - Actual Execution Cost');
    console.log(`Verified Vendor P&L: Contract=${fin.vendor_pnl.total_approved_contract_value}, ActualCost=${fin.vendor_pnl.total_actual_execution_cost}, Profit=${fin.vendor_pnl.gross_profit} (${fin.vendor_pnl.profit_margin_percent}%)`);

    // 8. Verify strict separation: Customer-side tables unchanged
    const [custInvAfter]: any = await dbPool.query(`SELECT COUNT(*) AS cnt FROM invoices WHERE project_id = ?`, [q.project_id]);
    const [custRcpAfter]: any = await dbPool.query(`SELECT COUNT(*) AS cnt FROM customer_receipt_vouchers WHERE project_id = ?`, [q.project_id]);
    assert.strictEqual(custInvAfter[0].cnt, custInvBefore[0].cnt, 'Customer invoices must remain untouched');
    assert.strictEqual(custRcpAfter[0].cnt, custRcpBefore[0].cnt, 'Customer receipts must remain untouched');
    console.log('Verified strict separation: Customer invoices & receipts unchanged.');
  } finally {
    // Cleanup test records
    if (createdPayIds.length > 0) {
      await dbPool.query(`DELETE FROM vendor_payments WHERE payment_id IN (${createdPayIds.map(() => '?').join(',')})`, createdPayIds);
    }
    if (createdInvId) {
      await dbPool.query(`DELETE FROM vendor_invoices WHERE vendor_invoice_id = ?`, [createdInvId]);
    }
    if (createdTempSlabId) {
      await dbPool.query(`DELETE FROM payment_slabs WHERE id = ?`, [createdTempSlabId]);
    } else if (targetSlab) {
      await dbPool.query(`UPDATE payment_slabs SET vendor_paid_amount = 0, vendor_paid_at = NULL, vendor_payment_ref = NULL WHERE id = ?`, [targetSlab.id]);
    }
    await dbPool.end();
  }

  console.log('✅ E2E TEST PASSED');
}

run().catch((err) => {
  console.error('❌ E2E TEST FAILED:', err);
  process.exit(1);
});

