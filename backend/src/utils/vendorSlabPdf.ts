import PDFDocument from 'pdfkit';
import { Response } from 'express';

const fmt = (cur: string, val: any) =>
  `${cur || 'AED'} ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const ensureSpace = (doc: PDFKit.PDFDocument, y: number, needed: number): number => {
  if (y + needed > doc.page.height - 45) {
    doc.addPage();
    return 45;
  }
  return y;
};

export const generateVendorSlabInvoicePDF = (inv: any, res: Response) => {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Vendor-Invoice-${inv.invoice_number}.pdf"`);
  doc.pipe(res);

  const pageLeft = 40;
  const pageWidth = 515;
  const cur = inv.currency || 'AED';
  const tpl = inv.resolved_template || {};
  const accent = tpl.primary_color || '#4f46e5';
  const docTitle = (tpl.invoice_title || tpl.template_name || 'VENDOR PAYMENT INVOICE').toUpperCase();

  // Top accent bar
  doc.rect(pageLeft, 35, pageWidth, 4).fill(accent);

  // Header Left Column (dynamic height)
  let leftY = 48;
  const leftWidth = 310;
  doc.fontSize(15).font('Helvetica-Bold').fillColor('#1e293b');
  const titleH = doc.heightOfString(docTitle, { width: leftWidth });
  doc.text(docTitle, pageLeft, leftY, { width: leftWidth });
  leftY += titleH + 4;

  if (tpl.template_name) {
    const tplLabel = `Template Format: ${tpl.template_name}`;
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748b');
    const tplH = doc.heightOfString(tplLabel, { width: leftWidth });
    doc.text(tplLabel, pageLeft, leftY, { width: leftWidth });
    leftY += tplH + 3;
  }

  const metaLeftLines = [
    `Invoice #: ${inv.invoice_number}`,
    `Invoice Date: ${String(inv.invoice_date || '').slice(0, 10)}`,
    `Due Date: ${inv.due_date ? String(inv.due_date).slice(0, 10) : 'On Receipt'}`,
  ];
  doc.fontSize(9).font('Helvetica').fillColor('#64748b');
  for (const line of metaLeftLines) {
    const h = doc.heightOfString(line, { width: leftWidth });
    doc.text(line, pageLeft, leftY, { width: leftWidth });
    leftY += h + 2;
  }

  // Header Right Column (dynamic height)
  let rightY = 48;
  const rightX = 365;
  const rightWidth = 190;
  const statusText = `Status: ${String(inv.payment_status || 'unpaid').toUpperCase()}`;
  doc.fontSize(10).font('Helvetica-Bold').fillColor(accent);
  const statusH = doc.heightOfString(statusText, { width: rightWidth, align: 'right' });
  doc.text(statusText, rightX, rightY, { width: rightWidth, align: 'right' });
  rightY += statusH + 5;

  const metaRightLines = [
    `Quotation: ${inv.quotation_code || '-'}`,
    `Project: ${inv.project_name || '-'}`,
  ];
  doc.fontSize(9).font('Helvetica').fillColor('#334155');
  for (const line of metaRightLines) {
    const h = doc.heightOfString(line, { width: rightWidth, align: 'right' });
    doc.text(line, rightX, rightY, { width: rightWidth, align: 'right' });
    rightY += h + 2;
  }

  let y = Math.max(leftY, rightY) + 8;
  doc.moveTo(pageLeft, y).lineTo(pageLeft + pageWidth, y).strokeColor('#e2e8f0').stroke();
  y += 10;

  // Vendor & Slab Two-Column Boxes (measure both first for matching dynamic height)
  const boxWidth = 250;
  const innerWidth = 234;
  const vendorName = inv.vendor_name || 'Vendor';
  const vendorLines = [
    `Email: ${inv.vendor_email || inv.customer_email || '-'}`,
    `Phone: ${inv.vendor_phone || inv.customer_phone || '-'}`,
    `Address: ${inv.vendor_address || inv.customer_address || '-'}`,
  ];
  const slabLines = [
    `Slab #: ${inv.slab_number || '-'}`,
    `Milestone: ${inv.slab_name || '-'}`,
    `Percentage: ${Number(inv.slab_percentage || 0).toFixed(2)}%`,
    `Quotation Total: ${fmt(cur, inv.quotation_total)}`,
  ];

  doc.fontSize(9).font('Helvetica-Bold');
  let vHeight = 24 + doc.heightOfString(vendorName, { width: innerWidth }) + 4;
  doc.fontSize(8).font('Helvetica');
  for (const l of vendorLines) {
    vHeight += doc.heightOfString(l, { width: innerWidth }) + 2;
  }

  let sHeight = 24;
  doc.fontSize(8.5).font('Helvetica');
  for (const l of slabLines) {
    sHeight += doc.heightOfString(l, { width: innerWidth }) + 3;
  }

  const boxHeight = Math.max(vHeight + 8, sHeight + 8, 82);
  y = ensureSpace(doc, y, boxHeight + 20);

  // Left Box: VENDOR / CONTRACTOR
  doc.rect(pageLeft, y, boxWidth, boxHeight).fillAndStroke('#f8fafc', '#e2e8f0');
  let vy = y + 9;
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor(accent).text('VENDOR / CONTRACTOR', pageLeft + 8, vy, { width: innerWidth });
  vy += 14;
  doc.fontSize(9).font('Helvetica-Bold').fillColor('#0f172a');
  const vNameH = doc.heightOfString(vendorName, { width: innerWidth });
  doc.text(vendorName, pageLeft + 8, vy, { width: innerWidth });
  vy += vNameH + 4;
  doc.fontSize(8).font('Helvetica').fillColor('#475569');
  for (const l of vendorLines) {
    const lh = doc.heightOfString(l, { width: innerWidth });
    doc.text(l, pageLeft + 8, vy, { width: innerWidth });
    vy += lh + 2;
  }

  // Right Box: PAYMENT SLAB DETAILS
  const rightBoxX = 305;
  doc.rect(rightBoxX, y, boxWidth, boxHeight).fillAndStroke('#f8fafc', '#e2e8f0');
  let sy = y + 9;
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor(accent).text('PAYMENT SLAB DETAILS', rightBoxX + 8, sy, { width: innerWidth });
  sy += 14;
  doc.fontSize(8.5).font('Helvetica').fillColor('#1e293b');
  for (const l of slabLines) {
    const lh = doc.heightOfString(l, { width: innerWidth });
    doc.text(l, rightBoxX + 8, sy, { width: innerWidth });
    sy += lh + 3;
  }

  y += boxHeight + 16;

  // Financial Breakdown Table
  y = ensureSpace(doc, y, 60);
  doc.rect(pageLeft, y, pageWidth, 24).fill(accent);
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#ffffff')
    .text('Description', pageLeft + 8, y + 7, { width: 340 })
    .text('Amount', 400, y + 7, { width: 145, align: 'right' });
  y += 24;

  const rows: Array<[string, string, boolean?]> = [
    [`Milestone: ${inv.slab_name || 'Payment Slab'} (${Number(inv.slab_percentage || 0).toFixed(2)}%)`, fmt(cur, inv.subtotal_amount || inv.invoice_amount)],
    [`Tax (${Number(inv.tax_percentage || 0).toFixed(2)}%)`, fmt(cur, inv.tax_amount)],
    ['Total Payable Amount', fmt(cur, inv.payable_amount), true],
    ['Previous / Recorded Payments', fmt(cur, inv.paid_amount)],
    ['Balance Payable', fmt(cur, inv.balance_amount), true],
  ];

  rows.forEach(([label, val, bold], idx) => {
    doc.fontSize(8.5).font(bold ? 'Helvetica-Bold' : 'Helvetica');
    const labelH = doc.heightOfString(label, { width: 340 });
    const rowH = Math.max(24, labelH + 12);
    y = ensureSpace(doc, y, rowH);

    doc.rect(pageLeft, y, pageWidth, rowH).fillAndStroke(idx % 2 === 0 ? '#ffffff' : '#f8fafc', '#e2e8f0');
    doc.fontSize(8.5).font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor('#0f172a')
      .text(label, pageLeft + 8, y + 6, { width: 340 })
      .text(val, 400, y + 6, { width: 145, align: 'right' });
    y += rowH;
  });

  if (inv.notes) {
    doc.fontSize(8).font('Helvetica');
    const notesH = doc.heightOfString(String(inv.notes), { width: pageWidth });
    y = ensureSpace(doc, y + 14, notesH + 20);
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#334155').text('Notes:', pageLeft, y);
    doc.fontSize(8).font('Helvetica').fillColor('#475569').text(String(inv.notes), pageLeft, y + 13, { width: pageWidth });
    y += notesH + 20;
  }

  if (inv.resolved_survey_template) {
    const srv = inv.resolved_survey_template;
    const srvTitle = `ATTACHED SITE SURVEY TEMPLATE: ${srv.template_name || 'Survey Format'}`;
    const srvDesc = srv.description || 'Site inspection and milestone verification checklist attached per template configuration.';
    doc.fontSize(8).font('Helvetica');
    const descH = doc.heightOfString(srvDesc, { width: 495 });
    const srvBoxH = Math.max(46, 26 + descH + 10);
    y = ensureSpace(doc, y + 12, srvBoxH);
    doc.rect(pageLeft, y, pageWidth, srvBoxH).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor(accent).text(srvTitle, pageLeft + 8, y + 8, { width: 495 });
    doc.fontSize(8).font('Helvetica').fillColor('#475569').text(srvDesc, pageLeft + 8, y + 23, { width: 495 });
    y += srvBoxH;
  }

  if (tpl.footer_text) {
    y = ensureSpace(doc, y + 18, 24);
    doc.fontSize(8).font('Helvetica').fillColor('#64748b').text(String(tpl.footer_text), pageLeft, y, { width: pageWidth, align: 'center' });
  }

  doc.end();
};

