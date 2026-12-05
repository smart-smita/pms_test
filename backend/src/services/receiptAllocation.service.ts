import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { roundDecimal } from './calculation.service';
import { NumberSeriesService } from './numberSeries.service';
import { ModuleBillingService } from './moduleBilling.service';
import { numberToWords } from '../utils/numberToWords';

export interface ReceiptTargetAllocation {
  slab_id?: number;
  invoice_id?: number;
  module_type?: 'all' | 'labour' | 'materials' | 'discipline';
  amount: number;
}

export interface CreateReceiptDTO {
  project_id: number;
  project_customer_id?: number;
  allocation_id?: number;
  customer_id?: number;
  invoice_id?: number;
  slab_id?: number;
  total_amount_received: number;
  receipt_date?: string;
  payment_mode?: string;
  payment_mode_id?: number;
  instrument_reference?: string;
  bank_name?: string;
  currency_id?: number;
  exchange_rate?: number;
  remarks?: string;
  allocation_method?: 'fifo' | 'manual_slab' | 'direct_invoice';
  targets?: ReceiptTargetAllocation[];
  created_by?: number;
}

export class ReceiptAllocationService {
  /**
   * Generates next receipt number safely
   */
  private static async getReceiptNumber(projectId?: number): Promise<string> {
    try {
      return await NumberSeriesService.getNextNumber('customer_receipt_voucher', {
        scopeType: projectId ? 'project' : 'global',
        scopeId: projectId,
      });
    } catch {
      const year = new Date().getFullYear();
      const prefix = `RCP/${year}/`;
      const [rows]: any = await dbPool.query(
        `SELECT receipt_number FROM customer_receipt_vouchers WHERE receipt_number LIKE ? ORDER BY receipt_id DESC LIMIT 1`,
        [`${prefix}%`]
      );
      if (!rows || rows.length === 0) return `${prefix}001`;
      const lastNumStr = rows[0].receipt_number.replace(prefix, '');
      const nextNum = (parseInt(lastNumStr, 10) || 0) + 1;
      return `${prefix}${nextNum.toString().padStart(3, '0')}`;
    }
  }

  /**
   * Create a receipt and allocate it via FIFO or Manual targets
   */
  static async createReceipt(data: CreateReceiptDTO): Promise<any> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const totalReceived = roundDecimal(Number(data.total_amount_received || 0), 2);
      if (totalReceived <= 0) {
        throw new Error('Receipt amount must be greater than zero');
      }

      // Fetch project & currency info
      const [pRows]: any = await conn.query(
        `SELECT p.project_id, p.customer_id, p.customer_management_type, p.currency_id, cur.currency_code
         FROM projects p
         LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
         WHERE p.project_id = ?`,
        [data.project_id]
      );
      if (pRows.length === 0) {
        throw Object.assign(new Error(`Project #${data.project_id} not found`), { statusCode: 404 });
      }
      const proj = pRows[0];
      const isMultiCustomer = proj.customer_management_type === 'multiple_customers';

      let customerId = data.customer_id ? Number(data.customer_id) : undefined;
      let projectCustomerId = data.project_customer_id ? Number(data.project_customer_id) : undefined;
      let allocationId = data.allocation_id ? Number(data.allocation_id) : undefined;

