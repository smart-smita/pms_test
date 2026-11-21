import { dbPool } from '../config/db';
import { InvoiceService } from '../services/invoice.service';
import { QuotationRepository } from '../repositories/quotation.repository';
import { PlanningRepository } from '../repositories/planning.repository';

async function verifyAutomatedDisciplineInvoicing() {
  console.log('================================================================');
  console.log('🧪 VERIFYING AUTOMATED DISCIPLINE INVOICES PROCESSING');
  console.log('================================================================\n');

  const invoiceService = new InvoiceService();
  const conn = await dbPool.getConnection();

  try {
    // 1. Setup Test Customer & Project
    const [custRows]: any = await conn.query('SELECT customer_id FROM customers LIMIT 1');
    const customerId = custRows[0]?.customer_id || 1;

    const timestamp = Date.now();
    const [projRes]: any = await conn.query(
      `INSERT INTO projects (
        project_code, project_name, customer_id, budget_amount, status, created_at
      ) VALUES (?, ?, ?, ?, 'active', NOW())`,
      [`PRJ-AUTO-${timestamp}`, `Test Auto Invoicing Project ${timestamp}`, customerId, 1000000]
    );
    const projectId = projRes.insertId;

    await conn.query(
      `INSERT INTO project_modules (project_id, module_type) VALUES (?, 'discipline')`,
      [projectId]
    );

    console.log(`✅ Created test discipline project: ID ${projectId}`);

    // 2. Insert Payment Slabs for this Project
    const [s1Res]: any = await conn.query(
      `INSERT INTO payment_slabs (
        project_id, slab_name, percentage, calculated_amount, sort_order, status
      ) VALUES (?, 'Advance Mobilization', 20.00, 200000.00, 1, 'pending')`,
      [projectId]
    );
    const [s2Res]: any = await conn.query(
      `INSERT INTO payment_slabs (
        project_id, slab_name, percentage, calculated_amount, sort_order, status
      ) VALUES (?, '1st Milestone Installation', 40.00, 400000.00, 2, 'pending')`,
      [projectId]
    );
    const [s3Res]: any = await conn.query(
      `INSERT INTO payment_slabs (
        project_id, slab_name, percentage, calculated_amount, sort_order, status
      ) VALUES (?, 'Final Handover & Signoff', 40.00, 400000.00, 3, 'pending')`,
      [projectId]
    );

    const slab1Id = s1Res.insertId;
    const slab2Id = s2Res.insertId;
    const slab3Id = s3Res.insertId;

    console.log(`✅ Created 3 payment slabs: IDs [${slab1Id}, ${slab2Id}, ${slab3Id}] totaling ₹10,00,000`);

    // 3. Test Automatic Milestone Slab Invoices Generation
    console.log('\n--- Step 3: Triggering Automated Invoice Generation ---');
    const createdInvoices = await invoiceService.generateAdvancedInvoices({
      type: 'slab',
      project_id: projectId,
      module_type: 'discipline',
    });

    console.log(`✅ Automated generation created ${createdInvoices.length} invoices.`);

    if (createdInvoices.length !== 3) {
      throw new Error(`Expected 3 invoices generated, got ${createdInvoices.length}`);
    }

    // Verify Invoices in Database
    const [invRows]: any = await conn.query(
      `SELECT invoice_id, invoice_number, slab_id, subtotal_amount, tax_amount, total_amount, status
       FROM invoices WHERE project_id = ? ORDER BY invoice_id ASC`,
      [projectId]
    );

    console.log('\nGenerated Invoice Records:');
    for (const inv of invRows) {
      console.log(`  - ${inv.invoice_number} | Slab ID: ${inv.slab_id} | Subtotal: ₹${inv.subtotal_amount} | Tax: ₹${inv.tax_amount} | Total: ₹${inv.total_amount} | Status: ${inv.status}`);
      if (!inv.invoice_number || inv.invoice_number.trim().length === 0) {
        throw new Error(`Invalid empty invoice number`);
      }
      if (Number(inv.total_amount) <= 0) {
        throw new Error(`Invoice amount must be > 0: ${inv.total_amount}`);
      }
    }

    // 4. Test Idempotency (Calling generation again must not create duplicate invoices)
    console.log('\n--- Step 4: Testing Idempotency (Repeat Generation) ---');
    const repeatInvoices = await invoiceService.generateAdvancedInvoices({
      type: 'slab',
      project_id: projectId,
      module_type: 'discipline',
    });

    const [afterRepeatRows]: any = await conn.query(
      `SELECT COUNT(*) as cnt FROM invoices WHERE project_id = ?`,
      [projectId]
    );

    if (afterRepeatRows[0].cnt === 3) {
      console.log('✅ PASS: Idempotency verified. Invoice count remained exactly 3 (no duplicate invoices created).');
    } else {
      throw new Error(`❌ FAIL: Expected 3 invoices after repeat run, found ${afterRepeatRows[0].cnt}`);
    }

    // 5. Test Slab Invoiced Status Update
    console.log('\n--- Step 5: Testing Slab Invoiced Status ---');
    const [updatedSlabs]: any = await conn.query(
      `SELECT id, slab_name, status, is_invoiced FROM payment_slabs WHERE project_id = ?`,
      [projectId]
    );

    for (const s of updatedSlabs) {
      if (s.is_invoiced !== 1) {
        throw new Error(`Slab ${s.slab_name} is_invoiced is ${s.is_invoiced}, expected 1`);
      }
      console.log(`  - Slab ${s.slab_name}: is_invoiced = 1, status = ${s.status}`);
    }
    console.log('✅ PASS: All slabs marked is_invoiced = 1 and status updated.');

    // Cleanup test records
    await conn.query('DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id = ?)', [projectId]);
    await conn.query('DELETE FROM invoices WHERE project_id = ?', [projectId]);
    await conn.query('DELETE FROM payment_slabs WHERE project_id = ?', [projectId]);
    await conn.query('DELETE FROM project_modules WHERE project_id = ?', [projectId]);
    await conn.query('DELETE FROM projects WHERE project_id = ?', [projectId]);

    console.log('\n================================================================');
    console.log('🎉 ALL AUTOMATED INVOICE GENERATION TESTS PASSED SUCCESSFULLY!');
    console.log('================================================================');
    process.exit(0);
  } catch (err) {
    console.error('Test failed with error:', err);
    process.exit(1);
  } finally {
    conn.release();
  }
}

verifyAutomatedDisciplineInvoicing();
