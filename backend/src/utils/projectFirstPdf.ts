import PDFDocument from 'pdfkit';
import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';

async function getCompanyBranding(): Promise<any> {
  const [rows] = await dbPool.query<RowDataPacket[]>(
    `SELECT * FROM company_profiles ORDER BY is_default DESC, id ASC LIMIT 1`
  ).catch(() => [[] as RowDataPacket[]]);
  if (rows && rows.length > 0) return rows[0];
  const [settingsRows] = await dbPool.query<RowDataPacket[]>(
    `SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('company_name','company_address','company_email','company_phone','company_gst')`
  ).catch(() => [[] as RowDataPacket[]]);
  const map: any = {};
  for (const r of settingsRows || []) map[r.setting_key] = r.setting_value;
  return {
    company_name: map.company_name || 'HTCO Project Management',
    address: map.company_address || '',
    email: map.company_email || '',
    phone: map.company_phone || '',
    tax_number: map.company_gst || '',
  };
}

function renderDynamicHeader(doc: PDFKit.PDFDocument, company: any, title: string, accentColor: string, showHeader: boolean, headerSpaceMm: number) {
  if (!showHeader) {
    doc.y = Math.max(40, headerSpaceMm * 2.83);
    return;
  }
  doc.rect(0, 0, doc.page.width, 82).fill(accentColor);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(16).text(company.company_name || 'Company', 40, 22);
  doc.font('Helvetica').fontSize(9).text([company.address, company.phone, company.email].filter(Boolean).join('  |  '), 40, 44, { width: 340 });
  doc.font('Helvetica-Bold').fontSize(15).text(title, doc.page.width - 240, 28, { width: 200, align: 'right' });
  doc.fillColor('#1e293b');
  doc.y = 100;
}

function renderDynamicFooter(doc: PDFKit.PDFDocument, footerText: string, showFooter: boolean) {
  if (!showFooter) return;
  const bottomY = doc.page.height - 45;
  doc.fontSize(8).fillColor('#64748b').text(footerText || 'System-generated document', 40, bottomY, {
    width: doc.page.width - 80,
    align: 'center',
  });
}

