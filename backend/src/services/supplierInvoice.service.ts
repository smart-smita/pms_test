import { SupplierInvoiceRepository, SupplierInvoiceInput, SupplierInvoiceItemInput } from '../repositories/supplierInvoice.repository';
import { generateSupplierInvoicePDFBuffer } from '../utils/supplierInvoicePdf';
import { numberToIndianWords } from '../utils/numberToWords';
import { numberToWords } from '../utils/countryConfig';
import { AuditService } from './audit.service';
import nodemailer from 'nodemailer';

export class SupplierInvoiceService {
  private repo = new SupplierInvoiceRepository();

  private static roundDecimal(value: number, decimals: number = 2): number {
    const factor = Math.pow(10, decimals);
    return Math.round((value + Number.EPSILON) * factor) / factor;
  }

  private static getTransporter() {
    const host = process.env.SMTP_HOST || 'smtp.ethereal.email';
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER || '';
    const pass = process.env.SMTP_PASS || '';

    if (user && pass) {
      return nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
    }

    // Dev/Sandbox fallback transport if SMTP credentials are not yet configured in .env
    return nodemailer.createTransport({
      streamTransport: true,
      newline: 'unix',
      buffer: true,
    });
  }

  /**
   * Determine GST or International Tax distribution and calculate invoice amounts with decimal safety.
   */
  calculateInvoice(payload: {
    vendor_gst_number?: string | null;
    company_gst_number?: string | null;
    tax_type?: 'CGST_SGST' | 'IGST' | 'AUTO' | 'VAT' | 'SALES_TAX' | 'EXEMPT';
    currency_code?: string;
    items: Array<{
      material_id?: number | null;
      material_code?: string;
      material_name: string;
      hsn_sac_code?: string;
      description?: string;
      quantity: number;
      unit?: string;
      rate: number;
      discount_amount?: number;
      tax_percentage?: number;
    }>;
    other_charges?: number;
  }) {
    const currency = (payload.currency_code || 'INR').toUpperCase();
    const isInternationalTax = payload.tax_type === 'VAT' || payload.tax_type === 'SALES_TAX' || payload.tax_type === 'EXEMPT' || currency !== 'INR';

    const compGst = payload.company_gst_number || '27AAACH1234F1Z5';
    const compStateCode = compGst.length >= 2 ? compGst.substring(0, 2) : '27';

    const vendGst = (payload.vendor_gst_number || '').trim();
    const vendStateCode = vendGst.length >= 2 ? vendGst.substring(0, 2) : '';

    // Auto-detect tax distribution mode
    let isInterState = false;
    let taxMode: string = 'CGST_SGST';

    if (payload.tax_type === 'VAT') {
      taxMode = 'VAT';
      isInterState = true;
    } else if (payload.tax_type === 'SALES_TAX') {
      taxMode = 'SALES_TAX';
      isInterState = true;
    } else if (payload.tax_type === 'EXEMPT') {
      taxMode = 'EXEMPT';
      isInterState = false;
    } else if (payload.tax_type === 'IGST') {
      isInterState = true;
      taxMode = 'IGST';
    } else if (payload.tax_type === 'CGST_SGST') {
      isInterState = false;
      taxMode = 'CGST_SGST';
    } else {
      // AUTO detection
      if (currency !== 'INR') {
        taxMode = 'VAT';
        isInterState = true;
      } else if (vendStateCode && vendStateCode !== compStateCode) {
        isInterState = true;
        taxMode = 'IGST';
      } else {
        isInterState = false;
        taxMode = 'CGST_SGST';
      }
    }

    let subtotal = 0;
    let totalDiscount = 0;
    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const calculatedItems: SupplierInvoiceItemInput[] = (payload.items || []).map((it) => {
      const qty = Math.max(0, Number(it.quantity || 0));
      const rate = Math.max(0, Number(it.rate || 0));
      const gross = SupplierInvoiceService.roundDecimal(qty * rate);
      const discount = Math.min(gross, Math.max(0, Number(it.discount_amount || 0)));
      const taxable = SupplierInvoiceService.roundDecimal(gross - discount);
      const taxPct = taxMode === 'EXEMPT' ? 0 : Math.max(0, Number(it.tax_percentage || 0));

      let cgst = 0;
      let sgst = 0;
      let igst = 0;
      let taxAmount = 0;

      if (taxPct > 0) {
        if (taxMode === 'VAT' || taxMode === 'SALES_TAX' || isInterState) {
          igst = SupplierInvoiceService.roundDecimal((taxable * taxPct) / 100);
          taxAmount = igst;
        } else {
          cgst = SupplierInvoiceService.roundDecimal((taxable * (taxPct / 2)) / 100);
          sgst = SupplierInvoiceService.roundDecimal((taxable * (taxPct / 2)) / 100);
          taxAmount = SupplierInvoiceService.roundDecimal(cgst + sgst);
        }
      }

      const lineTotal = SupplierInvoiceService.roundDecimal(taxable + taxAmount);

      subtotal += gross;
      totalDiscount += discount;
      taxableTotal += taxable;
      cgstTotal += cgst;
      sgstTotal += sgst;
      igstTotal += igst;

      return {
        material_id: it.material_id || null,
        material_code: it.material_code || '',
        material_name: it.material_name,
        hsn_sac_code: it.hsn_sac_code || '',
        description: it.description || '',
        quantity: qty,
        unit: it.unit || 'Nos',
        rate,
        discount_amount: discount,
        taxable_amount: taxable,
        tax_percentage: taxPct,
        cgst_amount: cgst,
        sgst_amount: sgst,
        igst_amount: igst,
        tax_amount: taxAmount,
        total_amount: lineTotal,
      };
    });

    subtotal = SupplierInvoiceService.roundDecimal(subtotal);
    totalDiscount = SupplierInvoiceService.roundDecimal(totalDiscount);
    taxableTotal = SupplierInvoiceService.roundDecimal(taxableTotal);
    cgstTotal = SupplierInvoiceService.roundDecimal(cgstTotal);
    sgstTotal = SupplierInvoiceService.roundDecimal(sgstTotal);
    igstTotal = SupplierInvoiceService.roundDecimal(igstTotal);
    const taxTotal = SupplierInvoiceService.roundDecimal(cgstTotal + sgstTotal + igstTotal);
    const otherCharges = SupplierInvoiceService.roundDecimal(Math.max(0, Number(payload.other_charges || 0)));
    const grandTotal = SupplierInvoiceService.roundDecimal(taxableTotal + taxTotal + otherCharges);
    const amountInWords = numberToWords(grandTotal, currency);

    return {
      is_inter_state: isInterState,
      tax_mode: taxMode,
      subtotal_amount: subtotal,
      discount_amount: totalDiscount,
      taxable_amount: taxableTotal,
      cgst_amount: cgstTotal,
      sgst_amount: sgstTotal,
      igst_amount: igstTotal,
      tax_amount: taxTotal,
      other_charges: otherCharges,
      payable_amount: grandTotal,
      amount_in_words: amountInWords,
      items: calculatedItems,
    };
  }

