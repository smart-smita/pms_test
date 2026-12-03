import PDFDocument from 'pdfkit';
import { Response } from 'express';

const fmt = (cur: string, val: any) =>
  `${cur || 'AED'} ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const generateVendorSlabInvoicePDF = (inv: any, res: Response) => {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Vendor-Invoice-${inv.invoice_number}.pdf"`);
  doc.pipe(res);

  const cur = inv.currency || 'AED';
  const tpl = inv.resolved_template || {};
  const accent = tpl.primary_color || '#4f46e5';
  const docTitle = (tpl.invoice_title || tpl.template_name || 'VENDOR PAYMENT INVOICE').toUpperCase();

  doc.rect(40, 35, 515, 4).fill(accent);
  doc.fontSize(17).font('Helvetica-Bold').fillColor('#1e293b').text(docTitle, 40, 48, { width: 320 });
  if (tpl.template_name) {
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(`Template Format: ${tpl.template_name}`, 40, 66);
  }
  doc.fontSize(9).font('Helvetica').fillColor('#64748b')
    .text(`Invoice #: ${inv.invoice_number}`, 40, 78)
    .text(`Invoice Date: ${String(inv.invoice_date || '').slice(0, 10)}`, 40, 91)
    .text(`Due Date: ${inv.due_date ? String(inv.due_date).slice(0, 10) : 'On Receipt'}`, 40, 104);

  doc.fontSize(10).font('Helvetica-Bold').fillColor(accent)
    .text(`Status: ${String(inv.payment_status || 'unpaid').toUpperCase()}`, 350, 50, { width: 205, align: 'right' });
  doc.fontSize(9).font('Helvetica').fillColor('#334155')
    .text(`Quotation: ${inv.quotation_code || '-'}`, 350, 72, { width: 205, align: 'right' })
    .text(`Project: ${inv.project_name || '-'}`, 350, 85, { width: 205, align: 'right' });

  doc.moveTo(40, 118).lineTo(555, 118).strokeColor('#e2e8f0').stroke();

  // Vendor & Slab Box
  doc.rect(40, 128, 250, 78).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#4f46e5').text('VENDOR / CONTRACTOR', 48, 136);
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#0f172a').text(inv.vendor_name || 'Vendor', 48, 150, { width: 234 });
  doc.fontSize(8).font('Helvetica').fillColor('#475569')
    .text(`Email: ${inv.vendor_email || inv.customer_email || '-'}`, 48, 166)
    .text(`Phone: ${inv.vendor_phone || inv.customer_phone || '-'}`, 48, 178)
    .text(`Address: ${inv.vendor_address || inv.customer_address || '-'}`, 48, 190, { width: 234 });

  doc.rect(305, 128, 250, 78).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#4f46e5').text('PAYMENT SLAB DETAILS', 313, 136);
  doc.fontSize(8.5).font('Helvetica').fillColor('#1e293b')
    .text(`Slab #: ${inv.slab_number || '-'}`, 313, 152)
    .text(`Milestone: ${inv.slab_name || '-'}`, 313, 166, { width: 234 })
    .text(`Percentage: ${Number(inv.slab_percentage || 0).toFixed(2)}%`, 313, 180)
    .text(`Quotation Total: ${fmt(cur, inv.quotation_total)}`, 313, 192);

  // Financial Breakdown Table
  let y = 225;
  doc.rect(40, y, 515, 22).fill('#4f46e5');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#ffffff')
    .text('Description', 48, y + 6)
    .text('Amount', 400, y + 6, { width: 145, align: 'right' });

  y += 22;
  const rows: Array<[string, string, boolean?]> = [
    [`Milestone: ${inv.slab_name || 'Payment Slab'} (${Number(inv.slab_percentage || 0).toFixed(2)}%)`, fmt(cur, inv.subtotal_amount || inv.invoice_amount)],
    [`Tax (${Number(inv.tax_percentage || 0).toFixed(2)}%)`, fmt(cur, inv.tax_amount)],
    ['Total Payable Amount', fmt(cur, inv.payable_amount), true],
    ['Previous / Recorded Payments', fmt(cur, inv.paid_amount)],
    ['Balance Payable', fmt(cur, inv.balance_amount), true],
  ];

  rows.forEach(([label, val, bold], idx) => {
    doc.rect(40, y, 515, 22).fillAndStroke(idx % 2 === 0 ? '#ffffff' : '#f8fafc', '#e2e8f0');
    doc.fontSize(8.5).font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor('#0f172a')
      .text(label, 48, y + 6, { width: 340 })
      .text(val, 400, y + 6, { width: 145, align: 'right' });
    y += 22;
  });

  if (inv.notes) {
    y += 16;
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#334155').text('Notes:', 40, y);
    doc.fontSize(8).font('Helvetica').fillColor('#475569').text(inv.notes, 40, y + 13, { width: 515 });
    y += 28;
  }

  if (inv.resolved_survey_template) {
    const srv = inv.resolved_survey_template;
    y += 14;
    doc.rect(40, y, 515, 46).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#4f46e5').text(`ATTACHED SITE SURVEY TEMPLATE: ${srv.template_name || 'Survey Format'}`, 48, y + 8);
    doc.fontSize(8).font('Helvetica').fillColor('#475569')
      .text(srv.description || 'Site inspection and milestone verification checklist attached per template configuration.', 48, y + 22, { width: 495 });
  }

  doc.end();
};