export async function generateVendorQuotationPdfBuffer(quotation: any): Promise<Buffer> {
  const company = await getCompanyBranding();
  const tpl = typeof quotation.template_snapshot === 'string'
    ? JSON.parse(quotation.template_snapshot)
    : (quotation.template_snapshot || {});
  const pageSettings = typeof tpl.page_settings === 'string' ? JSON.parse(tpl.page_settings) : (tpl.page_settings || {});
  const accent = pageSettings.accentColor || '#1e40af';
  const showHeader = tpl.show_header !== 0 && tpl.print_layout_type !== 'without_header_footer';
  const showFooter = tpl.show_footer !== 0 && tpl.print_layout_type !== 'without_header_footer';
  const sym = quotation.currency_symbol || quotation.currency_code || '';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderDynamicHeader(doc, company, 'VENDOR QUOTATION', accent, showHeader, Number(tpl.header_space_mm || 25));

    // Meta & Vendor block
    doc.font('Helvetica-Bold').fontSize(10).text(`Quotation #: ${quotation.quotation_number} (Rev ${quotation.revision_number || 1})`, 40, doc.y);
    doc.font('Helvetica').fontSize(9)
      .text(`Date: ${String(quotation.quotation_date).slice(0, 10)}   |   Valid Until: ${quotation.valid_until ? String(quotation.valid_until).slice(0, 10) : 'N/A'}   |   Status: ${String(quotation.status).toUpperCase()}`)
      .text(`Project: ${quotation.project_name || ''} (${quotation.project_code || ''})`)
      .text(`Discipline: ${quotation.discipline_name || 'Multi-Discipline'}`);
    doc.moveDown(0.6);

    doc.font('Helvetica-Bold').fontSize(10).text('Vendor Details');
    doc.font('Helvetica').fontSize(9)
      .text(`${quotation.vendor_name} (${quotation.vendor_code || ''})`)
      .text([quotation.vendor_address, quotation.vendor_phone, quotation.vendor_email].filter(Boolean).join(' | '));
    if (quotation.vendor_tax_id) doc.text(`Tax ID: ${quotation.vendor_tax_id}`);
    doc.moveDown(0.8);

    // Table Header
    const startY = doc.y;
    doc.rect(40, startY, doc.page.width - 80, 22).fill(accent);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9)
      .text('#', 48, startY + 6, { width: 22 })
      .text('Description / Scope', 72, startY + 6, { width: 210 })
      .text('Hours / Qty', 285, startY + 6, { width: 70, align: 'right' })
      .text('Rate', 360, startY + 6, { width: 65, align: 'right' })
      .text('Tax', 430, startY + 6, { width: 50, align: 'right' })
      .text('Total', 485, startY + 6, { width: 65, align: 'right' });

    doc.fillColor('#1e293b').font('Helvetica').fontSize(9);
    let rowY = startY + 28;
    const rows = Array.isArray(quotation.items) && quotation.items.length > 0
      ? quotation.items
      : [{
          item_description: quotation.work_description || quotation.scope_of_work || quotation.discipline_name || 'Discipline Work',
          estimated_hours: quotation.estimated_hours,
          quantity: quotation.quantity,
          unit: quotation.unit,
          rate: quotation.rate,
          tax_amount: quotation.tax_amount,
          line_total: quotation.grand_total,
        }];

    rows.forEach((it: any, idx: number) => {
      doc.text(String(idx + 1), 48, rowY, { width: 22 })
        .text(it.item_description || '', 72, rowY, { width: 210 })
        .text(`${Number(it.quantity || 1)} ${it.unit || ''}`.trim(), 285, rowY, { width: 70, align: 'right' })
        .text(`${sym} ${Number(it.rate || 0).toFixed(2)}`, 360, rowY, { width: 65, align: 'right' })
        .text(`${sym} ${Number(it.tax_amount || 0).toFixed(2)}`, 430, rowY, { width: 50, align: 'right' })
        .text(`${sym} ${Number(it.line_total || 0).toFixed(2)}`, 485, rowY, { width: 65, align: 'right' });
      rowY += 22;
    });

    doc.y = rowY + 12;
    const sumX = 360;
    doc.font('Helvetica').fontSize(9)
      .text(`Subtotal: ${sym} ${Number(quotation.subtotal_amount || 0).toFixed(2)}`, sumX, doc.y, { width: 190, align: 'right' })
      .text(`Discount: -${sym} ${Number(quotation.discount_amount || 0).toFixed(2)}`, sumX, doc.y + 2, { width: 190, align: 'right' })
      .text(`Tax (${Number(quotation.tax_percentage || 0)}%): ${sym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, sumX, doc.y + 2, { width: 190, align: 'right' });
    doc.font('Helvetica-Bold').fontSize(11)
      .text(`Grand Total: ${sym} ${Number(quotation.grand_total || 0).toFixed(2)}`, sumX, doc.y + 6, { width: 190, align: 'right' });

    if (quotation.payment_terms || quotation.terms_conditions) {
      doc.moveDown(1.5);
      doc.font('Helvetica-Bold').fontSize(9).text('Payment Terms & Conditions', 40);
      doc.font('Helvetica').fontSize(8.5).text([quotation.payment_terms, quotation.terms_conditions].filter(Boolean).join('\n'), 40);
    }

    renderDynamicFooter(doc, tpl.footer_text || 'Vendor Quotation - HTCO PMS', showFooter);
    doc.end();
  });
}

export async function generateVendorInvoicePdfBuffer(invoice: any, template?: any): Promise<Buffer> {
  const company = await getCompanyBranding();
  const tpl = template || {};
  const accent = tpl.primary_color || '#0f172a';
  const sym = invoice.currency_symbol || invoice.currency || '';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderDynamicHeader(doc, company, 'VENDOR TAX INVOICE', accent, true, 25);

    doc.font('Helvetica-Bold').fontSize(10).text(`Vendor Invoice #: ${invoice.invoice_number}`, 40, doc.y);
    doc.font('Helvetica').fontSize(9)
      .text(`Internal Ref: ${invoice.reference_number || ''}   |   Date: ${String(invoice.invoice_date).slice(0, 10)}   |   Due: ${invoice.due_date ? String(invoice.due_date).slice(0, 10) : 'N/A'}`)
      .text(`Project: ${invoice.project_name || ''}   |   Discipline: ${invoice.discipline_name || 'General'}`)
      .text(`Vendor: ${invoice.resolved_vendor_name || invoice.vendor_name || ''}   |   Quotation Ref: ${invoice.quotation_number || 'N/A'}`)
      .text(`Milestone: ${invoice.milestone_name || invoice.slab_name || 'N/A'}   |   Status: ${String(invoice.payment_status).toUpperCase()}`);
    doc.moveDown(1);

    const y = doc.y;
    doc.rect(40, y, doc.page.width - 80, 22).fill(accent);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9)
      .text('Description', 48, y + 6, { width: 320 })
      .text('Amount', 420, y + 6, { width: 130, align: 'right' });

    doc.fillColor('#1e293b').font('Helvetica').fontSize(9.5);
    const lines: [string, number][] = [
      ['Subtotal', Number(invoice.subtotal_amount || 0)],
      ['Discount', -Number(invoice.discount_amount || 0)],
      [`Tax (${Number(invoice.tax_percentage || 0)}%)`, Number(invoice.tax_amount || 0)],
      ['Advance Adjusted', -Number(invoice.advance_adjusted || 0)],
      ['Retention Deducted', -Number(invoice.retention_amount || 0)],
      ['Credit / Debit Adjustment', Number(invoice.adjustment_amount || 0)],
    ];

    let rowY = y + 30;
    for (const [label, amt] of lines) {
      doc.text(label, 48, rowY, { width: 320 });
      doc.text(`${sym} ${amt.toFixed(2)}`, 420, rowY, { width: 130, align: 'right' });
      rowY += 20;
    }

    doc.moveTo(40, rowY).lineTo(doc.page.width - 40, rowY).stroke('#cbd5e1');
    rowY += 10;
    doc.font('Helvetica-Bold').fontSize(10.5)
      .text('Net Payable Amount', 48, rowY, { width: 320 })
      .text(`${sym} ${Number(invoice.payable_amount || 0).toFixed(2)}`, 420, rowY, { width: 130, align: 'right' });
    rowY += 20;
    doc.font('Helvetica').fontSize(9.5)
      .text('Previously Paid', 48, rowY, { width: 320 })
      .text(`${sym} ${Number(invoice.paid_amount || 0).toFixed(2)}`, 420, rowY, { width: 130, align: 'right' });
    rowY += 18;
    doc.font('Helvetica-Bold').fontSize(10)
      .text('Outstanding Balance', 48, rowY, { width: 320 })
      .text(`${sym} ${Number(invoice.balance_amount || 0).toFixed(2)}`, 420, rowY, { width: 130, align: 'right' });

    renderDynamicFooter(doc, tpl.footer_config?.text || 'Vendor Invoice - HTCO PMS', true);
    doc.end();
  });
}