  async getAll(filters?: any) {
    return this.repo.getAll(filters);
  }

  async getById(id: number) {
    const data = await this.repo.getById(id);
    if (!data) throw new Error('Supplier invoice not found');
    return data;
  }

  async getPoDetailsForInvoice(poId: number) {
    const data = await this.repo.getPoDetailsForInvoice(poId);
    if (!data) throw new Error('Purchase order not found');
    return data;
  }

  async getProjectTaxes(projectId: number) {
    return await this.repo.getProjectTaxes(projectId);
  }

  async createInvoice(payload: any, userId: number, reqIp?: string) {
    if (!payload.vendor_name) throw new Error('Supplier name is required');
    if (!payload.po_id) throw new Error('Purchase order reference is required');
    if (!payload.project_id) throw new Error('Project reference is required');
    if (!payload.wbs_id) throw new Error('WBS reference is required');
    if (!payload.invoice_date) throw new Error('Invoice date is required');

    // Auto-generate invoice number if empty
    let invoiceNumber = (payload.invoice_number || '').trim();
    if (!invoiceNumber) {
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      invoiceNumber = `SINV-${datePart}-${randomSuffix}`;
    }

    // Check duplicate invoice number
    const exists = await this.repo.checkInvoiceNumberExists(invoiceNumber);
    if (exists) {
      const err: any = new Error(`Invoice number "${invoiceNumber}" already exists in the system`);
      err.statusCode = 409;
      throw err;
    }

    // Fetch company settings for GST determination
    const companySettings = await this.repo.getCompanySettings();

    // Run backend calculation engine
    const calc = this.calculateInvoice({
      vendor_gst_number: payload.vendor_gst_number,
      company_gst_number: companySettings.gst_number,
      tax_type: payload.tax_type,
      items: payload.items || [],
      other_charges: payload.other_charges,
    });

    const invoiceData: SupplierInvoiceInput = {
      invoice_number: invoiceNumber,
      reference_number: payload.reference_number || null,
      invoice_date: payload.invoice_date,
      due_date: payload.due_date || null,
      po_id: payload.po_id,
      grn_id: payload.grn_id || null,
      project_id: payload.project_id,
      wbs_id: payload.wbs_id,
      vendor_id: payload.vendor_id || null,
      vendor_name: payload.vendor_name,
      payment_terms: payload.payment_terms || null,
      currency: payload.currency || 'INR',
      subtotal_amount: calc.subtotal_amount,
      discount_amount: calc.discount_amount,
      taxable_amount: calc.taxable_amount,
      tax_amount: calc.tax_amount,
      cgst_amount: calc.cgst_amount,
      sgst_amount: calc.sgst_amount,
      igst_amount: calc.igst_amount,
      other_charges: calc.other_charges,
      payable_amount: calc.payable_amount,
      amount_in_words: calc.amount_in_words,
      notes: payload.notes || null,
      terms_conditions: payload.terms_conditions || null,
      created_by: userId,
    };

    const invoiceId = await this.repo.create(invoiceData, calc.items);

    await AuditService.log({
      user_id: userId,
      action: 'CREATE_SUPPLIER_INVOICE',
      module: 'vendor_invoices',
      record_id: invoiceId,
      description: `Generated Supplier Invoice #${invoiceNumber} for ₹${calc.payable_amount} (Supplier: ${payload.vendor_name})`,
      ip_address: reqIp,
    });

    return {
      vendor_invoice_id: invoiceId,
      invoice_number: invoiceNumber,
      payable_amount: calc.payable_amount,
    };
  }

