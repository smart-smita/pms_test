import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { numberToIndianWords } from './numberToWords';

export function renderSupplierInvoiceDoc(doc: any, invoice: any, company: Record<string, string>) {
  const currencySymbol = invoice.currency_symbol || (invoice.currency === 'INR' ? 'Rs.' : (invoice.currency || 'Rs.'));

  // Header Background Accent Bar
  doc.rect(40, 40, 515, 6).fill('#1e3a8a');

  // Title & Invoice Meta (Right Aligned)
  doc
    .fontSize(18)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('SUPPLIER TAX INVOICE', 40, 55, { align: 'right' })
    .moveDown(0.1);

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Billing Advice & Tax Invoice Voucher`, 40, 75, { align: 'right' })
    .text(`Status: ${(invoice.payment_status || 'unpaid').toUpperCase()}`, 40, 87, { align: 'right' });

  // Company Information (Left Aligned)
  const compName = company.legal_name || company.company_name || 'HTCO Infrastructure & Constructions';
  const compAddress = company.address || 'Plot 45, Commercial Business District, BKC';
  const compCityState = `${company.city || 'Mumbai'}, ${company.state || 'Maharashtra'} - ${company.pincode || '400051'}`;
  const compGst = company.gst_number || '27AAACH1234F1Z5';
  const compPan = company.pan_number || 'AAACH1234F';
  const compEmail = company.email || 'corporate@htco-construction.com';
  const compPhone = company.phone || '+91 22 2876 5432';

  doc
    .fillColor('#0f172a')
    .fontSize(11)
    .font('Helvetica-Bold')
    .text(compName, 40, 55, { width: 300 })
    .fontSize(8)
    .font('Helvetica')
    .fillColor('#475569')
    .text(compAddress, 40, 69, { width: 300 })
    .text(compCityState, 40, 80, { width: 300 })
    .text(`GSTIN: ${compGst} | PAN: ${compPan}`, 40, 91, { width: 300 })
    .text(`Email: ${compEmail} | Tel: ${compPhone}`, 40, 102, { width: 300 });

  doc.moveTo(40, 116).lineTo(555, 116).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

  // ── Two Column Meta Boxes (Invoice Info & Supplier Info) ─────────────────
  const metaTop = 124;

  // Box 1: Invoice & PO Details (Left Box)
  doc.rect(40, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('INVOICE & PURCHASE ORDER', 48, metaTop + 6);

  const invDateStr = invoice.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString('en-IN') : 'N/A';
  const dueDateStr = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN') : 'N/A';
  const poDateStr = invoice.po_date ? new Date(invoice.po_date).toLocaleDateString('en-IN') : 'N/A';

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Invoice No: ', 48, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(invoice.invoice_number || 'N/A')
    .font('Helvetica')
    .text('Invoice Date: ', 48, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(invDateStr)
    .font('Helvetica')
    .text('Due Date: ', 48, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(dueDateStr)
    .font('Helvetica')
    .text('PO Ref: ', 48, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${invoice.po_number || 'N/A'} (Dated: ${poDateStr})`)
    .font('Helvetica')
    .text('Project: ', 48, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(`${invoice.project_name || 'N/A'} [${invoice.project_code || 'PRJ'}]`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('WBS / Scope: ', 48, metaTop + 80, { continued: true })
    .font('Helvetica-Bold').text(invoice.wbs_name || 'General Procurement', { width: 235, ellipsis: true });

  // Box 2: Supplier Details (Right Box)
  doc.rect(305, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('SUPPLIER / VENDOR DETAILS', 313, metaTop + 6);

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Supplier: ', 313, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(`${invoice.vendor_name || 'N/A'} (${invoice.vendor_code || 'VEND'})`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Contact Person: ', 313, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(invoice.contact_person || 'N/A')
    .font('Helvetica')
    .text('GSTIN: ', 313, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(invoice.vendor_gst_number || 'Unregistered / Exempt')
    .font('Helvetica')
    .text('Email / Phone: ', 313, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${invoice.vendor_email || 'N/A'} | ${invoice.vendor_phone || 'N/A'}`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Address: ', 313, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(invoice.vendor_address || 'Registered Address on File', { width: 235, height: 22, ellipsis: true });

  // ── Line Items Table ─────────────────────────────────────────────────────
  let tableTop = 228;
  doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .text('#', 44, tableTop + 5, { width: 16 })
    .text('Material / Description', 62, tableTop + 5, { width: 155 })
    .text('HSN/SAC', 220, tableTop + 5, { width: 45 })
    .text('Qty', 268, tableTop + 5, { width: 32, align: 'right' })
    .text('Unit', 303, tableTop + 5, { width: 30 })
    .text('Rate', 335, tableTop + 5, { width: 40, align: 'right' })
    .text('Taxable', 380, tableTop + 5, { width: 45, align: 'right' })
    .text('GST%', 430, tableTop + 5, { width: 32, align: 'right' })
    .text('GST Amt', 465, tableTop + 5, { width: 40, align: 'right' })
    .text('Total', 508, tableTop + 5, { width: 42, align: 'right' });

  let rowY = tableTop + 20;
  const rawItems = invoice.items || [];
  const items = rawItems.length > 0
    ? rawItems
    : [
        {
          material_name: `Material Deliveries as per PO #${invoice.po_number || 'Reference'}${invoice.grn_number ? ` (GRN #${invoice.grn_number})` : ''}`,
          material_code: 'PROCUREMENT',
          hsn_sac_code: '9987',
          quantity: 1,
          unit: 'Lot',
          rate: Number(invoice.subtotal_amount || invoice.invoice_amount || (Number(invoice.payable_amount || 0) - Number(invoice.tax_amount || 0))),
          taxable_amount: Number(invoice.taxable_amount || invoice.subtotal_amount || invoice.invoice_amount || (Number(invoice.payable_amount || 0) - Number(invoice.tax_amount || 0))),
          tax_percentage: Number(invoice.tax_amount || 0) > 0 ? 18 : 0,
          tax_amount: Number(invoice.tax_amount || 0),
          total_amount: Number(invoice.payable_amount || invoice.invoice_amount || 0),
        },
      ];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const isEven = i % 2 === 0;

    // Check page overflow
    if (rowY > 680) {
      doc.addPage();
      tableTop = 40;
      doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .text('#', 44, tableTop + 5, { width: 16 })
        .text('Material / Description', 62, tableTop + 5, { width: 155 })
        .text('HSN/SAC', 220, tableTop + 5, { width: 45 })
        .text('Qty', 268, tableTop + 5, { width: 32, align: 'right' })
        .text('Unit', 303, tableTop + 5, { width: 30 })
        .text('Rate', 335, tableTop + 5, { width: 40, align: 'right' })
        .text('Taxable', 380, tableTop + 5, { width: 45, align: 'right' })
        .text('GST%', 430, tableTop + 5, { width: 32, align: 'right' })
        .text('GST Amt', 465, tableTop + 5, { width: 40, align: 'right' })
        .text('Total', 508, tableTop + 5, { width: 42, align: 'right' });
      rowY = tableTop + 20;
    }

    if (isEven) {
      doc.rect(40, rowY - 2, 515, 18).fill('#f8fafc');
    }

    const matTitle = it.material_name || 'Material Item';
    const matCode = it.material_code ? ` [${it.material_code}]` : '';

    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(7.2)
      .text(`${i + 1}`, 44, rowY + 2, { width: 16 })
      .font('Helvetica-Bold')
      .text(`${matTitle}${matCode}`, 62, rowY + 2, { width: 155, ellipsis: true })
      .font('Helvetica')
      .text(it.hsn_sac_code || '-', 220, rowY + 2, { width: 45 })
      .text(Number(it.quantity || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 268, rowY + 2, { width: 32, align: 'right' })
      .text(it.unit || 'Nos', 303, rowY + 2, { width: 30 })
      .text(Number(it.rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 335, rowY + 2, { width: 40, align: 'right' })
      .text(Number(it.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 380, rowY + 2, { width: 45, align: 'right' })
      .text(`${Number(it.tax_percentage || 0)}%`, 430, rowY + 2, { width: 32, align: 'right' })
      .text(Number(it.tax_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 465, rowY + 2, { width: 40, align: 'right' })
      .font('Helvetica-Bold')
      .text(Number(it.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 }), 508, rowY + 2, { width: 42, align: 'right' });

    rowY += 18;
  }

  doc.moveTo(40, rowY).lineTo(555, rowY).strokeColor('#cbd5e1').stroke();
  rowY += 10;

  // ── Financial Summary & Tax Breakdown Box ────────────────────────────────
  if (rowY > 640) {
    doc.addPage();
    rowY = 40;
  }

  const summaryTop = rowY;
  const leftColWidth = 300;
  const rightColWidth = 205;
  const rightColX = 350;

  // Left Details: Amount in words, Payment terms, Bank details
  doc
    .fontSize(8)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('AMOUNT IN WORDS:', 40, summaryTop)
    .font('Helvetica-Oblique')
    .fontSize(7.5)
    .fillColor('#334155')
    .text(invoice.amount_in_words || numberToIndianWords(Number(invoice.payable_amount || 0)), 40, summaryTop + 11, { width: leftColWidth });

  const bankTop = summaryTop + 32;
  doc
    .fontSize(8)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('BANK & PAYMENT CLEARANCE DETAILS:', 40, bankTop)
    .font('Helvetica')
    .fontSize(7.5)
    .fillColor('#334155')
    .text(`Payment Terms: ${invoice.payment_terms || 'As per Purchase Order terms (Net 30 Days)'}`, 40, bankTop + 11)
    .text(`Company Bank: HDFC Bank Limited (Current A/c: 50200012345678, IFSC: HDFC0000123)`, 40, bankTop + 22)
    .text(`Beneficiary Reference: ${invoice.invoice_number} / PO #${invoice.po_number || ''}`, 40, bankTop + 33);

  // Terms & Conditions block
  const tcTop = bankTop + 48;
  doc
    .fontSize(8)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('TERMS & CONDITIONS:', 40, tcTop)
    .font('Helvetica')
    .fontSize(7)
    .fillColor('#64748b')
    .text('1. Subject to Mumbai Jurisdiction. 2. Payments must quote invoice and PO numbers. 3. Material acceptance is subject to site inspection verification.', 40, tcTop + 11, { width: leftColWidth });

  // Right Calculations Box
  doc.rect(rightColX, summaryTop, rightColWidth, 136).fillAndStroke('#f8fafc', '#cbd5e1');

  const renderCalcLine = (label: string, value: number, y: number, bold = false, color = '#1e293b') => {
    doc
      .fontSize(7.8)
      .font(bold ? 'Helvetica-Bold' : 'Helvetica')
      .fillColor(color)
      .text(label, rightColX + 8, y, { width: 110 })
      .text(`${currencySymbol} ${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, rightColX + 118, y, { width: 78, align: 'right' });
  };

  let calcY = summaryTop + 6;
  const subtotal = Number(invoice.subtotal_amount || 0) || Number(invoice.invoice_amount || 0);
  const discount = Number(invoice.discount_amount || 0);
  const taxable = Number(invoice.taxable_amount || 0) || Math.max(0, subtotal - discount) || (Number(invoice.payable_amount || 0) - Number(invoice.tax_amount || 0));

  renderCalcLine('Subtotal (Gross):', subtotal, calcY);
  calcY += 13;
  renderCalcLine('Less Discount:', discount, calcY, false, '#dc2626');
  calcY += 13;
  renderCalcLine('Taxable Amount:', taxable, calcY, true);
  calcY += 13;

  const totalTax = Number(invoice.tax_amount || 0);
  let cgst = Number(invoice.cgst_amount || 0);
  let sgst = Number(invoice.sgst_amount || 0);
  let igst = Number(invoice.igst_amount || 0);

  if (igst === 0 && cgst === 0 && sgst === 0 && totalTax > 0) {
    cgst = Math.round((totalTax / 2) * 100) / 100;
    sgst = Math.round((totalTax - cgst) * 100) / 100;
  }

  if (igst > 0) {
    renderCalcLine('IGST (Inter-State):', igst, calcY);
    calcY += 13;
  } else {
    renderCalcLine('CGST (Central Tax):', cgst, calcY);
    calcY += 13;
    renderCalcLine('SGST (State Tax):', sgst, calcY);
    calcY += 13;
  }

  if (Number(invoice.other_charges || 0) > 0) {
    renderCalcLine('Other Freight/Charges:', Number(invoice.other_charges), calcY);
    calcY += 13;
  }

  doc.moveTo(rightColX + 8, calcY).lineTo(rightColX + rightColWidth - 8, calcY).strokeColor('#94a3b8').stroke();
  calcY += 4;

  // Grand Total Highlight Bar
  doc.rect(rightColX + 6, calcY, rightColWidth - 12, 22).fill('#1e3a8a');
  doc
    .fontSize(8.5)
    .font('Helvetica-Bold')
    .fillColor('#ffffff')
    .text('GRAND TOTAL:', rightColX + 10, calcY + 6, { width: 85 })
    .text(`${currencySymbol} ${Number(invoice.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, rightColX + 90, calcY + 6, { width: 100, align: 'right' });

  // ── Authorized Signatory Section ─────────────────────────────────────────
  const signTop = Math.max(tcTop + 36, summaryTop + 148);
  doc.moveTo(40, signTop).lineTo(555, signTop).strokeColor('#e2e8f0').stroke();

  doc
    .fontSize(7.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text('Prepared By: PMS ERP Automated Procurement Engine', 40, signTop + 8)
    .text(`Generated On: ${new Date().toLocaleString('en-IN')}`, 40, signTop + 18);

  doc
    .fontSize(7.5)
    .font('Helvetica-Bold')
    .fillColor('#1e293b')
    .text(`For ${compName}`, 360, signTop + 8, { width: 190, align: 'right' })
    .font('Helvetica')
    .text('Authorized Signatory / Finance Controller', 360, signTop + 38, { width: 190, align: 'right' });
}

export function generateSupplierInvoicePDF(invoice: any, company: Record<string, string>, res: Response): Promise<void> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="Supplier-Invoice-${invoice.invoice_number || invoice.vendor_invoice_id}.pdf"`
    );

    doc.pipe(res);
    renderSupplierInvoiceDoc(doc, invoice, company);
    doc.end();

    doc.on('end', () => resolve());
    doc.on('error', (err: any) => reject(err));
  });
}

export function generateSupplierInvoicePDFBuffer(invoice: any, company: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: 'A4' });
    const buffers: Buffer[] = [];

    doc.on('data', buffers.push.bind(buffers));
    doc.on('end', () => {
      const pdfBuffer = Buffer.concat(buffers);
      resolve(pdfBuffer);
    });
    doc.on('error', (err: any) => reject(err));

    renderSupplierInvoiceDoc(doc, invoice, company);
    doc.end();
  });
}
