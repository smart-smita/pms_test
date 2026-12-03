import { dbPool } from '../config/db';
import { AuditService } from '../services/audit.service';

const round2 = (v: number) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

export class QuotationVendorBillingRepository {
  /**
   * Resolves quotation, vendor/contractor, project, and currency metadata.
   */
  private static async getQuotationContext(conn: any, quotationId: number) {
    const [rows]: any = await conn.query(
      `SELECT q.*,
              p.project_name, p.project_code, p.project_address,
              c.customer_name, c.customer_code, c.email AS customer_email, c.contact_number AS customer_phone,
              c.address AS customer_address, c.linked_vendor_id,
              v.vendor_id AS resolved_vendor_id, v.vendor_name AS resolved_vendor_name,
              v.vendor_code, v.email AS vendor_email, v.phone AS vendor_phone,
              v.address AS vendor_address, v.gst_number AS vendor_gst_number,
              cur.currency_code, cur.symbol AS currency_symbol
       FROM quotations q
       LEFT JOIN projects p ON q.project_id = p.project_id
       LEFT JOIN customers c ON q.customer_id = c.customer_id
       LEFT JOIN vendors v ON c.linked_vendor_id = v.vendor_id
       LEFT JOIN currencies cur ON q.currency_id = cur.currency_id
       WHERE q.quotation_id = ?`,
      [quotationId]
    );
    return rows[0] || null;
  }

  /**
   * Computes reconciled slab amounts so total matches approved quotation total exactly.
   */
  static computeReconciledSlabs(slabs: any[], quotationTotal: number) {
    const total = round2(quotationTotal);
    const totalPct = round2(slabs.reduce((s, x) => s + Number(x.percentage || 0), 0));
    let runningSum = 0;

    return slabs.map((sl, idx) => {
      const pct = round2(Number(sl.percentage || 0));
      let amt = 0;
      if (sl.fixed_amount != null && Number(sl.fixed_amount) > 0 && pct <= 0) {
        amt = round2(Number(sl.fixed_amount));
      } else if (total > 0 && pct > 0) {
        if (idx === slabs.length - 1 && Math.abs(totalPct - 100) <= 0.05) {
          amt = round2(Math.max(0, total - runningSum));
        } else {
          amt = round2((total * pct) / 100);
        }
      } else {
        amt = round2(Number(sl.calculated_amount || sl.fixed_amount || 0));
      }
      runningSum = round2(runningSum + amt);
      return { ...sl, reconciled_amount: amt };
    });
  }