  async updateInvoice(id: number, payload: any, userId: number, reqIp?: string) {
    const existing = await this.repo.getById(id);
    if (!existing) throw new Error('Supplier invoice not found');

    const invoiceNumber = (payload.invoice_number || existing.invoice_number).trim();
    const exists = await this.repo.checkInvoiceNumberExists(invoiceNumber, id);
    if (exists) {
      const err: any = new Error(`Invoice number "${invoiceNumber}" is already in use by another invoice`);
      err.statusCode = 409;
      throw err;
    }

    const companySettings = await this.repo.getCompanySettings();

    const calc = this.calculateInvoice({
      vendor_gst_number: payload.vendor_gst_number || existing.vendor_gst_number,
      company_gst_number: companySettings.gst_number,
      tax_type: payload.tax_type,
      items: payload.items || [],
      other_charges: payload.other_charges,
    });

    const invoiceData: SupplierInvoiceInput = {
      invoice_number: invoiceNumber,
      reference_number: payload.reference_number || null,
      invoice_date: payload.invoice_date || existing.invoice_date,
      due_date: payload.due_date || null,
      po_id: payload.po_id || existing.po_id,
      grn_id: payload.grn_id || existing.grn_id || null,
      project_id: payload.project_id || existing.project_id,
      wbs_id: payload.wbs_id || existing.wbs_id,
      vendor_id: payload.vendor_id || existing.vendor_id || null,
      vendor_name: payload.vendor_name || existing.vendor_name,
      payment_terms: payload.payment_terms || null,
      currency: payload.currency || existing.currency || 'INR',
      subtotal_amount: calc.subtotal_amount,
      discount_amount: calc.discount_amount,
      taxable_amount: calc.taxable_amount,
      tax_amount: calc.tax_amount,
      cgst_amount: calc.cgst_amount,
      sgst_amount: calc.sgst_amount,
      igst_amount: calc.igst_amount,
      other_charges: calc.other_charges,
      payable_amount: calc.payable_amount,
      amount_in_words: calc.amount_in_words,
      notes: payload.notes || null,
      terms_conditions: payload.terms_conditions || null,
    };

    await this.repo.update(id, invoiceData, calc.items);

    await AuditService.log({
      user_id: userId,
      action: 'UPDATE_SUPPLIER_INVOICE',
      module: 'vendor_invoices',
      record_id: id,
      description: `Updated Supplier Invoice #${invoiceNumber} for ₹${calc.payable_amount}`,
      ip_address: reqIp,
    });

    return {
      vendor_invoice_id: id,
      invoice_number: invoiceNumber,
      payable_amount: calc.payable_amount,
    };
  }

  async cancelInvoice(id: number, userId: number, reason?: string, reqIp?: string) {
    await this.repo.cancel(id, userId, reason);

    await AuditService.log({
      user_id: userId,
      action: 'CANCEL_SUPPLIER_INVOICE',
      module: 'vendor_invoices',
      record_id: id,
      description: `Cancelled Supplier Invoice #${id}. Reason: ${reason || 'N/A'}`,
      ip_address: reqIp,
    });

    return { success: true, message: 'Supplier invoice cancelled successfully' };
  }