export async function generateVendorPaymentVoucherPdfBuffer(payment: any, template?: any): Promise<Buffer> {
  const company = await getCompanyBranding();
  const tpl = template || (typeof payment.template_snapshot === 'string' ? JSON.parse(payment.template_snapshot) : payment.template_snapshot) || {};
  const accent = tpl.primary_color || '#065f46';
  const sym = payment.currency_symbol || payment.currency_code || '';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    renderDynamicHeader(doc, company, 'VENDOR PAYMENT VOUCHER', accent, true, 25);

    doc.font('Helvetica-Bold').fontSize(10.5).text(`Payment Voucher #: ${payment.receipt_number}`, 40, doc.y);
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(9.5)
      .text(`Vendor: ${payment.vendor_name || ''} (${payment.vendor_code || ''})`)
      .text(`Project: ${payment.project_name || ''}   |   Discipline: ${payment.discipline_name || 'General'}`)
      .text(`Invoice Ref: ${payment.invoice_number || 'N/A'}   |   Quotation Ref: ${payment.quotation_number || 'N/A'}`)
      .text(`Payment Date: ${String(payment.payment_date).slice(0, 10)}   |   Mode: ${payment.payment_mode}   |   Ref #: ${payment.reference_number || 'N/A'}`);
    doc.moveDown(1);

    const boxY = doc.y;
    doc.rect(40, boxY, doc.page.width - 80, 95).stroke('#cbd5e1');
    doc.font('Helvetica').fontSize(10)
      .text('Previous Balance:', 56, boxY + 15)
      .text(`${sym} ${Number(payment.previous_balance || 0).toFixed(2)}`, 360, boxY + 15, { width: 170, align: 'right' })
      .font('Helvetica-Bold').fontSize(11)
      .text('Paid Amount:', 56, boxY + 40)
      .text(`${sym} ${Number(payment.amount || 0).toFixed(2)}`, 360, boxY + 40, { width: 170, align: 'right' })
      .font('Helvetica').fontSize(10)
      .text('Remaining Balance:', 56, boxY + 66)
      .text(`${sym} ${Number(payment.remaining_balance || 0).toFixed(2)}`, 360, boxY + 66, { width: 170, align: 'right' });

    doc.y = boxY + 115;
    if (payment.remarks) {
      doc.font('Helvetica').fontSize(9).text(`Remarks: ${payment.remarks}`, 40);
      doc.moveDown(1);
    }
    doc.font('Helvetica').fontSize(9).text(`Authorized By: ${payment.authorized_by_name || 'Authorized Signatory'}`, 40, doc.y + 20);

    renderDynamicFooter(doc, tpl.footer_config?.text || 'Vendor Payment Voucher - HTCO PMS', true);
    doc.end();
  });
}

