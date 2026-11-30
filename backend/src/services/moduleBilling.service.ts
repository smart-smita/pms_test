import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { roundDecimal } from './calculation.service';

export interface ModuleBillingDetailRow {
  id: number;
  billing_master_id: number;
  project_id: number;
  module_type: 'labour' | 'materials' | 'discipline';
  discipline_id: number | null;
  contract_amount: number;
  invoiced_amount: number;
  received_amount: number;
  outstanding_amount: number;
  created_at: string;
  updated_at: string;
}

export interface BillingMasterRow {
  id: number;
  project_id: number;
  customer_id: number;
  total_contract_amount: number;
  total_invoiced_amount: number;
  total_received_amount: number;
  total_outstanding_amount: number;
  currency_id: number;
  modules?: ModuleBillingDetailRow[];
}

export class ModuleBillingService {
  /**
   * Initializes or refreshes the project billing ledger from project contract & modules
   */
  static async initOrSyncProjectBilling(projectId: number, projectCustomerId?: number): Promise<BillingMasterRow> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // 1. Fetch project and customer
      const [projRows] = await conn.query<RowDataPacket[]>(
        `SELECT project_id, customer_id, budget_amount, approved_quotation_value, currency_id, customer_management_type FROM projects WHERE project_id = ?`,
        [projectId]
      );
      if (projRows.length === 0) throw new Error(`Project ${projectId} not found`);
      const proj = projRows[0];

      const isMulti = proj.customer_management_type === 'multiple_customers';
      let scopedCustomerId: number | null = proj.customer_id || null;
      let scopedContractVal = Number(proj.budget_amount || 0);

      if (projectCustomerId) {
        const [pcRows] = await conn.query<RowDataPacket[]>(
          `SELECT id, customer_id, agreement_value FROM project_customers WHERE id = ? AND project_id = ?`,
          [projectCustomerId, projectId]
        );
        if (pcRows.length) {
          scopedCustomerId = Number(pcRows[0].customer_id);
          scopedContractVal = Number(pcRows[0].agreement_value || 0);
        }
      } else if (isMulti) {
        const [pcSum] = await conn.query<RowDataPacket[]>(
          `SELECT COALESCE(SUM(agreement_value), 0) AS total_agreed FROM project_customers
           WHERE project_id = ? AND is_deleted = 0 AND status IN ('reserved','booked','agreement_pending','active')`,
          [projectId]
        );
        scopedContractVal = Number(pcSum[0]?.total_agreed || proj.approved_quotation_value || proj.budget_amount || 0);
        scopedCustomerId = null;
      }

      // 2. Fetch or create billing_master (scoped by project_customer_id IS NULL or = ?)
      const [masterRows] = await conn.query<RowDataPacket[]>(
        projectCustomerId
          ? `SELECT * FROM billing_master WHERE project_id = ? AND project_customer_id = ? FOR UPDATE`
          : `SELECT * FROM billing_master WHERE project_id = ? AND project_customer_id IS NULL FOR UPDATE`,
        projectCustomerId ? [projectId, projectCustomerId] : [projectId]
      );

      let masterId: number;
      if (masterRows.length === 0) {
        const [res] = await conn.query<ResultSetHeader>(
          `INSERT INTO billing_master (project_id, project_customer_id, customer_id, total_contract_amount, total_invoiced_amount, total_received_amount, total_outstanding_amount, currency_id)
           VALUES (?, ?, ?, ?, 0.00, 0.00, ?, ?)`,
          [projectId, projectCustomerId || null, scopedCustomerId, scopedContractVal, scopedContractVal, proj.currency_id || 1]
        );
        masterId = res.insertId;
      } else {
        masterId = masterRows[0].id;
      }

      // 3. Compute sums from invoice_items and project_wbs
      const [wbsRows] = await conn.query<RowDataPacket[]>(
        `SELECT wbs_type, SUM(budget_amount) as total_budget, SUM(planned_labour_cost) as total_lab, SUM(planned_material_cost) as total_mat
         FROM project_wbs WHERE project_id = ? AND (deleted_at IS NULL)
         GROUP BY wbs_type`,
        [projectId]
      );

      let labContract = 0;
      let matContract = 0;
      let discContract = 0;

      if (!projectCustomerId && !isMulti) {
        for (const w of wbsRows as any[]) {
          if (w.wbs_type === 'labour') labContract += Number(w.total_budget || w.total_lab || 0);
          else if (w.wbs_type === 'material') matContract += Number(w.total_budget || w.total_mat || 0);
          else {
            labContract += Number(w.total_lab || 0);
            matContract += Number(w.total_mat || 0);
            discContract += Math.max(0, Number(w.total_budget || 0) - (Number(w.total_lab || 0) + Number(w.total_mat || 0)));
          }
        }
      }