  /**
   * Send invoice PDF to supplier via SMTP and log email history.
   */
  async sendInvoiceEmail(
    invoiceId: number,
    options: {
      recipient_email?: string;
      subject?: string;
      message?: string;
    } = {},
    userId?: number,
    ipAddress?: string
  ) {
    const invoice = await this.repo.getById(invoiceId);
    if (!invoice) throw new Error(`Supplier Invoice #${invoiceId} not found`);

    const recipient = (options.recipient_email || invoice.vendor_email || '').trim();
    if (!recipient || !recipient.includes('@')) {
      throw new Error(`A valid recipient email address is required (provided: "${recipient}")`);
    }

    const company = await this.repo.getCompanySettings();
    const compName = company.company_name || 'HTCO Infrastructure & Constructions';

    // 1. Generate Invoice PDF Buffer
    const pdfBuffer = await generateSupplierInvoicePDFBuffer(invoice, company);

    // 2. Format Subject and Body
    const subject = options.subject || `Supplier Invoice – ${invoice.invoice_number} – ${compName}`;
    const invDateStr = invoice.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString('en-IN') : 'N/A';
    const totalStr = `₹${Number(invoice.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

    const emailBodyHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 620px; line-height: 1.6; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background: #1e3a8a; padding: 20px; color: #ffffff;">
          <h2 style="margin: 0; font-size: 20px;">Supplier Invoice Document</h2>
          <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">${compName}</p>
        </div>
        <div style="padding: 24px;">
          <p>Dear <strong>${invoice.vendor_name || 'Supplier'}</strong>,</p>
          <p>Please find attached the official invoice document for your reference and records.</p>
          
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 18px 0;">
            <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
              <tr><td style="padding: 5px 0; color: #64748b;"><strong>Invoice Number:</strong></td><td style="padding: 5px 0; color: #0f172a; font-weight: bold;">${invoice.invoice_number}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;"><strong>Invoice Date:</strong></td><td style="padding: 5px 0; color: #0f172a;">${invDateStr}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;"><strong>Purchase Order:</strong></td><td style="padding: 5px 0; color: #0f172a;">${invoice.po_number || 'N/A'}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;"><strong>Project:</strong></td><td style="padding: 5px 0; color: #0f172a;">${invoice.project_name || 'N/A'}</td></tr>
              <tr><td style="padding: 5px 0; color: #64748b;"><strong>Total Amount:</strong></td><td style="padding: 5px 0; color: #1e3a8a; font-weight: bold; font-size: 15px;">${totalStr}</td></tr>
            </table>
          </div>

          ${options.message ? `<div style="padding: 12px; background: #eff6ff; border-left: 4px solid #3b82f6; border-radius: 4px; margin-bottom: 18px; font-size: 13px;">${options.message}</div>` : ''}

          <p>Kindly review the attached document and contact us if you have any queries or discrepancies.</p>
          <p style="margin-top: 24px;">Regards,<br><strong>${compName}</strong><br><span style="font-size: 12px; color: #64748b;">Procurement & Finance Accounts Division</span></p>
        </div>
        <div style="background: #f1f5f9; padding: 12px 24px; font-size: 11px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0;">
          This is an automated dispatch from PMS Project Management & Procurement System.
        </div>
      </div>
    `;

    const transporter = SupplierInvoiceService.getTransporter();

    try {
      const sendInfo = await transporter.sendMail({
        from: process.env.SMTP_FROM || `"${compName} Billing" <procurement@pmserp.com>`,
        to: recipient,
        subject,
        html: emailBodyHtml,
        attachments: [
          {
            filename: `Supplier-Invoice-${invoice.invoice_number}.pdf`,
            content: pdfBuffer,
          },
        ],
      });

      const smtpResponseStr = typeof sendInfo === 'object' ? JSON.stringify(sendInfo) : String(sendInfo);

      // Record in vendor_invoice_emails history
      const emailId = await this.repo.recordEmail({
        vendor_invoice_id: invoiceId,
        recipient_email: recipient,
        subject,
        email_body: emailBodyHtml,
        sent_by: userId || null,
        delivery_status: 'sent_to_smtp',
        smtp_response: smtpResponseStr,
        failure_reason: null,
        ip_address: ipAddress || null,
      });

      // Audit log
      await AuditService.log({
        user_id: userId,
        action: 'SEND_SUPPLIER_INVOICE_EMAIL',
        module: 'vendor_invoices',
        record_id: invoiceId,
        description: `Dispatched Supplier Invoice #${invoice.invoice_number} via email to ${recipient}`,
        ip_address: ipAddress,
      });

      return {
        success: true,
        email_id: emailId,
        recipient,
        subject,
        delivery_status: 'sent_to_smtp',
        message: `Supplier Invoice #${invoice.invoice_number} successfully sent to ${recipient}`,
      };
    } catch (err: any) {
      // Record failed attempt in history
      await this.repo.recordEmail({
        vendor_invoice_id: invoiceId,
        recipient_email: recipient,
        subject,
        email_body: emailBodyHtml,
        sent_by: userId || null,
        delivery_status: 'failed',
        smtp_response: null,
        failure_reason: err.message || 'SMTP transmission failure',
        ip_address: ipAddress || null,
      });

      throw new Error(`Failed to send email to ${recipient}: ${err.message}`);
    }
  }

