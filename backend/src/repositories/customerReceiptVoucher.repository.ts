import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { roundDecimal } from '../services/calculation.service';
import { numberToWords } from '../utils/numberToWords';
import { ProjectAllocationService } from '../services/projectAllocation.service';

export interface CustomerReceiptVoucherRow {
  receipt_id: number;
  receipt_number: string;
  invoice_id: number;
  project_customer_id: number;
  receipt_date: string;
  payment_mode: 'cheque' | 'neft_rtgs' | 'upi' | 'demand_draft';
  instrument_reference: string;
  bank_name: string;
  amount_towards_av: number;
  amount_towards_gst: number;
  total_amount_received: number;
  amount_in_words: string;
  clearance_status: 'pending_clearance' | 'realised' | 'bounced';
  realisation_date: string | null;
  authorised_signatory_id: number | null;
  authorised_signatory_name?: string | null;
  remarks: string | null;
  created_at: string;
  customer_name?: string;
  unit_number?: string;
  invoice_number?: string;
}

export class CustomerReceiptVoucherRepository {
  private async getNextReceiptNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `RCP/${year}/`;
    const [rows]: any = await dbPool.query(
      `SELECT receipt_number FROM customer_receipt_vouchers WHERE receipt_number LIKE ? ORDER BY receipt_id DESC LIMIT 1`,
      [`${prefix}%`]
    );
    if (rows.length === 0) return `${prefix}001`;
    const lastNumStr = rows[0].receipt_number.replace(prefix, '');
    const nextNum = parseInt(lastNumStr, 10) + 1;
    return `${prefix}${nextNum.toString().padStart(3, '0')}`;
  }

  async getById(receiptId: number): Promise<CustomerReceiptVoucherRow | null> {
    const sql = `
      SELECT 
        crv.*,
        pc.unit_number,
        pc.project_id AS pc_project_id,
        COALESCE(c.customer_name, c_direct.customer_name) AS customer_name,
        COALESCE(c.email, c_direct.email) AS customer_email,
        COALESCE(c.contact_number, c_direct.contact_number) AS customer_contact,
        COALESCE(c.address, c_direct.address) AS customer_address,
        COALESCE(cur.currency_code, cur_p.currency_code, 'AED') AS currency_code,
        COALESCE(cur.symbol, cur_p.symbol, 'AED') AS currency_symbol,
        inv.invoice_number,
        pa.allocation_code,
        e.name AS authorised_signatory_name
      FROM customer_receipt_vouchers crv
      LEFT JOIN project_customers pc ON crv.project_customer_id = pc.id
      LEFT JOIN projects p ON crv.project_id = p.project_id
      LEFT JOIN currencies cur ON crv.currency_id = cur.currency_id
      LEFT JOIN currencies cur_p ON p.currency_id = cur_p.currency_id
      LEFT JOIN project_allocations pa ON crv.allocation_id = pa.id
      LEFT JOIN customers c ON pc.customer_id = c.customer_id
      LEFT JOIN customers c_direct ON crv.customer_id = c_direct.customer_id
      LEFT JOIN invoices inv ON crv.invoice_id = inv.invoice_id
      LEFT JOIN employees e ON crv.authorised_signatory_id = e.employee_id
      WHERE crv.receipt_id = ?
    `;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, [receiptId]);
    if (rows.length === 0) return null;
    return rows[0] as CustomerReceiptVoucherRow;
  }

  async getByInvoiceId(invoiceId: number): Promise<CustomerReceiptVoucherRow[]> {
    const sql = `
      SELECT crv.*, e.name AS authorised_signatory_name
      FROM customer_receipt_vouchers crv
      LEFT JOIN employees e ON crv.authorised_signatory_id = e.employee_id
      WHERE crv.invoice_id = ?
      ORDER BY crv.receipt_date DESC, crv.receipt_id DESC
    `;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, [invoiceId]);
    return rows as CustomerReceiptVoucherRow[];
  }

  async getByProjectCustomerId(projectCustomerId: number): Promise<CustomerReceiptVoucherRow[]> {
    const sql = `
      SELECT 
        crv.*,
        inv.invoice_number,
        e.name AS authorised_signatory_name
      FROM customer_receipt_vouchers crv
      JOIN invoices inv ON crv.invoice_id = inv.invoice_id
      LEFT JOIN employees e ON crv.authorised_signatory_id = e.employee_id
      WHERE crv.project_customer_id = ?
      ORDER BY crv.receipt_date DESC, crv.receipt_id DESC
    `;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, [projectCustomerId]);
    return rows as CustomerReceiptVoucherRow[];
  }

  async create(data: {
    invoice_id: number;
    project_customer_id: number;
    receipt_date: string;
    payment_mode: 'cheque' | 'neft_rtgs' | 'upi' | 'demand_draft';
    instrument_reference: string;
    bank_name: string;
    amount_towards_av: number;
    amount_towards_gst: number;
    authorised_signatory_id?: number | null;
    remarks?: string | null;
    clearance_status?: 'pending_clearance' | 'realised' | 'bounced';
  }): Promise<CustomerReceiptVoucherRow> {
    const av = Number(data.amount_towards_av || 0);
    const gst = Number(data.amount_towards_gst || 0);
    const total = roundDecimal(av + gst);
    const receiptNumber = await this.getNextReceiptNumber();
    const clearanceStatus = data.clearance_status || 'realised';
    const realisationDate = clearanceStatus === 'realised' ? data.receipt_date : null;

    const connection = await dbPool.getConnection();
    try {
      await connection.beginTransaction();

      const [pcMeta]: any = await connection.query(
        `SELECT pc.project_id, pc.customer_id, pc.allocation_id, COALESCE(pc.currency_id, p.currency_id, 1) AS currency_id,
                COALESCE(cur.currency_code, 'AED') AS currency_code
         FROM project_customers pc
         JOIN projects p ON pc.project_id = p.project_id
         LEFT JOIN currencies cur ON COALESCE(pc.currency_id, p.currency_id, 1) = cur.currency_id
         WHERE pc.id = ?`,
        [data.project_customer_id]
      );
      const pcInfo = pcMeta[0] || {};
      const words = numberToWords(total, pcInfo.currency_code || 'INR');

      const [res] = await connection.query<ResultSetHeader>(
        `
        INSERT INTO customer_receipt_vouchers (
          receipt_number, invoice_id, project_id, customer_id, project_customer_id, allocation_id, currency_id, receipt_date,
          payment_mode, instrument_reference, bank_name, amount_towards_av,
          amount_towards_gst, total_amount_received, allocated_amount, unallocated_amount, amount_in_words,
          clearance_status, realisation_date, authorised_signatory_id, remarks
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, ?, ?, ?)
      `,
        [
          receiptNumber,
          data.invoice_id,
          pcInfo.project_id || null,
          pcInfo.customer_id || null,
          data.project_customer_id,
          pcInfo.allocation_id || null,
          pcInfo.currency_id || 1,
          data.receipt_date,
          data.payment_mode,
          data.instrument_reference,
          data.bank_name,
          av,
          gst,
          total,
          total,
          words,
          clearanceStatus,
          realisationDate,
          data.authorised_signatory_id || null,
          data.remarks || null
        ]
      );

      const receiptId = res.insertId;

      // Also record in generic invoice_payments for backward compatibility
      await connection.query(
        `
        INSERT INTO invoice_payments (
          invoice_id, payment_date, amount, payment_method, reference_number, status
        ) VALUES (?, ?, ?, ?, ?, 'completed')
      `,
        [data.invoice_id, data.receipt_date, total, data.payment_mode, data.instrument_reference]
      );

      // Check if invoice is fully paid
      const [invRows]: any = await connection.query(
        `SELECT total_amount FROM invoices WHERE invoice_id = ?`,
        [data.invoice_id]
      );
      if (invRows.length > 0) {
        const invTotal = Number(invRows[0].total_amount);
        const [sumRows]: any = await connection.query(
          `SELECT COALESCE(SUM(total_amount_received), 0) AS total_rec FROM customer_receipt_vouchers WHERE invoice_id = ? AND clearance_status = 'realised'`,
          [data.invoice_id]
        );
        const totalRealised = Number(sumRows[0].total_rec);
        const newStatus = totalRealised >= invTotal ? 'paid' : (totalRealised > 0 ? 'partially_paid' : 'sent');
        await connection.query(`UPDATE invoices SET status = ? WHERE invoice_id = ?`, [newStatus, data.invoice_id]);
      }

      await connection.commit();
      return (await this.getById(receiptId))!;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async getCustomerStatementOfAccount(projectCustomerId: number) {
    const [pcRows]: any = await dbPool.query(
      `SELECT id, project_id FROM project_customers WHERE id = ? AND is_deleted = 0`,
      [projectCustomerId]
    );
    if (pcRows.length === 0) throw new Error('Customer project allotment not found');
    return ProjectAllocationService.getCustomerLedger(Number(pcRows[0].project_id), projectCustomerId);
  }
}