      if (isMultiCustomer) {
        if (projectCustomerId) {
          const [pcRows]: any = await conn.query(
            `SELECT id, customer_id, allocation_id, status FROM project_customers WHERE id = ? AND project_id = ? AND is_deleted = 0`,
            [projectCustomerId, data.project_id]
          );
          if (!pcRows.length) throw Object.assign(new Error('Selected customer agreement does not belong to this project.'), { statusCode: 400 });
          const pc = pcRows[0];
          if (customerId && Number(pc.customer_id) !== customerId) {
            throw Object.assign(new Error('Receipt customer_id does not match selected customer agreement.'), { statusCode: 400 });
          }
          customerId = Number(pc.customer_id);
          allocationId = allocationId || (pc.allocation_id ? Number(pc.allocation_id) : undefined);
        } else if (allocationId) {
          const [pcRows]: any = await conn.query(
            `SELECT id, customer_id, allocation_id FROM project_customers
             WHERE project_id = ? AND allocation_id = ? AND is_deleted = 0
               AND status IN ('reserved', 'booked', 'agreement_pending', 'active')
             LIMIT 1`,
            [data.project_id, allocationId]
          );
          if (!pcRows.length) throw Object.assign(new Error('Selected allocation has no active customer agreement.'), { statusCode: 400 });
          if (customerId && Number(pcRows[0].customer_id) !== customerId) {
            throw Object.assign(new Error('Receipt customer_id does not match the customer bound to this allocation.'), { statusCode: 400 });
          }
          projectCustomerId = Number(pcRows[0].id);
          customerId = Number(pcRows[0].customer_id);
        } else if (data.invoice_id || data.targets?.[0]?.invoice_id) {
          const invIdLookup = data.invoice_id || data.targets![0].invoice_id!;
          const [invRows]: any = await conn.query(
            `SELECT customer_id, project_customer_id, allocation_id FROM invoices WHERE invoice_id = ? AND project_id = ?`,
            [invIdLookup, data.project_id]
          );
          if (invRows.length > 0) {
            projectCustomerId = invRows[0].project_customer_id ? Number(invRows[0].project_customer_id) : undefined;
            allocationId = invRows[0].allocation_id ? Number(invRows[0].allocation_id) : undefined;
            customerId = customerId || Number(invRows[0].customer_id);
          }
        } else if (data.slab_id || data.targets?.[0]?.slab_id) {
          const slabIdLookup = data.slab_id || data.targets![0].slab_id!;
          const [sRows]: any = await conn.query(
            `SELECT customer_id, project_customer_id, allocation_id FROM payment_slabs WHERE id = ?`,
            [slabIdLookup]
          );
          if (sRows.length > 0) {
            projectCustomerId = sRows[0].project_customer_id ? Number(sRows[0].project_customer_id) : undefined;
            allocationId = sRows[0].allocation_id ? Number(sRows[0].allocation_id) : undefined;
            customerId = customerId || (sRows[0].customer_id ? Number(sRows[0].customer_id) : undefined);
          }
        } else if (customerId) {
          const [pcRows]: any = await conn.query(
            `SELECT id, allocation_id FROM project_customers
             WHERE project_id = ? AND customer_id = ? AND is_deleted = 0
               AND status IN ('reserved', 'booked', 'agreement_pending', 'active')`,
            [data.project_id, customerId]
          );
          if (pcRows.length === 1) {
            projectCustomerId = Number(pcRows[0].id);
            allocationId = pcRows[0].allocation_id ? Number(pcRows[0].allocation_id) : undefined;
          } else if (pcRows.length > 1) {
            throw Object.assign(new Error('Customer has multiple allocations in this project. Specify project_customer_id or allocation_id on the receipt.'), { statusCode: 400 });
          }
        }

        if (!projectCustomerId || !customerId) {
          throw Object.assign(new Error('Multi-customer project requires project_customer_id or allocation_id on every receipt.'), { statusCode: 400 });
        }
      } else {
        if (!customerId && proj.customer_id) customerId = Number(proj.customer_id);
      }

      const recCurrencyId = data.currency_id || proj.currency_id || 1;
      let curCode = proj.currency_code || 'AED';
      if (data.currency_id && Number(data.currency_id) !== Number(proj.currency_id)) {
        const [curRows]: any = await conn.query(`SELECT currency_code FROM currencies WHERE currency_id = ?`, [data.currency_id]);
        if (curRows.length) curCode = curRows[0].currency_code || curCode;
      }

      const receiptNumber = await this.getReceiptNumber(data.project_id);
      const receiptDate = data.receipt_date || new Date().toISOString().slice(0, 10);
      const paymentMode = data.payment_mode || 'BANK_TRANSFER';
      const words = numberToWords(totalReceived, curCode);

      // Determine effective tax rate to split receipt between Agreement Value (AV) and Tax (VAT/GST)
      let effTaxRate = 0;
      if (data.invoice_id) {
        const [invRows]: any = await conn.query(`SELECT tax_rate FROM invoices WHERE invoice_id = ?`, [data.invoice_id]);
        if (invRows.length > 0) effTaxRate = Number(invRows[0].tax_rate || 0);
      }
      if (effTaxRate <= 0 && projectCustomerId) {
        const [pcRows]: any = await conn.query(`SELECT tax_percentage FROM project_customers WHERE id = ?`, [projectCustomerId]);
        if (pcRows.length > 0) effTaxRate = Number(pcRows[0].tax_percentage || 0);
      }