export const generateVendorPaymentReceiptPDF = (rcp: any, res: Response) => {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Vendor-Receipt-${rcp.receipt_number || rcp.payment_id}.pdf"`);
  doc.pipe(res);

  const cur = rcp.currency || 'AED';
  doc.rect(40, 35, 515, 4).fill('#10b981');
  doc.fontSize(18).font('Helvetica-Bold').fillColor('#0f172a').text('VENDOR PAYMENT RECEIPT', 40, 48);
  doc.fontSize(9).font('Helvetica').fillColor('#64748b')
    .text(`Receipt #: ${rcp.receipt_number || `VRCP-${rcp.payment_id}`}`, 40, 72)
    .text(`Payment Date: ${String(rcp.payment_date || '').slice(0, 10)}`, 40, 85);

  doc.fontSize(9).font('Helvetica').fillColor('#334155')
    .text(`Invoice #: ${rcp.invoice_number || '-'}`, 350, 52, { width: 205, align: 'right' })
    .text(`Quotation: ${rcp.quotation_code || '-'}`, 350, 66, { width: 205, align: 'right' })
    .text(`Project: ${rcp.project_name || '-'}`, 350, 80, { width: 205, align: 'right' });

  doc.moveTo(40, 108).lineTo(555, 108).strokeColor('#e2e8f0').stroke();

  let y = 122;
  const details: Array<[string, string]> = [
    ['Vendor / Contractor', rcp.vendor_name || '-'],
    ['Payment Slab / Milestone', rcp.slab_name ? `${rcp.slab_name} (${Number(rcp.slab_percentage || 0).toFixed(2)}%)` : '-'],
    ['Payment Method', rcp.payment_mode || 'Bank Transfer'],
    ['Reference / Transaction #', rcp.reference_number || '-'],
    ['Amount Paid (This Receipt)', fmt(cur, rcp.amount)],
    ['Total Invoice Payable', fmt(cur, rcp.invoice_total)],
    ['Total Paid to Date', fmt(cur, rcp.invoice_paid_total)],
    ['Remaining Invoice Balance', fmt(cur, rcp.invoice_remaining_balance)],
  ];

  details.forEach(([k, v], idx) => {
    doc.rect(40, y, 515, 24).fillAndStroke(idx % 2 === 0 ? '#ffffff' : '#f8fafc', '#e2e8f0');
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#475569').text(k, 48, y + 7, { width: 220 });
    doc.fontSize(9).font('Helvetica-Bold').fillColor(k.includes('Amount Paid') ? '#047857' : '#0f172a')
      .text(v, 280, y + 7, { width: 265, align: 'right' });
    y += 24;
  });

  if (rcp.remarks) {
    y += 16;
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#334155').text('Remarks:', 40, y);
    doc.fontSize(8).font('Helvetica').fillColor('#475569').text(rcp.remarks, 40, y + 13, { width: 515 });
  }

  doc.end();
};

