import { dbPool } from '../src/config/db';
import { env } from '../src/config/env';

/**
 * Safe Transactional Business Data Reset Script
 *
 * Deletes business/demo transaction records in strict FK dependency order while
 * preserving authentication, RBAC, company configuration, system settings,
 * schema_migrations, and canonical master definitions.
 *
 * Usage:
 *   npx ts-node --transpile-only scripts/reset_business_data.ts --confirm-reset
 */
async function resetBusinessData() {
  const args = process.argv.slice(2);
  if (!args.includes('--confirm-reset')) {
    console.error('❌ Aborted: Explicit confirmation flag "--confirm-reset" is required.');
    process.exit(1);
  }
  if (env.NODE_ENV === 'production') {
    console.error('❌ Aborted: Destructive reset is blocked in production environment.');
    process.exit(1);
  }

  // 1. Validate DB connection
  await dbPool.query('SELECT 1');
  console.log('✅ Database connection verified.');

  // Strict dependency-ordered list of business/transaction tables
  const businessTablesInOrder = [
    // Logs, snapshots, email & financial history
    'audit_logs',
    'email_logs',
    'expiry_notifications_log',
    'generated_document_logs',
    'document_company_snapshots',
    'financial_transaction_history',
    'terminology_history',

    // Customer receipts, allocations & billing
    'receipt_allocations',
    'customer_receipt_vouchers',
    'customer_payment_schedules',
    'customer_tds_credits',
    'invoice_payments',
    'invoice_item_sources',
    'invoice_items',
    'invoices',
    'discipline_demand_items',
    'discipline_demands',
    'billing_schedules',
    'billing_master',
    'project_billing_events',

    // Vendor payments, vendor invoices, procurement & stock
    'vendor_payments',
    'vendor_invoice_emails',
    'vendor_invoice_items',
    'vendor_invoices',
    'vendor_payment_slabs',
    'vendor_quotation_items',
    'vendor_quotations',
    'grn_items',
    'goods_receipt_notes',
    'purchase_order_items',
    'purchase_orders',
    'material_indent_items',
    'material_indents',
    'material_issues',
    'material_quotations',
    'stock_ledger',

    // Site surveys, tasks, timesheets, attendance, labour & equipment logs
    'site_survey_photo_disciplines',
    'site_survey_photos',
    'site_survey_material_items',
    'site_surveys',
    'task_activity_logs',
    'task_checklists',
    'task_dependencies',
    'task_assignments',
    'task_labour_assignments',
    'task_used_materials',
    'timesheets',
    'attendance_corrections',
    'attendance_logs',
    'labour_attendance',
    'labour_payment_items',
    'labour_payments',
    'labour_work_logs',
    'equipment_usage_logs',
    'tasks',

    // Planning & customer quotations
    'planning_task_dependencies',
    'planning_tasks',
    'planning_wbs_labour',
    'planning_wbs_material',
    'planning_wbs',
    'planning_taxes',
    'planning_terms_snapshots',
    'planning_revisions',
    'planning',
    'quotation_cost_sheets',
    'quotation_wbs_items',
    'quotation_wbs_labour',
    'quotation_wbs_material',
    'quotation_disciplines',
    'quotation_modules',
    'quotation_required_documents',
    'quotation_snapshots',
    'quotation_taxes',
    'quotation_terms_snapshots',
    'quotation_terms_template_items',
    'quotations',

    // Project-level allocations, disciplines, plans, customers & projects
    'discipline_plans',
    'project_discipline_allocations',
    'project_wbs',
    'project_materials',
    'project_material_logs',
    'project_modules',
    'project_selected_templates',
    'project_taxes',
    'project_terms_snapshots',
    'project_cash_overdraft_overrides',
    'customer_co_applicants',
    'project_customers',
    'project_allocations',
    'manager_projects',
    'projects',

    // HR transactional runs (preserve HR settings, shifts, leave types, salary structures & assignments)
    'hr_advance_recoveries',
    'hr_payroll_items',
    'hr_payroll_payments',
    'hr_payroll_runs',
    'hr_salary_advances',
    'hr_leave_requests',
  ];

  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();

    for (const table of businessTablesInOrder) {
      const [exists]: any = await conn.query(
        `SELECT COUNT(*) AS cnt FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
        [table]
      );
      if (Number(exists[0]?.cnt || 0) === 0) continue;

      const [res]: any = await conn.query(`DELETE FROM \`${table}\``);
      if (res.affectedRows > 0) {
        console.log(`  🧹 Cleared ${res.affectedRows} row(s) from ${table}`);
      }
    }

    // Remove project-specific site stores while keeping central warehouses
    const [storeRes]: any = await conn.query(
      `DELETE FROM stores WHERE project_id IS NOT NULL`
    );
    if (storeRes.affectedRows > 0) {
      console.log(`  🧹 Removed ${storeRes.affectedRows} project site store(s)`);
    }

    await conn.commit();
    console.log('✅ Transactional business data reset completed successfully.');
  } catch (err: any) {
    await conn.rollback();
    console.error('❌ Reset failed and rolled back:', err.message);
    console.error('🔁 Recovery: Restore from database/backups/pre_cleanup_20261207.sql if needed.');
    process.exitCode = 1;
  } finally {
    conn.release();
    await dbPool.end();
  }
}

resetBusinessData();