      let towardsAv = totalReceived;
      let towardsGst = 0;
      if (effTaxRate > 0) {
        towardsAv = roundDecimal(totalReceived / (1 + effTaxRate / 100), 2);
        towardsGst = roundDecimal(totalReceived - towardsAv, 2);
      }

      // Resolve & snapshot Receipt Template (mandatory for Materials projects)
      const [modRows]: any = await conn.query(
        `SELECT module_type FROM project_modules WHERE project_id = ? AND module_type = 'materials' LIMIT 1`,
        [data.project_id]
      );
      const isMatProj = modRows.length > 0;
      let receiptTpl: any = null;
      const reqTplId = (data as any).template_id ? Number((data as any).template_id) : null;
      if (reqTplId) {
        const [tRows]: any = await conn.query(
          `SELECT * FROM invoice_templates WHERE template_id = ? AND is_active = 1 LIMIT 1`,
          [reqTplId]
        );
        receiptTpl = tRows[0] || null;
        if (isMatProj && !receiptTpl) {
          throw Object.assign(new Error('Selected Customer Receipt Template is missing or inactive.'), { statusCode: 400 });
        }
      } else {
        const [tRows]: any = await conn.query(
          `SELECT * FROM invoice_templates
           WHERE is_active = 1 AND document_type = 'receipt' AND (module_type = 'materials' OR module_type = 'all')
           ORDER BY (module_type = 'materials') DESC, is_default DESC, template_id ASC LIMIT 1`
        );
        receiptTpl = tRows[0] || null;
        if (isMatProj && !receiptTpl) {
          throw Object.assign(new Error('No active Customer Receipt Template found for Materials. Please configure one first.'), { statusCode: 400 });
        }
      }

      // 1. Insert receipt voucher with initial unallocated_amount = totalReceived
      const [recRes] = await conn.query<ResultSetHeader>(
        `INSERT INTO customer_receipt_vouchers (
          receipt_number, invoice_id, project_id, project_customer_id, allocation_id, template_id, template_version, template_snapshot, customer_id, slab_id,
          currency_id, exchange_rate,
          receipt_date, payment_mode, payment_mode_id, instrument_reference,
          bank_name, amount_towards_av, amount_towards_gst, total_amount_received,
          allocated_amount, unallocated_amount, amount_in_words, clearance_status,
          remarks
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, ?, 'realised', ?)`,
        [
          receiptNumber,
          data.invoice_id || null,
          data.project_id,
          projectCustomerId || null,
          allocationId || null,
          receiptTpl?.template_id || null,
          receiptTpl?.template_version || null,
          receiptTpl ? JSON.stringify(receiptTpl) : null,
          customerId || null,
          data.slab_id || null,
          recCurrencyId,
          data.exchange_rate || 1,
          receiptDate,
          paymentMode,
          data.payment_mode_id || null,
          data.instrument_reference || 'DIRECT',
          data.bank_name || null,
          towardsAv,
          towardsGst,
          totalReceived,
          totalReceived,
          words,
          data.remarks || null,
        ]
      );

      const receiptId = recRes.insertId;

