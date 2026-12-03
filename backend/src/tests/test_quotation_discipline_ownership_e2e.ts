import assert from 'assert';
import { dbPool } from '../config/db';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';

async function run() {
  console.log('🧪 Running Quotation-Wise Discipline & Task Ownership E2E Test...');
  const [projRows]: any = await dbPool.query(`SELECT project_id, customer_id FROM projects LIMIT 1`);
  assert.ok(projRows.length > 0, 'At least 1 project must exist');
  const projectId = projRows[0].project_id;
  const customerId = projRows[0].customer_id || 1;

  const createdQuotationIds: number[] = [];
  const createdWbsIds: number[] = [];

  try {
    // 1. Create 3 quotations on the same project
    for (let i = 1; i <= 3; i++) {
      const [qRes]: any = await dbPool.query(
        `INSERT INTO quotations (quotation_code, quotation_date, project_id, customer_id, currency_id, subtotal_amount, tax_percentage, tax_amount, total_amount, status, quotation_type)
         VALUES (?, CURDATE(), ?, ?, 1, 10000, 5, 500, 10500, 'approved', 'discipline')`,
        [`TEST-QT-${Date.now()}-${i}`, projectId, customerId]
      );
      createdQuotationIds.push(qRes.insertId);
    }
    const [qt1, qt2, qt3] = createdQuotationIds;

    // 2. Add disciplines (including same name "Civil Works" on QT-1 and QT-2)
    const d1 = await WorkspaceBillingService.addQuotationDiscipline(qt1, { discipline_name: 'Architectural Design', amount: 5000, planned_hours: 40 });
    const d1b = await WorkspaceBillingService.addQuotationDiscipline(qt1, { discipline_name: 'Civil Works', amount: 5000, planned_hours: 50 });
    const d2 = await WorkspaceBillingService.addQuotationDiscipline(qt2, { discipline_name: 'Civil Works', amount: 8000, planned_hours: 60 });
    const d3 = await WorkspaceBillingService.addQuotationDiscipline(qt3, { discipline_name: 'Plumbing Works', amount: 10000, planned_hours: 30 });
    [d1, d1b, d2, d3].forEach((d) => { if (d.wbs_id) createdWbsIds.push(d.wbs_id); });

    // 3. Add tasks scoped to each quotation's discipline
    await WorkspaceBillingService.addTaskToQuotationDiscipline(qt1, d1.id, { task_name: 'QT1 Concept Layout', estimated_hours: 20 });
    await WorkspaceBillingService.addTaskToQuotationDiscipline(qt1, d1b.id, { task_name: 'QT1 Civil Footing', estimated_hours: 30 });
    await WorkspaceBillingService.addTaskToQuotationDiscipline(qt2, d2.id, { task_name: 'QT2 Civil Slab', estimated_hours: 45 });
    await WorkspaceBillingService.addTaskToQuotationDiscipline(qt3, d3.id, { task_name: 'QT3 Piping', estimated_hours: 15 });

    // 4. Verify strict isolation per quotation
    const p1 = await WorkspaceBillingService.getQuotationDisciplinesProgress(qt1);
    const p2 = await WorkspaceBillingService.getQuotationDisciplinesProgress(qt2);
    const p3 = await WorkspaceBillingService.getQuotationDisciplinesProgress(qt3);

    assert.strictEqual(p1.disciplines.length, 2, 'QT1 must have 2 disciplines');
    assert.strictEqual(p2.disciplines.length, 1, 'QT2 must have 1 discipline');
    assert.strictEqual(p3.disciplines.length, 1, 'QT3 must have 1 discipline');

    assert.strictEqual(p1.disciplines[1].tasks[0].task_name, 'QT1 Civil Footing');
    assert.strictEqual(p2.disciplines[0].tasks[0].task_name, 'QT2 Civil Slab');
    assert.strictEqual(p3.disciplines[0].tasks[0].task_name, 'QT3 Piping');

    // 5. Verify cross-quotation guard
    let blocked = false;
    try {
      await WorkspaceBillingService.addTaskToQuotationDiscipline(qt2, d1.id, { task_name: 'Should Fail' });
    } catch {
      blocked = true;
    }
    assert.ok(blocked, 'Adding task to discipline from another quotation must be rejected');

    // 6. Edit QT1 discipline and verify QT2 is untouched
    await WorkspaceBillingService.updateQuotationDiscipline(qt1, d1b.id, { discipline_name: 'Civil Works Revised', amount: 6500 });
    const p2After = await WorkspaceBillingService.getQuotationDisciplinesProgress(qt2);
    assert.strictEqual(p2After.disciplines[0].discipline_name, 'Civil Works');
    assert.strictEqual(Number(p2After.disciplines[0].planned_cost), 8000);

    console.log('✅ All Quotation-Wise Discipline & Task Isolation E2E tests PASSED!');
  } finally {
    if (createdQuotationIds.length > 0) {
      await dbPool.query(`DELETE FROM tasks WHERE quotation_id IN (?)`, [createdQuotationIds]).catch(() => {});
      await dbPool.query(`DELETE FROM quotation_disciplines WHERE quotation_id IN (?)`, [createdQuotationIds]).catch(() => {});
      await dbPool.query(`DELETE FROM quotations WHERE quotation_id IN (?)`, [createdQuotationIds]).catch(() => {});
    }
    if (createdWbsIds.length > 0) {
      await dbPool.query(`DELETE FROM project_wbs WHERE id IN (?)`, [createdWbsIds]).catch(() => {});
    }
    await dbPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
