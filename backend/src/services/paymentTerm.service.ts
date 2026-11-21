import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { roundDecimal } from './calculation.service';

export interface PaymentSlabInput {
  id?: number;
  term_id?: number | null;
  quotation_id?: number | null;
  project_id?: number | null;
  module_type?: 'all' | 'labour' | 'materials' | 'discipline';
  discipline_id?: number | null;
  slab_name: string;
  percentage?: number | null;
  fixed_amount?: number | null;
  calculated_amount?: number;
  due_date?: string | null;
  milestone_name?: string | null;
  invoice_rule?: string;
  sort_order?: number;
  status?: 'pending' | 'ready_to_bill' | 'billed' | 'paid';
}

export class PaymentTermService {
  /**
   * Server-side mandatory validation for slabs:
   * 1. Every slab must be named.
   * 2. Percentages must sum to exactly 100% (or fixed amounts sum to total amount).
   * 3. Calculates exact amounts.
   */
  static validateAndCalculateSlabs(slabs: PaymentSlabInput[], totalApplicableAmount: number): PaymentSlabInput[] {
    if (!Array.isArray(slabs) || slabs.length === 0) {
      throw new Error('At least one payment slab is required');
    }

    let totalPct = 0;
    let totalFixed = 0;
    let hasPct = false;
    let hasFixed = false;

    const validated: PaymentSlabInput[] = [];

    for (let i = 0; i < slabs.length; i++) {
      const s = slabs[i];
      if (!s.slab_name || !s.slab_name.trim()) {
        throw new Error(`Slab #${i + 1} must have a valid name`);
      }

      const pct = s.percentage !== undefined && s.percentage !== null ? Number(s.percentage) : null;
      const fixed = s.fixed_amount !== undefined && s.fixed_amount !== null ? Number(s.fixed_amount) : null;

      let calcAmt = 0;
      if (pct !== null && pct > 0) {
        hasPct = true;
        totalPct = roundDecimal(totalPct + pct, 2);
        calcAmt = roundDecimal((totalApplicableAmount * pct) / 100, 2);
      } else if (fixed !== null && fixed > 0) {
        hasFixed = true;
        totalFixed = roundDecimal(totalFixed + fixed, 2);
        calcAmt = roundDecimal(fixed, 2);
      } else {
        throw new Error(`Slab "${s.slab_name}" must specify either a valid percentage or fixed amount`);
      }

      validated.push({
        ...s,
        slab_name: s.slab_name.trim(),
        percentage: pct,
        fixed_amount: fixed,
        calculated_amount: calcAmt,
        sort_order: s.sort_order || i + 1,
      });
    }

    if (hasPct) {
      if (Math.abs(totalPct - 100) > 0.01) {
        throw new Error(`Payment slab percentages must sum to exactly 100%. Current sum: ${totalPct}%`);
      }
      // Reconcile rounding penny on last slab
      const sumCalculated = validated.reduce((sum, v) => sum + (v.calculated_amount || 0), 0);
      const diff = roundDecimal(totalApplicableAmount - sumCalculated, 2);
      if (diff !== 0 && validated.length > 0) {
        validated[validated.length - 1].calculated_amount = roundDecimal(
          (validated[validated.length - 1].calculated_amount || 0) + diff,
          2
        );
      }
    } else if (hasFixed) {
      if (Math.abs(totalFixed - totalApplicableAmount) > 0.05) {
        throw new Error(
          `Payment slab fixed amounts must sum to total applicable amount (${totalApplicableAmount}). Current sum: ${totalFixed}`
        );
      }
    }

    return validated;
  }

  static async getTerms(filters: { customerId?: number; projectId?: number } = {}) {
    let query = `SELECT * FROM payment_terms WHERE status = 'active'`;
    const params: any[] = [];
    if (filters.customerId) {
      query += ` AND (customer_id = ? OR customer_id IS NULL)`;
      params.push(filters.customerId);
    }
    query += ` ORDER BY id ASC`;
    const [terms]: any = await dbPool.query(query, params);

    for (const t of terms) {
      const [slabs]: any = await dbPool.query(
        `SELECT * FROM payment_slabs WHERE term_id = ? ORDER BY sort_order ASC, id ASC`,
        [t.id]
      );
      t.slabs = slabs;
    }
    return terms;
  }

  static async getSlabsByQuotation(quotationId: number): Promise<PaymentSlabInput[]> {
    const [rows]: any = await dbPool.query(
      `SELECT * FROM payment_slabs WHERE quotation_id = ? ORDER BY sort_order ASC, id ASC`,
      [quotationId]
    );
    return rows;
  }

  static async saveQuotationSlabs(quotationId: number, slabs: PaymentSlabInput[], totalAmount: number): Promise<void> {
    const validated = this.validateAndCalculateSlabs(slabs, totalAmount);
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(`DELETE FROM payment_slabs WHERE quotation_id = ? AND is_invoiced = 0`, [quotationId]);

      for (const s of validated) {
        await conn.query(
          `INSERT INTO payment_slabs (
            quotation_id, project_id, term_id, module_type, discipline_id,
            slab_name, percentage, fixed_amount, calculated_amount, due_date,
            milestone_name, invoice_rule, sort_order, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            quotationId,
            s.project_id || null,
            s.term_id || null,
            s.module_type || 'all',
            s.discipline_id || null,
            s.slab_name,
            s.percentage || null,
            s.fixed_amount || null,
            s.calculated_amount,
            s.due_date || null,
            s.milestone_name || null,
            s.invoice_rule || 'milestone_completed',
            s.sort_order || 1,
            s.status || 'pending',
          ]
        );
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async getSlabsByProject(projectId: number): Promise<PaymentSlabInput[]> {
    const [rows]: any = await dbPool.query(
      `SELECT * FROM payment_slabs WHERE project_id = ? ORDER BY sort_order ASC, id ASC`,
      [projectId]
    );
    return rows;
  }
}

