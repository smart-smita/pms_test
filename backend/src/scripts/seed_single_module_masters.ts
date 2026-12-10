import { dbPool } from '../config/db';

async function run() {
  const conn = await dbPool.getConnection();
  try {
    // 1. Labour Master (Reuse existing or create)
    const [labRows]: any = await conn.query(`SELECT labour_id FROM labours ORDER BY labour_id ASC LIMIT 1`);
    const labourId = labRows[0]?.labour_id || null;

    // 2. Material Master + Warehouse + Stock In (Single Demo Entry)
    const [matRows]: any = await conn.query(`SELECT material_id FROM materials ORDER BY material_id ASC LIMIT 1`);
    const materialId = matRows[0]?.material_id || 1;

    const [whRows]: any = await conn.query(`SELECT store_id FROM stores WHERE store_code = 'WH-DEMO-01' LIMIT 1`).catch(() => [[]]);
    let storeId = whRows[0]?.store_id || 1;
    if (!whRows.length) {
      const [insWh]: any = await conn.query(
        `INSERT INTO stores (store_code, store_name, location, status)
         VALUES ('WH-DEMO-01', 'Main Site Warehouse (Demo)', 'Dubai', 'active')`
      ).catch(() => [{ insertId: 1 }]);
      storeId = insWh.insertId || 1;
    }

    const [slCheck]: any = await conn.query(
      `SELECT ledger_id FROM stock_ledger WHERE material_id = ? AND store_id = ? LIMIT 1`,
      [materialId, storeId]
    ).catch(() => [[]]);
    if (!slCheck.length) {
      await conn.query(
        `INSERT INTO stock_ledger (material_id, store_id, txn_type, qty_in, qty_out, rate, txn_date, ref_type, ref_id, remarks)
         VALUES (?, ?, 'opening', 500, 0, 25.00, CURDATE(), 'demo_opening', 1, 'Demo opening stock inward (500 Bags)')`,
        [materialId, storeId]
      );
    }

    // 3. Discipline Master (Single Demo Entry)
    const [discRows]: any = await conn.query(`SELECT id FROM work_breakdown_structures WHERE wbs_code = 'DSP-DEMO-01' LIMIT 1`);
    let discId = discRows[0]?.id;
    if (!discId) {
      const [insD]: any = await conn.query(
        `INSERT INTO work_breakdown_structures (wbs_code, wbs_name, description, status)
         VALUES ('DSP-DEMO-01', 'Civil & Structural Works (Demo)', 'Demo discipline master', 1)`
      );
      discId = insD.insertId;
    }

    console.log('✅ Single Demo Masters Ready:', { labourId, materialId, storeId, discId, stockInQty: 500 });
  } finally {
    conn.release();
    await dbPool.end();
  }
}

run().catch((err) => {
  console.error('❌ Failed:', err);
  process.exit(1);
});