export const generateVendorPaymentReceiptPDF = (rcp: any, res: Response) => {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="Vendor-Receipt-${rcp.receipt_number || rcp.payment_id}.pdf"`);
  doc.pipe(res);

  const pageLeft = 40;
  const pageWidth = 515;
  const cur = rcp.currency || 'AED';

  doc.rect(pageLeft, 35, pageWidth, 4).fill('#10b981');

  let leftY = 48;
  doc.fontSize(17).font('Helvetica-Bold').fillColor('#0f172a').text('VENDOR PAYMENT RECEIPT', pageLeft, leftY, { width: 300 });
  leftY += 24;
  doc.fontSize(9).font('Helvetica').fillColor('#64748b')
    .text(`Receipt #: ${rcp.receipt_number || `VRCP-${rcp.payment_id}`}`, pageLeft, leftY, { width: 300 });
  leftY += 13;
  doc.text(`Payment Date: ${String(rcp.payment_date || '').slice(0, 10)}`, pageLeft, leftY, { width: 300 });
  leftY += 13;

  let rightY = 50;
  const rightX = 350;
  const rightW = 205;
  doc.fontSize(9).font('Helvetica').fillColor('#334155');
  for (const line of [
    `Invoice #: ${rcp.invoice_number || '-'}`,
    `Quotation: ${rcp.quotation_code || '-'}`,
    `Project: ${rcp.project_name || '-'}`,
  ]) {
    const h = doc.heightOfString(line, { width: rightW, align: 'right' });
    doc.text(line, rightX, rightY, { width: rightW, align: 'right' });
    rightY += h + 2;
  }

  let y = Math.max(leftY, rightY) + 8;
  doc.moveTo(pageLeft, y).lineTo(pageLeft + pageWidth, y).strokeColor('#e2e8f0').stroke();
  y += 14;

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
    doc.fontSize(9).font('Helvetica-Bold');
    const valH = doc.heightOfString(v, { width: 265, align: 'right' });
    const keyH = doc.heightOfString(k, { width: 220 });
    const rowH = Math.max(24, keyH + 12, valH + 12);
    y = ensureSpace(doc, y, rowH);

    doc.rect(pageLeft, y, pageWidth, rowH).fillAndStroke(idx % 2 === 0 ? '#ffffff' : '#f8fafc', '#e2e8f0');
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#475569').text(k, pageLeft + 8, y + 7, { width: 220 });
    doc.fontSize(9).font('Helvetica-Bold').fillColor(k.includes('Amount Paid') ? '#047857' : '#0f172a')
      .text(v, 280, y + 7, { width: 265, align: 'right' });
    y += rowH;
  });

  if (rcp.remarks) {
    doc.fontSize(8).font('Helvetica');
    const remH = doc.heightOfString(String(rcp.remarks), { width: pageWidth });
    y = ensureSpace(doc, y + 14, remH + 20);
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#334155').text('Remarks:', pageLeft, y);
    doc.fontSize(8).font('Helvetica').fillColor('#475569').text(String(rcp.remarks), pageLeft, y + 13, { width: pageWidth });
  }

  doc.end();
};
