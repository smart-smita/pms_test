import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { numberToIndianWords } from './numberToWords';

export function renderPurchaseOrderDoc(doc: any, po: any, company: Record<string, string>) {
  const currencySymbol = 'Rs.';

  // Header Background Accent Bar
  doc.rect(40, 40, 515, 6).fill('#1e3a8a');

  // Title & PO Meta (Right Aligned)
  doc
    .fontSize(18)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('PURCHASE ORDER', 40, 55, { align: 'right' })
    .moveDown(0.1);

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Official Material Procurement Order`, 40, 75, { align: 'right' })
    .text(`Status: ${(po.status || 'draft').toUpperCase()}`, 40, 87, { align: 'right' });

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

  // ── Two Column Meta Boxes (PO Details & Vendor Details) ─────────────────
  const metaTop = 124;

  // Box 1: PO Details (Left Box)
  doc.rect(40, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('PURCHASE ORDER DETAILS', 48, metaTop + 6);

  const poDateStr = po.po_date ? new Date(po.po_date).toLocaleDateString('en-IN') : 'N/A';
  const deliveryDateStr = po.expected_delivery_date ? new Date(po.expected_delivery_date).toLocaleDateString('en-IN') : 'As Scheduled';

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('PO Number: ', 48, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(po.po_number || 'N/A')
    .font('Helvetica')
    .text('PO Date: ', 48, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(poDateStr)
    .font('Helvetica')
    .text('Expected Delivery: ', 48, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(deliveryDateStr)
    .font('Helvetica')
    .text('Project: ', 48, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${po.project_name || 'Central Store / General'} ${po.project_code ? `[${po.project_code}]` : ''}`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('WBS / Scope: ', 48, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(po.wbs_name || 'General Procurement', { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Delivery Store: ', 48, metaTop + 80, { continued: true })
    .font('Helvetica-Bold').text(po.store_name || 'Main Central Warehouse', { width: 235, ellipsis: true });

  // Box 2: Vendor Details (Right Box)
  doc.rect(305, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('SUPPLIER / VENDOR DETAILS', 313, metaTop + 6);

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Vendor Name: ', 313, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(`${po.vendor_name || 'N/A'} ${po.vendor_code ? `(${po.vendor_code})` : ''}`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Contact Person: ', 313, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(po.contact_person || 'N/A')
    .font('Helvetica')
    .text('GSTIN: ', 313, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(po.vendor_gst_number || po.gst_number || 'Unregistered / Exempt')
    .font('Helvetica')
    .text('Email / Phone: ', 313, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${po.vendor_email || po.email || 'N/A'} | ${po.vendor_phone || po.phone || 'N/A'}`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Address: ', 313, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(po.vendor_address || po.address || 'Registered Address on File', { width: 235, height: 22, ellipsis: true });

  // ── Line Items Table ─────────────────────────────────────────────────────
  let tableTop = 228;
  doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .text('#', 44, tableTop + 5, { width: 16 })
    .text('Material / Item Description', 62, tableTop + 5, { width: 160 })
    .text('Qty', 225, tableTop + 5, { width: 40, align: 'right' })
    .text('Unit', 270, tableTop + 5, { width: 35 })
    .text('Unit Rate', 310, tableTop + 5, { width: 45, align: 'right' })
    .text('Taxable', 360, tableTop + 5, { width: 45, align: 'right' })
    .text('GST %', 410, tableTop + 5, { width: 35, align: 'right' })
    .text('GST Amt', 450, tableTop + 5, { width: 45, align: 'right' })
    .text('Total (Rs.)', 500, tableTop + 5, { width: 50, align: 'right' });

  let rowY = tableTop + 20;
  const items = po.items && po.items.length > 0 ? po.items : [];

  let subtotal = 0;
  let totalTax = 0;
  let grandTotal = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const isEven = i % 2 === 0;

    // Page overflow
    if (rowY > 670) {
      doc.addPage();
      tableTop = 40;
      doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .text('#', 44, tableTop + 5, { width: 16 })
        .text('Material / Item Description', 62, tableTop + 5, { width: 160 })
        .text('Qty', 225, tableTop + 5, { width: 40, align: 'right' })
        .text('Unit', 270, tableTop + 5, { width: 35 })
        .text('Unit Rate', 310, tableTop + 5, { width: 45, align: 'right' })
        .text('Taxable', 360, tableTop + 5, { width: 45, align: 'right' })
        .text('GST %', 410, tableTop + 5, { width: 35, align: 'right' })
        .text('GST Amt', 450, tableTop + 5, { width: 45, align: 'right' })
        .text('Total (Rs.)', 500, tableTop + 5, { width: 50, align: 'right' });
      rowY = tableTop + 20;
    }

    if (isEven) {
      doc.rect(40, rowY - 2, 515, 18).fill('#f8fafc');
    }

    const qty = Number(it.quantity || it.ordered_quantity || 0);
    const rate = Number(it.unit_rate || it.rate || 0);
    const lineTaxable = Number(it.taxable_amount || (qty * rate));
    const gstPct = Number(it.tax_percentage || 18);
    const lineGst = Number(it.tax_amount || (lineTaxable * (gstPct / 100)));
    const lineTotal = Number(it.total_cost || it.total_amount || (lineTaxable + lineGst));

    subtotal += lineTaxable;
    totalTax += lineGst;
    grandTotal += lineTotal;

    const matTitle = it.material_name || 'Material Line Item';
    const matCode = it.material_code ? ` [${it.material_code}]` : '';

    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(7.2)
      .text(`${i + 1}`, 44, rowY + 2, { width: 16 })
      .font('Helvetica-Bold')
      .text(`${matTitle}${matCode}`, 62, rowY + 2, { width: 160, ellipsis: true })
      .font('Helvetica')
      .text(qty.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 225, rowY + 2, { width: 40, align: 'right' })
      .text(it.unit || 'Nos', 270, rowY + 2, { width: 35 })
      .text(rate.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 310, rowY + 2, { width: 45, align: 'right' })
      .text(lineTaxable.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 360, rowY + 2, { width: 45, align: 'right' })
      .text(`${gstPct}%`, 410, rowY + 2, { width: 35, align: 'right' })
      .text(lineGst.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 450, rowY + 2, { width: 45, align: 'right' })
      .font('Helvetica-Bold')
      .text(lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 500, rowY + 2, { width: 50, align: 'right' });

    rowY += 18;
  }

  // Divider
  doc.moveTo(40, rowY + 4).lineTo(555, rowY + 4).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
  rowY += 10;

  // ── Totals & Words Summary ───────────────────────────────────────────────
  const finalPayable = Number(po.total_cost || po.total_amount || grandTotal);
  const wordsStr = numberToIndianWords(finalPayable);

  // Left: Amount in Words & Notes
  doc.rect(40, rowY, 310, 85).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(8).text('AMOUNT IN WORDS', 48, rowY + 6);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text(wordsStr, 48, rowY + 18, { width: 295 });

  doc.fillColor('#64748b').font('Helvetica').fontSize(7.2)
    .text(`Delivery Location: ${po.project_name || 'Central Warehouse'} (${po.store_name || 'Store 1'})`, 48, rowY + 44, { width: 295 })
    .text(`Remarks / Instructions: ${po.remarks || po.notes || 'Materials must be accompanied by original Tax Invoice & Delivery Challan.'}`, 48, rowY + 56, { width: 295 });

  // Right: Numerical Summary
  doc.rect(360, rowY, 195, 85).fillAndStroke('#ffffff', '#cbd5e1');
  const sumTop = rowY + 6;

  doc.font('Helvetica').fontSize(7.5).fillColor('#475569')
    .text('Taxable Subtotal:', 368, sumTop)
    .text(`${currencySymbol} ${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, sumTop, { width: 110, align: 'right' })
    .text('Estimated GST:', 368, sumTop + 14)
    .text(`${currencySymbol} ${totalTax.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, sumTop + 14, { width: 110, align: 'right' });

  doc.rect(360, sumTop + 40, 195, 26).fill('#1e3a8a');
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff')
    .text('TOTAL PO VALUE:', 368, sumTop + 48)
    .text(`${currencySymbol} ${finalPayable.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, sumTop + 48, { width: 110, align: 'right' });

  rowY += 98;

  // ── Terms & Conditions and Signature ─────────────────────────────────────
  doc.rect(40, rowY, 515, 60).fillAndStroke('#fafafa', '#e2e8f0');
  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(7.5).text('TERMS & CONDITIONS:', 48, rowY + 6);
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b')
    .text('1. Goods subject to inspection and verification at receiving site warehouse. Damaged/rejected goods will be returned at supplier cost.', 48, rowY + 16, { width: 330 })
    .text('2. Mention Purchase Order Number on all Delivery Challans, Tax Invoices, and correspondence.', 48, rowY + 26, { width: 330 })
    .text('3. Payment will be released strictly as per agreed credit terms following receipt of original GST invoice.', 48, rowY + 36, { width: 330 });

  // Signatory Box
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text('AUTHORIZED SIGNATORY', 400, rowY + 6, { align: 'right', width: 145 });
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b').text('For HTCO Infrastructure Pvt Ltd', 400, rowY + 16, { align: 'right', width: 145 });
  doc.text('Authorized Sign / Stamp', 400, rowY + 44, { align: 'right', width: 145 });
}

export function generatePurchaseOrderPDF(po: any, company: Record<string, string>, res: Response) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="PurchaseOrder-${po.po_number || 'PO'}.pdf"`);
  doc.pipe(res);
  renderPurchaseOrderDoc(doc, po, company);
  doc.end();
}

export function generatePurchaseOrderPDFBuffer(po: any, company: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    renderPurchaseOrderDoc(doc, po, company);
    doc.end();
  });
}

