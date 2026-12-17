import { dbPool } from '../src/config/db';
import { StockService } from '../src/services/stock.service';

async function run() {
  const stockService = new StockService();

  // 1. Resolve the single default/active organization (never create a new org)
  const [orgRows]: any = await dbPool.execute(
    `SELECT profile_id, company_name, org_code FROM company_profiles
     WHERE status = 'active'
     ORDER BY is_default DESC, profile_id ASC LIMIT 1`
  );
  if (orgRows.length === 0) throw new Error('No active organization found in company_profiles');
  const companyId = orgRows[0].profile_id;

  const [admRows]: any = await dbPool.execute(
    `SELECT employee_id, employee_code FROM employees WHERE company_id = ? AND is_deleted = 0 LIMIT 1`,
    [companyId]
  );
  const adminId = admRows[0]?.employee_id || 1;

  // 2. Controlled transactional cleanup (preserving schema_migrations, company_profiles, employees, roles, permissions, masters)
  await dbPool.execute('SET FOREIGN_KEY_CHECKS = 0');
  for (const tbl of ['stock_ledger', 'invoices', 'tasks', 'project_wbs', 'planning', 'quotations', 'projects', 'customers', 'vendors']) {
    await dbPool.execute(`DELETE FROM ${tbl}`);
  }
  await dbPool.execute('SET FOREIGN_KEY_CHECKS = 1');

  const hasCol = async (table: string, col: string) => {
    const [r]: any = await dbPool.execute(
      `SELECT COUNT(*) AS cnt FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, col]
    );
    return Number(r[0]?.cnt || 0) > 0;
  };

  // 3. Customer
  await dbPool.execute(
    `INSERT INTO customers (company_id, customer_code, customer_name, email, status, created_by)
     VALUES (?, 'CUST-DEMO-001', 'Apex Realty Corp', 'billing@apexrealty.demo', 'active', ?)`,
    [companyId, adminId]
  );
  const [custR]: any = await dbPool.execute(`SELECT LAST_INSERT_ID() AS id`);
  const customerId = custR[0].id;

  // 4. Vendors (Labour, Materials, Discipline)
  const hasVendCo = await hasCol('vendors', 'company_id');
  const vendorDefs = [
    ['VEND-LAB-001', 'Apex Labour Contractors', 'labour.vendor@demo.test'],
    ['VEND-MAT-001', 'Apex Materials & Cement', 'materials.vendor@demo.test'],
    ['VEND-DISC-001', 'Apex Civil & Structural', 'discipline.vendor@demo.test'],
  ];
  for (const [code, name, email] of vendorDefs) {
    if (hasVendCo) {
      await dbPool.execute(
        `INSERT INTO vendors (company_id, vendor_code, vendor_name, email, status) VALUES (?, ?, ?, ?, 'active')`,
        [companyId, code, name, email]
      );
    } else {
      await dbPool.execute(
        `INSERT INTO vendors (vendor_code, vendor_name, email, status) VALUES (?, ?, ?, 'active')`,
        [code, name, email]
      );
    }
  }

  // 5. Material & Warehouse
  if (await hasCol('materials', 'company_id')) {
    await dbPool.execute(
      `INSERT IGNORE INTO materials (company_id, material_code, material_name, unit, purchase_rate, billing_rate)
       VALUES (?, 'MAT-DEMO-CEM', 'OPC 53 Grade Cement (50kg)', 'Bags', 380.00, 450.00)`,
      [companyId]
    );
  } else {
    await dbPool.execute(
      `INSERT IGNORE INTO materials (material_code, material_name, unit, purchase_rate, billing_rate)
       VALUES ('MAT-DEMO-CEM', 'OPC 53 Grade Cement (50kg)', 'Bags', 380.00, 450.00)`
    );
  }
  let [matR]: any = await dbPool.execute(`SELECT material_id FROM materials WHERE material_code = 'MAT-DEMO-CEM' LIMIT 1`);
  if (matR.length === 0) {
    [matR] = await dbPool.execute(`SELECT material_id FROM materials LIMIT 1`);
  }
  const materialId = matR[0].material_id;

  if (await hasCol('stores', 'company_id')) {
    await dbPool.execute(
      `INSERT IGNORE INTO stores (company_id, store_code, store_name, location)
       VALUES (?, 'WH-DEMO-MAIN', 'Central Demo Warehouse', 'Main Site Yard')`,
      [companyId]
    );
  } else {
    await dbPool.execute(
      `INSERT IGNORE INTO stores (store_code, store_name, location)
       VALUES ('WH-DEMO-MAIN', 'Central Demo Warehouse', 'Main Site Yard')`
    );
  }
  const [storeR]: any = await dbPool.execute(`SELECT store_id FROM stores WHERE store_code = 'WH-DEMO-MAIN' LIMIT 1`);
  const storeId = storeR[0].store_id;

  // 6. Single Connected Demo Project
  await dbPool.execute(
    `INSERT INTO projects (company_id, customer_id, project_code, project_name, status)
     VALUES (?, ?, 'PRJ-DEMO-001', 'Apex Tower Integrated Demo Project', 'active')`,
    [companyId, customerId]
  );
  const [prjR]: any = await dbPool.execute(`SELECT LAST_INSERT_ID() AS id`);
  const projectId = prjR[0].id;

  // 7. Three Quotations (Labour, Materials, Discipline) + Disciplines + Tasks
  const categories: Array<[string, string, string, number, string, string]> = [
    ['QT-DEMO-LAB', 'labour', 'WBS-DEMO-LAB', 25000, 'TSK-DEMO-LAB', 'Formwork & Rebar Labour'],
    ['QT-DEMO-MAT', 'materials', 'WBS-DEMO-MAT', 38000, 'TSK-DEMO-MAT', 'Cement & Aggregate Supply'],
    ['QT-DEMO-DISC', 'discipline', 'WBS-DEMO-DISC', 50000, 'TSK-DEMO-DISC', 'Foundation Structural Works'],
  ];

  for (const [qtCode, qType, wbsCode, amount, tskCode, tskName] of categories) {
    await dbPool.execute(
      `INSERT INTO quotations (company_id, customer_id, project_id, quotation_code, quotation_date, quotation_type, total_amount, status)
       VALUES (?, ?, ?, ?, CURDATE(), ?, ?, 'approved')`,
      [companyId, customerId, projectId, qtCode, qType, amount]
    );
    const [qtR]: any = await dbPool.execute(`SELECT LAST_INSERT_ID() AS id`);
    const quotationId = qtR[0].id;

    // Approved Planning record linked to this quotation
    await dbPool.execute(
      `INSERT INTO planning (quotation_id, project_id, customer_id, status, start_date, end_date, created_by, approved_by)
       VALUES (?, ?, ?, 'approved', CURDATE(), DATE_ADD(CURDATE(), INTERVAL 60 DAY), ?, ?)`,
      [quotationId, projectId, customerId, adminId, adminId]
    );
    await dbPool.execute(
      `INSERT IGNORE INTO project_wbs (project_id, wbs_code, wbs_name, wbs_type, status)
       VALUES (?, ?, ?, ?, 'in_progress')`,
      [projectId, wbsCode, tskName, qType]
    );
    const [wbsR]: any = await dbPool.execute(
      `SELECT wbs_id FROM project_wbs WHERE project_id = ? AND wbs_code = ? LIMIT 1`,
      [projectId, wbsCode]
    );
    await dbPool.execute(
      `INSERT INTO tasks (project_id, wbs_id, task_code, task_name, status)
       VALUES (?, ?, ?, ?, 'in_progress')`,
      [projectId, wbsR[0].wbs_id, tskCode, tskName]
    );
  }

  // 8. Stock Inward (+100) & Consumption (-40) via StockService.post()
  await stockService.post({
    material_id: materialId,
    store_id: storeId,
    txn_type: 'grn_receipt',
    qty_in: 100,
    qty_out: 0,
    rate: 380,
    txn_date: new Date().toISOString().slice(0, 10),
    ref_type: 'demo_grn',
    ref_id: 1,
    project_id: projectId,
    remarks: 'Demo GRN Receipt (+100 Bags @ 380)',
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
    ref_type: 'demo_task_issue',
    ref_id: 1,
    project_id: projectId,
    remarks: 'Demo Task Consumption (-40 Bags)',
    created_by: adminId,
  });

  const [balR]: any = await dbPool.execute(
    `SELECT COALESCE(SUM(qty_in), 0) AS total_in, COALESCE(SUM(qty_out), 0) AS total_out, COALESCE(SUM(qty_in) - SUM(qty_out), 0) AS on_hand
     FROM stock_ledger WHERE material_id = ? AND store_id = ?`,
    [materialId, storeId]
  );

  console.log(JSON.stringify({
    success: true,
    organization: orgRows[0],
    project_id: projectId,
    project_code: 'PRJ-DEMO-001',
    customer_id: customerId,
    quotations: ['QT-DEMO-LAB', 'QT-DEMO-MAT', 'QT-DEMO-DISC'],
    stock_summary: balR[0],
  }, null, 2));
  process.exit(0);
}

run().catch((err) => {
  console.error('Single-Org Seed Error:', err.message || err);
  process.exit(1);
});
