import mysql from 'mysql2/promise';
import { ReceiptAllocationService } from '../services/receiptAllocation.service';

async function runTest() {
  const conn = await mysql.createConnection({ host: '127.0.0.1', user: 'root', password: '', database: 'gaptm' });
  console.log('==============================================================================');
  console.log('STARTING: Slab-Independent Direct Payment & Allocation Verification');
  console.log('==============================================================================');

  try {
    // 1. Create a fresh test project and 3 slabs
    const uniqueCode = `PRJ-TEST-SLAB-${Date.now().toString().slice(-6)}`;
    const [pRes]: any = await conn.query(`
      INSERT INTO projects (project_name, project_code, customer_id, status)
      VALUES ('Independent Slab Payment Test Project', ?, 6, 'active')
    `, [uniqueCode]);
    const testProjectId = pRes.insertId;

    // 2. Create 3 payment slabs
    const [s1]: any = await conn.query(`
      INSERT INTO payment_slabs (project_id, slab_name, percentage, calculated_amount, paid_amount, status, sort_order)
      VALUES (?, 'Slab 1 - Advance', 40.00, 240000.00, 0.00, 'billed', 1)
    `, [testProjectId]);
    const slab1Id = s1.insertId;

    const [s2]: any = await conn.query(`
      INSERT INTO payment_slabs (project_id, slab_name, percentage, calculated_amount, paid_amount, status, sort_order)
      VALUES (?, 'Slab 2 - Mid Execution', 30.00, 180000.00, 0.00, 'billed', 2)
    `, [testProjectId]);
    const slab2Id = s2.insertId;

    const [s3]: any = await conn.query(`
      INSERT INTO payment_slabs (project_id, slab_name, percentage, calculated_amount, paid_amount, status, sort_order)
      VALUES (?, 'Slab 3 - Final Handover', 30.00, 180000.00, 0.00, 'billed', 3)
    `, [testProjectId]);
    const slab3Id = s3.insertId;

    // 3. Create 3 linked invoices
    const [inv1Res]: any = await conn.query(`
      INSERT INTO invoices (invoice_number, project_id, customer_id, slab_id, currency_id, invoice_date, due_date, subtotal_amount, tax_amount, total_amount, status)
      VALUES (?, ?, 6, ?, 1, CURDATE(), CURDATE(), 240000.00, 0.00, 240000.00, 'approved')
    `, [`TEST-INV-1-${Date.now().toString().slice(-4)}`, testProjectId, slab1Id]);
    const inv1Id = inv1Res.insertId;

    const [inv2Res]: any = await conn.query(`
      INSERT INTO invoices (invoice_number, project_id, customer_id, slab_id, currency_id, invoice_date, due_date, subtotal_amount, tax_amount, total_amount, status)
      VALUES (?, ?, 6, ?, 1, CURDATE(), CURDATE(), 180000.00, 0.00, 180000.00, 'approved')
    `, [`TEST-INV-2-${Date.now().toString().slice(-4)}`, testProjectId, slab2Id]);
    const inv2Id = inv2Res.insertId;

    const [inv3Res]: any = await conn.query(`
      INSERT INTO invoices (invoice_number, project_id, customer_id, slab_id, currency_id, invoice_date, due_date, subtotal_amount, tax_amount, total_amount, status)
      VALUES (?, ?, 6, ?, 1, CURDATE(), CURDATE(), 180000.00, 0.00, 180000.00, 'approved')
    `, [`TEST-INV-3-${Date.now().toString().slice(-4)}`, testProjectId, slab3Id]);
    const inv3Id = inv3Res.insertId;

    console.log(`Initialized Test Project #${testProjectId} with 3 Slabs & Invoices:`);
    console.log(`- Slab 1 (ID: ${slab1Id}, Inv: ${inv1Id}): ₹2,40,000`);
    console.log(`- Slab 2 (ID: ${slab2Id}, Inv: ${inv2Id}): ₹1,80,000`);
    console.log(`- Slab 3 (ID: ${slab3Id}, Inv: ${inv3Id}): ₹1,80,000`);

    // STEP A: Pay for Slab 1 (₹50,000)
    console.log('\n--- Step A: Record payment of ₹50,000 specifically for Slab 1 ---');
    const rcp1 = await ReceiptAllocationService.createReceipt({
      project_id: testProjectId,
      customer_id: 6,
      invoice_id: inv1Id,
      slab_id: slab1Id,
      allocation_method: 'direct_invoice',
      total_amount_received: 50000,
      payment_mode: 'NEFT/RTGS',
      remarks: 'Payment towards Slab 1',
    });

    // Check balances after Step A
    const [slabsA]: any = await conn.query(`SELECT id, slab_name, paid_amount, status FROM payment_slabs WHERE id IN (?, ?, ?) ORDER BY sort_order`, [slab1Id, slab2Id, slab3Id]);
    console.log('Balances after Step A:');
    slabsA.forEach((s: any) => console.log(`  ${s.slab_name}: Paid = ₹${s.paid_amount}`));
    if (Number(slabsA[0].paid_amount) !== 50000) throw new Error(`Slab 1 should have ₹50000, got ${slabsA[0].paid_amount}`);
    if (Number(slabsA[1].paid_amount) !== 0) throw new Error(`Slab 2 should have ₹0, got ${slabsA[1].paid_amount}`);
    if (Number(slabsA[2].paid_amount) !== 0) throw new Error(`Slab 3 should have ₹0, got ${slabsA[2].paid_amount}`);
    console.log('✅ [PASS] Step A: Slab 1 paid ₹50,000, Slab 2 and 3 remained ₹0');

    // STEP B: Next pay specifically for Slab 3 (₹70,000) - MUST NOT ADD TO SLAB 1 OR SLAB 2
    console.log('\n--- Step B: Record payment of ₹70,000 specifically for Slab 3 (Targeted) ---');
    const rcp2 = await ReceiptAllocationService.createReceipt({
      project_id: testProjectId,
      customer_id: 6,
      invoice_id: inv3Id,
      slab_id: slab3Id,
      allocation_method: 'direct_invoice',
      total_amount_received: 70000,
      payment_mode: 'UPI',
      remarks: 'Payment towards Slab 3',
    });

    // Check balances after Step B
    const [slabsB]: any = await conn.query(`SELECT id, slab_name, paid_amount, status FROM payment_slabs WHERE id IN (?, ?, ?) ORDER BY sort_order`, [slab1Id, slab2Id, slab3Id]);
    console.log('Balances after Step B:');
    slabsB.forEach((s: any) => console.log(`  ${s.slab_name}: Paid = ₹${s.paid_amount}`));
    if (Number(slabsB[0].paid_amount) !== 50000) throw new Error(`Slab 1 should remain ₹50000, got ${slabsB[0].paid_amount}`);
    if (Number(slabsB[1].paid_amount) !== 0) throw new Error(`Slab 2 should remain ₹0, got ${slabsB[1].paid_amount}`);
    if (Number(slabsB[2].paid_amount) !== 70000) throw new Error(`Slab 3 should have ₹70000, got ${slabsB[2].paid_amount}`);
    console.log('✅ [PASS] Step B: Slab 3 received ₹70,000, Slab 1 and Slab 2 were NOT modified!');

    // Check invoice statuses
    const [invsB]: any = await conn.query(`SELECT invoice_id, invoice_number, status FROM invoices WHERE invoice_id IN (?, ?, ?)`, [inv1Id, inv2Id, inv3Id]);
    console.log('Invoices after Step B:');
    invsB.forEach((i: any) => console.log(`  ${i.invoice_number}: Status = ${i.status}`));
    if (invsB.find((i: any) => i.invoice_id === inv1Id).status !== 'partially_paid') throw new Error('Invoice 1 should be partially_paid');
    if (invsB.find((i: any) => i.invoice_id === inv2Id).status !== 'approved') throw new Error('Invoice 2 should remain approved');
    if (invsB.find((i: any) => i.invoice_id === inv3Id).status !== 'partially_paid') throw new Error('Invoice 3 should be partially_paid');
    console.log('✅ [PASS] Invoices status properly isolated per slab!');

    // Clean up test data
    await conn.query(`DELETE FROM receipt_allocations WHERE receipt_id IN (?, ?)`, [rcp1.receipt_id, rcp2.receipt_id]);
    await conn.query(`DELETE FROM customer_receipt_vouchers WHERE receipt_id IN (?, ?)`, [rcp1.receipt_id, rcp2.receipt_id]);
    await conn.query(`DELETE FROM invoices WHERE invoice_id IN (?, ?, ?)`, [inv1Id, inv2Id, inv3Id]);
    await conn.query(`DELETE FROM payment_slabs WHERE id IN (?, ?, ?)`, [slab1Id, slab2Id, slab3Id]);
    await conn.query(`DELETE FROM projects WHERE project_id = ?`, [testProjectId]);
    console.log('\n🧹 Cleaned up test project and allocations.');

    console.log('\n==============================================================================');
    console.log('ALL INDEPENDENT SLAB PAYMENT CHECKS PASSED PERFECTLY! 🎯');
    console.log('==============================================================================');
  } finally {
    await conn.end();
  }
}

runTest().catch((e) => {
  console.error('TEST FAILED:', e);
  process.exit(1);
});
