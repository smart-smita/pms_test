import { dbPool } from '../config/db';
import { ReceiptAllocationService } from '../services/receiptAllocation.service';

async function runPhase6Tests() {
  console.log('--- Starting Phase 6 Receipt Allocation Tests ---');

  const conn = await dbPool.getConnection();
  try {
    // 1. Create a dummy test project and customer
    const testCode = `P6-${Date.now()}`;
    const [custRes]: any = await conn.query(
      `INSERT INTO customers (customer_name, customer_code, email, contact_number) VALUES ('Phase6 Test Customer', ?, 'phase6@test.com', '9999988888')`,
      [testCode]
    );
    const customerId = custRes.insertId;

    const [projRes]: any = await conn.query(
      `INSERT INTO projects (project_name, project_code, customer_id, budget_amount, status)
       VALUES ('Phase6 Test Project', ?, ?, 1000.00, 'active')`,
      [testCode, customerId]
    );
    const projectId = projRes.insertId;

    // 2. Create 2 test payment slabs of 100 each
    const [s1Res]: any = await conn.query(
      `INSERT INTO payment_slabs (project_id, slab_name, percentage, calculated_amount, paid_amount, sort_order, status)
       VALUES (?, 'Slab 1 (Milestone 1)', 50.00, 100.00, 0.00, 1, 'ready_to_bill')`,
      [projectId]
    );
    const slab1Id = s1Res.insertId;

    const [s2Res]: any = await conn.query(
      `INSERT INTO payment_slabs (project_id, slab_name, percentage, calculated_amount, paid_amount, sort_order, status)
       VALUES (?, 'Slab 2 (Milestone 2)', 50.00, 100.00, 0.00, 2, 'ready_to_bill')`,
      [projectId]
    );
    const slab2Id = s2Res.insertId;

    console.log(`Created test slabs: Slab 1 (${slab1Id}) = 100, Slab 2 (${slab2Id}) = 100`);

    // 3. Receipt 1 of 80 (FIFO)
    console.log('Testing Receipt 1 of 80...');
    const r1 = await ReceiptAllocationService.createReceipt({
      project_id: projectId,
      customer_id: customerId,
      total_amount_received: 80.00,
      allocation_method: 'fifo',
      remarks: 'First partial payment',
    });

    console.log(`Receipt 1 created: ${r1.receipt_number}, allocated: ${r1.allocated_amount}, unallocated: ${r1.unallocated_amount}`);
    if (Number(r1.allocated_amount) !== 80 || Number(r1.unallocated_amount) !== 0) {
      throw new Error(`Receipt 1 balance mismatch: allocated ${r1.allocated_amount}, unallocated ${r1.unallocated_amount}`);
    }

    const [s1AfterR1]: any = await conn.query(`SELECT paid_amount, status FROM payment_slabs WHERE id = ?`, [slab1Id]);
    console.log(`Slab 1 after R1: paid = ${s1AfterR1[0].paid_amount}`);
    if (Number(s1AfterR1[0].paid_amount) !== 80) {
      throw new Error(`Slab 1 should have 80 paid, got ${s1AfterR1[0].paid_amount}`);
    }

    // 4. Receipt 2 of 70 (FIFO)
    console.log('Testing Receipt 2 of 70...');
    const r2 = await ReceiptAllocationService.createReceipt({
      project_id: projectId,
      customer_id: customerId,
      total_amount_received: 70.00,
      allocation_method: 'fifo',
      remarks: 'Second payment crossing slab boundary',
    });

    console.log(`Receipt 2 created: ${r2.receipt_number}, allocated: ${r2.allocated_amount}, unallocated: ${r2.unallocated_amount}`);
    if (Number(r2.allocated_amount) !== 70 || Number(r2.unallocated_amount) !== 0) {
      throw new Error(`Receipt 2 balance mismatch: allocated ${r2.allocated_amount}`);
    }

    const [s1AfterR2]: any = await conn.query(`SELECT paid_amount, status FROM payment_slabs WHERE id = ?`, [slab1Id]);
    const [s2AfterR2]: any = await conn.query(`SELECT paid_amount, status FROM payment_slabs WHERE id = ?`, [slab2Id]);

    console.log(`Slab 1 after R2: paid = ${s1AfterR2[0].paid_amount}, status = ${s1AfterR2[0].status}`);
    console.log(`Slab 2 after R2: paid = ${s2AfterR2[0].paid_amount}, status = ${s2AfterR2[0].status}`);

    // Verification of Scenario 10:
    // Slab 1 must be 100 paid (due 0), Slab 2 must be 50 paid (due 50)
    if (Number(s1AfterR2[0].paid_amount) !== 100 || s1AfterR2[0].status !== 'paid') {
      throw new Error(`Scenario 10 Failed: Slab 1 expected 100 paid, got ${s1AfterR2[0].paid_amount}`);
    }
    if (Number(s2AfterR2[0].paid_amount) !== 50) {
      throw new Error(`Scenario 10 Failed: Slab 2 expected 50 paid, got ${s2AfterR2[0].paid_amount}`);
    }
    console.log('✅ Scenario 10 Verified: Slab 1 paid 100/due 0, Slab 2 paid 50/due 50!');

    // 5. Test Cancellation & Reversal
    console.log('Testing Receipt Cancellation & Ledger Reversal for Receipt 2...');
    const cancelledR2 = await ReceiptAllocationService.cancelReceipt(r2.receipt_id, 'Testing rollback', 1);
    console.log(`Receipt 2 cancelled status: is_cancelled = ${cancelledR2.is_cancelled}`);

    const [s1AfterCancel]: any = await conn.query(`SELECT paid_amount FROM payment_slabs WHERE id = ?`, [slab1Id]);
    const [s2AfterCancel]: any = await conn.query(`SELECT paid_amount FROM payment_slabs WHERE id = ?`, [slab2Id]);

    console.log(`Slab 1 after cancel R2: paid = ${s1AfterCancel[0].paid_amount}`);
    console.log(`Slab 2 after cancel R2: paid = ${s2AfterCancel[0].paid_amount}`);

    if (Number(s1AfterCancel[0].paid_amount) !== 80 || Number(s2AfterCancel[0].paid_amount) !== 0) {
      throw new Error(`Cancellation Reversal Failed: Slab 1 should be 80, Slab 2 should be 0`);
    }
    console.log('✅ Cancellation Reversal Verified: Slab balances restored safely!');

    // Clean up test data
    await conn.query(`DELETE FROM receipt_allocations WHERE receipt_id IN (?, ?)`, [r1.receipt_id, r2.receipt_id]);
    await conn.query(`DELETE FROM financial_transaction_history WHERE project_id = ?`, [projectId]);
    await conn.query(`DELETE FROM customer_receipt_vouchers WHERE receipt_id IN (?, ?)`, [r1.receipt_id, r2.receipt_id]);
    await conn.query(`DELETE FROM payment_slabs WHERE id IN (?, ?)`, [slab1Id, slab2Id]);
    await conn.query(`DELETE FROM projects WHERE project_id = ?`, [projectId]);
    await conn.query(`DELETE FROM customers WHERE customer_id = ?`, [customerId]);

    console.log('✨ All Phase 6 Receipt Allocation Tests Passed Successfully!');
  } finally {
    conn.release();
    await dbPool.end();
  }
}

runPhase6Tests().catch((err) => {
  console.error('Phase 6 Test Failed:', err);
  process.exit(1);
});
