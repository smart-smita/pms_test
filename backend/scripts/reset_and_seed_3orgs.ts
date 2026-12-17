import { dbPool } from '../src/config/db';
import { StockService } from '../src/services/stock.service';

async function run() {
  const stockService = new StockService();

  // 1. Safe transactional reset (preserving schema_migrations, company_profiles, employees, roles, permissions, masters)
  await dbPool.execute('SET FOREIGN_KEY_CHECKS = 0');
  for (const tbl of ['stock_ledger', 'invoices', 'tasks', 'project_wbs', 'planning', 'quotations', 'projects', 'customers', 'vendors']) {
    await dbPool.execute(`DELETE FROM ${tbl}`);
  }
  await dbPool.execute('SET FOREIGN_KEY_CHECKS = 1');

  // 2. Pick 3 active organizations (prioritizing company_id = 16 / Alpha)
  const [orgs]: any = await dbPool.execute(
    `SELECT profile_id, company_name, org_code, org_slug
     FROM company_profiles
     WHERE status = 'active'
     ORDER BY (profile_id = 16) DESC, profile_id ASC
     LIMIT 3`
  );

  const hasCol = async (table: string, col: string) => {
    const [r]: any = await dbPool.execute(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, col]
    );
    return Number(r[0]?.cnt || 0) > 0;
  };

  const hasVendCo = await hasCol('vendors', 'company_id');
  const hasMatCo = await hasCol('materials', 'company_id');
  const hasStoreCo = await hasCol('stores', 'company_id');
  const hasProjMod = await hasCol('projects', 'module_type');

  const results: any[] = [];

  for (const org of orgs) {
    const cid = org.profile_id;
    const tag = `ORG${cid}`;

    const [empRows]: any = await dbPool.execute(
      `SELECT employee_id, employee_code, email FROM employees WHERE company_id = ? AND is_deleted = 0 LIMIT 1`,
      [cid]
    );
    const adminId = empRows[0]?.employee_id || 1;

    // Customer
    await dbPool.execute(
      `INSERT INTO customers (company_id, customer_code, customer_name, email, status, created_by)
       VALUES (?, ?, ?, ?, 'active', ?)`,
      [cid, `CUST-${tag}-001`, `${org.company_name} Client`, `client.${cid}@demo.test`, adminId]
    );
    const [custR]: any = await dbPool.execute(`SELECT LAST_INSERT_ID() AS id`);
    const customerId = custR[0].id;

    // Vendor
    if (hasVendCo) {
      await dbPool.execute(
        `INSERT INTO vendors (company_id, vendor_code, vendor_name, email, status)
         VALUES (?, ?, ?, ?, 'active')`,
        [cid, `VEND-${tag}-001`, `${org.company_name} Suppliers`, `vendor.${cid}@demo.test`]
      );
    } else {
      await dbPool.execute(
        `INSERT INTO vendors (vendor_code, vendor_name, email, status)
         VALUES (?, ?, ?, 'active')`,
        [`VEND-${tag}-001`, `${org.company_name} Suppliers`, `vendor.${cid}@demo.test`]
      );
    }
    const [vendR]: any = await dbPool.execute(`SELECT LAST_INSERT_ID() AS id`);
    const vendorId = vendR[0].id;

    // Material
    if (hasMatCo) {
      await dbPool.execute(
        `INSERT IGNORE INTO materials (company_id, material_code, material_name, unit, purchase_rate, billing_rate)
         VALUES (?, ?, ?, 'Bags', 380.00, 450.00)`,
        [cid, `MAT-${tag}-CEM`, `OPC 53 Cement (${tag})`]
      );
    } else {
      await dbPool.execute(
        `INSERT IGNORE INTO materials (material_code, material_name, unit, purchase_rate, billing_rate)
         VALUES (?, ?, 'Bags', 380.00, 450.00)`,
        [`MAT-${tag}-CEM`, `OPC 53 Cement (${tag})`]
      );
    }
    const [matR]: any = await dbPool.execute(`SELECT material_id FROM materials WHERE material_code = ? LIMIT 1`, [`MAT-${tag}-CEM`]);
    const materialId = matR[0].material_id;

    // Warehouse
    if (hasStoreCo) {
      await dbPool.execute(
        `INSERT IGNORE INTO stores (company_id, store_code, store_name, location)
         VALUES (?, ?, ?, 'Main Site Yard')`,
        [cid, `WH-${tag}-MAIN`, `${org.company_name} Warehouse`]
      );
    } else {
      await dbPool.execute(
        `INSERT IGNORE INTO stores (store_code, store_name, location)
         VALUES (?, ?, 'Main Site Yard')`,
        [`WH-${tag}-MAIN`, `${org.company_name} Warehouse`]
      );
    }
    const [storeR]: any = await dbPool.execute(`SELECT store_id FROM stores WHERE store_code = ? LIMIT 1`, [`WH-${tag}-MAIN`]);
    const storeId = storeR[0].store_id;

    // Project
    if (hasProjMod) {
      await dbPool.execute(
        `INSERT INTO projects (company_id, customer_id, project_code, project_name, status, module_type)
         VALUES (?, ?, ?, ?, 'active', 'materials')`,
        [cid, customerId, `PRJ-${tag}-MAT`, `${org.company_name} Materials Project`]
      );
    } else {
      await dbPool.execute(
        `INSERT INTO projects (company_id, customer_id, project_code, project_name, status)
         VALUES (?, ?, ?, ?, 'active')`,
        [cid, customerId, `PRJ-${tag}-MAT`, `${org.company_name} Materials Project`]
      );
    }
    const [prjR]: any = await dbPool.execute(`SELECT LAST_INSERT_ID() AS id`);
    const projectId = prjR[0].id;

    // Quotation
    await dbPool.execute(
      `INSERT INTO quotations (company_id, customer_id, project_id, quotation_code, quotation_date, quotation_type, total_amount, status)
       VALUES (?, ?, ?, ?, CURDATE(), 'materials', 38000.00, 'approved')`,
      [cid, customerId, projectId, `QT-${tag}-MAT`]
    );

    // Discipline & Task
    await dbPool.execute(
      `INSERT IGNORE INTO project_wbs (project_id, wbs_code, wbs_name, wbs_type, status)
       VALUES (?, ?, 'Civil & Structural Materials', 'materials', 'in_progress')`,
      [projectId, `WBS-${tag}-MAT`]
    );
    const [wbsR]: any = await dbPool.execute(
      `SELECT wbs_id FROM project_wbs WHERE project_id = ? AND wbs_code = ? LIMIT 1`,
      [projectId, `WBS-${tag}-MAT`]
    );
    const wbsId = wbsR[0]?.wbs_id || 1;

    await dbPool.execute(
      `INSERT INTO tasks (project_id, wbs_id, task_code, task_name, status)
       VALUES (?, ?, ?, 'Foundation Concrete Material Supply', 'in_progress')`,
      [projectId, wbsId, `TSK-${tag}-MAT`]
    );

    // Stock Inward (+100) & Consumption (-40)
    await stockService.post({
      material_id: materialId,
      store_id: storeId,
      txn_type: 'grn_receipt',
      qty_in: 100,
      qty_out: 0,
      rate: 380,
      txn_date: new Date().toISOString().slice(0, 10),
      ref_type: 'e2e_grn',
      ref_id: 90000 + cid,
      project_id: projectId,
      remarks: `${tag} GRN Receipt (+100)`,
      created_by: adminId,
    });

    await stockService.post({
      material_id: materialId,
      store_id: storeId,
      txn_type: 'consumption',
      qty_in: 0,
      qty_out: 40,
      rate: 380,
      txn_date: new Date().toISOString().slice(0, 10),
      ref_type: 'e2e_task_issue',
      ref_id: 90000 + cid,
      project_id: projectId,
      remarks: `${tag} Task Consumption (-40)`,
      created_by: adminId,
    });

    const [balR]: any = await dbPool.execute(
      `SELECT COALESCE(SUM(qty_in) - SUM(qty_out), 0) AS on_hand FROM stock_ledger WHERE material_id = ? AND store_id = ?`,
      [materialId, storeId]
    );

    results.push({
      company_id: cid,
      company_name: org.company_name,
      login_url: `/login/${org.org_slug || `org${String(cid).padStart(3, '0')}`}`,
      admin_code: empRows[0]?.employee_code || null,
      customer_id: customerId,
      vendor_id: vendorId,
      project_id: projectId,
      on_hand_stock: balR[0].on_hand,
    });
  }

  console.log(JSON.stringify({ success: true, organizations_seeded: results }, null, 2));
  process.exit(0);
}

run().catch((err) => {
  console.error('Reset/Seed Error:', err.message || err);
  process.exit(1);
});
