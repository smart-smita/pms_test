import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { numberToIndianWords } from './numberToWords';

// ─────────────────────────────────────────────────────────────────────────────
// 1. DEMAND TAX INVOICE (ODN Reference: 24WS-IL-0350)
// ─────────────────────────────────────────────────────────────────────────────
export function renderDemandTaxInvoiceDoc(doc: any, invoice: any, schedules: any[], company: Record<string, string>) {
  const currencySymbol = 'Rs.';

  // Header Accent
  doc.rect(40, 40, 515, 6).fill('#1e3a8a');

  // Title & ODN Meta (Right Aligned)
  doc
    .fontSize(17)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('DEMAND TAX INVOICE', 40, 55, { align: 'right' })
    .moveDown(0.1);

  const odnNumber = invoice.odn_number || invoice.invoice_number || '24WS-IL-0350';
  const invDateStr = invoice.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString('en-IN') : '24/10/2026';
  const dueDateStr = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN') : '10/11/2026';

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`ODN Ref: ${odnNumber}`, 40, 75, { align: 'right' })
    .text(`Invoice Date: ${invDateStr} | Due: ${dueDateStr}`, 40, 87, { align: 'right' });

  // Company Information (Left Aligned)
  const compName = company.legal_name || company.company_name || '24 Wallstreet Developers LLP';
  const compAddress = company.address || 'Plot 42, Sector 18, Commercial Hub, Kharadi';
  const compCityState = `${company.city || 'Pune'}, ${company.state || 'Maharashtra'} - ${company.pincode || '411014'}`;
  const compGst = company.gst_number || '27AAACB9876C1Z4';
  const compPan = company.pan_number || 'AAACB9876C';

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
    .text(`GSTIN: ${compGst} | PAN: ${compPan}`, 40, 91, { width: 300 });

  doc.moveTo(40, 116).lineTo(555, 116).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

  // ── Two Column Meta Boxes (Customer & Unit Details + Demanded Milestone) ─────
  const metaTop = 124;

  // Box 1: Customer & Unit Allotment Details
  doc.rect(40, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('CUSTOMER & UNIT ALLOTMENT', 48, metaTop + 6);

  const customerName = invoice.customer_name || 'Suraj Bhupal Kakade';
  const unitNo = invoice.unit_number || '703, Floor 07';
  const projectName = invoice.project_name || '24 Wallstreet';
  const avAmount = Number(invoice.agreement_value || 9854007);

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Customer Name: ', 48, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(customerName)
    .font('Helvetica')
    .text('Project: ', 48, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(`${projectName} (${invoice.project_code || 'PL1348'})`)
    .font('Helvetica')
    .text('Unit & Floor: ', 48, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(`Unit ${unitNo}`)
    .font('Helvetica')
    .text('Agreement Value: ', 48, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${currencySymbol} ${avAmount.toLocaleString('en-IN')}`)
    .font('Helvetica')
    .text('Customer GSTIN / PAN: ', 48, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(`${invoice.customer_gst_number || invoice.customer_pan || 'Individual Buyer'}`)
    .font('Helvetica')
    .text('Email / Contact: ', 48, metaTop + 80, { continued: true })
    .font('Helvetica-Bold').text(`${invoice.customer_email || 'client@24wallstreet.com'} | ${invoice.contact_number || '+91 98200 12345'}`, { width: 235, ellipsis: true });

  // Box 2: Demand & Tax Summary
  doc.rect(305, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('DEMAND ADVICE & TAX DETAILS', 313, metaTop + 6);

  const subtotal = Number(invoice.subtotal_amount || 637183);
  const taxAmount = Number(invoice.tax_amount || 76462);
  const totalDemand = Number(invoice.total_amount || 713645);
  const tdsPct = 1.0;
  const tdsDeductible = Math.round(subtotal * (tdsPct / 100));

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Demanded Milestone: ', 313, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(invoice.milestone_name || 'Fourth Slab Casting Milestone')
    .font('Helvetica')
    .text('Basic Demanded Amount: ', 313, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(`${currencySymbol} ${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`)
    .font('Helvetica')
    .text('GST Payable (CGST+SGST): ', 313, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(`${currencySymbol} ${taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`)
    .font('Helvetica')
    .text('TDS Section 194-IA (1%): ', 313, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`Deduct ${currencySymbol} ${tdsDeductible.toLocaleString('en-IN')} & deposit via Form 26QB`)
    .font('Helvetica')
    .text('Net Demanded Receivable: ', 313, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').fillColor('#1e3a8a').text(`${currencySymbol} ${totalDemand.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`)
    .font('Helvetica').fillColor('#334155')
    .text('Payment Due Date: ', 313, metaTop + 80, { continued: true })
    .font('Helvetica-Bold').text(dueDateStr);

  // ── Milestone Construction Schedule Table ────────────────────────────────
  let tableTop = 228;
  doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .text('#', 44, tableTop + 5, { width: 16 })
    .text('Construction Milestone Stage', 62, tableTop + 5, { width: 175 })
    .text('Share %', 242, tableTop + 5, { width: 40, align: 'right' })
    .text('Due Amount', 288, tableTop + 5, { width: 62, align: 'right' })
    .text('GST (12%)', 355, tableTop + 5, { width: 55, align: 'right' })
    .text('Received', 415, tableTop + 5, { width: 65, align: 'right' })
    .text('Balance Due', 485, tableTop + 5, { width: 65, align: 'right' });

  let rowY = tableTop + 20;

  // Use provided schedules or generate default construction milestone breakdown
  const sampleSchedules = schedules && schedules.length > 0
    ? schedules
    : [
        { milestone_name: 'Earnest Booking & Application', milestone_percentage: 10, installment_amount: 985400, gst_amount: 118248, received_amount: 1103648, balance_amount: 0 },
        { milestone_name: 'Execution of Agreement of Sale', milestone_percentage: 10, installment_amount: 985400, gst_amount: 118248, received_amount: 1103648, balance_amount: 0 },
        { milestone_name: 'Completion of Foundation & Plinth', milestone_percentage: 15, installment_amount: 1478101, gst_amount: 177372, received_amount: 1655473, balance_amount: 0 },
        { milestone_name: 'Completion of 1st & 2nd Slabs', milestone_percentage: 15, installment_amount: 1478101, gst_amount: 177372, received_amount: 1655473, balance_amount: 0 },
        { milestone_name: 'Completion of 4th Slab (Current Demand)', milestone_percentage: 6.47, installment_amount: 637183, gst_amount: 76462, received_amount: 0, balance_amount: 713645 },
        { milestone_name: 'Completion of 7th Floor Unit Slab', milestone_percentage: 10, installment_amount: 985400, gst_amount: 118248, received_amount: 0, balance_amount: 1103648 },
        { milestone_name: 'Internal Brickwork & Plaster', milestone_percentage: 15, installment_amount: 1478101, gst_amount: 177372, received_amount: 0, balance_amount: 1655473 },
        { milestone_name: 'Flooring, Sanitary & External Paint', milestone_percentage: 13.53, installment_amount: 1333321, gst_amount: 160000, received_amount: 0, balance_amount: 1493321 },
        { milestone_name: 'Handover & Possession Intimation', milestone_percentage: 5, installment_amount: 493000, gst_amount: 59160, received_amount: 0, balance_amount: 552160 },
      ];

  let totalDue = 0;
  let totalRec = 0;
  let totalBal = 0;

  for (let i = 0; i < sampleSchedules.length; i++) {
    const s = sampleSchedules[i];
    const isEven = i % 2 === 0;

    if (rowY > 670) {
      doc.addPage();
      tableTop = 40;
      doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .text('#', 44, tableTop + 5, { width: 16 })
        .text('Construction Milestone Stage', 62, tableTop + 5, { width: 175 })
        .text('Share %', 242, tableTop + 5, { width: 40, align: 'right' })
        .text('Due Amount', 288, tableTop + 5, { width: 62, align: 'right' })
        .text('GST (12%)', 355, tableTop + 5, { width: 55, align: 'right' })
        .text('Received', 415, tableTop + 5, { width: 65, align: 'right' })
        .text('Balance Due', 485, tableTop + 5, { width: 65, align: 'right' });
      rowY = tableTop + 20;
    }

    if (isEven) {
      doc.rect(40, rowY - 2, 515, 18).fill('#f8fafc');
    }

    const due = Number(s.installment_amount || 0);
    const gst = Number(s.gst_amount || 0);
    const rec = Number(s.received_amount || 0);
    const bal = Number(s.balance_amount !== undefined ? s.balance_amount : (due + gst - rec));

    totalDue += due + gst;
    totalRec += rec;
    totalBal += Math.max(0, bal);

    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(7.2)
      .text(`${i + 1}`, 44, rowY + 2, { width: 16 })
      .font(bal > 0 && rec === 0 ? 'Helvetica-Bold' : 'Helvetica')
      .text(s.milestone_name || 'Milestone Stage', 62, rowY + 2, { width: 175, ellipsis: true })
      .text(`${Number(s.milestone_percentage || 0).toFixed(2)}%`, 242, rowY + 2, { width: 40, align: 'right' })
      .text(due.toLocaleString('en-IN'), 288, rowY + 2, { width: 62, align: 'right' })
      .text(gst.toLocaleString('en-IN'), 355, rowY + 2, { width: 55, align: 'right' })
      .text(rec.toLocaleString('en-IN'), 415, rowY + 2, { width: 65, align: 'right' })
      .font('Helvetica-Bold')
      .fillColor(bal > 0 ? '#b91c1c' : '#16a34a')
      .text(bal.toLocaleString('en-IN'), 485, rowY + 2, { width: 65, align: 'right' });

    rowY += 18;
  }

  // Divider
  doc.moveTo(40, rowY + 4).lineTo(555, rowY + 4).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
  rowY += 10;

  // ── Bottom Summary & Words ────────────────────────────────────────────────
  const wordsStr = numberToIndianWords(totalDemand);

  doc.rect(40, rowY, 310, 80).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(8).text('CURRENT DEMAND IN WORDS', 48, rowY + 6);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8).text(wordsStr, 48, rowY + 18, { width: 295 });

  doc.fillColor('#64748b').font('Helvetica').fontSize(7)
    .text(`Bank Details for Remittance:`, 48, rowY + 42)
    .text(`Bank: HDFC Bank Ltd | A/c No: 50200098765432 | IFSC: HDFC0000123`, 48, rowY + 52)
    .text(`Beneficiary: 24 Wallstreet Developers Escrow Account`, 48, rowY + 62);

  doc.rect(360, rowY, 195, 80).fillAndStroke('#ffffff', '#cbd5e1');
  const sumTop = rowY + 6;

  doc.font('Helvetica').fontSize(7.5).fillColor('#475569')
    .text('Current Demanded Basic:', 368, sumTop)
    .text(`${currencySymbol} ${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, sumTop, { width: 110, align: 'right' })
    .text('GST Component (12%):', 368, sumTop + 14)
    .text(`${currencySymbol} ${taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, sumTop + 14, { width: 110, align: 'right' });

  doc.rect(360, sumTop + 36, 195, 26).fill('#1e3a8a');
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff')
    .text('DEMAND TOTAL DUE:', 368, sumTop + 44)
    .text(`${currencySymbol} ${totalDemand.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 440, sumTop + 44, { width: 110, align: 'right' });

  rowY += 92;

  // ── Statues & Signature ───────────────────────────────────────────────────
  doc.rect(40, rowY, 515, 55).fillAndStroke('#fafafa', '#e2e8f0');
  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(7.5).text('IMPORTANT STATUTORY ADVICE:');
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b')
    .text('1. TDS deduction @ 1% under Section 194-IA is mandatory for property value >= Rs. 50 Lakhs. Deposit TDS on IT portal via Form 26QB.', 48, rowY + 16, { width: 330 })
    .text('2. Please email TDS Certificate Form 16B and UTR/Cheque receipt to accounts@24wallstreet.com for prompt ledger credit.', 48, rowY + 26, { width: 330 })
    .text('3. Delayed interest of 12% p.a. is applicable for payments received past the stipulated due date.', 48, rowY + 36, { width: 330 });

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text('FOR 24 WALLSTREET DEVELOPERS', 400, rowY + 6, { align: 'right', width: 145 });
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b').text('Authorized Signatory', 400, rowY + 16, { align: 'right', width: 145 });
  doc.text('Authorized Seal & Stamp', 400, rowY + 40, { align: 'right', width: 145 });
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. CUSTOMER RECEIPT VOUCHER (Reference: GB24WS/366)
// ─────────────────────────────────────────────────────────────────────────────
export function renderCustomerReceiptVoucherDoc(doc: any, receipt: any, company: Record<string, string>) {
  const currencySymbol = 'Rs.';

  // Header Accent
  doc.rect(40, 40, 515, 6).fill('#047857');

  // Title & Voucher Meta (Right Aligned)
  doc
    .fontSize(18)
    .font('Helvetica-Bold')
    .fillColor('#047857')
    .text('RECEIPT VOUCHER', 40, 55, { align: 'right' })
    .moveDown(0.1);

  const receiptNum = receipt.receipt_number || 'GB24WS/366';
  const receiptDateStr = receipt.receipt_date ? new Date(receipt.receipt_date).toLocaleDateString('en-IN') : '17/07/2026';

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Voucher No: ${receiptNum}`, 40, 75, { align: 'right' })
    .text(`Date of Receipt: ${receiptDateStr}`, 40, 87, { align: 'right' })
    .text(`Status: ${(receipt.clearance_status || 'realised').toUpperCase()}`, 40, 99, { align: 'right' });

  // Company Information (Left Aligned)
  const compName = company.legal_name || company.company_name || '24 Wallstreet Developers LLP';
  const compAddress = company.address || 'Plot 42, Sector 18, Commercial Hub, Kharadi';
  const compCityState = `${company.city || 'Pune'}, ${company.state || 'Maharashtra'} - ${company.pincode || '411014'}`;
  const compGst = company.gst_number || '27AAACB9876C1Z4';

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

  // ── Two Column Meta Boxes (Customer Info & Payment Instrument Info) ──────────
  const metaTop = 124;

  // Box 1: Customer Details
  doc.rect(40, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#047857').text('RECEIVED FROM', 48, metaTop + 6);

  const customerName = receipt.customer_name || 'Suraj Bhupal Kakade';
  const unitNo = receipt.unit_number || '703, Floor 07';
  const projectName = receipt.project_name || '24 Wallstreet';

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Customer: ', 48, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text(customerName)
    .font('Helvetica')
    .text('Project: ', 48, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(`${projectName} (${receipt.project_code || 'PL1348'})`)
    .font('Helvetica')
    .text('Allotted Unit: ', 48, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(`Unit ${unitNo}`)
    .font('Helvetica')
    .text('Agreement Value: ', 48, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(`${currencySymbol} ${Number(receipt.agreement_value || 9854007).toLocaleString('en-IN')}`)
    .font('Helvetica')
    .text('Invoice Reference: ', 48, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').text(receipt.invoice_number || '24WS-IL-0350')
    .font('Helvetica')
    .text('Contact Phone: ', 48, metaTop + 80, { continued: true })
    .font('Helvetica-Bold').text(receipt.contact_number || '+91 98200 12345');

  // Box 2: Payment Instrument Details
  doc.rect(305, metaTop, 250, 96).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#047857').text('PAYMENT INSTRUMENT DETAILS', 313, metaTop + 6);

  const totalAmount = Number(receipt.total_amount_received || 713645);
  const avComponent = Number(receipt.amount_towards_av || 637183);
  const gstComponent = Number(receipt.amount_towards_gst || 76462);

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Payment Mode: ', 313, metaTop + 20, { continued: true })
    .font('Helvetica-Bold').text((receipt.payment_mode || 'NEFT / RTGS').toUpperCase())
    .font('Helvetica')
    .text('Instrument / UTR Ref: ', 313, metaTop + 32, { continued: true })
    .font('Helvetica-Bold').text(receipt.instrument_reference || 'UTR98234871239')
    .font('Helvetica')
    .text('Drawee Bank Name: ', 313, metaTop + 44, { continued: true })
    .font('Helvetica-Bold').text(receipt.bank_name || 'HDFC Bank Ltd')
    .font('Helvetica')
    .text('Realisation Date: ', 313, metaTop + 56, { continued: true })
    .font('Helvetica-Bold').text(receiptDateStr)
    .font('Helvetica')
    .text('Clearance Status: ', 313, metaTop + 68, { continued: true })
    .font('Helvetica-Bold').fillColor('#047857').text((receipt.clearance_status || 'Realised & Credited').toUpperCase())
    .font('Helvetica').fillColor('#334155')
    .text('Remarks: ', 313, metaTop + 80, { continued: true })
    .font('Helvetica').text(receipt.remarks || 'Milestone payment received towards fourth slab demand.', { width: 235, height: 22, ellipsis: true });

  // ── Receipt Component Breakdown Table ────────────────────────────────────
  let tableTop = 230;
  doc.rect(40, tableTop, 515, 20).fill('#047857');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text('#', 48, tableTop + 6, { width: 20 })
    .text('Settlement Component Description', 75, tableTop + 6, { width: 250 })
    .text('Allocation %', 335, tableTop + 6, { width: 65, align: 'right' })
    .text('Received Amount (Rs.)', 420, tableTop + 6, { width: 125, align: 'right' });

  let rowY = tableTop + 24;

  const rows = [
    {
      desc: 'Amount Credited Towards Agreement Value (Principal)',
      pct: `${((avComponent / totalAmount) * 100).toFixed(2)}%`,
      amount: avComponent,
    },
    {
      desc: 'Amount Credited Towards GST Output Liability (CGST + SGST)',
      pct: `${((gstComponent / totalAmount) * 100).toFixed(2)}%`,
      amount: gstComponent,
    },
  ];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    doc.rect(40, rowY - 2, 515, 22).fill(i % 2 === 0 ? '#f8fafc' : '#ffffff');
    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(8)
      .text(`${i + 1}`, 48, rowY + 4, { width: 20 })
      .font('Helvetica-Bold')
      .text(r.desc, 75, rowY + 4, { width: 250 })
      .font('Helvetica')
      .text(r.pct, 335, rowY + 4, { width: 65, align: 'right' })
      .font('Helvetica-Bold')
      .text(r.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 420, rowY + 4, { width: 125, align: 'right' });
    rowY += 24;
  }

  // Divider
  doc.moveTo(40, rowY + 4).lineTo(555, rowY + 4).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
  rowY += 12;

  // ── Words & Total Box ────────────────────────────────────────────────────
  const wordsStr = receipt.amount_in_words || numberToIndianWords(totalAmount);

  doc.rect(40, rowY, 310, 65).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor('#047857').font('Helvetica-Bold').fontSize(8).text('TOTAL RECEIVED IN WORDS', 48, rowY + 6);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(8.2).text(wordsStr, 48, rowY + 20, { width: 295 });

  doc.rect(360, rowY, 195, 65).fill('#047857');
  doc.font('Helvetica').fontSize(8).fillColor('#ffffff')
    .text('TOTAL AMOUNT RECEIVED:', 368, rowY + 12)
    .font('Helvetica-Bold').fontSize(14)
    .text(`${currencySymbol} ${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 368, rowY + 30, { width: 180, align: 'center' });

  rowY += 85;

  // ── Signatory Box ────────────────────────────────────────────────────────
  doc.rect(40, rowY, 515, 75).fillAndStroke('#fafafa', '#e2e8f0');
  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(7.5).text('RECEIPT CONFIRMATION & TERMS:');
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b')
    .text('1. Cheques / drafts are subject to realization.', 48, rowY + 16, { width: 330 })
    .text('2. This receipt voucher is an official financial discharge for the amount stated above.', 48, rowY + 26, { width: 330 })
    .text('3. Retain this voucher along with your bank statement for statutory tax verification.', 48, rowY + 36, { width: 330 });

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text('FOR 24 WALLSTREET DEVELOPERS', 400, rowY + 6, { align: 'right', width: 145 });
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b').text('Authorized Accounts Signatory', 400, rowY + 16, { align: 'right', width: 145 });
  doc.text('Authorized Seal & Stamp', 400, rowY + 54, { align: 'right', width: 145 });
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. STATEMENT OF ACCOUNT LEDGER PDF
// ─────────────────────────────────────────────────────────────────────────────
export function renderCustomerStatementOfAccountDoc(doc: any, statement: any, company: Record<string, string>) {
  const currencySymbol = 'Rs.';

  // Header Accent
  doc.rect(40, 40, 515, 6).fill('#312e81');

  // Title & Ledger Meta
  doc
    .fontSize(17)
    .font('Helvetica-Bold')
    .fillColor('#312e81')
    .text('STATEMENT OF ACCOUNT', 40, 55, { align: 'right' })
    .moveDown(0.1);

  const dateStr = new Date().toLocaleDateString('en-IN');
  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Customer Ledger & Running Balance`, 40, 75, { align: 'right' })
    .text(`Statement Date: ${dateStr}`, 40, 87, { align: 'right' });

  // Company Information
  const compName = company.legal_name || company.company_name || '24 Wallstreet Developers LLP';
  doc
    .fillColor('#0f172a')
    .fontSize(11)
    .font('Helvetica-Bold')
    .text(compName, 40, 55, { width: 300 })
    .fontSize(8)
    .font('Helvetica')
    .fillColor('#475569')
    .text(company.address || 'Plot 42, Sector 18, Commercial Hub, Kharadi', 40, 69, { width: 300 })
    .text(`GSTIN: ${company.gst_number || '27AAACB9876C1Z4'}`, 40, 80, { width: 300 });

  doc.moveTo(40, 105).lineTo(555, 105).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

  // Summary Cards
  const cust = statement.customer || {};
  const metrics = statement.summary || {};
  const cardsTop = 112;

  // Customer Card
  doc.rect(40, cardsTop, 165, 70).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#312e81').text('CUSTOMER & UNIT', 46, cardsTop + 6);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a').text(cust.customer_name || 'N/A', 46, cardsTop + 18, { width: 155, ellipsis: true });
  doc.font('Helvetica').fontSize(7.2).fillColor('#475569')
    .text(`Unit: ${cust.unit_number || 'N/A'}`, 46, cardsTop + 30)
    .text(`Project: ${cust.project_name || '24 Wallstreet'}`, 46, cardsTop + 42)
    .text(`Agreement Val: ${currencySymbol} ${Number(metrics.agreement_value || 0).toLocaleString('en-IN')}`, 46, cardsTop + 54);

  // Demanded Card
  doc.rect(215, cardsTop, 165, 70).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('TOTAL BILLED (DEMANDED)', 221, cardsTop + 6);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#1e3a8a').text(`${currencySymbol} ${Number(metrics.total_billed || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 221, cardsTop + 20);
  doc.font('Helvetica').fontSize(7.2).fillColor('#475569')
    .text(`Billed Milestones Count: ${statement.invoices?.length || 0}`, 221, cardsTop + 38)
    .text(`AV: ${currencySymbol} ${Number(metrics.total_av_billed || (Number(metrics.total_billed || 0) * 0.89)).toLocaleString('en-IN')}`, 221, cardsTop + 50);

  // Realised & Outstanding Card
  doc.rect(390, cardsTop, 165, 70).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(7.5).font('Helvetica-Bold').fillColor(Number(metrics.balance_receivable || 0) > 0 ? '#b91c1c' : '#16a34a').text('OUTSTANDING BALANCE', 396, cardsTop + 6);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(Number(metrics.balance_receivable || 0) > 0 ? '#b91c1c' : '#16a34a')
    .text(`${currencySymbol} ${Number(metrics.balance_receivable || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`, 396, cardsTop + 20);
  doc.font('Helvetica').fontSize(7.2).fillColor('#475569')
    .text(`Total Realised: ${currencySymbol} ${Number(metrics.grand_total_collected || 0).toLocaleString('en-IN')}`, 396, cardsTop + 38)
    .text(`Paid Percentage: ${metrics.percentage_paid || 0}%`, 396, cardsTop + 50);

  // ── Combined Ledger Table (Invoices & Receipts) ───────────────────────────
  let tableTop = 195;
  doc.rect(40, tableTop, 515, 18).fill('#312e81');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.2)
    .text('Date', 46, tableTop + 5, { width: 50 })
    .text('Particulars / Reference No.', 100, tableTop + 5, { width: 175 })
    .text('Type', 280, tableTop + 5, { width: 45 })
    .text('Debit / Billed', 330, tableTop + 5, { width: 65, align: 'right' })
    .text('Credit / Paid', 400, tableTop + 5, { width: 65, align: 'right' })
    .text('Running Bal (Rs.)', 475, tableTop + 5, { width: 75, align: 'right' });

  let rowY = tableTop + 20;

  // Build sorted timeline of transactions
  const timeline: any[] = [];
  (statement.invoices || []).forEach((inv: any) => {
    timeline.push({
      date: inv.invoice_date,
      ref: `Demand Tax Invoice #${inv.invoice_number}`,
      type: 'DEMAND',
      debit: Number(inv.total_amount || 0),
      credit: 0,
    });
  });
  (statement.receipts || []).forEach((rcp: any) => {
    timeline.push({
      date: rcp.receipt_date,
      ref: `Receipt Voucher #${rcp.receipt_number} (${rcp.payment_mode || 'Bank'})`,
      type: 'RECEIPT',
      debit: 0,
      credit: Number(rcp.total_amount_received || 0),
    });
  });
  (statement.tdsCredits || []).forEach((tds: any) => {
    timeline.push({
      date: tds.challan_date || tds.created_at,
      ref: `TDS Credit u/s 194-IA (Ack: ${tds.form_16b_ack_no || '26QB'})`,
      type: 'TDS CREDIT',
      debit: 0,
      credit: Number(tds.tds_amount || 0),
    });
  });

  timeline.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  let runningBal = 0;
  for (let i = 0; i < timeline.length; i++) {
    const t = timeline[i];
    runningBal += t.debit - t.credit;

    if (rowY > 700) {
      doc.addPage();
      tableTop = 40;
      doc.rect(40, tableTop, 515, 18).fill('#312e81');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7.2)
        .text('Date', 46, tableTop + 5, { width: 50 })
        .text('Particulars / Reference No.', 100, tableTop + 5, { width: 175 })
        .text('Type', 280, tableTop + 5, { width: 45 })
        .text('Debit / Billed', 330, tableTop + 5, { width: 65, align: 'right' })
        .text('Credit / Paid', 400, tableTop + 5, { width: 65, align: 'right' })
        .text('Running Bal (Rs.)', 475, tableTop + 5, { width: 75, align: 'right' });
      rowY = tableTop + 20;
    }

    doc.rect(40, rowY - 2, 515, 18).fill(i % 2 === 0 ? '#f8fafc' : '#ffffff');
    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(7.2)
      .text(t.date ? new Date(t.date).toLocaleDateString('en-IN') : 'N/A', 46, rowY + 2, { width: 50 })
      .text(t.ref, 100, rowY + 2, { width: 175, ellipsis: true })
      .font('Helvetica-Bold')
      .fillColor(t.type === 'RECEIPT' ? '#16a34a' : (t.type === 'DEMAND' ? '#1e3a8a' : '#d97706'))
      .text(t.type, 280, rowY + 2, { width: 45 })
      .font('Helvetica')
      .fillColor('#1e293b')
      .text(t.debit > 0 ? t.debit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-', 330, rowY + 2, { width: 65, align: 'right' })
      .text(t.credit > 0 ? t.credit.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '-', 400, rowY + 2, { width: 65, align: 'right' })
      .font('Helvetica-Bold')
      .fillColor(runningBal > 0 ? '#b91c1c' : '#16a34a')
      .text(runningBal.toLocaleString('en-IN', { minimumFractionDigits: 2 }), 475, rowY + 2, { width: 75, align: 'right' });

    rowY += 18;
  }

  // Footer Sign
  rowY = Math.max(rowY + 20, 680);
  doc.rect(40, rowY, 515, 50).fillAndStroke('#fafafa', '#e2e8f0');
  doc.fillColor('#334155').font('Helvetica').fontSize(7).text('This is a computer generated Statement of Account reflecting all billed milestone demands, received payment credits, and statutory TDS records.', 48, rowY + 10, { width: 330 });
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text('AUTHORIZED ACCOUNTS DEPARTMENT', 380, rowY + 10, { align: 'right', width: 165 });
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b').text('24 Wallstreet Developers LLP', 380, rowY + 22, { align: 'right', width: 165 });
}

export function generateCustomerReceiptVoucherPDF(receipt: any, company: Record<string, string>, res: Response) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Receipt-${receipt.receipt_number || 'RCP'}.pdf"`);
  doc.pipe(res);
  renderCustomerReceiptVoucherDoc(doc, receipt, company);
  doc.end();
}

export function generateCustomerStatementPDF(statement: any, company: Record<string, string>, res: Response) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Statement-${statement.customer?.unit_number || 'Customer'}.pdf"`);
  doc.pipe(res);
  renderCustomerStatementOfAccountDoc(doc, statement, company);
  doc.end();
}

