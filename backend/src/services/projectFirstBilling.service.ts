import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { AuditService } from './audit.service';

export class ProjectFirstBillingService {
  static async listVendorInvoices(filters: { project_id?: number; vendor_id?: number; vendor_quotation_id?: number }) {
    let sql = `
      SELECT vi.*,
             p.project_name, p.project_code,
             COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
             v.vendor_name AS resolved_vendor_name, v.vendor_code,
             vq.quotation_number, vq.grand_total AS quotation_grand_total,
             vps.slab_name, vps.milestone_name,
             cur.currency_code, cur.symbol AS currency_symbol
      FROM vendor_invoices vi
      LEFT JOIN projects p ON vi.project_id = p.project_id
      LEFT JOIN project_wbs pw ON vi.wbs_id = pw.id
      LEFT JOIN vendors v ON vi.vendor_id = v.vendor_id
      LEFT JOIN vendor_quotations vq ON vi.vendor_quotation_id = vq.id
      LEFT JOIN vendor_payment_slabs vps ON vi.vendor_slab_id = vps.id
      LEFT JOIN currencies cur ON vi.currency_id = cur.currency_id
      WHERE (vi.is_deleted = 0 OR vi.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters.project_id) { sql += ` AND vi.project_id = ?`; params.push(filters.project_id); }
    if (filters.vendor_id) { sql += ` AND vi.vendor_id = ?`; params.push(filters.vendor_id); }
    if (filters.vendor_quotation_id) { sql += ` AND vi.vendor_quotation_id = ?`; params.push(filters.vendor_quotation_id); }
    sql += ` ORDER BY vi.invoice_date DESC, vi.vendor_invoice_id DESC`;

    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  static async createVendorInvoiceFromQuotation(data: any, userId?: number, ip?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // 1. Prevent duplicate vendor invoice number per vendor
      const [dup] = await conn.query<RowDataPacket[]>(
        `SELECT vendor_invoice_id FROM vendor_invoices
         WHERE vendor_id = ? AND invoice_number = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
        [data.vendor_id, data.invoice_number.trim()]
      );
      if (dup.length > 0) {
        throw new Error(`Duplicate vendor invoice number '${data.invoice_number}' for this vendor.`);
      }

      // 2. Lock & verify Approved Vendor Quotation
      const [vqRows] = await conn.query<RowDataPacket[]>(
        `SELECT vq.*, v.vendor_name FROM vendor_quotations vq
         JOIN vendors v ON vq.vendor_id = v.vendor_id
         WHERE vq.id = ? AND vq.is_deleted = 0 FOR UPDATE`,
        [data.vendor_quotation_id]
      );
      if (!vqRows.length) throw new Error('Vendor quotation not found');
      const vq = vqRows[0];
      if (vq.status !== 'approved') {
        throw new Error('Vendor quotation must be approved before creating a vendor invoice.');
      }

      // 3. If slab is linked, verify milestone achieved & approved
      let lockedSlab: any = null;
      if (data.vendor_slab_id) {
        const [slabRows] = await conn.query<RowDataPacket[]>(
          `SELECT * FROM vendor_payment_slabs WHERE id = ? AND is_deleted = 0 FOR UPDATE`,
          [data.vendor_slab_id]
        );
        if (!slabRows.length) throw new Error('Vendor payment slab not found');
        lockedSlab = slabRows[0];
        if (!lockedSlab.is_milestone_achieved || !lockedSlab.approved_for_payment) {
          throw new Error('Selected payment milestone must be achieved and approved before invoicing.');
        }
      }

      // 4. Compute invoice amounts
      const subtotal = Number(data.subtotal_amount || 0);
      const discount = Number(data.discount_amount || 0);
      const taxable = Math.max(0, subtotal - discount);
      const taxPct = Number(data.tax_percentage ?? vq.tax_percentage ?? 0);
      const taxAmt = Number(((taxable * taxPct) / 100).toFixed(2));
      const grossTotal = Number((taxable + taxAmt).toFixed(2));
      const advanceAdj = Number(data.advance_adjusted || 0);
      const retention = Number(data.retention_amount || 0);
      const adjustment = Number(data.adjustment_amount || 0);
      const payable = Math.max(0, Number((grossTotal - advanceAdj - retention + adjustment).toFixed(2)));

