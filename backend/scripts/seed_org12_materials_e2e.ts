import { dbPool } from '../src/config/db';
import { StockService } from '../src/services/stock.service';

async function run() {
  const stockService = new StockService();

  // 1. Locate ORG16-ADM1 (admin.alpha.17161@demo.com)
  const [alphaEmp]: any = await dbPool.execute(
    `SELECT employee_id, employee_code, name, company_id FROM employees
     WHERE employee_code = 'ORG16-ADM1' OR LOWER(email) = 'admin.alpha.17161@demo.com'
     LIMIT 1`
  );
  let companyId = alphaEmp[0]?.company_id;
  let adminId = alphaEmp[0]?.employee_id || 1;
  if (!companyId) {
    const [orgRows]: any = await dbPool.execute(
      `SELECT profile_id, company_name, org_code FROM company_profiles
       WHERE company_name LIKE '%70533%' OR org_code = 'ORG012' OR org_code = 'ORG12' OR company_name LIKE '%Alpha%'
       ORDER BY (company_name LIKE '%70533%') DESC, profile_id DESC LIMIT 1`
    );
    if (orgRows.length === 0) {
      throw new Error('Alpha Construction 70533 (ORG012) not found');
    }
    companyId = orgRows[0].profile_id;
  }

  const hasCol = async (table: string, col: string) => {
    const [r]: any = await dbPool.execute(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, col]
    );
    return Number(r[0]?.cnt || 0) > 0;
  };

  // 2. Customer
  await dbPool.execute(
    `INSERT IGNORE INTO customers (company_id, customer_code, customer_name, email, status, created_by)
     VALUES (?, 'CUST-ORG12-001', 'Alpha Realty Holdings', 'billing@alpharealty.test', 'active', ?)`,
    [companyId, adminId]
  );
  const [custRows]: any = await dbPool.execute(
    `SELECT customer_id FROM customers WHERE customer_code = 'CUST-ORG12-001' LIMIT 1`
  );
  const customerId = custRows[0].customer_id;

  // 3. Vendor
  if (await hasCol('vendors', 'company_id')) {
    await dbPool.execute(
      `INSERT IGNORE INTO vendors (company_id, vendor_code, vendor_name, email, status)
       VALUES (?, 'VEND-ORG12-001', 'Apex Cement & Steel Suppliers', 'sales@apexcement.test', 'active')`,
      [companyId]
    );
  } else {
    await dbPool.execute(
      `INSERT IGNORE INTO vendors (vendor_code, vendor_name, email, status)
       VALUES ('VEND-ORG12-001', 'Apex Cement & Steel Suppliers', 'sales@apexcement.test', 'active')`
    );
  }
  const [vendRows]: any = await dbPool.execute(
    `SELECT vendor_id FROM vendors WHERE vendor_code = 'VEND-ORG12-001' LIMIT 1`
  );
  const vendorId = vendRows[0].vendor_id;

  // 4. Material Master
  if (await hasCol('materials', 'company_id')) {
    await dbPool.execute(
      `INSERT IGNORE INTO materials (company_id, material_code, material_name, unit, purchase_rate, billing_rate)
       VALUES (?, 'MAT-ORG12-CEM', 'OPC 53 Grade Cement (50kg)', 'Bags', 380.00, 450.00)`,
      [companyId]
    );
  } else {
    await dbPool.execute(
      `INSERT IGNORE INTO materials (material_code, material_name, unit, purchase_rate, billing_rate)
       VALUES ('MAT-ORG12-CEM', 'OPC 53 Grade Cement (50kg)', 'Bags', 380.00, 450.00)`
    );
  }
  const [matRows]: any = await dbPool.execute(
    `SELECT material_id FROM materials WHERE material_code = 'MAT-ORG12-CEM' LIMIT 1`
  );
  const materialId = matRows[0].material_id;

  // 5. Warehouse / Store
  if (await hasCol('stores', 'company_id')) {
    await dbPool.execute(
      `INSERT IGNORE INTO stores (company_id, store_code, store_name, location)
       VALUES (?, 'WH-ORG12-MAIN', 'Alpha Central Warehouse', 'Site A Yard')`,
      [companyId]
    );
  } else {
    await dbPool.execute(
      `INSERT IGNORE INTO stores (store_code, store_name, location)
       VALUES ('WH-ORG12-MAIN', 'Alpha Central Warehouse', 'Site A Yard')`
    );
  }
  const [storeRows]: any = await dbPool.execute(
    `SELECT store_id FROM stores WHERE store_code = 'WH-ORG12-MAIN' LIMIT 1`
  );
  const storeId = storeRows[0].store_id;

  // 6. Stock Inward (100 Bags @ 380) via StockService.post (idempotent check)
  const [existingInward]: any = await dbPool.execute(
    `SELECT ledger_id FROM stock_ledger WHERE ref_type = 'e2e_grn' AND ref_id = 90012 AND material_id = ? LIMIT 1`,
    [materialId]
  );
  if (existingInward.length === 0) {
    await stockService.post({
      material_id: materialId,
      store_id: storeId,
      txn_type: 'grn_receipt',
      qty_in: 100,
      qty_out: 0,
      rate: 380,
      txn_date: new Date().toISOString().slice(0, 10),
      ref_type: 'e2e_grn',
      ref_id: 90012,
      remarks: 'ORG12 E2E Opening GRN Receipt (100 Bags @ 380)',
      created_by: adminId,
    });
  }

  // 7. Project (visible in Project Workspace under Module: Materials)
  const hasModuleType = await hasCol('projects', 'module_type');
  if (hasModuleType) {
    await dbPool.execute(
      `INSERT IGNORE INTO projects (company_id, customer_id, project_code, project_name, status, module_type)
       VALUES (?, ?, 'PRJ-ORG12-MAT', 'Alpha Tower Concrete Works', 'active', 'materials')`,
      [companyId, customerId]
    );
    await dbPool.execute(
      `UPDATE projects SET company_id = ?, customer_id = ?, status = 'active', module_type = 'materials' WHERE project_code = 'PRJ-ORG12-MAT'`,
      [companyId, customerId]
    );
  } else {
    await dbPool.execute(
      `INSERT IGNORE INTO projects (company_id, customer_id, project_code, project_name, status)
       VALUES (?, ?, 'PRJ-ORG12-MAT', 'Alpha Tower Concrete Works', 'active')`,
      [companyId, customerId]
    );
    await dbPool.execute(
      `UPDATE projects SET company_id = ?, customer_id = ?, status = 'active' WHERE project_code = 'PRJ-ORG12-MAT'`,
      [companyId, customerId]
    );
  }
  const [prjRows]: any = await dbPool.execute(
    `SELECT project_id FROM projects WHERE project_code = 'PRJ-ORG12-MAT' LIMIT 1`
  );
  const projectId = prjRows[0].project_id;

  // 7b. Discipline (project_wbs)
  await dbPool.execute(
    `INSERT IGNORE INTO project_wbs (project_id, wbs_code, wbs_name, wbs_type, status)
     VALUES (?, 'WBS-ORG12-MAT', 'Civil & Structural Materials', 'materials', 'in_progress')`,
    [projectId]
  );
  const [wbsRows]: any = await dbPool.execute(
    `SELECT wbs_id FROM project_wbs WHERE project_id = ? AND wbs_code = 'WBS-ORG12-MAT' LIMIT 1`,
    [projectId]
  );
  const wbsId = wbsRows[0]?.wbs_id || null;

  // 7c. Task (tasks)
  await dbPool.execute(
    `INSERT IGNORE INTO tasks (project_id, wbs_id, task_code, task_name, status)
     VALUES (?, ?, 'TSK-ORG12-MAT', 'Foundation Concrete Material Supply', 'in_progress')`,
    [projectId, wbsId]
  );

  // 8. Task Consumption (40 Bags @ 380) via StockService.post (idempotent check)
  const [existingConsume]: any = await dbPool.execute(
    `SELECT ledger_id FROM stock_ledger WHERE ref_type = 'e2e_task_issue' AND ref_id = 90012 AND material_id = ? LIMIT 1`,
    [materialId]
  );
  if (existingConsume.length === 0) {
    await stockService.post({
      material_id: materialId,
      store_id: storeId,
      txn_type: 'consumption',
      qty_in: 0,
      qty_out: 40,
      rate: 380,
      txn_date: new Date().toISOString().slice(0, 10),
      ref_type: 'e2e_task_issue',
      ref_id: 90012,
      project_id: projectId,
      remarks: 'ORG12 E2E Task Material Consumption (40 Bags)',
      created_by: adminId,
    });
  }

  // 9. Verify Stock Balance
  const [balRows]: any = await dbPool.execute(
    `SELECT COALESCE(SUM(qty_in), 0) AS total_in,
            COALESCE(SUM(qty_out), 0) AS total_out,
            COALESCE(SUM(qty_in) - SUM(qty_out), 0) AS on_hand
     FROM stock_ledger
     WHERE material_id = ? AND store_id = ?`,
    [materialId, storeId]
  );

  console.log(JSON.stringify({
    success: true,
    company_id: companyId,
    customer_id: customerId,
    vendor_id: vendorId,
    material_id: materialId,
    store_id: storeId,
    project_id: projectId,
    stock_summary: balRows[0],
  }, null, 2));

  process.exit(0);
}

run().catch((err) => {
  console.error('E2E Seed Error:', err.message || err);
  process.exit(1);
});
