import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { roundDecimal } from './calculation.service';
import { AuditService } from './audit.service';
import { PaymentTermService, PaymentSlabInput } from './paymentTerm.service';

export interface AllocationCategoryFilters {
  status?: string;
  category_id?: number;
  search?: string;
}

const escapeXml = (str: string) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export class ProjectAllocationService {
  /**
   * Helper: Build a standardized Error with HTTP statusCode (e.g. 409 Conflict)
   */
  private static createHttpError(message: string, statusCode = 400): Error {
    const err: any = new Error(message);
    err.statusCode = statusCode;
    return err;
  }

  /**
   * Recalculates and updates `projects.approved_quotation_value` for multiple_customers projects
   */
  static async syncProjectConsolidatedValue(conn: any, projectId: number): Promise<void> {
    const [pRows]: any = await conn.query(
      `SELECT customer_management_type FROM projects WHERE project_id = ?`,
      [projectId]
    );
    if (!pRows.length || pRows[0].customer_management_type !== 'multiple_customers') return;

    const [sumRows]: any = await conn.query(
      `SELECT COALESCE(SUM(agreement_value), 0) AS total_agreed
       FROM project_customers
       WHERE project_id = ? AND is_deleted = 0
         AND status IN ('reserved','booked','agreement_pending','active')`,
      [projectId]
    );
    const totalAgreed = roundDecimal(Number(sumRows[0]?.total_agreed || 0), 2);
    await conn.query(`UPDATE projects SET approved_quotation_value = ? WHERE project_id = ?`, [totalAgreed, projectId]);
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 1. Project Allocations Inventory CRUD & Batch Generator
  // ─────────────────────────────────────────────────────────────────────────
  static async getProjectAllocations(projectId: number, filters: AllocationCategoryFilters = {}) {
    let sql = `
      SELECT
        pa.*,
        ac.category_code,
        ac.category_name,
        mu.unit_name,
        mu.unit_code,
        COALESCE(mu.symbol, pa.unit_symbol, 'Unit') AS display_unit_symbol,
        pc.id AS project_customer_id,
        pc.customer_id,
        pc.quotation_id,
        pc.booking_date,
        pc.agreement_date,
        pc.status AS customer_agreement_status,
        pc.base_amount AS agreed_base_amount,
        pc.discount_amount AS agreed_discount_amount,
        pc.tax_amount AS agreed_tax_amount,
        pc.agreement_value AS agreed_total_amount,
        pc.ownership_percentage,
        c.customer_name,
        c.customer_code,
        c.email AS customer_email,
        c.contact_number AS customer_contact,
        COALESCE((
          SELECT SUM(CASE WHEN i.is_credit_note = 1 THEN -ABS(i.total_amount) ELSE i.total_amount END)
          FROM invoices i
          WHERE i.project_customer_id = pc.id AND i.status != 'cancelled'
        ), 0) AS invoiced_amount,
        COALESCE((
          SELECT SUM(ra.allocated_amount)
          FROM receipt_allocations ra
          JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id
          WHERE crv.project_customer_id = pc.id AND COALESCE(crv.is_cancelled, 0) = 0
        ), 0) + COALESCE((
          SELECT SUM(ip.amount)
          FROM invoice_payments ip
          JOIN invoices inv ON ip.invoice_id = inv.invoice_id
          WHERE inv.project_customer_id = pc.id AND ip.status = 'completed'
        ), 0) AS paid_amount,
        COALESCE((
          SELECT COUNT(*) FROM payment_slabs ps
          WHERE ps.project_customer_id = pc.id AND ps.is_deleted = 0
        ), 0) AS milestone_count
      FROM project_allocations pa
      LEFT JOIN allocation_categories ac ON pa.category_id = ac.id
      LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
      LEFT JOIN project_customers pc ON pa.id = pc.allocation_id AND pc.is_deleted = 0 AND pc.status IN ('reserved','booked','agreement_pending','active')
      LEFT JOIN customers c ON pc.customer_id = c.customer_id
      WHERE pa.project_id = ? AND pa.is_deleted = 0
    `;
    const params: any[] = [projectId];

    if (filters.status) {
      sql += ` AND pa.status = ?`;
      params.push(filters.status);
    }
    if (filters.category_id) {
      sql += ` AND pa.category_id = ?`;
      params.push(Number(filters.category_id));
    }
    if (filters.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      sql += ` AND (pa.allocation_code LIKE ? OR pa.allocation_name LIKE ? OR pa.category_label LIKE ? OR c.customer_name LIKE ? OR c.customer_code LIKE ?)`;
      params.push(q, q, q, q, q);
    }

    sql += ` ORDER BY pa.allocation_code ASC, pa.id ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const agreed = Number(r.agreed_total_amount || 0);
      const invoiced = Math.max(0, Number(r.invoiced_amount || 0));
      const paid = Number(r.paid_amount || 0);
      return {
        ...r,
        quantity_or_size: Number(r.quantity_or_size || 0),
        base_rate: Number(r.base_rate || 0),
        base_value: Number(r.base_value || 0),
        agreed_total_amount: agreed,
        invoiced_amount: invoiced,
        paid_amount: paid,
        outstanding_amount: Math.max(0, roundDecimal(invoiced - paid, 2)),
        unbilled_amount: Math.max(0, roundDecimal(agreed - invoiced, 2)),
      };
    });
  }

  static async createAllocation(projectId: number, data: any, userId?: number, ipAddress?: string) {
    const code = String(data.allocation_code || '').trim();
    const name = String(data.allocation_name || code).trim();
    if (!code || !name) {
      throw this.createHttpError('allocation_code and allocation_name are required', 400);
    }

    const qty = Number(data.quantity_or_size !== undefined ? data.quantity_or_size : 1);
    const rate = Number(data.base_rate || 0);
    const baseVal =
      data.base_value !== undefined && data.base_value !== null && data.base_value !== ''
        ? roundDecimal(Number(data.base_value), 2)
        : roundDecimal(qty * rate, 2);

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [dupRows]: any = await conn.query(
        `SELECT id FROM project_allocations WHERE project_id = ? AND allocation_code = ? AND is_deleted = 0`,
        [projectId, code]
      );
      if (dupRows.length > 0) {
        throw this.createHttpError(`Allocation code '${code}' already exists in this project`, 409);
      }

      let unitSymbol = data.unit_symbol || 'Unit';
      if (data.unit_id && !data.unit_symbol) {
        const [uRows]: any = await conn.query(`SELECT symbol, unit_code FROM measurement_units WHERE unit_id = ?`, [data.unit_id]);
        if (uRows.length > 0) unitSymbol = uRows[0].symbol || uRows[0].unit_code;
      }

      let catLabel = data.category_label || null;
      if (data.category_id && !catLabel) {
        const [cRows]: any = await conn.query(`SELECT category_name FROM allocation_categories WHERE id = ?`, [data.category_id]);
        if (cRows.length > 0) catLabel = cRows[0].category_name;
      }

      const [res]: any = await conn.query(
        `INSERT INTO project_allocations (
          project_id, allocation_code, allocation_name, category_id, category_label,
          unit_id, unit_symbol, quantity_or_size, base_rate, base_value, attributes_json,
          status, notes, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)`,
        [
          projectId,
          code,
          name,
          data.category_id ? Number(data.category_id) : null,
          catLabel,
          data.unit_id ? Number(data.unit_id) : null,
          unitSymbol,
          qty,
          rate,
          baseVal,
          data.attributes_json ? (typeof data.attributes_json === 'string' ? data.attributes_json : JSON.stringify(data.attributes_json)) : null,
          data.notes || null,
          userId || null,
        ]
      );

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'CREATE_PROJECT_ALLOCATION',
        module: 'project_allocations',
        description: `Created project allocation ${code} (${name}) for project #${projectId}`,
        record_id: res.insertId,
        ip_address: ipAddress,
      });

      const list = await this.getProjectAllocations(projectId);
      return list.find(a => a.id === res.insertId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async batchCreateAllocations(projectId: number, items: any[], userId?: number, ipAddress?: string) {
    if (!Array.isArray(items) || items.length === 0) {
      throw this.createHttpError('At least one allocation item is required', 400);
    }
    const created: any[] = [];
    for (const item of items) {
      const rec = await this.createAllocation(projectId, item, userId, ipAddress);
      if (rec) created.push(rec);
    }
    return created;
  }

  static async updateAllocation(allocationId: number, data: any, userId?: number, ipAddress?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows]: any = await conn.query(
        `SELECT * FROM project_allocations WHERE id = ? AND is_deleted = 0 FOR UPDATE`,
        [allocationId]
      );
      if (rows.length === 0) throw this.createHttpError('Allocation not found', 404);
      const current = rows[0];

      if (data.allocation_code && data.allocation_code.trim() !== current.allocation_code) {
        const [dup]: any = await conn.query(
          `SELECT id FROM project_allocations WHERE project_id = ? AND allocation_code = ? AND id != ? AND is_deleted = 0`,
          [current.project_id, data.allocation_code.trim(), allocationId]
        );
        if (dup.length > 0) throw this.createHttpError(`Allocation code '${data.allocation_code.trim()}' already exists`, 409);
      }

      const qty = data.quantity_or_size !== undefined ? Number(data.quantity_or_size) : Number(current.quantity_or_size);
      const rate = data.base_rate !== undefined ? Number(data.base_rate) : Number(current.base_rate);
      const baseVal = data.base_value !== undefined ? Number(data.base_value) : roundDecimal(qty * rate, 2);

      const fields: string[] = [];
      const params: any[] = [];
      if (data.allocation_code !== undefined) { fields.push('allocation_code = ?'); params.push(data.allocation_code.trim()); }
      if (data.allocation_name !== undefined) { fields.push('allocation_name = ?'); params.push(data.allocation_name.trim()); }
      if (data.category_id !== undefined) { fields.push('category_id = ?'); params.push(data.category_id || null); }
      if (data.category_label !== undefined) { fields.push('category_label = ?'); params.push(data.category_label || null); }
      if (data.unit_id !== undefined) { fields.push('unit_id = ?'); params.push(data.unit_id || null); }
      if (data.unit_symbol !== undefined) { fields.push('unit_symbol = ?'); params.push(data.unit_symbol || 'Unit'); }
      if (data.quantity_or_size !== undefined) { fields.push('quantity_or_size = ?'); params.push(qty); }
      if (data.base_rate !== undefined) { fields.push('base_rate = ?'); params.push(rate); }
      fields.push('base_value = ?'); params.push(baseVal);
      if (data.attributes_json !== undefined) {
        fields.push('attributes_json = ?');
        params.push(typeof data.attributes_json === 'string' ? data.attributes_json : JSON.stringify(data.attributes_json));
      }
      if (data.notes !== undefined) { fields.push('notes = ?'); params.push(data.notes || null); }
      fields.push('updated_by = ?'); params.push(userId || null);
      params.push(allocationId);

      await conn.query(`UPDATE project_allocations SET ${fields.join(', ')} WHERE id = ?`, params);

      // Sync display unit_number on active project_customers rows cleanly
      const updatedCode = data.allocation_code ? data.allocation_code.trim() : current.allocation_code;
      await conn.query(
        `UPDATE project_customers SET unit_number = ?, allocated_area_sqft = ? WHERE allocation_id = ? AND is_deleted = 0 AND status IN ('reserved','booked','agreement_pending','active')`,
        [updatedCode, qty, allocationId]
      );

      await conn.commit();
      await AuditService.log({
        user_id: userId,
        action: 'UPDATE_PROJECT_ALLOCATION',
        module: 'project_allocations',
        description: `Updated allocation #${allocationId} (${updatedCode})`,
        record_id: allocationId,
        old_value: current,
        new_value: data,
        ip_address: ipAddress,
      });

      const list = await this.getProjectAllocations(current.project_id);
      return list.find(a => a.id === allocationId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async softDeleteAllocation(allocationId: number, userId?: number, ipAddress?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows]: any = await conn.query(`SELECT * FROM project_allocations WHERE id = ? AND is_deleted = 0 FOR UPDATE`, [allocationId]);
      if (rows.length === 0) throw this.createHttpError('Allocation not found', 404);
      const alloc = rows[0];

      if (alloc.status !== 'available' && alloc.status !== 'cancelled') {
        throw this.createHttpError(`Cannot delete allocation '${alloc.allocation_code}' while its status is '${alloc.status}'`, 409);
      }
      const [invRows]: any = await conn.query(`SELECT COUNT(*) AS cnt FROM invoices WHERE allocation_id = ?`, [allocationId]);
      if (Number(invRows[0]?.cnt || 0) > 0) {
        throw this.createHttpError('Cannot delete allocation with existing invoice history', 409);
      }

      await conn.query(`UPDATE project_allocations SET is_deleted = 1, deleted_at = NOW(), updated_by = ? WHERE id = ?`, [userId || null, allocationId]);
      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'DELETE_PROJECT_ALLOCATION',
        module: 'project_allocations',
        description: `Soft-deleted allocation ${alloc.allocation_code}`,
        record_id: allocationId,
        ip_address: ipAddress,
      });
      return { deleted: true };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 2. Customer Assignment, Lifecycle Update, Transfer & Cancellation
  // ─────────────────────────────────────────────────────────────────────────
  static async assignCustomerToAllocation(projectId: number, data: any, userId?: number, ipAddress?: string) {
    if (!data.customer_id) throw this.createHttpError('customer_id is required', 400);
    if (!data.allocation_id) throw this.createHttpError('allocation_id is required', 400);

    const status: 'reserved' | 'booked' | 'agreement_pending' | 'active' =
      ['reserved', 'booked', 'agreement_pending', 'active'].includes(data.status) ? data.status : 'active';
    const allocTargetStatus = status === 'active' ? 'allocated' : status;

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // 1. Lock target allocation row FOR UPDATE to guarantee concurrency safety
      const [allocRows]: any = await conn.query(
        `SELECT * FROM project_allocations WHERE id = ? AND project_id = ? AND is_deleted = 0 FOR UPDATE`,
        [Number(data.allocation_id), projectId]
      );
      if (allocRows.length === 0) {
        throw this.createHttpError('Allocation item not found in this project', 404);
      }
      const alloc = allocRows[0];
      if (alloc.status !== 'available') {
        throw this.createHttpError(`Allocation '${alloc.allocation_code}' is currently '${alloc.status}' and cannot be double-booked.`, 409);
      }

      // 2. Lock any active assignment check
      const [activePc]: any = await conn.query(
        `SELECT id, customer_id FROM project_customers
         WHERE allocation_id = ? AND is_deleted = 0 AND status IN ('reserved','booked','agreement_pending','active')
         FOR UPDATE`,
        [alloc.id]
      );
      if (activePc.length > 0) {
        throw this.createHttpError(`Allocation '${alloc.allocation_code}' is already assigned to another customer.`, 409);
      }

      // 3. Project currency & tax defaults
      const [projRows]: any = await conn.query(`SELECT currency_id FROM projects WHERE project_id = ?`, [projectId]);
      const currencyId = data.currency_id || projRows[0]?.currency_id || 1;
      const baseAmount = data.base_amount !== undefined ? roundDecimal(Number(data.base_amount), 2) : Number(alloc.base_value || 0);
      const discountAmount = roundDecimal(Number(data.discount_amount || 0), 2);
      const taxPct = Number(data.tax_percentage || 0);
      const taxableAmount = Math.max(0, roundDecimal(baseAmount - discountAmount, 2));
      const taxAmount = data.tax_amount !== undefined ? roundDecimal(Number(data.tax_amount), 2) : roundDecimal((taxableAmount * taxPct) / 100, 2);
      const agreementValue =
        data.agreement_value !== undefined && data.agreement_value !== null && data.agreement_value !== ''
          ? roundDecimal(Number(data.agreement_value), 2)
          : roundDecimal(taxableAmount + taxAmount, 2);

      // 4. Insert project_customers (DB UNIQUE uq_active_allocation protects even under concurrent races)
      let projectCustomerId: number;
      try {
        const [ins]: any = await conn.query(
          `INSERT INTO project_customers (
            project_id, allocation_id, customer_id, currency_id, tax_id, tax_percentage,
            unit_number, allocated_area_sqft, ownership_percentage, split_rule,
            base_amount, discount_amount, tax_amount, agreement_value,
            is_primary_billing_contact, booking_date, agreement_date, status, remarks, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            projectId,
            alloc.id,
            Number(data.customer_id),
            currencyId,
            data.tax_id || null,
            taxPct,
            alloc.allocation_code,
            Number(alloc.quantity_or_size || 0),
            data.ownership_percentage !== undefined ? Number(data.ownership_percentage) : 100,
            data.split_rule || 'percentage',
            baseAmount,
            discountAmount,
            taxAmount,
            agreementValue,
            data.is_primary_billing_contact !== undefined ? (data.is_primary_billing_contact ? 1 : 0) : 1,
            data.booking_date || new Date().toISOString().slice(0, 10),
            data.agreement_date || null,
            status,
            data.remarks || null,
            userId || null,
          ]
        );
        projectCustomerId = ins.insertId;
      } catch (dbErr: any) {
        if (dbErr?.code === 'ER_DUP_ENTRY') {
          throw this.createHttpError(`Allocation '${alloc.allocation_code}' was already booked concurrently.`, 409);
        }
        throw dbErr;
      }

      // 5. Insert Co-Buyers / Joint Owners if passed
      if (Array.isArray(data.co_applicants)) {
        for (const ca of data.co_applicants) {
          if (!ca?.co_applicant_name?.trim()) continue;
          await conn.query(
            `INSERT INTO customer_co_applicants (
              project_customer_id, co_applicant_name, relationship, id_type, id_number,
              share_percentage, pan_number, aadhar_number, contact_number, email
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              projectCustomerId,
              ca.co_applicant_name.trim(),
              ca.relationship || null,
              ca.id_type || null,
              ca.id_number || null,
              Number(ca.share_percentage || 0),
              ca.pan_number || null,
              ca.aadhar_number || null,
              ca.contact_number || null,
              ca.email || null,
            ]
          );
        }
      }

      // 6. Update Allocation Status + Project Consolidated Value
      await conn.query(`UPDATE project_allocations SET status = ?, updated_by = ? WHERE id = ?`, [allocTargetStatus, userId || null, alloc.id]);
      await this.syncProjectConsolidatedValue(conn, projectId);

      // 7. Create/Update per-customer billing_master record
      await conn.query(
        `INSERT INTO billing_master (project_id, customer_id, project_customer_id, total_contract_amount, total_invoiced_amount, total_received_amount, total_outstanding_amount, currency_id)
         VALUES (?, ?, ?, ?, 0, 0, ?, ?)
         ON DUPLICATE KEY UPDATE total_contract_amount = VALUES(total_contract_amount), currency_id = VALUES(currency_id)`,
        [projectId, Number(data.customer_id), projectCustomerId, agreementValue, agreementValue, currencyId]
      );

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'ASSIGN_CUSTOMER_ALLOCATION',
        module: 'project_customers',
        description: `Assigned Customer #${data.customer_id} to Allocation ${alloc.allocation_code} (${status}), Agreed Amount: ${agreementValue}`,
        record_id: projectCustomerId,
        new_value: { project_id: projectId, allocation_id: alloc.id, customer_id: data.customer_id, status, agreement_value: agreementValue },
        ip_address: ipAddress,
      });

      return await this.getCustomerWorkspace(projectId, projectCustomerId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async updateCustomerAgreement(projectCustomerId: number, data: any, userId?: number, ipAddress?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows]: any = await conn.query(`SELECT * FROM project_customers WHERE id = ? AND is_deleted = 0 FOR UPDATE`, [projectCustomerId]);
      if (rows.length === 0) throw this.createHttpError('Customer agreement not found', 404);
      const pc = rows[0];

      // Block direct value edits if an approved quotation is locked unless explicit quotation_id sync
      if (pc.quotation_id && data.agreement_value !== undefined && Number(data.agreement_value) !== Number(pc.agreement_value) && !data.from_quotation_sync) {
        const [qRows]: any = await conn.query(`SELECT status FROM quotations WHERE quotation_id = ?`, [pc.quotation_id]);
        if (qRows[0]?.status === 'approved') {
          throw this.createHttpError('Agreement value is locked by an approved customer quotation. Create a quotation revision instead.', 409);
        }
      }

      const fields: string[] = [];
      const params: any[] = [];
      if (data.status && ['reserved', 'booked', 'agreement_pending', 'active'].includes(data.status)) {
        fields.push('status = ?');
        params.push(data.status);
        if (pc.allocation_id) {
          const allocStatus = data.status === 'active' ? 'allocated' : data.status;
          await conn.query(`UPDATE project_allocations SET status = ?, updated_by = ? WHERE id = ?`, [allocStatus, userId || null, pc.allocation_id]);
        }
      }
      if (data.booking_date !== undefined) { fields.push('booking_date = ?'); params.push(data.booking_date || null); }
      if (data.agreement_date !== undefined) { fields.push('agreement_date = ?'); params.push(data.agreement_date || null); }
      if (data.ownership_percentage !== undefined) { fields.push('ownership_percentage = ?'); params.push(Number(data.ownership_percentage)); }
      if (data.base_amount !== undefined) { fields.push('base_amount = ?'); params.push(roundDecimal(Number(data.base_amount), 2)); }
      if (data.discount_amount !== undefined) { fields.push('discount_amount = ?'); params.push(roundDecimal(Number(data.discount_amount), 2)); }
      if (data.tax_amount !== undefined) { fields.push('tax_amount = ?'); params.push(roundDecimal(Number(data.tax_amount), 2)); }
      if (data.agreement_value !== undefined) { fields.push('agreement_value = ?'); params.push(roundDecimal(Number(data.agreement_value), 2)); }
      if (data.tax_id !== undefined) { fields.push('tax_id = ?'); params.push(data.tax_id || null); }
      if (data.tax_percentage !== undefined) { fields.push('tax_percentage = ?'); params.push(Number(data.tax_percentage)); }
      if (data.is_primary_billing_contact !== undefined) { fields.push('is_primary_billing_contact = ?'); params.push(data.is_primary_billing_contact ? 1 : 0); }
      if (data.remarks !== undefined) { fields.push('remarks = ?'); params.push(data.remarks || null); }

      if (fields.length > 0) {
        params.push(projectCustomerId);
        await conn.query(`UPDATE project_customers SET ${fields.join(', ')} WHERE id = ?`, params);
      }

      await this.syncProjectConsolidatedValue(conn, pc.project_id);
      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'UPDATE_CUSTOMER_AGREEMENT',
        module: 'project_customers',
        description: `Updated customer agreement #${projectCustomerId}`,
        record_id: projectCustomerId,
        old_value: pc,
        new_value: data,
        ip_address: ipAddress,
      });

      return await this.getCustomerWorkspace(pc.project_id, projectCustomerId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async transferAllocation(projectCustomerId: number, data: { new_customer_id: number; transfer_reason: string; new_agreement_value?: number }, userId?: number, ipAddress?: string) {
    if (!data.new_customer_id || !data.transfer_reason?.trim()) {
      throw this.createHttpError('new_customer_id and transfer_reason are mandatory', 400);
    }

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [pcRows]: any = await conn.query(`SELECT * FROM project_customers WHERE id = ? AND is_deleted = 0 FOR UPDATE`, [projectCustomerId]);
      if (pcRows.length === 0) throw this.createHttpError('Agreement not found', 404);
      const oldPc = pcRows[0];

      if (!['reserved', 'booked', 'agreement_pending', 'active'].includes(oldPc.status)) {
        throw this.createHttpError(`Cannot transfer agreement with status '${oldPc.status}'`, 409);
      }
      if (Number(data.new_customer_id) === Number(oldPc.customer_id)) {
        throw this.createHttpError('Transferee customer must differ from current customer', 400);
      }

      if (oldPc.allocation_id) {
        await conn.query(`SELECT id FROM project_allocations WHERE id = ? FOR UPDATE`, [oldPc.allocation_id]);
      }

      const [invRows]: any = await conn.query(
        `SELECT COALESCE(SUM(CASE WHEN is_credit_note = 1 THEN -ABS(total_amount) ELSE total_amount END), 0) AS total_billed
         FROM invoices WHERE project_customer_id = ? AND status != 'cancelled'`,
        [projectCustomerId]
      );
      const totalBilled = Number(invRows[0]?.total_billed || 0);
      const remainingUnbilled = Math.max(0, roundDecimal(Number(oldPc.agreement_value || 0) - totalBilled, 2));
      const newAgreedVal = data.new_agreement_value !== undefined ? roundDecimal(Number(data.new_agreement_value), 2) : remainingUnbilled;

      // Soft-close strictly unbilled/unpaid payment_slabs for old owner (preserve invoiced/paid slabs!)
      await conn.query(
        `UPDATE payment_slabs SET is_deleted = 1 WHERE project_customer_id = ? AND is_invoiced = 0 AND paid_amount = 0`,
        [projectCustomerId]
      );

      // Mark old agreement as transferred FIRST so generated active_allocation_flag becomes NULL cleanly
      await conn.query(
        `UPDATE project_customers SET status = 'transferred', transferred_at = CURRENT_TIMESTAMP, transfer_reason = ? WHERE id = ?`,
        [data.transfer_reason.trim(), projectCustomerId]
      );

      // Insert transferee agreement
      const [newIns]: any = await conn.query(
        `INSERT INTO project_customers (
          project_id, allocation_id, customer_id, currency_id, tax_id, tax_percentage,
          unit_number, allocated_area_sqft, ownership_percentage, split_rule,
          base_amount, discount_amount, tax_amount, agreement_value,
          is_primary_billing_contact, booking_date, status, remarks, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 1, CURRENT_DATE, 'active', ?, ?)`,
        [
          oldPc.project_id,
          oldPc.allocation_id || null,
          Number(data.new_customer_id),
          oldPc.currency_id || null,
          oldPc.tax_id || null,
          oldPc.tax_percentage || 0,
          oldPc.unit_number,
          oldPc.allocated_area_sqft || 0,
          oldPc.ownership_percentage || 100,
          oldPc.split_rule || 'percentage',
          newAgreedVal,
          newAgreedVal,
          `Transferred from agreement #${projectCustomerId}: ${data.transfer_reason.trim()}`,
          userId || null,
        ]
      );
      const newPcId = newIns.insertId;

      await conn.query(`UPDATE project_customers SET transferred_to_id = ? WHERE id = ?`, [newPcId, projectCustomerId]);
      if (oldPc.allocation_id) {
        await conn.query(`UPDATE project_allocations SET status = 'allocated', updated_by = ? WHERE id = ?`, [userId || null, oldPc.allocation_id]);
      }

      await this.syncProjectConsolidatedValue(conn, oldPc.project_id);
      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'TRANSFER_CUSTOMER_ALLOCATION',
        module: 'project_customers',
        description: `Transferred allocation ${oldPc.unit_number || oldPc.allocation_id} from Customer #${oldPc.customer_id} to Customer #${data.new_customer_id}. Reason: ${data.transfer_reason}`,
        record_id: projectCustomerId,
        old_value: { project_customer_id: projectCustomerId, customer_id: oldPc.customer_id, agreement_value: oldPc.agreement_value },
        new_value: { new_project_customer_id: newPcId, customer_id: data.new_customer_id, agreement_value: newAgreedVal },
        ip_address: ipAddress,
      });

      return { old_project_customer_id: projectCustomerId, new_project_customer_id: newPcId };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async cancelCustomerAllocation(projectCustomerId: number, reason: string, userId?: number, ipAddress?: string) {
    if (!reason?.trim()) throw this.createHttpError('Cancellation reason is required', 400);

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [pcRows]: any = await conn.query(`SELECT * FROM project_customers WHERE id = ? AND is_deleted = 0 FOR UPDATE`, [projectCustomerId]);
      if (pcRows.length === 0) throw this.createHttpError('Agreement not found', 404);
      const pc = pcRows[0];

      if (pc.status === 'cancelled' || pc.status === 'transferred') {
        throw this.createHttpError(`Agreement is already '${pc.status}'`, 409);
      }

      const [invRows]: any = await conn.query(
        `SELECT COUNT(*) AS cnt FROM invoices WHERE project_customer_id = ? AND status != 'cancelled' AND is_credit_note = 0`,
        [projectCustomerId]
      );
      if (Number(invRows[0]?.cnt || 0) > 0) {
        throw this.createHttpError('Cannot cancel allocation while active invoices exist. Cancel invoices or issue credit notes first.', 409);
      }

      const [rcpRows]: any = await conn.query(
        `SELECT COUNT(*) AS cnt FROM customer_receipt_vouchers WHERE project_customer_id = ? AND COALESCE(is_cancelled, 0) = 0`,
        [projectCustomerId]
      );
      if (Number(rcpRows[0]?.cnt || 0) > 0) {
        throw this.createHttpError('Cannot cancel allocation while unreversed receipts exist. Reverse receipts first.', 409);
      }

      // Close unbilled slabs and cancel agreement
      await conn.query(`UPDATE payment_slabs SET is_deleted = 1 WHERE project_customer_id = ? AND is_invoiced = 0`, [projectCustomerId]);
      await conn.query(
        `UPDATE project_customers SET status = 'cancelled', transfer_reason = ? WHERE id = ?`,
        [reason.trim(), projectCustomerId]
      );
      if (pc.allocation_id) {
        await conn.query(`UPDATE project_allocations SET status = 'available', updated_by = ? WHERE id = ?`, [userId || null, pc.allocation_id]);
      }

      await this.syncProjectConsolidatedValue(conn, pc.project_id);
      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'CANCEL_CUSTOMER_ALLOCATION',
        module: 'project_customers',
        description: `Cancelled customer agreement #${projectCustomerId} for Customer #${pc.customer_id}. Reason: ${reason}`,
        record_id: projectCustomerId,
        old_value: { status: pc.status },
        new_value: { status: 'cancelled', reason },
        ip_address: ipAddress,
      });

      return { cancelled: true, project_customer_id: projectCustomerId };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 3. Customer-Wise Payment Milestones (Unified in `payment_slabs`)
  // ─────────────────────────────────────────────────────────────────────────
  static async getCustomerSlabs(projectId: number, projectCustomerId: number) {
    const [rows]: any = await dbPool.query(
      `SELECT ps.*,
              inv.invoice_id, inv.invoice_number, inv.invoice_date, inv.status AS invoice_status, inv.total_amount AS invoice_total
       FROM payment_slabs ps
       LEFT JOIN invoices inv ON (ps.id = inv.slab_id AND inv.status != 'cancelled' AND inv.is_credit_note = 0)
       WHERE ps.project_id = ? AND ps.project_customer_id = ? AND ps.is_deleted = 0
       ORDER BY ps.sort_order ASC, ps.id ASC`,
      [projectId, projectCustomerId]
    );
    return rows;
  }

  static async saveCustomerSlabs(projectId: number, projectCustomerId: number, slabs: PaymentSlabInput[], userId?: number, ipAddress?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [pcRows]: any = await conn.query(
        `SELECT pc.*, q.subtotal_amount AS q_sub, q.discount_amount AS q_disc, q.tax_amount AS q_tax, q.total_amount AS q_total
         FROM project_customers pc
         LEFT JOIN quotations q ON pc.quotation_id = q.quotation_id AND q.is_deleted = 0 AND q.status = 'approved'
         WHERE pc.id = ? AND pc.project_id = ? AND pc.is_deleted = 0 FOR UPDATE`,
        [projectCustomerId, projectId]
      );
      if (pcRows.length === 0) throw this.createHttpError('Customer agreement not found', 404);
      const pc = pcRows[0];

      const targetTotal = pc.quotation_id && pc.q_total ? Number(pc.q_total) : Number(pc.agreement_value || 0);
      if (targetTotal <= 0) {
        throw this.createHttpError('Agreed Total Amount must be greater than 0 before saving milestones', 400);
      }

      const subtotal = pc.quotation_id && pc.q_sub !== null ? Number(pc.q_sub) : Number(pc.base_amount || targetTotal);
      const discount = pc.quotation_id && pc.q_disc !== null ? Number(pc.q_disc) : Number(pc.discount_amount || 0);
      const tax = pc.quotation_id && pc.q_tax !== null ? Number(pc.q_tax) : Number(pc.tax_amount || 0);

      // Preserve invoiced slabs; replace only uninvoiced slabs, validating full total
      const [lockedSlabs]: any = await conn.query(
        `SELECT * FROM payment_slabs WHERE project_customer_id = ? AND project_id = ? AND is_deleted = 0 AND is_invoiced = 1 FOR UPDATE`,
        [projectCustomerId, projectId]
      );
      const lockedAmount = lockedSlabs.reduce((s: number, l: any) => s + Number(l.calculated_amount || 0), 0);
      const remainingAmount = roundDecimal(targetTotal - lockedAmount, 2);

      // Filter incoming non-invoiced slabs if editing alongside locked slabs
      const editableIncoming = slabs.filter(s => !s.id || !lockedSlabs.some((l: any) => Number(l.id) === Number(s.id)));
      if (lockedSlabs.length > 0 && editableIncoming.length === 0 && Math.abs(remainingAmount) > 0.05) {
        throw this.createHttpError(`Remaining unbilled balance (${remainingAmount}) must be covered by milestones.`, 400);
      }

      const validatedAll =
        lockedSlabs.length === 0
          ? PaymentTermService.validateAndCalculateSlabs(slabs, targetTotal, subtotal, discount, tax)
          : (() => {
            // Validate editable slabs against full total ONLY if user supplied percentages summing 100 or remaining fixed
            const lockedPct = lockedSlabs.reduce((s: number, l: any) => s + Number(l.percentage || 0), 0);
            const incomingPct = editableIncoming.reduce((s: number, x: any) => s + Number(x.percentage || 0), 0);
            if (incomingPct > 0 && Math.abs(lockedPct + incomingPct - 100) <= 0.05) {
              const remPctScale = editableIncoming.map((x: any, idx: number) => {
                const pct = Number(x.percentage || 0);
                const ratio = (100 - lockedPct) > 0 ? pct / (100 - lockedPct) : 0;
                const calc = idx === editableIncoming.length - 1 ? 0 : roundDecimal(remainingAmount * ratio, 2);
                return { ...x, calculated_amount: calc };
              });
              const prevSum = remPctScale.slice(0, -1).reduce((s, r) => s + Number(r.calculated_amount || 0), 0);
              if (remPctScale.length > 0) {
                remPctScale[remPctScale.length - 1].calculated_amount = roundDecimal(remainingAmount - prevSum, 2);
              }
              return remPctScale;
            }
            return PaymentTermService.validateAndCalculateSlabs(editableIncoming, remainingAmount);
          })();

      await conn.query(
        `UPDATE payment_slabs SET is_deleted = 1 WHERE project_customer_id = ? AND project_id = ? AND is_invoiced = 0`,
        [projectCustomerId, projectId]
      );

      let sortIdx = lockedSlabs.length + 1;
      for (const s of validatedAll) {
        await conn.query(
          `INSERT INTO payment_slabs (
            quotation_id, project_id, customer_id, project_customer_id, allocation_id,
            term_id, module_type, discipline_id, slab_name, percentage, fixed_amount,
            base_amount, discount_amount, tax_amount, calculated_amount, paid_amount,
            due_date, milestone_name, invoice_rule, trigger_type, trigger_reference,
            sort_order, is_invoiced, status, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 0, 'pending', 0)`,
          [
            pc.quotation_id || null,
            projectId,
            pc.customer_id,
            projectCustomerId,
            pc.allocation_id || null,
            s.term_id || null,
            s.module_type || 'discipline',
            s.discipline_id || null,
            s.slab_name,
            s.percentage || null,
            s.fixed_amount || null,
            s.base_amount !== undefined ? s.base_amount : s.calculated_amount,
            s.discount_amount || 0,
            s.tax_amount || 0,
            s.calculated_amount,
            s.due_date || null,
            s.milestone_name || s.slab_name,
            s.invoice_rule || 'milestone_completed',
            (s as any).trigger_type || 'milestone',
            (s as any).trigger_reference || null,
            s.sort_order || sortIdx++,
          ]
        );
      }

      await conn.commit();
      await AuditService.log({
        user_id: userId,
        action: 'SAVE_CUSTOMER_SLABS',
        module: 'payment_slabs',
        description: `Configured ${validatedAll.length} payment milestones for agreement #${projectCustomerId} (Total: ${targetTotal})`,
        record_id: projectCustomerId,
        ip_address: ipAddress,
      });

      return await this.getCustomerSlabs(projectId, projectCustomerId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 4. Customer-Project Drilldown Workspace & Running Financial Ledger
  // ─────────────────────────────────────────────────────────────────────────
  static async getCustomerLedger(projectId: number, projectCustomerId: number) {
    const [pcRows]: any = await dbPool.query(
      `SELECT pc.*,
              p.project_name, p.project_code, p.currency_id AS project_currency_id,
              cur.currency_code, cur.symbol AS currency_symbol,
              c.customer_name, c.customer_code, c.email AS customer_email, c.contact_number AS customer_contact, c.address AS customer_address,
              pa.allocation_code, pa.allocation_name, pa.quantity_or_size, pa.base_rate, pa.base_value,
              COALESCE(mu.symbol, pa.unit_symbol, 'Unit') AS unit_symbol,
              COALESCE(ac.category_name, pa.category_label, 'Allocation') AS category_name
       FROM project_customers pc
       JOIN projects p ON pc.project_id = p.project_id
       JOIN customers c ON pc.customer_id = c.customer_id
       LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
       LEFT JOIN allocation_categories ac ON pa.category_id = ac.id
       LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
       LEFT JOIN currencies cur ON COALESCE(pc.currency_id, p.currency_id, 1) = cur.currency_id
       WHERE pc.id = ? AND pc.project_id = ? AND pc.is_deleted = 0`,
      [projectCustomerId, projectId]
    );
    if (pcRows.length === 0) throw this.createHttpError('Customer project agreement not found', 404);
    const pc = pcRows[0];

    const [invoices]: any = await dbPool.query(
      `SELECT i.*,
              COALESCE((
                SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = i.invoice_id AND ip.status = 'completed'
              ), 0) + COALESCE((
                SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id WHERE ra.invoice_id = i.invoice_id AND COALESCE(crv.is_cancelled, 0) = 0
              ), 0) AS paid_amount
       FROM invoices i
       WHERE i.project_id = ? AND i.project_customer_id = ?
       ORDER BY i.invoice_date ASC, i.invoice_id ASC`,
      [projectId, projectCustomerId]
    );

    const [demands]: any = await dbPool.query(
      `SELECT * FROM discipline_demands WHERE project_id = ? AND project_customer_id = ? ORDER BY created_at ASC, demand_id ASC`,
      [projectId, projectCustomerId]
    );

    const [receipts]: any = await dbPool.query(
      `SELECT crv.*, inv.invoice_number
       FROM customer_receipt_vouchers crv
       LEFT JOIN invoices inv ON crv.invoice_id = inv.invoice_id
       WHERE crv.project_id = ? AND crv.project_customer_id = ?
       ORDER BY crv.receipt_date ASC, crv.receipt_id ASC`,
      [projectId, projectCustomerId]
    );

    const [tdsCredits]: any = await dbPool.query(
      `SELECT * FROM customer_tds_credits WHERE project_customer_id = ? ORDER BY created_at ASC`,
      [projectCustomerId]
    );

    // Chronological Ledger Timeline (Invoices Debit, Credit Notes Credit, Receipts Credit, Cancelled Receipts Reversal)
    const entries: any[] = [];

    for (const inv of invoices) {
      if (inv.status === 'cancelled') continue;
      const isCN = Number(inv.is_credit_note) === 1;
      entries.push({
        entry_date: inv.invoice_date,
        reference_no: inv.invoice_number,
        entry_type: isCN ? 'CREDIT NOTE' : 'INVOICE',
        particulars: isCN
          ? `Credit Note${inv.credit_note_reason ? ` (${inv.credit_note_reason})` : ''}`
          : `${inv.billing_period ? `[${inv.billing_period}] ` : ''}Tax Invoice (${inv.status.toUpperCase()})`,
        debit: isCN ? 0 : roundDecimal(Number(inv.total_amount || 0), 2),
        credit: isCN ? roundDecimal(Math.abs(Number(inv.total_amount || 0)), 2) : 0,
        status: inv.status,
        sort_id: inv.invoice_id,
      });
    }

    for (const rcp of receipts) {
      if (!rcp.is_cancelled) {
        entries.push({
          entry_date: rcp.receipt_date,
          reference_no: rcp.receipt_number,
          entry_type: 'RECEIPT',
          particulars: `Payment Receipt via ${(rcp.payment_mode || 'BANK').toUpperCase()}${rcp.instrument_reference ? ` (Ref: ${rcp.instrument_reference})` : ''}`,
          debit: 0,
          credit: roundDecimal(Number(rcp.total_amount_received || 0), 2),
          status: rcp.clearance_status || 'realised',
          sort_id: rcp.receipt_id,
        });
      }
    }

    for (const tds of tdsCredits) {
      if (tds.status === 'rejected') continue;
      entries.push({
        entry_date: tds.challan_date || tds.created_at,
        reference_no: tds.form_16b_ack_no || `TDS-${tds.id}`,
        entry_type: 'TAX CREDIT',
        particulars: `TDS / Statutory Withholding Credit`,
        debit: 0,
        credit: roundDecimal(Number(tds.tds_amount || 0), 2),
        status: tds.status,
        sort_id: tds.id,
      });
    }

    entries.sort((a, b) => {
      const da = new Date(a.entry_date).getTime();
      const db = new Date(b.entry_date).getTime();
      if (da !== db) return da - db;
      return a.sort_id - b.sort_id;
    });

    let runningBalance = 0;
    const ledger = entries.map(e => {
      runningBalance = roundDecimal(runningBalance + Number(e.debit || 0) - Number(e.credit || 0), 2);
      return {
        ...e,
        running_balance: runningBalance,
      };
    });

    // Authoritative Totals
    const activeInvoices = invoices.filter((i: any) => i.status !== 'cancelled' && Number(i.is_credit_note) !== 1);
    const creditNoteRows = invoices.filter((i: any) => i.status !== 'cancelled' && Number(i.is_credit_note) === 1);
    const activeReceipts = receipts.filter((r: any) => !r.is_cancelled);

    const totalInvoicedGross = activeInvoices.reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
    const totalCreditNotes = creditNoteRows.reduce((s: number, i: any) => s + Math.abs(Number(i.total_amount || 0)), 0);
    const netInvoiced = Math.max(0, roundDecimal(totalInvoicedGross - totalCreditNotes, 2));
    const totalPaid = roundDecimal(activeReceipts.reduce((s: number, r: any) => s + Number(r.total_amount_received || 0), 0), 2);
    const totalTds = roundDecimal(tdsCredits.filter((t: any) => t.status !== 'rejected').reduce((s: number, t: any) => s + Number(t.tds_amount || 0), 0), 2);
    const totalSettled = roundDecimal(totalPaid + totalTds, 2);
    const unallocatedCredit = roundDecimal(activeReceipts.reduce((s: number, r: any) => s + Number(r.unallocated_amount || 0), 0), 2);
    const agreedTotal = roundDecimal(Number(pc.agreement_value || 0), 2);
    const outstandingBalance = Math.max(0, roundDecimal(netInvoiced - totalSettled, 2));
    const unbilledBalance = Math.max(0, roundDecimal(agreedTotal - netInvoiced, 2));
    const totalDemanded = roundDecimal(demands.filter((d: any) => d.status !== 'cancelled').reduce((s: number, d: any) => s + Number(d.now_pay_amount || d.grand_total || 0), 0), 2);

    return {
      customer: {
        id: pc.id,
        project_customer_id: pc.id,
        customer_id: pc.customer_id,
        allocation_id: pc.allocation_id,
        customer_name: pc.customer_name,
        customer_code: pc.customer_code,
        email: pc.customer_email,
        contact_number: pc.customer_contact,
        address: pc.customer_address,
        customer_email: pc.customer_email,
        customer_contact: pc.customer_contact,
        customer_address: pc.customer_address,
        project_id: pc.project_id,
        project_name: pc.project_name,
        project_code: pc.project_code,
        allocation_code: pc.allocation_code || pc.unit_number,
        allocation_name: pc.allocation_name || pc.unit_number,
        allocation_label: `${pc.allocation_code || pc.unit_number}${pc.allocation_name ? ` — ${pc.allocation_name}` : ''}`,
        category_name: pc.category_name,
        quantity_or_size: Number(pc.quantity_or_size || pc.allocated_area_sqft || 0),
        unit_symbol: pc.unit_symbol,
        unit_number: pc.allocation_code || pc.unit_number,
        ownership_percentage: Number(pc.ownership_percentage || 100),
        status: pc.status,
        booking_date: pc.booking_date,
        agreement_date: pc.agreement_date,
        currency_code: pc.currency_code || 'AED',
        currency_symbol: pc.currency_symbol || 'AED',
        base_amount: Number(pc.base_amount || 0),
        discount_amount: Number(pc.discount_amount || 0),
        tax_id: pc.tax_id || null,
        tax_percentage: Number(pc.tax_percentage || 0),
        tax_amount: Number(pc.tax_amount || 0),
        agreement_value: agreedTotal,
        remarks: pc.remarks || null,
      },
      summary: {
        currency_code: pc.currency_code || 'AED',
        currency_symbol: pc.currency_symbol || 'AED',
        total_agreement_value: agreedTotal,
        agreement_value: agreedTotal,
        base_amount: Number(pc.base_amount || 0),
        discount_amount: Number(pc.discount_amount || 0),
        tax_percentage: Number(pc.tax_percentage || 0),
        tax_amount: Number(pc.tax_amount || 0),
        total_demanded: totalDemanded,
        total_billed: netInvoiced,
        total_invoiced: netInvoiced,
        total_credit_notes: totalCreditNotes,
        total_towards_av_received: roundDecimal(activeReceipts.reduce((s: number, r: any) => s + Number(r.amount_towards_av || 0), 0), 2),
        total_towards_gst_received: roundDecimal(activeReceipts.reduce((s: number, r: any) => s + Number(r.amount_towards_gst || 0), 0), 2),
        total_tds_credit_received: totalTds,
        grand_total_received: totalSettled,
        grand_total_collected: totalSettled,
        advance_unallocated_credit: unallocatedCredit,
        balance_outstanding: outstandingBalance,
        balance_receivable: outstandingBalance,
        unbilled_balance: unbilledBalance,
        net_balance_due: Math.max(0, roundDecimal(agreedTotal - totalSettled, 2)),
        paid_percentage: netInvoiced > 0 ? Math.min(100, roundDecimal((totalSettled / netInvoiced) * 100, 2)) : 0,
      },
      invoices,
      demands,
      receipts,
      tdsCredits,
      ledger,
    };
  }

  static async getCustomerWorkspace(projectId: number, projectCustomerId: number) {
    const ledgerData = await this.getCustomerLedger(projectId, projectCustomerId);

    const [coApplicants]: any = await dbPool.query(
      `SELECT * FROM customer_co_applicants WHERE project_customer_id = ? AND COALESCE(is_deleted, 0) = 0 ORDER BY id ASC`,
      [projectCustomerId]
    );

    const [quotations]: any = await dbPool.query(
      `SELECT q.*, cur.currency_code, cur.symbol AS currency_symbol
       FROM quotations q
       LEFT JOIN currencies cur ON q.currency_id = cur.currency_id
       WHERE q.project_id = ? AND q.project_customer_id = ? AND q.is_deleted = 0
       ORDER BY q.quotation_id DESC`,
      [projectId, projectCustomerId]
    );

    const slabs = await this.getCustomerSlabs(projectId, projectCustomerId);

    let history: any[] = [];
    if (ledgerData.customer.allocation_id) {
      const [histRows]: any = await dbPool.query(
        `SELECT pc.id, pc.customer_id, c.customer_name, c.customer_code, pc.status, pc.agreement_value,
                pc.booking_date, pc.agreement_date, pc.transferred_to_id, pc.transferred_at, pc.transfer_reason, pc.created_at
         FROM project_customers pc
         JOIN customers c ON pc.customer_id = c.customer_id
         WHERE pc.allocation_id = ? AND pc.is_deleted = 0
         ORDER BY pc.id ASC`,
        [ledgerData.customer.allocation_id]
      );
      history = histRows;
    }

    return {
      ...ledgerData,
      co_applicants: coApplicants,
      quotations,
      slabs,
      allocation_history: history,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 5. Consolidated Project Dashboard (Counts + Billing vs Execution Costs)
  // ─────────────────────────────────────────────────────────────────────────
  static async getConsolidatedProjectFinancials(projectId: number, filters: { status?: string; search?: string; category_id?: number } = {}) {
    const [projRows]: any = await dbPool.query(
      `SELECT p.*, cur.currency_code, cur.symbol AS currency_symbol
       FROM projects p
       LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
       WHERE p.project_id = ? AND p.is_deleted = 0`,
      [projectId]
    );
    if (projRows.length === 0) throw this.createHttpError('Project not found', 404);
    const project = projRows[0];
    const currencyCode = project.currency_code || 'AED';
    const currencySymbol = project.currency_symbol || 'AED';

    const allocations = await this.getProjectAllocations(projectId, filters);

    // Inventory breakdown across ALL non-deleted allocations of project (unfiltered KPIs)
    const [allAllocs]: any = await dbPool.query(
      `SELECT status, COUNT(*) AS cnt FROM project_allocations WHERE project_id = ? AND is_deleted = 0 GROUP BY status`,
      [projectId]
    );
    const statusCounts: Record<string, number> = { available: 0, reserved: 0, booked: 0, agreement_pending: 0, allocated: 0, cancelled: 0, transferred: 0 };
    let totalAllocations = 0;
    for (const r of allAllocs) {
      statusCounts[r.status] = Number(r.cnt || 0);
      totalAllocations += Number(r.cnt || 0);
    }

    // Active + historical customer rows scoped by filter
    let pcSql = `
      SELECT pc.*,
             c.customer_name, c.customer_code, c.email AS customer_email, c.contact_number AS customer_contact,
             pa.allocation_code, pa.allocation_name, pa.quantity_or_size,
             COALESCE(mu.symbol, pa.unit_symbol, 'Unit') AS unit_symbol,
             COALESCE(ac.category_name, pa.category_label, 'Allocation') AS category_name,
             COALESCE((
               SELECT SUM(CASE WHEN i.is_credit_note = 1 THEN -ABS(i.total_amount) ELSE i.total_amount END)
               FROM invoices i WHERE i.project_customer_id = pc.id AND i.status != 'cancelled'
             ), 0) AS total_invoiced,
             COALESCE((
               SELECT SUM(crv.total_amount_received)
               FROM customer_receipt_vouchers crv
               WHERE crv.project_customer_id = pc.id AND COALESCE(crv.is_cancelled, 0) = 0
             ), 0) + COALESCE((
               SELECT SUM(ip.amount)
               FROM invoice_payments ip
               JOIN invoices inv ON ip.invoice_id = inv.invoice_id
               WHERE inv.project_customer_id = pc.id AND ip.status = 'completed'
             ), 0) AS total_paid,
             COALESCE((
               SELECT SUM(d.now_pay_amount) FROM discipline_demands d WHERE d.project_customer_id = pc.id AND d.status != 'cancelled'
             ), 0) AS total_demanded,
             (SELECT COUNT(*) FROM quotations q WHERE q.project_customer_id = pc.id AND q.is_deleted = 0) AS quotation_count,
             (SELECT COUNT(*) FROM payment_slabs ps WHERE ps.project_customer_id = pc.id AND ps.is_deleted = 0) AS milestone_count
      FROM project_customers pc
      JOIN customers c ON pc.customer_id = c.customer_id
      LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
      LEFT JOIN allocation_categories ac ON pa.category_id = ac.id
      LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
      WHERE pc.project_id = ? AND pc.is_deleted = 0
    `;
    const pcParams: any[] = [projectId];
    if (filters.status) { pcSql += ` AND pc.status = ?`; pcParams.push(filters.status); }
    if (filters.category_id) { pcSql += ` AND pa.category_id = ?`; pcParams.push(Number(filters.category_id)); }
    if (filters.search?.trim()) {
      const q = `%${filters.search.trim()}%`;
      pcSql += ` AND (c.customer_name LIKE ? OR c.customer_code LIKE ? OR pa.allocation_code LIKE ? OR pa.allocation_name LIKE ?)`;
      pcParams.push(q, q, q, q);
    }
    pcSql += ` ORDER BY CASE WHEN pc.status IN ('active','booked','reserved','agreement_pending') THEN 0 ELSE 1 END, pa.allocation_code ASC, pc.id DESC`;

    const [pcRows]: any = await dbPool.query(pcSql, pcParams);

    const customers = pcRows.map((r: any) => {
      const agreed = roundDecimal(Number(r.agreement_value || 0), 2);
      const invoiced = Math.max(0, roundDecimal(Number(r.total_invoiced || 0), 2));
      const paid = roundDecimal(Number(r.total_paid || 0), 2);
      const outstanding = Math.max(0, roundDecimal(invoiced - paid, 2));
      const unbilled = r.status === 'cancelled' || r.status === 'transferred' ? 0 : Math.max(0, roundDecimal(agreed - invoiced, 2));
      return {
        ...r,
        agreement_value: agreed,
        total_demanded: roundDecimal(Number(r.total_demanded || 0), 2),
        total_invoiced: invoiced,
        total_paid: paid,
        outstanding_balance: outstanding,
        unbilled_balance: unbilled,
        collection_percentage: invoiced > 0 ? Math.min(100, roundDecimal((paid / invoiced) * 100, 2)) : 0,
      };
    });

    // Portfolio Totals Computed Across Isolated Customer Accounts (Zero Cross-Customer Netting)
    const [allPcSummaryRows]: any = await dbPool.query(
      `SELECT pc.id, pc.status, pc.agreement_value,
              COALESCE((
                SELECT SUM(CASE WHEN i.is_credit_note = 1 THEN -ABS(i.total_amount) ELSE i.total_amount END)
                FROM invoices i WHERE i.project_customer_id = pc.id AND i.status != 'cancelled'
              ), 0) AS total_invoiced,
              COALESCE((
                SELECT SUM(crv.total_amount_received)
                FROM customer_receipt_vouchers crv
                WHERE crv.project_customer_id = pc.id AND COALESCE(crv.is_cancelled, 0) = 0
              ), 0) + COALESCE((
                SELECT SUM(ip.amount)
                FROM invoice_payments ip
                JOIN invoices inv ON ip.invoice_id = inv.invoice_id
                WHERE inv.project_customer_id = pc.id AND ip.status = 'completed'
              ), 0) AS total_paid
       FROM project_customers pc
       WHERE pc.project_id = ? AND pc.is_deleted = 0`,
      [projectId]
    );
    const [allInvRow]: any = await dbPool.query(
      `SELECT COALESCE(SUM(CASE WHEN is_credit_note = 1 THEN -ABS(total_amount) ELSE total_amount END), 0) AS net_invoiced
       FROM invoices WHERE project_id = ? AND status != 'cancelled'`,
      [projectId]
    );
    const [allPaidRow]: any = await dbPool.query(
      `SELECT
        COALESCE((SELECT SUM(crv.total_amount_received) FROM customer_receipt_vouchers crv WHERE crv.project_id = ? AND COALESCE(crv.is_cancelled, 0) = 0), 0) +
        COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip JOIN invoices inv ON ip.invoice_id = inv.invoice_id WHERE inv.project_id = ? AND ip.status = 'completed'), 0) AS total_paid`,
      [projectId, projectId]
    );

    const activeStatuses = new Set(['reserved', 'booked', 'agreement_pending', 'active']);
    let consolidatedAgreed = 0;
    let consolidatedOutstanding = 0;
    let consolidatedUnbilled = 0;
    for (const r of allPcSummaryRows) {
      const agreed = roundDecimal(Number(r.agreement_value || 0), 2);
      const inv = Math.max(0, roundDecimal(Number(r.total_invoiced || 0), 2));
      const pd = roundDecimal(Number(r.total_paid || 0), 2);
      if (activeStatuses.has(r.status)) {
        consolidatedAgreed = roundDecimal(consolidatedAgreed + agreed, 2);
        consolidatedUnbilled = roundDecimal(consolidatedUnbilled + Math.max(0, agreed - inv), 2);
      }
      consolidatedOutstanding = roundDecimal(consolidatedOutstanding + Math.max(0, inv - pd), 2);
    }

    const consolidatedInvoiced = Math.max(0, roundDecimal(Number(allInvRow[0]?.net_invoiced || 0), 2));
    const consolidatedPaid = roundDecimal(Number(allPaidRow[0]?.total_paid || 0), 2);

    // Shared Execution Costs (kept strictly separate from billing)
    const [costRows]: any = await dbPool.query(
      `SELECT
        COALESCE((SELECT SUM(ts.working_hours * COALESCE(NULLIF(ts.rate_snapshot, 0), 25.00)) FROM timesheets ts WHERE ts.project_id = ? AND COALESCE(ts.is_deleted, 0) = 0), 0) AS emp_cost,
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = ? AND COALESCE(is_deleted, 0) = 0), 0) AS labour_cost,
        COALESCE((SELECT SUM(qty_out * rate) FROM stock_ledger WHERE project_id = ? AND txn_type IN ('issue', 'consumption')), 0) AS material_cost,
        COALESCE((SELECT SUM(total_cost) FROM equipment_usage_logs WHERE project_id = ?), 0) AS equipment_cost,
        COALESCE((SELECT SUM(payable_amount) FROM vendor_invoices WHERE project_id = ?), 0) AS vendor_cost`,
      [projectId, projectId, projectId, projectId, projectId]
    );
    const cr = costRows[0] || {};
    const totalExecutionCost = roundDecimal(
      Number(cr.emp_cost || 0) + Number(cr.labour_cost || 0) + Number(cr.material_cost || 0) + Number(cr.equipment_cost || 0) + Number(cr.vendor_cost || 0),
      2
    );

    return {
      project: {
        project_id: project.project_id,
        project_code: project.project_code,
        project_name: project.project_name,
        customer_management_type: project.customer_management_type,
        budget_amount: Number(project.budget_amount || 0),
        currency_code: currencyCode,
        currency_symbol: currencySymbol,
      },
      inventory_summary: {
        total_allocations: totalAllocations,
        available: statusCounts.available,
        reserved: statusCounts.reserved,
        booked: statusCounts.booked,
        agreement_pending: statusCounts.agreement_pending,
        allocated: statusCounts.allocated,
        occupied_total: statusCounts.reserved + statusCounts.booked + statusCounts.agreement_pending + statusCounts.allocated,
        occupancy_percentage: totalAllocations > 0 ? roundDecimal(((statusCounts.reserved + statusCounts.booked + statusCounts.agreement_pending + statusCounts.allocated) / totalAllocations) * 100, 1) : 0,
      },
      consolidated_financials: {
        currency_code: currencyCode,
        currency_symbol: currencySymbol,
        consolidated_agreed_amount: consolidatedAgreed,
        consolidated_invoiced_amount: consolidatedInvoiced,
        consolidated_paid_amount: consolidatedPaid,
        consolidated_outstanding_balance: consolidatedOutstanding,
        consolidated_unbilled_amount: consolidatedUnbilled,
        collection_rate_percentage: consolidatedInvoiced > 0 ? Math.min(100, roundDecimal((consolidatedPaid / consolidatedInvoiced) * 100, 2)) : 0,
      },
      execution_costs: {
        planned_execution_budget: Number(project.budget_amount || 0),
        employee_timesheet_cost: roundDecimal(Number(cr.emp_cost || 0), 2),
        contractor_labour_cost: roundDecimal(Number(cr.labour_cost || 0), 2),
        material_ledger_cost: roundDecimal(Number(cr.material_cost || 0), 2),
        equipment_cost: roundDecimal(Number(cr.equipment_cost || 0), 2),
        vendor_bills_cost: roundDecimal(Number(cr.vendor_cost || 0), 2),
        total_execution_cost: totalExecutionCost,
        net_projected_margin: roundDecimal(consolidatedAgreed - totalExecutionCost, 2),
        net_cash_flow: roundDecimal(consolidatedPaid - totalExecutionCost, 2),
      },
      allocations,
      customers,
    };
  }

  // ─────────────────────────────────────────────────────────────────────────
  // 6. Excel SpreadsheetML Export Helpers (Multi-Currency, Zero Dependencies)
  // ─────────────────────────────────────────────────────────────────────────
  private static buildSpreadsheetXml(sheetName: string, currencySymbol: string, columns: { label: string; type?: 'string' | 'number' | 'currency' }[], rows: any[][]): string {
    const safeFormat = escapeXml(`${currencySymbol} #,##0.00`);
    const safeSheet = escapeXml(sheetName.replace(/[\\/?*\[\]]/g, '').slice(0, 31) || 'Ledger');

    let xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Font ss:FontName="Calibri" ss:Size="11" ss:Color="#FFFFFF" ss:Bold="1"/>
   <Interior ss:Color="#1E3A8A" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="Currency">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <NumberFormat ss:Format="${safeFormat}"/>
  </Style>
  <Style ss:ID="Number">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${safeSheet}">
  <Table>`;

    for (let i = 0; i < columns.length; i++) {
      xml += `\n   <Column ss:AutoFitWidth="1" ss:Width="135"/>`;
    }

    xml += `\n   <Row ss:Height="24" ss:StyleID="Header">`;
    for (const c of columns) {
      xml += `\n    <Cell><Data ss:Type="String">${escapeXml(c.label)}</Data></Cell>`;
    }
    xml += `\n   </Row>`;

    for (const row of rows) {
      xml += `\n   <Row ss:Height="20">`;
      for (let i = 0; i < columns.length; i++) {
        const val = row[i];
        const colType = columns[i].type || 'string';
        if (val === null || val === undefined || val === '') {
          xml += `\n    <Cell><Data ss:Type="String"></Data></Cell>`;
        } else if (typeof val === 'number' || colType === 'number' || colType === 'currency') {
          const styleAttr = colType === 'currency' ? ' ss:StyleID="Currency"' : ' ss:StyleID="Number"';
          xml += `\n    <Cell${styleAttr}><Data ss:Type="Number">${Number(val)}</Data></Cell>`;
        } else {
          xml += `\n    <Cell><Data ss:Type="String">${escapeXml(String(val))}</Data></Cell>`;
        }
      }
      xml += `\n   </Row>`;
    }

    xml += `\n  </Table>\n </Worksheet>\n</Workbook>`;
    return xml;
  }

  static async exportCustomerLedgerExcel(projectId: number, projectCustomerId: number): Promise<{ filename: string; content: string }> {
    const data = await this.getCustomerLedger(projectId, projectCustomerId);
    const sym = data.customer.currency_symbol || data.customer.currency_code || 'AED';

    const columns: { label: string; type?: 'string' | 'number' | 'currency' }[] = [
      { label: 'Date', type: 'string' },
      { label: 'Reference No.', type: 'string' },
      { label: 'Type', type: 'string' },
      { label: 'Particulars', type: 'string' },
      { label: `Debit / Billed (${sym})`, type: 'currency' },
      { label: `Credit / Paid (${sym})`, type: 'currency' },
      { label: `Running Balance (${sym})`, type: 'currency' },
      { label: 'Status', type: 'string' },
    ];

    const rows = data.ledger.map((l: any) => [
      l.entry_date ? String(l.entry_date).slice(0, 10) : '',
      l.reference_no || '',
      l.entry_type || '',
      l.particulars || '',
      Number(l.debit || 0),
      Number(l.credit || 0),
      Number(l.running_balance || 0),
      String(l.status || '').toUpperCase(),
    ]);

    const xml = this.buildSpreadsheetXml(`Ledger_${data.customer.allocation_code || projectCustomerId}`, sym, columns, rows);
    const safeName = `Ledger_${data.customer.customer_code}_${data.customer.allocation_code || projectCustomerId}.xls`.replace(/[^a-zA-Z0-9_.-]/g, '_');
    return { filename: safeName, content: xml };
  }

  static async exportConsolidatedProjectExcel(projectId: number): Promise<{ filename: string; content: string }> {
    const data = await this.getConsolidatedProjectFinancials(projectId);
    const sym = data.consolidated_financials.currency_symbol || data.consolidated_financials.currency_code || 'AED';

    const columns: { label: string; type?: 'string' | 'number' | 'currency' }[] = [
      { label: 'Allocation Code', type: 'string' },
      { label: 'Allocation Name', type: 'string' },
      { label: 'Category', type: 'string' },
      { label: 'Customer Code', type: 'string' },
      { label: 'Customer Name', type: 'string' },
      { label: 'Agreement Status', type: 'string' },
      { label: `Agreed Total (${sym})`, type: 'currency' },
      { label: `Invoiced (${sym})`, type: 'currency' },
      { label: `Paid (${sym})`, type: 'currency' },
      { label: `Outstanding (${sym})`, type: 'currency' },
      { label: `Unbilled (${sym})`, type: 'currency' },
    ];

    const rows = data.customers.map((c: any) => [
      c.allocation_code || c.unit_number || '',
      c.allocation_name || '',
      c.category_name || '',
      c.customer_code || '',
      c.customer_name || '',
      String(c.status || '').toUpperCase(),
      Number(c.agreement_value || 0),
      Number(c.total_invoiced || 0),
      Number(c.total_paid || 0),
      Number(c.outstanding_balance || 0),
      Number(c.unbilled_balance || 0),
    ]);

    const xml = this.buildSpreadsheetXml(`Consolidated_${data.project.project_code}`, sym, columns, rows);
    const safeName = `Project_${data.project.project_code}_Customers.xls`.replace(/[^a-zA-Z0-9_.-]/g, '_');
    return { filename: safeName, content: xml };
  }
}