      // 5. Prevent invoicing beyond approved contractual amount unless variation approved
      const [prevRows] = await conn.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(invoice_amount), 0) AS prev_invoiced
         FROM vendor_invoices
         WHERE vendor_quotation_id = ? AND payment_status <> 'cancelled' AND (is_deleted = 0 OR is_deleted IS NULL)`,
        [data.vendor_quotation_id]
      );
      const prevInvoiced = Number(prevRows[0]?.prev_invoiced || 0);
      if (!data.is_variation_approved && prevInvoiced + grossTotal > Number(vq.grand_total) + 0.01) {
        throw new Error(
          `Invoicing exceeds approved contractual quotation amount (${vq.grand_total}). Previously invoiced: ${prevInvoiced}, Attempted: ${grossTotal}.`
        );
      }

      if (lockedSlab && !data.is_variation_approved) {
        const slabPrevInvoiced = Number(lockedSlab.invoiced_amount || 0);
        const slabCap = Number(lockedSlab.calculated_amount || 0);
        if (slabPrevInvoiced + grossTotal > slabCap + 0.01) {
          throw new Error(
            `Invoicing exceeds approved milestone slab amount (${slabCap}). Previously invoiced on slab: ${slabPrevInvoiced}, Attempted: ${grossTotal}.`
          );
        }
      }

      const refNum = `VI-${data.project_id}-${Date.now().toString().slice(-6)}`;
      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO vendor_invoices (
           invoice_number, reference_number, invoice_date, due_date,
           project_id, wbs_id, vendor_id, vendor_name,
           vendor_quotation_id, vendor_slab_id, discipline_plan_id,
           currency_id, exchange_rate,
           invoice_amount, subtotal_amount, discount_amount, taxable_amount,
           tax_percentage, tax_amount, payable_amount,
           advance_adjusted, retention_amount, adjustment_amount, adjustment_reason,
           paid_amount, balance_amount, payment_status,
           invoice_template_id, notes, attachments_json, is_variation_approved, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'unpaid', ?, ?, ?, ?, ?)`,
        [
          data.invoice_number.trim(),
          refNum,
          data.invoice_date,
          data.due_date || null,
          Number(data.project_id),
          data.wbs_id || vq.project_wbs_id || null,
          Number(data.vendor_id),
          vq.vendor_name,
          Number(data.vendor_quotation_id),
          data.vendor_slab_id || null,
          data.discipline_plan_id || null,
          vq.currency_id || null,
          vq.exchange_rate || 1,
          grossTotal,
          subtotal,
          discount,
          taxable,
          taxPct,
          taxAmt,
          payable,
          advanceAdj,
          retention,
          adjustment,
          data.adjustment_reason || null,
          payable,
          data.invoice_template_id || null,
          data.notes || null,
          data.attachments_json ? JSON.stringify(data.attachments_json) : null,
          data.is_variation_approved ? 1 : 0,
          userId || null,
        ]
      );

      if (data.vendor_slab_id) {
        await conn.query(
          `UPDATE vendor_payment_slabs SET invoiced_amount = invoiced_amount + ? WHERE id = ?`,
          [grossTotal, data.vendor_slab_id]
        );
      }

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'CREATE_VENDOR_INVOICE',
        module: 'vendor_invoices',
        description: `Created vendor invoice ${data.invoice_number} (${payable}) against quotation ${vq.quotation_number}`,
        record_id: res.insertId,
        new_value: { invoice_number: data.invoice_number, payable_amount: payable },
        ip_address: ip,
      });

      const list = await this.listVendorInvoices({ project_id: Number(data.project_id) });
      return list.find((i) => i.vendor_invoice_id === res.insertId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async verifyOrApproveInvoice(invoiceId: number, action: 'verify' | 'approve', userId?: number, ip?: string) {
    const colUser = action === 'verify' ? 'verified_by' : 'approved_by';
    const colAt = action === 'verify' ? 'verified_at' : 'approved_at';
    await dbPool.query(
      `UPDATE vendor_invoices SET ${colUser} = ?, ${colAt} = NOW() WHERE vendor_invoice_id = ?`,
      [userId || null, invoiceId]
    );
    await AuditService.log({
      user_id: userId,
      action: `VENDOR_INVOICE_${action.toUpperCase()}`,
      module: 'vendor_invoices',
      description: `${action === 'verify' ? 'Verified' : 'Approved'} vendor invoice #${invoiceId}`,
      record_id: invoiceId,
      ip_address: ip,
    });
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM vendor_invoices WHERE vendor_invoice_id = ?`,
      [invoiceId]
    );
    return rows[0];
  }

  static async recordVendorPayment(invoiceId: number, data: any, userId?: number, ip?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [invRows] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM vendor_invoices WHERE vendor_invoice_id = ? AND (is_deleted = 0 OR is_deleted IS NULL) FOR UPDATE`,
        [invoiceId]
      );
      if (!invRows.length) throw new Error('Vendor invoice not found');
      const inv = invRows[0];

      if (inv.payment_status === 'cancelled') throw new Error('Cannot pay a cancelled vendor invoice');
      if (!inv.approved_by && inv.payment_status !== 'partially_paid') {
        throw new Error('Vendor invoice must be approved by a manager before recording payment.');
      }
      const prevBal = Number(inv.balance_amount ?? (Number(inv.payable_amount) - Number(inv.paid_amount)));
      const payAmt = Number(data.amount);
      if (payAmt > prevBal + 0.01) {
        throw new Error(`Payment amount (${payAmt}) exceeds outstanding balance (${prevBal})`);
      }

      const remainingBal = Math.max(0, Number((prevBal - payAmt).toFixed(2)));
      const newPaid = Number((Number(inv.paid_amount || 0) + payAmt).toFixed(2));
      const newStatus = remainingBal <= 0.01 ? 'paid' : 'partially_paid';
      const voucherNo = `VPV-${inv.project_id}-${Date.now().toString().slice(-6)}`;

      let tplSnap = null;
      if (data.receipt_template_id) {
        const [tplRows] = await conn.query<RowDataPacket[]>(
          `SELECT * FROM invoice_templates WHERE template_id = ?`,
          [data.receipt_template_id]
        );
        if (tplRows.length) tplSnap = JSON.stringify(tplRows[0]);
      }

      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO vendor_payments (
           vendor_invoice_id, po_id, receipt_number, vendor_id,
           vendor_quotation_id, vendor_slab_id,
           payment_date, amount, currency_id, previous_balance, remaining_balance,
           payment_mode, reference_number, remarks,
           created_by, authorized_by, receipt_template_id, template_snapshot
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          inv.po_id || null,
          voucherNo,
          inv.vendor_id || null,
          inv.vendor_quotation_id || null,
          inv.vendor_slab_id || null,
          data.payment_date,
          payAmt,
          inv.currency_id || null,
          prevBal,
          remainingBal,
          data.payment_mode,
          data.reference_number || null,
          data.remarks || null,
          userId || null,
          userId || null,
          data.receipt_template_id || null,
          tplSnap,
        ]
      );

      await conn.query(
        `UPDATE vendor_invoices SET paid_amount = ?, balance_amount = ?, payment_status = ? WHERE vendor_invoice_id = ?`,
        [newPaid, remainingBal, newStatus, invoiceId]
      );

      if (inv.vendor_slab_id) {
        const [slabRows] = await conn.query<RowDataPacket[]>(
          `SELECT calculated_amount, paid_amount FROM vendor_payment_slabs WHERE id = ? FOR UPDATE`,
          [inv.vendor_slab_id]
        );
        if (slabRows.length) {
          const slabPaid = Number(slabRows[0].paid_amount || 0) + payAmt;
          const slabStatus = slabPaid >= Number(slabRows[0].calculated_amount || 0) - 0.01 ? 'paid' : 'partially_paid';
          await conn.query(
            `UPDATE vendor_payment_slabs SET paid_amount = ?, status = ? WHERE id = ?`,
            [slabPaid, slabStatus, inv.vendor_slab_id]
          );
        }
      }

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'RECORD_VENDOR_PAYMENT',
        module: 'vendor_payments',
        description: `Recorded vendor payment voucher ${voucherNo} (${payAmt}) for invoice ${inv.invoice_number}`,
        record_id: res.insertId,
        new_value: { voucher_number: voucherNo, amount: payAmt, remaining_balance: remainingBal },
        ip_address: ip,
      });

      const [vpRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT vp.*, vi.invoice_number, v.vendor_name, p.project_name
         FROM vendor_payments vp
         LEFT JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
         LEFT JOIN vendors v ON vp.vendor_id = v.vendor_id
         LEFT JOIN projects p ON vi.project_id = p.project_id
         WHERE vp.payment_id = ?`,
        [res.insertId]
      );
      return vpRows[0];
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async listVendorPayments(projectId: number) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT vp.*, vi.invoice_number, vi.project_id, vi.wbs_id,
              v.vendor_name, v.vendor_code,
              vq.quotation_number,
              COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
              cur.currency_code, cur.symbol AS currency_symbol,
              e.name AS authorized_by_name
       FROM vendor_payments vp
       JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
       LEFT JOIN vendors v ON vp.vendor_id = v.vendor_id
       LEFT JOIN vendor_quotations vq ON vp.vendor_quotation_id = vq.id
       LEFT JOIN project_wbs pw ON vi.wbs_id = pw.id
       LEFT JOIN currencies cur ON vp.currency_id = cur.currency_id
       LEFT JOIN employees e ON vp.authorized_by = e.employee_id
       WHERE vi.project_id = ? AND (vp.is_cancelled = 0 OR vp.is_cancelled IS NULL)
       ORDER BY vp.payment_date DESC, vp.payment_id DESC`,
      [projectId]
    );
    return rows;
  }

  /**
   * Consolidated Project Overview & P&L (strictly separating Customer Revenue vs 4 Cost Categories,
   * avoiding any double counting between vendor discipline work, internal labour, and materials).
   */
  static async getConsolidatedProjectOverview(projectId: number) {
    const [projRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT p.*, c.customer_name, cur.currency_code, cur.symbol AS currency_symbol,
              t.tax_name, t.tax_percentage AS tax_rate, e.name AS manager_name,
              co.country_name
       FROM projects p
       LEFT JOIN customers c ON p.customer_id = c.customer_id
       LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
       LEFT JOIN taxes t ON p.tax_id = t.tax_id
       LEFT JOIN employees e ON p.project_manager_id = e.employee_id
       LEFT JOIN countries co ON p.country_id = co.country_id
       WHERE p.project_id = ?`,
      [projectId]
    );
    if (!projRows.length) throw new Error('Project not found');
    const project = projRows[0];

    const [discRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT work_ownership, budget_amount FROM project_wbs WHERE project_id = ? AND deleted_at IS NULL`,
      [projectId]
    );
    const totalDisciplines = discRows.length;
    const vendorManagedDisciplines = discRows.filter((d) => d.work_ownership === 'vendor' || d.work_ownership === 'split').length;
    const selfManagedDisciplines = discRows.filter((d) => d.work_ownership === 'self').length;
    const totalDisciplineBudget = discRows.reduce((s, d) => s + Number(d.budget_amount || 0), 0);

    const [vqRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT vendor_id) AS total_vendors,
              COUNT(*) AS total_quotations,
              SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_quotations,
              COALESCE(SUM(CASE WHEN status = 'approved' THEN grand_total ELSE 0 END), 0) AS approved_vendor_cost
       FROM vendor_quotations
       WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );

    const [viRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total_invoices,
              COALESCE(SUM(payable_amount), 0) AS total_invoiced,
              COALESCE(SUM(paid_amount), 0) AS total_paid,
              COALESCE(SUM(balance_amount), 0) AS total_outstanding
       FROM vendor_invoices
       WHERE project_id = ? AND payment_status <> 'cancelled' AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [projectId]
    );

    const [taskRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT status, target_date, progress_percentage, planned_other_cost
       FROM tasks WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );
    const now = new Date();
    const taskSummary = {
      total: taskRows.length,
      pending: taskRows.filter((t) => t.status === 'pending').length,
      in_progress: taskRows.filter((t) => t.status === 'in_progress' || t.status === 'in-progress').length,
      completed: taskRows.filter((t) => t.status === 'completed').length,
      delayed: taskRows.filter((t) => t.status !== 'completed' && t.target_date && new Date(t.target_date) < now).length,
      avg_progress: taskRows.length
        ? Number((taskRows.reduce((s, t) => s + Number(t.progress_percentage || 0), 0) / taskRows.length).toFixed(2))
        : 0,
    };

    // Actual Labour Cost (timesheets + labour_work_logs)
    const [tsCost] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(cost), 0) AS total FROM timesheets WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );
    const [lwlCost] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(amount), 0) AS total FROM labour_work_logs WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [projectId]
    );
    const actualLabourCost = Number(tsCost[0]?.total || 0) + Number(lwlCost[0]?.total || 0);

    // Actual Materials Cost (stock_ledger consumption)
    const [matCost] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(qty_out * rate), 0) AS total
       FROM stock_ledger WHERE project_id = ? AND txn_type = 'consumption'`,
      [projectId]
    );
    const actualMaterialsCost = Number(matCost[0]?.total || 0);

    // Other Project Expenses (equipment usage + planned other cost)
    const [eqCost] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(total_cost), 0) AS total FROM equipment_usage_logs WHERE project_id = ?`,
      [projectId]
    );
    const otherExpenses = Number(eqCost[0]?.total || 0) + taskRows.reduce((s, t) => s + Number(t.planned_other_cost || 0), 0);

    const approvedDisciplineVendorCost = Number(vqRows[0]?.approved_vendor_cost || 0);
    const totalActualProjectCost = approvedDisciplineVendorCost + actualLabourCost + actualMaterialsCost + otherExpenses;

    // Customer Financial Summary (untouched, read-only)
    const [custQuote] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(total_amount), 0) AS quoted
       FROM quotations WHERE project_id = ? AND status = 'approved' AND is_deleted = 0`,
      [projectId]
    );
    const [custInv] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount), 0) AS invoiced
       FROM invoices WHERE project_id = ? AND status <> 'cancelled'`,
      [projectId]
    );
    const [custRec] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS count, COALESCE(SUM(total_amount_received), 0) AS received
       FROM customer_receipt_vouchers WHERE project_id = ? AND (is_cancelled = 0 OR is_cancelled IS NULL)`,
      [projectId]
    );

    const customerRevenue = Number(custInv[0]?.invoiced || 0) || Number(custQuote[0]?.quoted || 0) || Number(project.approved_quotation_value || 0);
    const customerReceived = Number(custRec[0]?.received || 0);
    const customerOutstanding = Math.max(0, Number(custInv[0]?.invoiced || 0) - customerReceived);
    const grossProfit = customerRevenue - totalActualProjectCost;

    const [allocSummaryRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN ownership_type = 'vendor' THEN budget_amount ELSE 0 END), 0) AS vendor_allocated,
         COALESCE(SUM(CASE WHEN ownership_type = 'self' THEN budget_amount ELSE 0 END), 0) AS self_allocated,
         COALESCE(SUM(budget_amount), 0) AS total_allocated
       FROM project_discipline_allocations
       WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );
    const [revRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(CASE WHEN status = 'approved' THEN revision_amount ELSE 0 END), 0) AS approved_revisions
       FROM discipline_budget_revisions WHERE project_id = ?`,
      [projectId]
    );
    const totalAllocated = Number(allocSummaryRows[0]?.total_allocated || 0);
    const approvedRevisions = Number(revRows[0]?.approved_revisions || 0);

    return {
      project_summary: project,
      discipline_summary: {
        total_disciplines: totalDisciplines,
        vendor_managed: vendorManagedDisciplines,
        self_managed: selfManagedDisciplines,
        original_budget: Math.max(totalDisciplineBudget - approvedRevisions, 0),
        approved_revisions: approvedRevisions,
        total_budget: totalDisciplineBudget,
        vendor_allocated: Number(allocSummaryRows[0]?.vendor_allocated || 0),
        self_allocated: Number(allocSummaryRows[0]?.self_allocated || 0),
        total_allocated: totalAllocated,
        unallocated_budget: Math.max(totalDisciplineBudget - totalAllocated, 0),
        remaining_budget: Math.max(totalDisciplineBudget - totalActualProjectCost, 0),
        progress_percent: taskSummary.avg_progress,
      },
      vendor_summary: {
        total_vendors: Number(vqRows[0]?.total_vendors || 0),
        total_quotations: Number(vqRows[0]?.total_quotations || 0),
        approved_quotations: Number(vqRows[0]?.approved_quotations || 0),
        total_invoices: Number(viRows[0]?.total_invoices || 0),
        total_vendor_cost: approvedDisciplineVendorCost,
        total_invoiced: Number(viRows[0]?.total_invoiced || 0),
        paid_amount: Number(viRows[0]?.total_paid || 0),
        outstanding_amount: Number(viRows[0]?.total_outstanding || 0),
      },
      task_summary: taskSummary,
      cost_summary: {
        approved_discipline_vendor_cost: approvedDisciplineVendorCost,
        actual_labour_cost: actualLabourCost,
        actual_materials_cost: actualMaterialsCost,
        other_project_expenses: otherExpenses,
        total_actual_project_cost: totalActualProjectCost,
      },
      customer_financial_summary: {
        customer_quotation_amount: Number(custQuote[0]?.quoted || 0),
        customer_invoices_count: Number(custInv[0]?.count || 0),
        customer_invoiced_amount: Number(custInv[0]?.invoiced || 0),
        customer_receipts_count: Number(custRec[0]?.count || 0),
        received_amount: customerReceived,
        outstanding_amount: customerOutstanding,
      },
      profit_and_loss: {
        customer_revenue: customerRevenue,
        vendor_discipline_cost: approvedDisciplineVendorCost,
        internal_labour_cost: actualLabourCost,
        material_consumption_cost: actualMaterialsCost,
        other_expenses: otherExpenses,
        total_project_cost: totalActualProjectCost,
        gross_profit: grossProfit,
        net_profit: grossProfit,
      },
    };
  }
}
