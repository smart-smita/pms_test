import { dbPool } from '../config/db';

async function run() {
  const conn = await dbPool.getConnection();
  try {
    const [projRows]: any = await conn.query(`SELECT project_id FROM projects WHERE project_code = 'PRJ-DEMO-UAE-01' LIMIT 1`);
    const projectId = projRows[0]?.project_id || 242;
    const [taskRows]: any = await conn.query(`SELECT task_id FROM tasks WHERE project_id = ? LIMIT 1`, [projectId]);
    const taskId = taskRows[0]?.task_id || null;
    const [matRows]: any = await conn.query(`SELECT material_id FROM materials ORDER BY material_id ASC LIMIT 1`);
    const materialId = matRows[0]?.material_id || 1;
    const storeId = 1;

    const txns = [
      { txn_type: 'grn_receipt', qty_in: 500, qty_out: 0, rate: 25.0, ref_type: 'grn', ref_id: 9001, remarks: 'Demo GRN Receipt (+500)' },
      { txn_type: 'issue', qty_in: 0, qty_out: 120, rate: 25.0, ref_type: 'material_issue', ref_id: 9001, remarks: 'Demo Material Issue to Task (-120)' },
      { txn_type: 'consumption', qty_in: 0, qty_out: 100, rate: 25.0, ref_type: 'material_consumption', ref_id: 9001, remarks: 'Demo Material Consumption (-100)' },
      { txn_type: 'return', qty_in: 20, qty_out: 0, rate: 25.0, ref_type: 'material_return', ref_id: 9001, remarks: 'Demo Material Return to Store (+20)' },
    ];

    for (const t of txns) {
      await conn.query(
        `INSERT IGNORE INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, ref_type, ref_id, project_id, task_id, remarks)
         VALUES (?, ?, ?, ?, ?, ?, CURDATE(), ?, ?, ?, ?, ?)`,
        [materialId, storeId, t.txn_type, t.qty_in, t.qty_out, t.rate, t.ref_type, t.ref_id, projectId, taskId, t.remarks]
      );
    }

    const [bal]: any = await conn.query(
      `SELECT COALESCE(SUM(qty_in), 0) - COALESCE(SUM(qty_out), 0) AS on_hand FROM stock_ledger WHERE material_id = ? AND store_id = ?`,
      [materialId, storeId]
    );
    console.log('✅ Materials Flow Seeded:', { materialId, storeId, projectId, taskId, onHandStock: bal[0]?.on_hand });
  } finally {
    conn.release();
    await dbPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Failed:', err);
  process.exit(1);
});