  static async getQuotationVendorBilling(quotationId: number) {
    const q = await this.getQuotationContext(dbPool, quotationId);
    if (!q) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 });

    const [rawSlabs]: any = await dbPool.query(
      `SELECT * FROM payment_slabs
       WHERE quotation_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
       ORDER BY sort_order ASC, id ASC`,
      [quotationId]
    );

    const [invoices]: any = await dbPool.query(
      `SELECT vi.*
       FROM vendor_invoices vi
       WHERE vi.quotation_id = ? AND COALESCE(vi.is_deleted, 0) = 0 AND vi.payment_status != 'cancelled'
       ORDER BY vi.vendor_invoice_id DESC`,
      [quotationId]
    );

    const [payments]: any = await dbPool.query(
      `SELECT vp.*, vi.invoice_number, vi.payable_amount AS invoice_total, vi.balance_amount AS invoice_balance,
              ps.slab_name
       FROM vendor_payments vp
       JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
       LEFT JOIN payment_slabs ps ON COALESCE(vp.slab_id, vi.slab_id) = ps.id
       WHERE COALESCE(vp.quotation_id, vi.quotation_id) = ? AND COALESCE(vp.is_cancelled, 0) = 0
       ORDER BY vp.payment_date DESC, vp.payment_id DESC`,
      [quotationId]
    );

    const reconciledSlabs = this.computeReconciledSlabs(rawSlabs || [], Number(q.total_amount || 0));
    const todayStr = new Date().toISOString().slice(0, 10);

    const slabs = reconciledSlabs.map((sl: any, idx: number) => {
      const slabInv = invoices.find((inv: any) => Number(inv.slab_id) === Number(sl.id)) || null;
      const slabPayments = payments.filter((p: any) => Number(p.slab_id || slabInv?.slab_id) === Number(sl.id));
      const slabAmt = sl.reconciled_amount;
      const invoicedAmt = slabInv ? round2(Number(slabInv.payable_amount || 0)) : 0;
      const paidAmt = slabInv
        ? round2(Number(slabInv.paid_amount || 0))
        : round2(Number(sl.vendor_paid_amount || 0));
      const outstandingAmt = slabInv
        ? round2(Math.max(0, invoicedAmt - paidAmt))
        : round2(Math.max(0, slabAmt - paidAmt));

      let status: 'pending' | 'partially_paid' | 'paid' | 'overdue' = 'pending';
      if (paidAmt >= slabAmt - 0.01 && slabAmt > 0) {
        status = 'paid';
      } else if (paidAmt > 0) {
        status = 'partially_paid';
      } else if (slabInv?.due_date && String(slabInv.due_date).slice(0, 10) < todayStr && outstandingAmt > 0.01) {
        status = 'overdue';
      }

      return {
        id: sl.id,
        slab_number: idx + 1,
        slab_name: sl.slab_name,
        percentage: round2(Number(sl.percentage || 0)),
        cumulative_percent: round2(Number(sl.cumulative_percent || 0)),
        slab_amount: slabAmt,
        invoiced_amount: invoicedAmt,
        paid_amount: paidAmt,
        outstanding_amount: outstandingAmt,
        status,
        due_date: sl.due_date ? String(sl.due_date).slice(0, 10) : (slabInv?.due_date ? String(slabInv.due_date).slice(0, 10) : null),
        invoice: slabInv,
        payments_count: slabPayments.length,
      };
    });

    const summary = {
      approved_quotation_amount: round2(Number(q.total_amount || 0)),
      total_slab_amount: round2(slabs.reduce((s: number, x: any) => s + x.slab_amount, 0)),
      total_invoices_generated: invoices.length,
      total_invoiced_amount: round2(invoices.reduce((s: number, x: any) => s + Number(x.payable_amount || 0), 0)),
      total_vendor_paid: round2(payments.reduce((s: number, x: any) => s + Number(x.amount || 0), 0)),
      total_outstanding: round2(slabs.reduce((s: number, x: any) => s + x.outstanding_amount, 0)),
      paid_slabs_count: slabs.filter((s: any) => s.status === 'paid').length,
      partial_slabs_count: slabs.filter((s: any) => s.status === 'partially_paid').length,
      pending_slabs_count: slabs.filter((s: any) => s.status === 'pending' || s.status === 'overdue').length,
    };

    return {
      quotation: {
        quotation_id: q.quotation_id,
        quotation_code: q.quotation_code,
        quotation_type: q.quotation_type,
        is_extra: Boolean(q.is_extra),
        project_id: q.project_id,
        project_name: q.project_name,
        project_code: q.project_code,
        vendor_id: q.resolved_vendor_id || null,
        vendor_name: q.resolved_vendor_name || q.customer_name || 'Vendor / Contractor',
        currency_code: q.currency_code || 'AED',
        currency_symbol: q.currency_symbol || 'AED',
        total_amount: round2(Number(q.total_amount || 0)),
        status: q.status,
      },
      summary,
      slabs,
      vendor_invoices: invoices,
      vendor_payments: payments,
    };
  }

  static async generateVendorSlabInvoice(
    quotationId: number,
    slabId: number,
    input: {
      invoice_date?: string;
      due_date?: string | null;
      notes?: string | null;
      tax_percentage?: number | null;
      invoice_template_id?: number | null;
      survey_template_id?: number | null;
    },
    userId?: number
  ) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const q = await this.getQuotationContext(conn, quotationId);
      if (!q) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 });

      const [allSlabs]: any = await conn.query(
        `SELECT * FROM payment_slabs
         WHERE quotation_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
         ORDER BY sort_order ASC, id ASC FOR UPDATE`,
        [quotationId]
      );
      const reconciled = this.computeReconciledSlabs(allSlabs || [], Number(q.total_amount || 0));
      const slab = reconciled.find((s: any) => Number(s.id) === Number(slabId));
      if (!slab) throw Object.assign(new Error('Quotation payment slab not found'), { statusCode: 404 });

      const [existing]: any = await conn.query(
        `SELECT vendor_invoice_id, invoice_number FROM vendor_invoices
         WHERE quotation_id = ? AND slab_id = ? AND COALESCE(is_deleted, 0) = 0 AND payment_status != 'cancelled'
         LIMIT 1 FOR UPDATE`,
        [quotationId, slabId]
      );
      if (existing.length > 0) {
        throw Object.assign(
          new Error(`Vendor invoice ${existing[0].invoice_number} already exists for slab "${slab.slab_name}"`),
          { statusCode: 409 }
        );
      }

      const slabGross = round2(slab.reconciled_amount);
      const qTotal = round2(Number(q.total_amount || 0));
      const qSub = round2(Number(q.subtotal_amount || qTotal));
      const qTax = round2(Number(q.tax_amount || 0));

      let taxPct = input.tax_percentage != null ? Number(input.tax_percentage) : 0;
      let subtotal = slabGross;
      let taxAmount = 0;
      let payableAmount = slabGross;

      if (input.tax_percentage != null && Number(input.tax_percentage) > 0) {
        taxAmount = round2((subtotal * taxPct) / 100);
        payableAmount = round2(subtotal + taxAmount);
      } else if (qTotal > 0 && qTax > 0) {
        const ratio = slabGross / qTotal;
        taxAmount = round2(qTax * ratio);
        subtotal = round2(slabGross - taxAmount);
        taxPct = subtotal > 0 ? round2((taxAmount / subtotal) * 100) : 0;
        payableAmount = slabGross;
      }

      // Generate unique VINV/YYYY-YY/NNNN
      const now = new Date();
      const yr = now.getFullYear();
      const fy = `${yr}-${String((yr + 1) % 100).padStart(2, '0')}`;
      const prefix = `VINV/${fy}/`;
      const [lastRows]: any = await conn.query(
        `SELECT invoice_number FROM vendor_invoices WHERE invoice_number LIKE ? ORDER BY vendor_invoice_id DESC LIMIT 1`,
        [`${prefix}%`]
      );
      let seq = 1;
      if (lastRows.length > 0) {
        const parts = String(lastRows[0].invoice_number).split('/');
        const parsed = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(parsed)) seq = parsed + 1;
      }
      const invoiceNumber = `${prefix}${String(seq).padStart(4, '0')}`;
      const invoiceDate = input.invoice_date || now.toISOString().slice(0, 10);
      const vendorName = q.resolved_vendor_name || q.customer_name || 'Vendor / Contractor';
      const curCode = q.currency_code || 'AED';

      let tplSnapshot: any = null;
      if (input.invoice_template_id) {
        const [tplRows]: any = await conn.query(
          `SELECT * FROM invoice_templates WHERE template_id = ? LIMIT 1`,
          [input.invoice_template_id]
        );
        if (tplRows.length > 0) tplSnapshot = tplRows[0];
      }

      const [ins]: any = await conn.query(
        `INSERT INTO vendor_invoices (
           invoice_number, invoice_date, due_date, po_id, grn_id, project_id, quotation_id, slab_id, wbs_id,
           vendor_id, vendor_name, currency, invoice_amount, subtotal_amount, taxable_amount, tax_percentage,
           tax_amount, other_charges, payable_amount, paid_amount, balance_amount, payment_status,
           notes, terms_conditions, invoice_template_id, survey_template_id, template_snapshot, tax_snapshot, created_by, is_deleted
         ) VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, 0.00, ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          invoiceNumber,
          invoiceDate,
          input.due_date || null,
          q.project_id,
          quotationId,
          slabId,
          q.resolved_vendor_id || null,
          vendorName,
          curCode,
          subtotal,
          subtotal,
          subtotal,
          taxPct,
          taxAmount,
          payableAmount,
          payableAmount,
          input.notes || `Slab ${slab.slab_name} (${slab.percentage}%) against ${q.quotation_code}`,
          q.terms_conditions || null,
          input.invoice_template_id || null,
          input.survey_template_id || null,
          tplSnapshot ? JSON.stringify(tplSnapshot) : null,
          JSON.stringify({ tax_percentage: taxPct, tax_amount: taxAmount, currency: curCode }),
          userId || null,
        ]
      );

      await conn.query(
        `INSERT INTO project_billing_events (project_id, quotation_id, slab_id, customer_id, event_type, amount, details, created_by)
         VALUES (?, ?, ?, ?, 'VENDOR_INVOICE_CREATED', ?, ?, ?)`,
        [q.project_id, quotationId, slabId, q.customer_id || null, payableAmount, `Vendor Invoice ${invoiceNumber} for slab "${slab.slab_name}"`, userId || null]
      ).catch(() => {});

      await conn.commit();

      if (userId) {
        await AuditService.log({
          user_id: userId,
          action: 'CREATE_VENDOR_SLAB_INVOICE',
          module: 'quotations',
          description: `Generated vendor invoice ${invoiceNumber} for quotation ${q.quotation_code}, slab ${slab.slab_name}`,
          record_id: ins.insertId,
          ip_address: '127.0.0.1',
        }).catch(() => {});
      }

      const [created]: any = await dbPool.query(`SELECT * FROM vendor_invoices WHERE vendor_invoice_id = ?`, [ins.insertId]);
      return created[0];
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async recordVendorInvoicePayment(
    vendorInvoiceId: number,
    input: {
      amount: number;
      payment_date?: string;
      payment_mode?: string;
      reference_number?: string | null;
      remarks?: string | null;
      attachment_url?: string | null;
    },
    userId?: number
  ) {
    const payAmt = round2(Number(input.amount || 0));
    if (payAmt <= 0) throw Object.assign(new Error('Payment amount must be greater than 0'), { statusCode: 400 });

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [invRows]: any = await conn.query(
        `SELECT * FROM vendor_invoices WHERE vendor_invoice_id = ? AND COALESCE(is_deleted, 0) = 0 FOR UPDATE`,
        [vendorInvoiceId]
      );
      if (!invRows.length) throw Object.assign(new Error('Vendor invoice not found'), { statusCode: 404 });
      const inv = invRows[0];
      if (inv.payment_status === 'cancelled') {
        throw Object.assign(new Error('Cannot record payment against a cancelled invoice'), { statusCode: 400 });
      }

      const currentPaid = round2(Number(inv.paid_amount || 0));
      const payable = round2(Number(inv.payable_amount || 0));
      const remaining = round2(Math.max(0, payable - currentPaid));
      if (payAmt > remaining + 0.01) {
        throw Object.assign(new Error(`Payment (${payAmt}) exceeds remaining invoice balance (${remaining})`), { statusCode: 400 });
      }

      // Generate unique VRCP/YYYY-YY/NNNN
      const now = new Date();
      const yr = now.getFullYear();
      const fy = `${yr}-${String((yr + 1) % 100).padStart(2, '0')}`;
      const prefix = `VRCP/${fy}/`;
      const [lastRcp]: any = await conn.query(
        `SELECT receipt_number FROM vendor_payments WHERE receipt_number LIKE ? ORDER BY payment_id DESC LIMIT 1`,
        [`${prefix}%`]
      );
      let seq = 1;
      if (lastRcp.length > 0) {
        const parts = String(lastRcp[0].receipt_number).split('/');
        const parsed = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(parsed)) seq = parsed + 1;
      }
      const receiptNumber = `${prefix}${String(seq).padStart(4, '0')}`;
      const payDate = input.payment_date || now.toISOString().slice(0, 10);

      const [insPay]: any = await conn.query(
        `INSERT INTO vendor_payments (
           vendor_invoice_id, receipt_number, quotation_id, slab_id, vendor_id,
           payment_date, amount, payment_mode, reference_number, remarks, attachment_url, created_by, is_cancelled
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          vendorInvoiceId,
          receiptNumber,
          inv.quotation_id || null,
          inv.slab_id || null,
          inv.vendor_id || null,
          payDate,
          payAmt,
          input.payment_mode || 'Bank Transfer',
          input.reference_number || null,
          input.remarks || null,
          input.attachment_url || null,
          userId || null,
        ]
      );

      const nextPaid = round2(currentPaid + payAmt);
      const nextBalance = round2(Math.max(0, payable - nextPaid));
      const nextStatus = nextBalance <= 0.01 ? 'paid' : 'partially_paid';

      await conn.query(
        `UPDATE vendor_invoices SET paid_amount = ?, balance_amount = ?, payment_status = ? WHERE vendor_invoice_id = ?`,
        [nextPaid, nextBalance, nextStatus, vendorInvoiceId]
      );

      if (inv.slab_id) {
        await conn.query(
          `UPDATE payment_slabs
           SET vendor_paid_amount = ?, vendor_paid_at = NOW(), vendor_payment_ref = ?, vendor_payment_remarks = ?
           WHERE id = ?`,
          [nextPaid, input.reference_number || receiptNumber, input.remarks || null, inv.slab_id]
        );
      }

      await conn.query(
        `INSERT INTO project_billing_events (project_id, quotation_id, slab_id, event_type, amount, details, created_by)
         VALUES (?, ?, ?, 'VENDOR_PAYMENT_RECEIPT', ?, ?, ?)`,
        [inv.project_id, inv.quotation_id || null, inv.slab_id || null, payAmt, `Vendor Receipt ${receiptNumber} against ${inv.invoice_number}`, userId || null]
      ).catch(() => {});

      await conn.commit();

      if (userId) {
        await AuditService.log({
          user_id: userId,
          action: 'RECORD_VENDOR_PAYMENT',
          module: 'quotations',
          description: `Recorded vendor payment ${receiptNumber} (${payAmt}) on invoice ${inv.invoice_number}`,
          record_id: insPay.insertId,
          ip_address: '127.0.0.1',
        }).catch(() => {});
      }

      return {
        payment_id: insPay.insertId,
        receipt_number: receiptNumber,
        vendor_invoice_id: vendorInvoiceId,
        amount_paid: payAmt,
        total_paid: nextPaid,
        remaining_balance: nextBalance,
        payment_status: nextStatus,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async getVendorInvoiceForPdf(vendorInvoiceId: number, templateIdOverride?: number, surveyTemplateIdOverride?: number) {
    const [rows]: any = await dbPool.query(
      `SELECT vi.*,
              q.quotation_code, q.total_amount AS quotation_total,
              p.project_name, p.project_code, p.project_address,
              ps.slab_name, ps.percentage AS slab_percentage, ps.sort_order AS slab_number,
              v.vendor_code, v.email AS vendor_email, v.phone AS vendor_phone, v.address AS vendor_address, v.gst_number AS vendor_gst_number,
              c.email AS customer_email, c.contact_number AS customer_phone, c.address AS customer_address
       FROM vendor_invoices vi
       LEFT JOIN quotations q ON vi.quotation_id = q.quotation_id
       LEFT JOIN projects p ON vi.project_id = p.project_id
       LEFT JOIN payment_slabs ps ON vi.slab_id = ps.id
       LEFT JOIN vendors v ON vi.vendor_id = v.vendor_id
       LEFT JOIN customers c ON q.customer_id = c.customer_id
       WHERE vi.vendor_invoice_id = ?`,
      [vendorInvoiceId]
    );
    const inv = rows[0] || null;
    if (!inv) return null;

    const effTplId = templateIdOverride || inv.invoice_template_id;
    if (effTplId) {
      const [tplRows]: any = await dbPool.query(`SELECT * FROM invoice_templates WHERE template_id = ? LIMIT 1`, [effTplId]);
      if (tplRows.length > 0) inv.resolved_template = tplRows[0];
    } else if (inv.template_snapshot) {
      inv.resolved_template = typeof inv.template_snapshot === 'string' ? JSON.parse(inv.template_snapshot) : inv.template_snapshot;
    }

    const effSurveyTplId = surveyTemplateIdOverride || inv.survey_template_id;
    if (effSurveyTplId) {
      const [srvRows]: any = await dbPool.query(`SELECT * FROM site_survey_templates WHERE template_id = ? LIMIT 1`, [effSurveyTplId]);
      if (srvRows.length > 0) inv.resolved_survey_template = srvRows[0];
    }

    return inv;
  }

  static async getVendorReceiptForPdf(paymentId: number) {
    const [rows]: any = await dbPool.query(
      `SELECT vp.*,
              vi.invoice_number, vi.payable_amount AS invoice_total, vi.paid_amount AS invoice_paid_total,
              vi.balance_amount AS invoice_remaining_balance, vi.currency, vi.vendor_name,
              q.quotation_code, p.project_name, p.project_code,
              ps.slab_name, ps.percentage AS slab_percentage
       FROM vendor_payments vp
       JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
       LEFT JOIN quotations q ON COALESCE(vp.quotation_id, vi.quotation_id) = q.quotation_id
       LEFT JOIN projects p ON vi.project_id = p.project_id
       LEFT JOIN payment_slabs ps ON COALESCE(vp.slab_id, vi.slab_id) = ps.id
       WHERE vp.payment_id = ?`,
      [paymentId]
    );
    return rows[0] || null;
  }
}