      // 2. Log creation in financial_transaction_history
      await conn.query(
        `INSERT INTO financial_transaction_history (
          transaction_type, entity_type, entity_id, project_id, customer_id, project_customer_id, allocation_id, currency_id, amount, remarks, created_by
        ) VALUES ('receipt_created', 'customer_receipt_voucher', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [receiptId, data.project_id, customerId || null, projectCustomerId || null, allocationId || null, recCurrencyId, totalReceived, `Receipt ${receiptNumber} created`, data.created_by || null]
      );

      // 3. Perform allocation
      let isTargeted = false;
      let targets: ReceiptTargetAllocation[] = [];

      if (data.targets && data.targets.length > 0) {
        isTargeted = true;
        targets = data.targets;
      } else if (data.invoice_id || data.slab_id || data.allocation_method === 'direct_invoice' || data.allocation_method === 'manual_slab') {
        isTargeted = true;
        targets = [
          {
            invoice_id: data.invoice_id,
            slab_id: data.slab_id,
            amount: totalReceived,
          },
        ];
      }

      let allocatedTotal = 0;
      let remaining = totalReceived;

      if (isTargeted) {
        // Direct / Targeted Allocation to specified slabs or invoices
        const targetSum = roundDecimal(
          targets.reduce((s, t) => s + Number(t.amount || 0), 0),
          2
        );
        if (targetSum > totalReceived) {
          throw new Error(`Total allocated amount (${targetSum}) cannot exceed receipt amount (${totalReceived})`);
        }

        for (const t of targets) {
          const alloc = roundDecimal(Number(t.amount || 0), 2);
          if (alloc <= 0) continue;

          let targetInvoiceId = t.invoice_id;
          let targetSlabId = t.slab_id;
          let moduleType: 'all' | 'labour' | 'materials' | 'discipline' = t.module_type || 'discipline';

          // Link invoice and slab if one was omitted and validate cross-customer isolation
          if (targetInvoiceId) {
            const [invRows]: any = await conn.query(
              `SELECT slab_id, module_type, customer_id, project_customer_id, allocation_id FROM invoices WHERE invoice_id = ?`,
              [targetInvoiceId]
            );
            if (invRows.length > 0) {
              if (customerId && Number(invRows[0].customer_id) !== customerId) {
                throw Object.assign(new Error(`Cross-customer allocation blocked: Invoice #${targetInvoiceId} belongs to a different customer.`), { statusCode: 400 });
              }
              if (projectCustomerId && invRows[0].project_customer_id && Number(invRows[0].project_customer_id) !== projectCustomerId) {
                throw Object.assign(new Error(`Cross-allocation payment blocked: Invoice #${targetInvoiceId} belongs to a different allocation agreement.`), { statusCode: 400 });
              }
              if (!targetSlabId) targetSlabId = invRows[0].slab_id;
              if (invRows[0].module_type) moduleType = invRows[0].module_type;
            }
          } else if (targetSlabId && !targetInvoiceId) {
            const [invRows]: any = await conn.query(
              `SELECT invoice_id, module_type FROM invoices WHERE slab_id = ? AND status != 'cancelled' LIMIT 1`,
              [targetSlabId]
            );
            if (invRows.length > 0) {
              targetInvoiceId = invRows[0].invoice_id;
              if (invRows[0].module_type) moduleType = invRows[0].module_type;
            }
          }

          // Update payment slab if linked (also verify customer ownership)
          if (targetSlabId) {
            const [slabRows]: any = await conn.query(
              `SELECT * FROM payment_slabs WHERE id = ? AND is_deleted = 0 FOR UPDATE`,
              [targetSlabId]
            );
            if (slabRows.length > 0) {
              const slab = slabRows[0];
              if (customerId && slab.customer_id && Number(slab.customer_id) !== customerId) {
                throw Object.assign(new Error(`Cross-customer allocation blocked: Slab #${targetSlabId} belongs to a different customer.`), { statusCode: 400 });
              }
              if (projectCustomerId && slab.project_customer_id && Number(slab.project_customer_id) !== projectCustomerId) {
                throw Object.assign(new Error(`Cross-allocation payment blocked: Slab #${targetSlabId} belongs to a different allocation.`), { statusCode: 400 });
              }
              const newPaid = roundDecimal(Number(slab.paid_amount || 0) + alloc, 2);
              const newStatus = newPaid >= Number(slab.calculated_amount) ? 'paid' : (newPaid > 0 ? 'billed' : slab.status);
              await conn.query(
                `UPDATE payment_slabs SET paid_amount = ?, status = ? WHERE id = ?`,
                [newPaid, newStatus, slab.id]
              );
            }
          }

          // Insert allocation row
          await conn.query(
            `INSERT INTO receipt_allocations (
              receipt_id, invoice_id, customer_id, project_customer_id, allocation_id, slab_id, module_type, allocated_amount, method
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'direct_invoice')`,
            [receiptId, targetInvoiceId || null, customerId || null, projectCustomerId || null, allocationId || null, targetSlabId || null, moduleType, alloc]
          );

          // Update invoice payment status
          if (targetInvoiceId) {
            await this.updateInvoicePaymentStatus(conn, targetInvoiceId);
            // Also link voucher to invoice/slab
            await conn.query(
              `UPDATE customer_receipt_vouchers SET invoice_id = ?, slab_id = ? WHERE receipt_id = ?`,
              [targetInvoiceId, targetSlabId || null, receiptId]
            );
          } else if (targetSlabId) {
            await conn.query(
              `UPDATE customer_receipt_vouchers SET slab_id = ? WHERE receipt_id = ?`,
              [targetSlabId, receiptId]
            );
          }

          allocatedTotal = roundDecimal(allocatedTotal + alloc, 2);
        }
        remaining = roundDecimal(totalReceived - allocatedTotal, 2);
      } else {
        // Automatic FIFO Allocation STRICTLY isolated to Customer + project_customer_id
        // Priority 1: Payment slabs for this project/customer scope
        const slabWhere = projectCustomerId
          ? `project_customer_id = ? AND is_deleted = 0 AND calculated_amount > paid_amount`
          : `(project_id = ? OR quotation_id IN (SELECT quotation_id FROM quotations WHERE project_id = ?))
             AND is_deleted = 0
             ${customerId ? 'AND (customer_id = ? OR customer_id IS NULL)' : ''}
             AND calculated_amount > paid_amount`;
        const slabParams = projectCustomerId
          ? [projectCustomerId]
          : (customerId ? [data.project_id, data.project_id, customerId] : [data.project_id, data.project_id]);

        const [slabs] = await conn.query<RowDataPacket[]>(
          `SELECT * FROM payment_slabs 
           WHERE ${slabWhere}
           ORDER BY sort_order ASC, due_date ASC, id ASC
           FOR UPDATE`,
          slabParams
        );

        for (const slab of slabs as any[]) {
          if (remaining <= 0) break;
          const outstanding = roundDecimal(Number(slab.calculated_amount) - Number(slab.paid_amount), 2);
          if (outstanding <= 0) continue;

          const alloc = Math.min(remaining, outstanding);
          remaining = roundDecimal(remaining - alloc, 2);
          allocatedTotal = roundDecimal(allocatedTotal + alloc, 2);

          const newPaid = roundDecimal(Number(slab.paid_amount) + alloc, 2);
          const newStatus = newPaid >= Number(slab.calculated_amount) ? 'paid' : (newPaid > 0 ? 'billed' : slab.status);

          await conn.query(
            `UPDATE payment_slabs SET paid_amount = ?, status = ? WHERE id = ?`,
            [newPaid, newStatus, slab.id]
          );

          // Find if there is an invoice generated for this slab (belonging to this customer/project_customer)
          const [invRows]: any = await conn.query(
            `SELECT invoice_id FROM invoices WHERE slab_id = ? AND status != 'cancelled' LIMIT 1`,
            [slab.id]
          );
          const linkedInvId = invRows.length > 0 ? invRows[0].invoice_id : (data.invoice_id || null);

          await conn.query(
            `INSERT INTO receipt_allocations (
              receipt_id, invoice_id, customer_id, project_customer_id, allocation_id, slab_id, module_type, allocated_amount, method
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'fifo')`,
            [receiptId, linkedInvId, customerId || null, projectCustomerId || null, allocationId || slab.allocation_id || null, slab.id, slab.module_type || 'all', alloc]
          );

          if (linkedInvId) {
            await this.updateInvoicePaymentStatus(conn, linkedInvId);
          }
        }

        // Priority 2: Any remaining unallocated invoices for THIS customer/agreement (NEVER cross customers!)
        if (remaining > 0) {
          const invConds = [
            'project_id = ?',
            `status IN ('sent', 'partially_paid', 'approved')`,
            'slab_id IS NULL',
            'COALESCE(is_credit_note, 0) = 0',
          ];
          const invParams: any[] = [data.project_id];
          if (customerId) {
            invConds.push('customer_id = ?');
            invParams.push(customerId);
          }
          if (projectCustomerId) {
            invConds.push('project_customer_id = ?');
            invParams.push(projectCustomerId);
          }

          const [invs] = await conn.query<RowDataPacket[]>(
            `SELECT * FROM invoices 
             WHERE ${invConds.join(' AND ')}
             ORDER BY invoice_date ASC, invoice_id ASC
             FOR UPDATE`,
            invParams
          );

          for (const inv of invs as any[]) {
            if (remaining <= 0) break;
            const [sumRes]: any = await conn.query(
              `SELECT COALESCE(SUM(ra.allocated_amount), 0) AS total_alloc
               FROM receipt_allocations ra
               JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id
               WHERE ra.invoice_id = ? AND COALESCE(crv.is_cancelled, 0) = 0`,
              [inv.invoice_id]
            );
            const invPaid = Number(sumRes[0].total_alloc);
            const invDue = roundDecimal(Number(inv.total_amount) - invPaid, 2);
            if (invDue <= 0) continue;

            const alloc = Math.min(remaining, invDue);
            remaining = roundDecimal(remaining - alloc, 2);
            allocatedTotal = roundDecimal(allocatedTotal + alloc, 2);

            await conn.query(
              `INSERT INTO receipt_allocations (
                receipt_id, invoice_id, customer_id, project_customer_id, allocation_id, slab_id, module_type, allocated_amount, method
              ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, 'fifo')`,
              [receiptId, inv.invoice_id, customerId || inv.customer_id, projectCustomerId || inv.project_customer_id || null, allocationId || inv.allocation_id || null, inv.module_type || 'all', alloc]
            );

            await this.updateInvoicePaymentStatus(conn, inv.invoice_id);
          }
        }
      }

      // 4. Update customer_receipt_vouchers with final allocated and unallocated balances
      await conn.query(
        `UPDATE customer_receipt_vouchers SET allocated_amount = ?, unallocated_amount = ? WHERE receipt_id = ?`,
        [allocatedTotal, remaining, receiptId]
      );

      // 5. Record allocation in financial_transaction_history
      if (allocatedTotal > 0) {
        const method = data.allocation_method || (isTargeted ? 'direct_invoice' : 'fifo');
        await conn.query(
          `INSERT INTO financial_transaction_history (
            transaction_type, entity_type, entity_id, project_id, customer_id, project_customer_id, allocation_id, currency_id, amount, remarks, created_by
          ) VALUES ('receipt_allocated', 'customer_receipt_voucher', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [receiptId, data.project_id, customerId || null, projectCustomerId || null, allocationId || null, recCurrencyId, allocatedTotal, `Allocated ${allocatedTotal} via ${method}`, data.created_by || null]
        );
      }

      await conn.commit();

      // Sync module billing asynchronously
      if (data.project_id) {
        try {
          await ModuleBillingService.initOrSyncProjectBilling(data.project_id);
        } catch (e) {
          console.warn('Failed to sync module billing:', e);
        }
      }

      return this.getReceiptById(receiptId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Helper to recalculate and update invoice status based on allocations
   */
  private static async updateInvoicePaymentStatus(conn: any, invoiceId: number): Promise<void> {
    const [invRows]: any = await conn.query(`SELECT total_amount, status FROM invoices WHERE invoice_id = ?`, [invoiceId]);
    if (invRows.length === 0) return;
    const totalAmount = Number(invRows[0].total_amount);
    const currentStatus = invRows[0].status;

    const [sumRes]: any = await conn.query(
      `SELECT COALESCE(SUM(ra.allocated_amount), 0) AS total_alloc 
       FROM receipt_allocations ra
       JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id
       WHERE ra.invoice_id = ? AND crv.is_cancelled = 0`,
      [invoiceId]
    );
    const allocated = Number(sumRes[0].total_alloc);
    const newStatus = allocated >= totalAmount 
      ? 'paid' 
      : (allocated > 0 
          ? 'partially_paid' 
          : (currentStatus === 'paid' || currentStatus === 'partially_paid' ? 'approved' : currentStatus));

    await conn.query(`UPDATE invoices SET status = ? WHERE invoice_id = ?`, [newStatus, invoiceId]);
  }

  /**
   * Cancel a receipt: Reverses all allocations, restores slab/invoice balances, logs reversal
   */
  static async cancelReceipt(receiptId: number, reason: string, cancelledBy?: number): Promise<any> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [recRows]: any = await conn.query(
        `SELECT * FROM customer_receipt_vouchers WHERE receipt_id = ? FOR UPDATE`,
        [receiptId]
      );
      if (recRows.length === 0) throw new Error(`Receipt ${receiptId} not found`);
      const receipt = recRows[0];
      if (receipt.is_cancelled) throw new Error('Receipt is already cancelled');

      // 1. Fetch all active allocations for this receipt
      const [allocations] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM receipt_allocations WHERE receipt_id = ?`,
        [receiptId]
      );

      for (const alloc of allocations as any[]) {
        const amt = Number(alloc.allocated_amount || 0);

        // Revert payment_slabs
        if (alloc.slab_id) {
          const [slabRows]: any = await conn.query(
            `SELECT * FROM payment_slabs WHERE id = ? FOR UPDATE`,
            [alloc.slab_id]
          );
          if (slabRows.length > 0) {
            const slab = slabRows[0];
            const newPaid = Math.max(0, roundDecimal(Number(slab.paid_amount) - amt, 2));
            const newStatus = newPaid >= Number(slab.calculated_amount) ? 'paid' : (newPaid > 0 ? 'partially_paid' : 'billed');
            await conn.query(`UPDATE payment_slabs SET paid_amount = ?, status = ? WHERE id = ?`, [newPaid, newStatus, slab.id]);
          }
        }

        // Revert invoice status
        if (alloc.invoice_id) {
          await this.updateInvoicePaymentStatus(conn, alloc.invoice_id);
        }

        // Record reversal in financial_transaction_history
        await conn.query(
          `INSERT INTO financial_transaction_history (
            transaction_type, entity_type, entity_id, project_id, customer_id, project_customer_id, allocation_id, currency_id, amount, reference_id, remarks, created_by
          ) VALUES ('reversal', 'receipt_allocation', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [alloc.id, receipt.project_id, receipt.customer_id, receipt.project_customer_id || null, receipt.allocation_id || null, receipt.currency_id || 1, -amt, receiptId, `Reversal due to receipt cancellation: ${reason}`, cancelledBy || null]
        );
      }

      // 2. Mark receipt as cancelled
      await conn.query(
        `UPDATE customer_receipt_vouchers SET
          is_cancelled = 1,
          cancelled_at = NOW(),
          cancellation_reason = ?,
          allocated_amount = 0.00,
          unallocated_amount = 0.00
         WHERE receipt_id = ?`,
        [reason, receiptId]
      );

      // 3. Record in financial_transaction_history
      await conn.query(
        `INSERT INTO financial_transaction_history (
          transaction_type, entity_type, entity_id, project_id, customer_id, project_customer_id, allocation_id, currency_id, amount, remarks, created_by
        ) VALUES ('receipt_cancelled', 'customer_receipt_voucher', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [receiptId, receipt.project_id, receipt.customer_id, receipt.project_customer_id || null, receipt.allocation_id || null, receipt.currency_id || 1, -Number(receipt.total_amount_received), reason, cancelledBy || null]
      );

      await conn.commit();

      if (receipt.project_id) {
        try {
          await ModuleBillingService.initOrSyncProjectBilling(receipt.project_id);
        } catch (e) {
          console.warn('Failed to sync module billing:', e);
        }
      }

      return this.getReceiptById(receiptId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Get single receipt by ID with allocations
   */
  static async getReceiptById(receiptId: number): Promise<any> {
    const [rows]: any = await dbPool.query(
      `SELECT crv.*, p.project_name, p.project_code, c.customer_name, c.email as customer_email,
              pa.allocation_code, COALESCE(cur.currency_code, cur_p.currency_code, 'AED') AS currency_code,
              COALESCE(cur.symbol, cur_p.symbol, 'AED') AS currency_symbol
       FROM customer_receipt_vouchers crv
       LEFT JOIN projects p ON crv.project_id = p.project_id
       LEFT JOIN customers c ON crv.customer_id = c.customer_id
       LEFT JOIN project_allocations pa ON crv.allocation_id = pa.id
       LEFT JOIN currencies cur ON crv.currency_id = cur.currency_id
       LEFT JOIN currencies cur_p ON p.currency_id = cur_p.currency_id
       WHERE crv.receipt_id = ?`,
      [receiptId]
    );
    if (rows.length === 0) return null;
    const receipt = rows[0];

    const [allocations]: any = await dbPool.query(
      `SELECT ra.*, ps.slab_name, ps.calculated_amount as slab_amount, inv.invoice_number
       FROM receipt_allocations ra
       LEFT JOIN payment_slabs ps ON ra.slab_id = ps.id
       LEFT JOIN invoices inv ON ra.invoice_id = inv.invoice_id
       WHERE ra.receipt_id = ?`,
      [receiptId]
    );

    receipt.allocations = allocations;
    return receipt;
  }

  /**
   * Get list of receipts with filter and pagination
   */
  static async listReceipts(filters: {
    projectId?: number;
    projectCustomerId?: number;
    allocationId?: number;
    customerId?: number;
    allowedProjectIds?: number[];
    isCancelled?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ items: any[]; total: number }> {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters.projectId) {
      conditions.push('crv.project_id = ?');
      params.push(filters.projectId);
    }
    if (filters.projectCustomerId) {
      conditions.push('crv.project_customer_id = ?');
      params.push(filters.projectCustomerId);
    }
    if (filters.allocationId) {
      conditions.push('crv.allocation_id = ?');
      params.push(filters.allocationId);
    }
    if (filters.customerId) {
      conditions.push('crv.customer_id = ?');
      params.push(filters.customerId);
    }
    if (filters.allowedProjectIds !== undefined) {
      if (filters.allowedProjectIds.length === 0) {
        return { items: [], total: 0 };
      }
      conditions.push(`crv.project_id IN (${filters.allowedProjectIds.map(() => '?').join(',')})`);
      params.push(...filters.allowedProjectIds);
    }
    if (filters.isCancelled !== undefined) {
      conditions.push('crv.is_cancelled = ?');
      params.push(filters.isCancelled ? 1 : 0);
    }

    const where = conditions.join(' AND ');
    const [countRows]: any = await dbPool.query(
      `SELECT COUNT(*) as cnt FROM customer_receipt_vouchers crv WHERE ${where}`,
      params
    );
    const total = Number(countRows[0].cnt || 0);

    const limit = filters.limit || 50;
    const offset = filters.offset || 0;
    const [items]: any = await dbPool.query(
      `SELECT crv.*, p.project_name, p.project_code, c.customer_name,
              pa.allocation_code, COALESCE(cur.currency_code, cur_p.currency_code, 'AED') AS currency_code,
              COALESCE(cur.symbol, cur_p.symbol, 'AED') AS currency_symbol
       FROM customer_receipt_vouchers crv
       LEFT JOIN projects p ON crv.project_id = p.project_id
       LEFT JOIN customers c ON crv.customer_id = c.customer_id
       LEFT JOIN project_allocations pa ON crv.allocation_id = pa.id
       LEFT JOIN currencies cur ON crv.currency_id = cur.currency_id
       LEFT JOIN currencies cur_p ON p.currency_id = cur_p.currency_id
       WHERE ${where}
       ORDER BY crv.receipt_date DESC, crv.receipt_id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    return { items, total };
  }

  /**
   * Get financial transaction history
   */
  static async getTransactionHistory(filters: {
    projectId?: number;
    projectCustomerId?: number;
    allocationId?: number;
    customerId?: number;
    allowedProjectIds?: number[];
    limit?: number;
  }): Promise<any[]> {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters.projectId) {
      conditions.push('fth.project_id = ?');
      params.push(filters.projectId);
    }
    if (filters.projectCustomerId) {
      conditions.push('fth.project_customer_id = ?');
      params.push(filters.projectCustomerId);
    }
    if (filters.allocationId) {
      conditions.push('fth.allocation_id = ?');
      params.push(filters.allocationId);
    }
    if (filters.customerId) {
      conditions.push('fth.customer_id = ?');
      params.push(filters.customerId);
    }
    if (filters.allowedProjectIds !== undefined) {
      if (filters.allowedProjectIds.length === 0) return [];
      conditions.push(`fth.project_id IN (${filters.allowedProjectIds.map(() => '?').join(',')})`);
      params.push(...filters.allowedProjectIds);
    }

    const limit = filters.limit || 100;
    const [rows]: any = await dbPool.query(
      `SELECT fth.*, p.project_name, c.customer_name, pa.allocation_code
       FROM financial_transaction_history fth
       LEFT JOIN projects p ON fth.project_id = p.project_id
       LEFT JOIN customers c ON fth.customer_id = c.customer_id
       LEFT JOIN project_allocations pa ON fth.allocation_id = pa.id
       WHERE ${conditions.join(' AND ')}
       ORDER BY fth.created_at DESC, fth.id DESC
       LIMIT ?`,
      [...params, limit]
    );

    return rows;
  }
}