  async getEmailHistory(invoiceId: number) {
    return this.repo.getEmailHistory(invoiceId);
  }

  async getPayments(invoiceId: number) {
    const { dbPool } = await import('../config/db');
    const [rows]: any = await dbPool.query(
      `SELECT vp.*, v.vendor_name
       FROM vendor_payments vp
       LEFT JOIN vendors v ON vp.vendor_id = v.vendor_id
       WHERE vp.vendor_invoice_id = ? AND COALESCE(vp.is_cancelled, 0) = 0
       ORDER BY vp.payment_date DESC, vp.payment_id DESC`,
      [invoiceId]
    );
    return rows;
  }

  async recordPayment(
    invoiceId: number,
    data: { amount: number; payment_date?: string; payment_mode?: string; reference_number?: string; remarks?: string },
    userId: number,
    reqIp?: string
  ) {
    const { dbPool } = await import('../config/db');
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [invRows]: any = await conn.query(
        `SELECT vendor_invoice_id, invoice_number, po_id, vendor_id, payable_amount, invoice_amount, paid_amount, payment_status
         FROM vendor_invoices
         WHERE vendor_invoice_id = ? AND COALESCE(is_deleted, 0) = 0
         FOR UPDATE`,
        [invoiceId]
      );
      if (!invRows.length) {
        throw Object.assign(new Error(`Supplier Invoice #${invoiceId} not found`), { statusCode: 404 });
      }
      const inv = invRows[0];
      if (inv.payment_status === 'cancelled') {
        throw Object.assign(new Error('Cannot record payment for a cancelled supplier invoice'), { statusCode: 400 });
      }

      const payable = Number(inv.payable_amount ?? inv.invoice_amount ?? 0);
      const alreadyPaid = Number(inv.paid_amount ?? 0);
      const remaining = Math.max(0, Math.round((payable - alreadyPaid) * 100) / 100);
      const amt = Math.round(Number(data.amount || 0) * 100) / 100;

      if (!amt || amt <= 0) {
        throw Object.assign(new Error('Payment amount must be greater than zero'), { statusCode: 400 });
      }
      if (amt > remaining + 0.01) {
        throw Object.assign(
          new Error(`Payment amount (${amt}) exceeds remaining supplier balance (${remaining})`),
          { statusCode: 400 }
        );
      }

      const payDate = data.payment_date || new Date().toISOString().split('T')[0];
      const mode = data.payment_mode || 'Bank Transfer';
      const receiptNumber = `SUP-PAY-${new Date().toISOString().slice(0, 7).replace('-', '')}-${Date.now().toString().slice(-4)}`;

      const [ins]: any = await conn.query(
        `INSERT INTO vendor_payments (
          vendor_invoice_id, po_id, receipt_number, vendor_id,
          payment_date, amount, payment_mode, reference_number, remarks, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          inv.po_id || null,
          receiptNumber,
          inv.vendor_id || null,
          payDate,
          amt,
          mode,
          data.reference_number || null,
          data.remarks || null,
          userId || null,
        ]
      );

      const newPaid = Math.round((alreadyPaid + amt) * 100) / 100;
      const newStatus = newPaid >= payable - 0.01 ? 'paid' : 'partially_paid';

      await conn.query(
        `UPDATE vendor_invoices SET paid_amount = ?, payment_status = ? WHERE vendor_invoice_id = ?`,
        [newPaid, newStatus, invoiceId]
      );

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'RECORD_SUPPLIER_PAYMENT',
        module: 'vendor_invoices',
        record_id: invoiceId,
        description: `Recorded supplier payment ${receiptNumber} of ${amt} against ${inv.invoice_number} (Status: ${newStatus})`,
        ip_address: reqIp,
      });

      return {
        payment_id: ins.insertId,
        receipt_number: receiptNumber,
        vendor_invoice_id: invoiceId,
        paid_amount: newPaid,
        balance_amount: Math.max(0, Math.round((payable - newPaid) * 100) / 100),
        payment_status: newStatus,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}