      if (labContract === 0 && matContract === 0 && discContract === 0) {
        discContract = scopedContractVal;
      }

      // 4. Compute invoiced and received sums per module
      const [invRows] = await conn.query<RowDataPacket[]>(
        projectCustomerId
          ? `SELECT module_type, SUM(CASE WHEN is_credit_note = 1 THEN -ABS(total_amount) ELSE total_amount END) as invoiced_sum
             FROM invoices WHERE project_id = ? AND project_customer_id = ? AND status != 'cancelled' GROUP BY module_type`
          : `SELECT module_type, SUM(CASE WHEN is_credit_note = 1 THEN -ABS(total_amount) ELSE total_amount END) as invoiced_sum
             FROM invoices WHERE project_id = ? AND status != 'cancelled' GROUP BY module_type`,
        projectCustomerId ? [projectId, projectCustomerId] : [projectId]
      );

      const invoicedMap: Record<string, number> = { labour: 0, materials: 0, discipline: 0, all: 0 };
      for (const inv of invRows as any[]) {
        invoicedMap[inv.module_type || 'all'] = Number(inv.invoiced_sum || 0);
      }

      const [recRows] = await conn.query<RowDataPacket[]>(
        projectCustomerId
          ? `SELECT COALESCE(SUM(total_amount_received), 0) AS received_sum
             FROM customer_receipt_vouchers WHERE project_id = ? AND project_customer_id = ? AND COALESCE(is_cancelled, 0) = 0`
          : `SELECT COALESCE(SUM(total_amount_received), 0) AS received_sum
             FROM customer_receipt_vouchers WHERE project_id = ? AND COALESCE(is_cancelled, 0) = 0`,
        projectCustomerId ? [projectId, projectCustomerId] : [projectId]
      );
      const totalReceived = Number(recRows[0]?.received_sum || 0);

      // 5. Update or insert module_billing_details
      const modules = [
        { type: 'labour' as const, contract: labContract, invoiced: invoicedMap.labour },
        { type: 'materials' as const, contract: matContract, invoiced: invoicedMap.materials },
        { type: 'discipline' as const, contract: discContract, invoiced: invoicedMap.discipline + invoicedMap.all },
      ];

      for (const m of modules) {
        const out = roundDecimal(Math.max(0, m.invoiced), 2);
        await conn.query(
          `INSERT INTO module_billing_details (billing_master_id, project_id, module_type, contract_amount, invoiced_amount, received_amount, outstanding_amount)
           VALUES (?, ?, ?, ?, ?, 0.00, ?)
           ON DUPLICATE KEY UPDATE contract_amount = VALUES(contract_amount), invoiced_amount = VALUES(invoiced_amount),
           outstanding_amount = VALUES(outstanding_amount)`,
          [masterId, projectId, m.type, m.contract, m.invoiced, out]
        );
      }

      // 6. Recalculate master totals
      const [modRows] = await conn.query<RowDataPacket[]>(
        `SELECT SUM(contract_amount) as total_c, SUM(invoiced_amount) as total_i
         FROM module_billing_details WHERE billing_master_id = ?`,
        [masterId]
      );

      const totals = modRows[0];
      const totalContract = Number(totals.total_c || scopedContractVal || 0);
      const totalInvoiced = Number(totals.total_i || 0);
      const totalOutstanding = roundDecimal(Math.max(0, totalInvoiced - totalReceived), 2);
      await conn.query(
        `UPDATE billing_master SET
          total_contract_amount = ?,
          total_invoiced_amount = ?,
          total_received_amount = ?,
          total_outstanding_amount = ?
         WHERE id = ?`,
        [totalContract, totalInvoiced, totalReceived, totalOutstanding, masterId]
      );

      await conn.commit();
      return this.getBillingSummary(projectId, projectCustomerId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async getBillingSummary(projectId: number, projectCustomerId?: number): Promise<BillingMasterRow> {
    const [masterRows] = await dbPool.query<RowDataPacket[]>(
      projectCustomerId
        ? `SELECT * FROM billing_master WHERE project_id = ? AND project_customer_id = ?`
        : `SELECT * FROM billing_master WHERE project_id = ? AND project_customer_id IS NULL`,
      projectCustomerId ? [projectId, projectCustomerId] : [projectId]
    );

    if (masterRows.length === 0) {
      return this.initOrSyncProjectBilling(projectId, projectCustomerId);
    }

    const master = masterRows[0] as BillingMasterRow;
    const [modRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM module_billing_details WHERE billing_master_id = ? ORDER BY id ASC`,
      [master.id]
    );

    master.modules = modRows as ModuleBillingDetailRow[];
    return master;
  }
}

