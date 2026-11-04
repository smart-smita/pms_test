import PDFDocument from 'pdfkit';
import { Response } from 'express';

export function renderGrnDoc(doc: any, grn: any, company: Record<string, string>) {
  const currencySymbol = 'Rs.';

  // Header Background Accent Bar
  doc.rect(40, 40, 515, 6).fill('#047857'); // Emerald green for receiving

  // Title & GRN Meta (Right Aligned)
  doc
    .fontSize(18)
    .font('Helvetica-Bold')
    .fillColor('#047857')
    .text('GOODS RECEIPT NOTE', 40, 55, { align: 'right' })
    .moveDown(0.1);

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Material Inward & Quality Inspection Certificate`, 40, 75, { align: 'right' })
    .text(`Status: ${(grn.status || 'draft').toUpperCase()}`, 40, 87, { align: 'right' });

  // Company Information (Left Aligned)
  const compName = company.legal_name || company.company_name || 'HTCO Infrastructure & Constructions';
  const compAddress = company.address || 'Plot 45, Commercial Business District, BKC';
  const compCityState = `${company.city || 'Mumbai'}, ${company.state || 'Maharashtra'} - ${company.pincode || '400051'}`;
  const compGst = company.gst_number || '27AAACH1234F1Z5';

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
    .text(`GSTIN: ${compGst}`, 40, 91, { width: 300 });

  doc.moveTo(40, 116).lineTo(555, 116).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

  // ── Two Column Meta Boxes (GRN & Challan Info + Vendor Info) ─────────────────
  const metaTop = 124;

  // Box 1: GRN & Inward Meta
  doc.rect(40, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#047857').text('INWARD RECEIPT & CHALLAN', 48, metaTop + 6);

  const deliveryDateStr = grn.delivery_date ? new Date(grn.delivery_date).toLocaleDateString('en-IN') : 'N/A';
  const challanDateStr = grn.challan_date ? new Date(grn.challan_date).toLocaleDateString('en-IN') : 'N/A';
  const invDateStr = grn.invoice_date ? new Date(grn.invoice_date).toLocaleDateString('en-IN') : 'N/A';

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('GRN Number: ', 48, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(grn.grn_number || 'N/A')
    .font('Helvetica')
    .text('Receipt Date: ', 48, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(deliveryDateStr)
    .font('Helvetica')
    .text('PO Ref: ', 48, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(grn.po_number || 'Direct Site Delivery')
    .font('Helvetica')
    .text('Challan No & Date: ', 48, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${grn.delivery_challan_number || 'N/A'} (Dt: ${challanDateStr})`)
    .font('Helvetica')
    .text('Supplier Inv No & Date: ', 48, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(`${grn.invoice_number || 'N/A'} (Dt: ${invDateStr})`)
    .font('Helvetica')
    .text('Receiving Store: ', 48, metaTop + 80, { continued: true })
    .font('Helvetica-Bold').text(`${grn.store_name || 'Main Store'} [${grn.store_location || 'Central'}]`, { width: 235, ellipsis: true });

  // Box 2: Supplier / Vendor Info
  doc.rect(305, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#047857').text('SUPPLIER / TRANSPORTER DETAILS', 313, metaTop + 6);

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Supplier: ', 313, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(grn.vendor_name || 'N/A', { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Supplier GSTIN: ', 313, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(grn.vendor_gst_number || grn.gst_number || 'Unregistered / Exempt')
    .font('Helvetica')
    .text('Project Allocation: ', 313, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(`${grn.project_name || 'Central Store Inventory'}`, { width: 235, ellipsis: true })
    .font('Helvetica')
    .text('Inspected By: ', 313, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(grn.receiver_name || 'Site Quality Engineer')
    .font('Helvetica')
    .text('Remarks / Notes: ', 313, metaTop + 68, { continued: true })
    .font('Helvetica').text(grn.remarks || 'Material physically verified and inspected at unloading dock.', { width: 235, height: 22, ellipsis: true });

  // ── Inspection Line Items Table ──────────────────────────────────────────
  let tableTop = 228;
  doc.rect(40, tableTop, 515, 18).fill('#047857');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .text('#', 44, tableTop + 5, { width: 14 })
    .text('Material Description', 60, tableTop + 5, { width: 125 })
    .text('Unit', 188, tableTop + 5, { width: 25 })
    .text('Ordered', 215, tableTop + 5, { width: 38, align: 'right' })
    .text('Received', 255, tableTop + 5, { width: 38, align: 'right' })
    .text('Accepted', 295, tableTop + 5, { width: 38, align: 'right' })
    .text('Rejected', 335, tableTop + 5, { width: 36, align: 'right' })
    .text('Damaged', 373, tableTop + 5, { width: 36, align: 'right' })
    .text('Unit Rate', 412, tableTop + 5, { width: 44, align: 'right' })
    .text('Accepted Val', 460, tableTop + 5, { width: 50, align: 'right' })
    .text('QC Result', 514, tableTop + 5, { width: 38, align: 'right' });

  let rowY = tableTop + 20;
  const items = grn.items && grn.items.length > 0 ? grn.items : [];

  let totalAcceptedVal = 0;
  let totalRecQty = 0;
  let totalAccQty = 0;
  let totalRejQty = 0;

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const isEven = i % 2 === 0;

    if (rowY > 680) {
      doc.addPage();
      tableTop = 40;
      doc.rect(40, tableTop, 515, 18).fill('#047857');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text('#', 44, tableTop + 5, { width: 14 })
        .text('Material Description', 60, tableTop + 5, { width: 125 })
        .text('Unit', 188, tableTop + 5, { width: 25 })
        .text('Ordered', 215, tableTop + 5, { width: 38, align: 'right' })
        .text('Received', 255, tableTop + 5, { width: 38, align: 'right' })
        .text('Accepted', 295, tableTop + 5, { width: 38, align: 'right' })
        .text('Rejected', 335, tableTop + 5, { width: 36, align: 'right' })
        .text('Damaged', 373, tableTop + 5, { width: 36, align: 'right' })
        .text('Unit Rate', 412, tableTop + 5, { width: 44, align: 'right' })
        .text('Accepted Val', 460, tableTop + 5, { width: 50, align: 'right' })
        .text('QC Result', 514, tableTop + 5, { width: 38, align: 'right' });
      rowY = tableTop + 20;
    }

    if (isEven) {
      doc.rect(40, rowY - 2, 515, 18).fill('#f8fafc');
    }

    const ordQty = Number(it.ordered_quantity || 0);
    const recQty = Number(it.received_quantity || 0);
    const accQty = Number(it.accepted_quantity || 0);
    const rejQty = Number(it.rejected_quantity || 0);
    const damQty = Number(it.damaged_quantity || 0);
    const rate = Number(it.unit_rate || 0);
    const accVal = Number(it.accepted_value || (accQty * rate));

    totalRecQty += recQty;
    totalAccQty += accQty;
    totalRejQty += rejQty;
    totalAcceptedVal += accVal;

    const qcStatus = rejQty > 0 || damQty > 0 ? (accQty > 0 ? 'PARTIAL' : 'REJECT') : 'PASS';

    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(7)
      .text(`${i + 1}`, 44, rowY + 2, { width: 14 })
      .font('Helvetica-Bold')
      .text(it.material_name || 'Material Item', 60, rowY + 2, { width: 125, ellipsis: true })
      .font('Helvetica')
      .text(it.unit || 'Nos', 188, rowY + 2, { width: 25 })
      .text(ordQty > 0 ? ordQty.toFixed(1) : '-', 215, rowY + 2, { width: 38, align: 'right' })
      .text(recQty.toFixed(1), 255, rowY + 2, { width: 38, align: 'right' })
      .font('Helvetica-Bold')
      .fillColor('#047857')
      .text(accQty.toFixed(1), 295, rowY + 2, { width: 38, align: 'right' })
      .fillColor(rejQty > 0 ? '#b91c1c' : '#64748b')
      .font('Helvetica')
      .text(rejQty > 0 ? rejQty.toFixed(1) : '0', 335, rowY + 2, { width: 36, align: 'right' })
      .text(damQty > 0 ? damQty.toFixed(1) : '0', 373, rowY + 2, { width: 36, align: 'right' })
      .fillColor('#1e293b')
      .text(rate.toFixed(2), 412, rowY + 2, { width: 44, align: 'right' })
      .font('Helvetica-Bold')
      .text(accVal.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 460, rowY + 2, { width: 50, align: 'right' })
      .fillColor(qcStatus === 'PASS' ? '#047857' : (qcStatus === 'PARTIAL' ? '#d97706' : '#b91c1c'))
      .text(qcStatus, 514, rowY + 2, { width: 38, align: 'right' });

    rowY += 18;
  }

  // Divider
  doc.moveTo(40, rowY + 4).lineTo(555, rowY + 4).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
  rowY += 10;

  // ── Summary Box ──────────────────────────────────────────────────────────
  doc.rect(40, rowY, 310, 65).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor('#047857').font('Helvetica-Bold').fontSize(8).text('STOCK LEDGER INWARD VERIFICATION', 48, rowY + 6);
  doc.font('Helvetica').fontSize(7.2).fillColor('#334155')
    .text(`Stock Posting Rule: Only accepted quantity (${totalAccQty.toFixed(2)}) is credited to Store Ledger.`, 48, rowY + 20)
    .text(`Store Location: ${grn.store_name || 'Main Central Warehouse'} (Store ID: ${grn.store_id || 1})`, 48, rowY + 32)
    .text(`Rejected (${totalRejQty.toFixed(2)}) materials are quarantined for return-to-vendor (RTV).`, 48, rowY + 44);

  // Right Summary
  doc.rect(360, rowY, 195, 65).fillAndStroke('#ffffff', '#cbd5e1');
  doc.font('Helvetica').fontSize(7.5).fillColor('#475569')
    .text('Total Received Qty:', 368, rowY + 6)
    .text(totalRecQty.toFixed(2), 440, rowY + 6, { width: 110, align: 'right' })
    .text('Total Accepted Qty:', 368, rowY + 20)
    .text(totalAccQty.toFixed(2), 440, rowY + 20, { width: 110, align: 'right' });

  doc.rect(360, rowY + 36, 195, 29).fill('#047857');
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff')
    .text('ACCEPTED STOCK VAL:', 368, rowY + 46)
    .text(`${currencySymbol} ${totalAcceptedVal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, rowY + 46, { width: 110, align: 'right' });

  rowY += 78;

  // ── Inspection Signatories ───────────────────────────────────────────────
  doc.rect(40, rowY, 515, 65).fillAndStroke('#fafafa', '#e2e8f0');
  const sigColW = 165;

  doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#0f172a')
    .text('STORE KEEPER / RECEIVER', 48, rowY + 6)
    .text('QC INSPECTION ENGINEER', 48 + sigColW, rowY + 6)
    .text('PROJECT / SITE MANAGER', 48 + sigColW * 2, rowY + 6);

  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b')
    .text('Received in Good Condition', 48, rowY + 18)
    .text('Quality & Specs Certified', 48 + sigColW, rowY + 18)
    .text('Approved for Inventory Post', 48 + sigColW * 2, rowY + 18)
    .text('Signature & Date', 48, rowY + 50)
    .text('Signature & Date', 48 + sigColW, rowY + 50)
    .text('Signature & Date', 48 + sigColW * 2, rowY + 50);
}

export function generateGrnPDF(grn: any, company: Record<string, string>, res: Response) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="GRN-${grn.grn_number || 'GRN'}.pdf"`);
  doc.pipe(res);
  renderGrnDoc(doc, grn, company);
  doc.end();
}

export function generateGrnPDFBuffer(grn: any, company: Record<string, string>): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    renderGrnDoc(doc, grn, company);
    doc.end();
  });
}

