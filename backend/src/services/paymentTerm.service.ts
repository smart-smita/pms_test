import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { roundDecimal } from './calculation.service';

export interface PaymentSlabInput {
  id?: number;
  term_id?: number | null;
  quotation_id?: number | null;
  project_id?: number | null;
  customer_id?: number | null;
  project_customer_id?: number | null;
  allocation_id?: number | null;
  module_type?: 'all' | 'labour' | 'materials' | 'discipline';
  discipline_id?: number | null;
  slab_name: string;
  percentage?: number | null;
  fixed_amount?: number | null;
  calculated_amount?: number;
  base_amount?: number | null;
  discount_amount?: number | null;
  tax_amount?: number | null;
  due_date?: string | null;
  milestone_name?: string | null;
  invoice_rule?: string;
  trigger_type?: 'date' | 'milestone' | 'manual' | 'completion';
  trigger_reference?: string | null;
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
  static validateAndCalculateSlabs(
    slabs: PaymentSlabInput[],
    totalApplicableAmount: number,
    baseSubtotal?: number,
    discountAmount?: number,
    taxAmount?: number
  ): PaymentSlabInput[] {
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
      let baseAmt: number | null = null;
      let discAmt: number | null = null;
      let taxAmt: number | null = null;

      if (pct !== null && pct > 0) {
        if (pct > 100) {
          throw new Error(`Slab "${s.slab_name}" percentage (${pct}%) cannot exceed 100%`);
        }
        hasPct = true;
        totalPct = roundDecimal(totalPct + pct, 2);
        calcAmt = roundDecimal((totalApplicableAmount * pct) / 100, 2);
        if (baseSubtotal !== undefined) {
          baseAmt = roundDecimal((baseSubtotal * pct) / 100, 2);
        }
        if (discountAmount !== undefined) {
          discAmt = roundDecimal((discountAmount * pct) / 100, 2);
        }
        if (taxAmount !== undefined) {
          taxAmt = roundDecimal((taxAmount * pct) / 100, 2);
        }
      } else if (fixed !== null && fixed > 0) {
        hasFixed = true;
        totalFixed = roundDecimal(totalFixed + fixed, 2);
        calcAmt = roundDecimal(fixed, 2);
        baseAmt = s.base_amount != null ? Number(s.base_amount) : calcAmt;
        discAmt = s.discount_amount != null ? Number(s.discount_amount) : 0;
        taxAmt = s.tax_amount != null ? Number(s.tax_amount) : 0;
      } else {
        throw new Error(`Slab "${s.slab_name}" must specify either a valid percentage or fixed amount`);
      }

      validated.push({
        ...s,
        slab_name: s.slab_name.trim(),
        percentage: pct,
        fixed_amount: fixed,
        calculated_amount: calcAmt,
        base_amount: baseAmt,
        discount_amount: discAmt,
        tax_amount: taxAmt,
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
      if (baseSubtotal !== undefined) {
        const sumBase = validated.reduce((sum, v) => sum + (v.base_amount || 0), 0);
        const baseDiff = roundDecimal(baseSubtotal - sumBase, 2);
        if (baseDiff !== 0 && validated.length > 0) {
          validated[validated.length - 1].base_amount = roundDecimal(
            (validated[validated.length - 1].base_amount || 0) + baseDiff,
            2
          );
        }
      }
      if (discountAmount !== undefined) {
        const sumDisc = validated.reduce((sum, v) => sum + (v.discount_amount || 0), 0);
        const discDiff = roundDecimal(discountAmount - sumDisc, 2);
        if (discDiff !== 0 && validated.length > 0) {
          validated[validated.length - 1].discount_amount = roundDecimal(
            (validated[validated.length - 1].discount_amount || 0) + discDiff,
            2
          );
        }
      }
      if (taxAmount !== undefined) {
        const sumTax = validated.reduce((sum, v) => sum + (v.tax_amount || 0), 0);
        const taxDiff = roundDecimal(taxAmount - sumTax, 2);
        if (taxDiff !== 0 && validated.length > 0) {
          validated[validated.length - 1].tax_amount = roundDecimal(
            (validated[validated.length - 1].tax_amount || 0) + taxDiff,
            2
          );
        }
      }
    } else if (hasFixed) {
      if (Math.abs(totalFixed - totalApplicableAmount) > 0.05) {
        throw new Error(
          `Payment slab fixed amounts must sum to total applicable amount (${totalApplicableAmount}). Current sum: ${totalFixed}`
        );
      }
      const sumFixed = validated.reduce((sum, v) => sum + (v.calculated_amount || 0), 0);
      const fixedDiff = roundDecimal(totalApplicableAmount - sumFixed, 2);
      if (fixedDiff !== 0 && validated.length > 0) {
        validated[validated.length - 1].calculated_amount = roundDecimal(
          (validated[validated.length - 1].calculated_amount || 0) + fixedDiff,
          2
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

  static async saveQuotationSlabs(
    quotationId: number,
    slabs: PaymentSlabInput[],
    totalAmount: number,
    baseSubtotal?: number,
    discountAmount?: number,
    taxAmount?: number
  ): Promise<void> {
    let subtotal = baseSubtotal;
    let discount = discountAmount;
    let tax = taxAmount;
    let quoteMeta: any = null;

    const [qRows]: any = await dbPool.query(
      `SELECT project_id, customer_id, project_customer_id, allocation_id, subtotal_amount, discount_amount, tax_amount, total_amount FROM quotations WHERE quotation_id = ?`,
      [quotationId]
    );
    if (qRows.length > 0) {
      quoteMeta = qRows[0];
      if (subtotal === undefined) {
        subtotal = Number(quoteMeta.subtotal_amount || 0);
        discount = Number(quoteMeta.discount_amount || 0);
        tax = Number(quoteMeta.tax_amount || 0);
        totalAmount = Number(quoteMeta.total_amount || totalAmount);
      }
    }

    const validated = this.validateAndCalculateSlabs(slabs, totalAmount, subtotal, discount, tax);
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(`DELETE FROM payment_slabs WHERE quotation_id = ? AND is_invoiced = 0`, [quotationId]);

      for (const s of validated) {
        await conn.query(
          `INSERT INTO payment_slabs (
            quotation_id, project_id, customer_id, project_customer_id, allocation_id,
            term_id, module_type, discipline_id,
            slab_name, percentage, fixed_amount, base_amount, discount_amount, tax_amount,
            calculated_amount, due_date, milestone_name, invoice_rule, trigger_type, trigger_reference,
            sort_order, status, is_deleted
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
          [
            quotationId,
            s.project_id ?? quoteMeta?.project_id ?? null,
            s.customer_id ?? quoteMeta?.customer_id ?? null,
            s.project_customer_id ?? quoteMeta?.project_customer_id ?? null,
            s.allocation_id ?? quoteMeta?.allocation_id ?? null,
            s.term_id || null,
            s.module_type || 'all',
            s.discipline_id || null,
            s.slab_name,
            s.percentage || null,
            s.fixed_amount || null,
            s.base_amount || null,
            s.discount_amount || null,
            s.tax_amount || null,
            s.calculated_amount,
            s.due_date || null,
            s.milestone_name || null,
            s.invoice_rule || 'milestone_completed',
            s.trigger_type || 'milestone',
            s.trigger_reference || null,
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

