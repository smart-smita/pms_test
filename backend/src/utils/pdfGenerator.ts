import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { InvoiceRow, InvoiceItemRow } from '../repositories/invoice.repository';
import fs from 'fs';
import path from 'path';
import { numberToIndianWords } from './numberToWords';

export const renderInvoiceContent = (doc: any, invoice: InvoiceRow) => {
  const rawSymbol = (invoice as any).currency_symbol || (invoice as any).symbol || (invoice as any).currency_code || 'INR';
  const currencySymbol = rawSymbol === '₹' ? 'Rs.' : rawSymbol;
  const invoiceTypeTitle = 'CUSTOMER TAX INVOICE';

  // ── Top Header Band ────────────────────────────────────────────────────────
  doc.rect(40, 35, 515, 5).fill('#1e3a8a');

  // Title & Invoice Meta (Right Aligned)
  doc
    .fontSize(16)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text(invoiceTypeTitle, 40, 48, { align: 'right' })
    .moveDown(0.1);

  const invDateStr = invoice.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const dueDateStr = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN') : 'Net 30 Days';

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Invoice No: ${invoice.invoice_number}`, 40, 68, { align: 'right' })
    .text(`Invoice Date: ${invDateStr} | Due: ${dueDateStr}`, 40, 80, { align: 'right' })
    .text(`Status: ${(invoice.status || 'draft').toUpperCase()}`, 40, 92, { align: 'right' });

  // Company Information (Left Aligned)
  const compName = (invoice as any).company_name || 'PMS Construction & Infrastructure Ltd.';
  const compAddress = (invoice as any).company_address || 'Plot 42, Sector 18, Commercial Hub, Kharadi';
  const compCityState = (invoice as any).company_city_state || 'Pune, Maharashtra - 411014';
  const compGst = (invoice as any).company_gstin || (invoice as any).company_gst || '27AABCP1234F1Z9';
  const compPan = (invoice as any).company_pan || 'AABCP1234F';

  doc
    .fillColor('#0f172a')
    .fontSize(11)
    .font('Helvetica-Bold')
    .text(compName, 40, 48, { width: 300 })
    .fontSize(8)
    .font('Helvetica')
    .fillColor('#475569')
    .text(compAddress, 40, 62, { width: 300 })
    .text(compCityState, 40, 73, { width: 300 })
    .text(`GSTIN: ${compGst} | PAN: ${compPan}`, 40, 84, { width: 300 })
    .text(`Billing Period: ${(invoice as any).billing_month || 'Current Schedule'}`, 40, 95, { width: 300 });

  doc.moveTo(40, 112).lineTo(555, 112).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

  // ── Two Column Meta Boxes (Billed To Customer & Project Details) ───────────
  const metaTop = 120;

  // Box 1: Customer Details
  doc.rect(40, metaTop, 250, 75).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('BILLED TO (CUSTOMER DETAILS)', 48, metaTop + 6);

  const customerName = invoice.customer_name || `Customer #${invoice.customer_id}`;
  const customerAddress = invoice.customer_address || 'Registered Office / Site Address';
  const customerGst = (invoice as any).customer_gstin || (invoice as any).customer_gst_number || (invoice as any).customer_pan || 'Registered Client';
  const customerContact = `${invoice.customer_email || 'client@domain.com'}${invoice.customer_phone ? ` | ${invoice.customer_phone}` : ''}`;

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Customer Name: ', 48, metaTop + 19, { continued: true })
    .font('Helvetica-Bold').text(customerName)
    .font('Helvetica')
    .text('Billing Address: ', 48, metaTop + 30, { continued: true })
    .font('Helvetica-Bold').text(customerAddress, { width: 235, height: 10, ellipsis: true })
    .font('Helvetica')
    .text('GSTIN / Tax ID: ', 48, metaTop + 42, { continued: true })
    .font('Helvetica-Bold').text(customerGst)
    .font('Helvetica')
    .text('Contact: ', 48, metaTop + 54, { continued: true })
    .font('Helvetica-Bold').text(customerContact, { width: 235, ellipsis: true });

  // Box 2: Project Information
  doc.rect(305, metaTop, 250, 75).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e3a8a').text('PROJECT & CONTRACT INFORMATION', 313, metaTop + 6);

  const projectName = invoice.project_name || `Project #${invoice.project_id}`;
  const projectCode = invoice.project_code || `PRJ-${invoice.project_id}`;
  const quotationRef = (invoice as any).quotation_code || (invoice as any).quotation_number || '-';

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Project Name: ', 313, metaTop + 19, { continued: true })
    .font('Helvetica-Bold').text(projectName)
    .font('Helvetica')
    .text('Project Code: ', 313, metaTop + 30, { continued: true })
    .font('Helvetica-Bold').text(projectCode)
    .font('Helvetica')
    .text('Quotation / Contract: ', 313, metaTop + 42, { continued: true })
    .font('Helvetica-Bold').text(quotationRef)
    .font('Helvetica')
    .text('Billing Schedule: ', 313, metaTop + 54, { continued: true })
    .font('Helvetica-Bold').text(`Schedule #${invoice.schedule_id || 1} • ${(invoice as any).billing_month || 'Progress Billing'}`);

  // ── WBS-Wise Consolidated Billing Summary Table ───────────────────────────
  let tableTop = 205;
  doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text('#', 48, tableTop + 5, { width: 25 })
    .text('WBS Name / Scope Description', 78, tableTop + 5, { width: 345 })
    .text(`Amount (${currencySymbol})`, 425, tableTop + 5, { width: 120, align: 'right' });

  // Consolidate raw items into WBS-level summaries
  const rawItems: InvoiceItemRow[] = invoice.items || [];
  const wbsMap = new Map<string, { wbsName: string; amount: number }>();

  if (rawItems.length === 0) {
    const defaultName = (invoice as any).milestone_name || 'Project Work & Execution Milestones';
    wbsMap.set(defaultName, {
      wbsName: defaultName,
      amount: Number(invoice.subtotal_amount || 0),
    });
  } else {
    rawItems.forEach((item) => {
      let key = (item.wbs_name || '').trim();
      if (!key) {
        key = (item.discipline_name || '').trim();
      }
      if (!key) {
        const rawDesc = item.description || '';
        if (rawDesc.startsWith('Labour:') || rawDesc.startsWith('Material:')) {
          if ((item as any).task_name) {
            key = (item as any).task_name;
          } else {
            key = 'Project Execution & Construction Work';
          }
        } else {
          key = rawDesc.split('-')[0].trim() || 'Work Breakdown Structure';
        }
      }

      const itemAmt = Number(item.amount || 0);
      const existing = wbsMap.get(key);
      if (existing) {
        existing.amount += itemAmt;
      } else {
        wbsMap.set(key, {
          wbsName: key,
          amount: itemAmt,
        });
      }
    });
  }

  const consolidatedList = Array.from(wbsMap.values());
  let rowY = tableTop + 20;

  consolidatedList.forEach((line, index) => {
    if (rowY > 640) {
      doc.addPage();
      tableTop = 40;
      doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text('#', 48, tableTop + 5, { width: 25 })
        .text('WBS Name / Scope Description', 78, tableTop + 5, { width: 345 })
        .text(`Amount (${currencySymbol})`, 425, tableTop + 5, { width: 120, align: 'right' });
      rowY = tableTop + 20;
    }

    const isEven = index % 2 === 0;
    if (isEven) {
      doc.rect(40, rowY - 2, 515, 18).fill('#f8fafc');
    }

    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(7.5)
      .text(`${index + 1}`, 48, rowY + 3, { width: 25 })
      .font('Helvetica-Bold')
      .text(line.wbsName, 78, rowY + 3, { width: 345, ellipsis: true })
      .text(`${currencySymbol} ${line.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 425, rowY + 3, { width: 120, align: 'right' });

    rowY += 19;
  });

  // Divider
  doc.moveTo(40, rowY + 3).lineTo(555, rowY + 3).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
  rowY += 8;

  // ── Financial Totals & Amount in Words ────────────────────────────────────
  const subtotal = Number(invoice.subtotal_amount || 0);
  const taxAmount = Number(invoice.tax_amount || 0);
  const totalAmount = Number(invoice.total_amount || (subtotal + taxAmount));
  const paidAmt = Number((invoice as any).paid_amount || 0);
  const balanceDue = Math.max(0, totalAmount - paidAmt);
  const wordsStr = numberToIndianWords(totalAmount);

  // Left Box: Words, Bank Details, Remittance Terms
  doc.rect(40, rowY, 305, 100).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(7.5).text('AMOUNT IN WORDS', 48, rowY + 6);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text(wordsStr, 48, rowY + 17, { width: 290 });

  doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
    .text('Bank Remittance Details:', 48, rowY + 38)
    .text(`Bank: ${(invoice as any).bank_name || 'HDFC Bank Ltd.'} | A/c No: ${(invoice as any).bank_account || '50200098765432'}`, 48, rowY + 48)
    .text(`IFSC: ${(invoice as any).bank_ifsc || 'HDFC0000123'} | Branch: ${(invoice as any).bank_branch || 'Industrial Finance Branch'}`, 48, rowY + 58)
    .text(`Beneficiary: ${compName}`, 48, rowY + 68)
    .text(`Payment Terms: Net 30 days. Please quote Invoice #${invoice.invoice_number} on remittance advice.`, 48, rowY + 79, { width: 290 });

  // Right Box: Consolidated Calculation Summary
  doc.rect(355, rowY, 200, 100).fillAndStroke('#ffffff', '#cbd5e1');
  let sumY = rowY + 6;

  doc.font('Helvetica').fontSize(7.5).fillColor('#475569')
    .text('WBS Subtotal:', 363, sumY)
    .text(`${currencySymbol} ${subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
  sumY += 13;

  const cgst = Number(invoice.cgst_amount || 0);
  const sgst = Number(invoice.sgst_amount || 0);
  const igst = Number(invoice.igst_amount || 0);

  if (cgst > 0 || sgst > 0) {
    doc.text(`CGST:`, 363, sumY)
      .text(`${currencySymbol} ${cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 12;
    doc.text(`SGST:`, 363, sumY)
      .text(`${currencySymbol} ${sgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 12;
  } else if (igst > 0) {
    doc.text(`IGST:`, 363, sumY)
      .text(`${currencySymbol} ${igst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 12;
  } else if (taxAmount > 0) {
    const taxPct = (invoice as any).tax_percentage || 0;
    doc.text(`Applicable Tax (${taxPct}%):`, 363, sumY)
      .text(`${currencySymbol} ${taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 12;
  }

  if (paidAmt > 0) {
    doc.text('Previous Payments:', 363, sumY)
      .text(`- ${currencySymbol} ${paidAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 12;
  }

  // Grand Total Highlighted Box
  doc.rect(355, rowY + 68, 200, 32).fill('#1e3a8a');
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff')
    .text(paidAmt > 0 ? 'BALANCE DUE:' : 'GRAND TOTAL:', 363, rowY + 78)
    .text(`${currencySymbol} ${(paidAmt > 0 ? balanceDue : totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, rowY + 78, { width: 108, align: 'right' });

  rowY += 112;

  // ── Authorized Signatory Section ──────────────────────────────────────────
  if (rowY > 700) {
    doc.addPage();
    rowY = 40;
  }

  doc.rect(40, rowY, 515, 45).fillAndStroke('#fafafa', '#e2e8f0');
  doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
    .text('Declaration: This is a computer-generated tax invoice issued under the applicable Goods and Services Tax Act. No physical signature is required.', 48, rowY + 8, { width: 310 })
    .text('Interest @ 18% p.a. will be charged on all overdue invoices past the agreed payment schedule.', 48, rowY + 22, { width: 310 });

  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text(`FOR ${compName.toUpperCase()}`, 380, rowY + 8, { align: 'right', width: 165 });
  doc.font('Helvetica').fontSize(6.8).fillColor('#64748b').text('Authorized Signatory', 380, rowY + 20, { align: 'right', width: 165 });
  doc.text('(Official Corporate Seal & Stamp)', 380, rowY + 32, { align: 'right', width: 165 });
};

export const generateInvoicePDF = async (invoice: InvoiceRow, res: Response) => {
  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });

  // Pipe the PDF directly to the response
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Invoice-${invoice.invoice_number}.pdf"`);
  doc.pipe(res);

  renderInvoiceContent(doc, invoice);

  // Match the exact project's Site Survey Report
  let matchingSurvey: any = null;
  try {
    const { SiteSurveyRepository } = await import('../repositories/siteSurvey.repository');
    matchingSurvey = await SiteSurveyRepository.getMatchingSurveyForProject(
      Number(invoice.project_id),
      invoice.survey_id ? Number(invoice.survey_id) : null
    );
  } catch (err) {
    console.error('Error fetching matching site survey for invoice PDF:', err);
  }

  if (matchingSurvey) {
    const invoicePagesCount = doc.bufferedPageRange().count;
    doc.addPage({
      size: 'A4',
      margins: {
        top: 35,
        bottom: 20,
        left: 40,
        right: 40,
      },
    });

    renderSiteSurveyContent(doc, matchingSurvey, invoicePagesCount);
  }

  doc.end();
};

export const generateQuotationPDF = (quotation: any, res: Response) => {
  const doc = new PDFDocument({ margin: 50 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Quotation-${quotation.quotation_code}.pdf"`);
  doc.pipe(res);

  // ── Header ───────────────────────────────────────────────────────────────
  doc
    .fontSize(20)
    .font('Helvetica-Bold')
    .text('OFFICIAL QUOTATION', { align: 'right' })
    .moveDown();

  doc
    .fontSize(10)
    .font('Helvetica')
    .text('PMS Construction & Engineering Ltd.', 50, 50)
    .text('Project Management & Contracting Division', 50, 65)
    .text('Dubai / Riyadh / New Delhi', 50, 80)
    .text(`Date: ${new Date(quotation.quotation_date).toLocaleDateString()}`, 50, 95)
    .moveDown();

  // ── Quotation & Customer Details ──────────────────────────────────────────
  const detailsTop = 140;
  doc.font('Helvetica-Bold').text('Quotation Information', 50, detailsTop);
  doc.font('Helvetica')
    .text(`Quotation Code: ${quotation.quotation_code}`, 50, detailsTop + 15)
    .text(`Revision No: ${quotation.revision_number || 1}`, 50, detailsTop + 30)
    .text(`Status: ${(quotation.status || 'draft').toUpperCase()}`, 50, detailsTop + 45)


  doc.font('Helvetica-Bold').text('Customer & Project', 300, detailsTop);
  doc.font('Helvetica')
    .text(`Customer: ${quotation.customer_name || 'N/A'} (${quotation.customer_code || ''})`, 300, detailsTop + 15)
    .text(`Contact: ${quotation.contact_person || 'N/A'}`, 300, detailsTop + 30)
    .text(`Project: ${quotation.project_name || 'N/A'} (${quotation.project_code || ''})`, 300, detailsTop + 45)
    .text(`Project Type: ${quotation.project_type_name || 'General'}`, 300, detailsTop + 60)
    .text(`Address: ${quotation.project_address || quotation.customer_address || 'N/A'}`, 300, detailsTop + 75);

  // ── Table Header ────────────────────────────────────────────────────────
  let tableTop = 250;
  doc
    .rect(50, tableTop, 500, 20)
    .fill('#4f46e5')
    .stroke();

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .text('Discipline / Tasks', 60, tableTop + 5)
    .text('Qty', 260, tableTop + 5, { width: 50, align: 'right' })
    .text('Unit', 320, tableTop + 5, { width: 50, align: 'right' })
    .text('Rate', 380, tableTop + 5, { width: 70, align: 'right' })
    .text('Amount', 460, tableTop + 5, { width: 80, align: 'right' });

  const rawCurSym = quotation.currency_symbol || quotation.currency_code || 'INR';
  const curSym = rawCurSym === '₹' ? 'Rs.' : rawCurSym;
  const disciplines = quotation.disciplines || [];

  let labourSub = 0;
  let materialSub = 0;
  for (const d of disciplines) {
    const isMat = d.wbs_type === 'material';
    const lineAmt = Number(d.amount || 0);
    if (isMat) materialSub += lineAmt;
    else labourSub += lineAmt;
  }
  const netSub = labourSub + materialSub;
  const discountAmt = Number(quotation.discount_amount || 0);
  const taxableAmt = Math.max(0, netSub - discountAmt);

  // ── Table Content ───────────────────────────────────────────────────────
  doc.fillColor('#000000').font('Helvetica');
  let itemTop = tableTop + 25;

  if (disciplines.length === 0) {
    doc.text('No WBS line items listed.', 60, itemTop);
    itemTop += 20;
  } else {
    for (const d of disciplines) {
      if (itemTop > 680) {
        doc.addPage();
        itemTop = 50;
      }
      const typeTag = d.wbs_type === 'material' ? '[MAT]' : (d.wbs_type === 'both' ? '[BOTH]' : '[LAB]');
      doc.font('Helvetica-Bold').fontSize(9).text(`${typeTag} ${d.discipline_name || 'Item'}`, 60, itemTop, { width: 190 });
      doc.font('Helvetica').fontSize(9);
      const displayQty = d.wbs_type === 'material'
        ? (d.material_quantity != null ? d.material_quantity : d.quantity || 1)
        : (d.labour_hours != null ? d.labour_hours : d.quantity || 1);
      const displayRate = d.wbs_type === 'material'
        ? (d.material_rate != null ? d.material_rate : d.rate || 0)
        : (d.labour_rate != null ? d.labour_rate : d.rate || 0);

      doc.text(String(displayQty), 260, itemTop, { width: 50, align: 'right' });
      doc.text(d.unit || (d.wbs_type === 'material' ? 'Nos' : 'hours'), 320, itemTop, { width: 50, align: 'right' });
      doc.text(`${curSym} ${Number(displayRate).toFixed(2)}`, 380, itemTop, { width: 70, align: 'right' });
      doc.text(`${curSym} ${Number(d.amount || 0).toFixed(2)}`, 460, itemTop, { width: 80, align: 'right' });
      itemTop += 16;

      // Sub-line details if available
      const subParts: string[] = [];
      if (d.labour_name || (d.labours && d.labours.length > 0)) {
        const lName = d.labour_name || (d.labours || []).map((l: any) => l.labour_name).join(', ');
        subParts.push(`Labour: ${lName} (${d.labour_hours || 0} hrs @ ${curSym}${d.labour_rate || 0})`);
      }
      if (d.material_name || (d.materials && d.materials.length > 0)) {
        const mName = d.material_name || (d.materials || []).map((m: any) => m.material_name).join(', ');
        subParts.push(`Material: ${mName} (${d.material_quantity || 0} ${d.unit || 'Nos'} @ ${curSym}${d.material_rate || 0})`);
      }
      if (subParts.length > 0) {
        doc.fontSize(8).fillColor('#64748b').text(subParts.join(' | '), 70, itemTop, { width: 470 });
        doc.fontSize(9).fillColor('#000000');
        itemTop += 14;
      }
    }
  }

  // ── Totals Section ──────────────────────────────────────────────────────
  let totalTop = itemTop + 15;
  doc.moveTo(50, totalTop - 5).lineTo(550, totalTop - 5).stroke();

  doc.font('Helvetica').text('Labour Subtotal:', 300, totalTop);
  doc.text(`${curSym} ${labourSub.toFixed(2)}`, 460, totalTop, { width: 80, align: 'right' });

  doc.text('Material Subtotal:', 300, totalTop + 15);
  doc.text(`${curSym} ${materialSub.toFixed(2)}`, 460, totalTop + 15, { width: 80, align: 'right' });

  doc.font('Helvetica-Bold').text('Net Subtotal:', 300, totalTop + 30);
  doc.font('Helvetica').text(`${curSym} ${netSub.toFixed(2)}`, 460, totalTop + 30, { width: 80, align: 'right' });

  doc.text('Discount:', 300, totalTop + 45);
  doc.text(`- ${curSym} ${discountAmt.toFixed(2)}`, 460, totalTop + 45, { width: 80, align: 'right' });

  doc.font('Helvetica-Bold').text('Taxable Amount:', 300, totalTop + 60);
  doc.font('Helvetica').text(`${curSym} ${taxableAmt.toFixed(2)}`, 460, totalTop + 60, { width: 80, align: 'right' });

  // Taxes breakdown
  let taxOffset = totalTop + 75;
  const qTaxes = quotation.taxes || [];
  if (qTaxes.length > 0) {
    for (const t of qTaxes) {
      doc.font('Helvetica').text(`${t.tax_name} (${t.tax_percentage}%):`, 300, taxOffset);
      doc.text(`${curSym} ${Number(t.tax_amount || 0).toFixed(2)}`, 460, taxOffset, { width: 80, align: 'right' });
      taxOffset += 15;
    }
  } else {
    const taxPct = Number(quotation.tax_percentage || 0);
    doc.font('Helvetica').text(`Tax (${taxPct}%):`, 300, taxOffset);
    doc.text(`${curSym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, 460, taxOffset, { width: 80, align: 'right' });
    taxOffset += 15;
  }

  doc.moveTo(300, taxOffset).lineTo(550, taxOffset).stroke();
  taxOffset += 6;

  doc.font('Helvetica-Bold').fontSize(11).text('Grand Total:', 300, taxOffset);
  doc.font('Helvetica-Bold').fontSize(11).text(`${curSym} ${Number(quotation.total_amount || 0).toFixed(2)}`, 460, taxOffset, { width: 80, align: 'right' });

  // ── Terms & Conditions ────────────────────────────────────────────────
  let termsTop = taxOffset + 25;
  const snapshots = quotation.terms_snapshots || [];
  if (snapshots.length > 0 || quotation.terms_conditions) {
    doc.fontSize(10).font('Helvetica-Bold').text('Terms & Conditions:', 50, termsTop);
    termsTop += 15;

    // Group terms snapshots by template_name
    const grouped: { [key: string]: typeof snapshots } = {};
    for (const s of snapshots) {
      const grp = s.template_name || 'Custom & General Conditions';
      if (!grouped[grp]) grouped[grp] = [];
      grouped[grp].push(s);
    }

    let groupIdx = 1;
    for (const [groupName, groupTerms] of Object.entries(grouped)) {
      doc.fontSize(9.5).font('Helvetica-Bold').fillColor('#334155').text(`${groupIdx}. ${groupName}`, 50, termsTop);
      termsTop += 13;

      for (const s of groupTerms) {
        const mandTag = s.is_mandatory ? '[Mandatory]' : '[Optional]';
        doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#000000').text(`   • ${s.title} ${mandTag}: `, 50, termsTop, { continued: true });
        doc.font('Helvetica').text(s.description || '', { width: 480 });
        termsTop += 13;
      }
      groupIdx++;
      termsTop += 4;
    }

    if (quotation.terms_conditions && Object.keys(grouped).length === 0) {
      doc.fontSize(9).font('Helvetica').text(quotation.terms_conditions, 50, termsTop, { width: 500 });
    }
  }

  doc.fontSize(9).font('Helvetica').text('Thank you for choosing PMS ERP for your project engineering requirements.', 50, 740, { align: 'center', width: 500 });

  doc.end();
};

export const generateSiteSurveyPDF = (survey: any, res: Response) => {
  // Use bufferPages: true to enable dynamic multi-page headers and footers (Page X of Y)
  const doc = new PDFDocument({
    size: 'A4',
    margins: {
      top: 35,
      bottom: 20,
      left: 40,
      right: 40,
    },
    bufferPages: true,
  });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Survey-${survey.survey_code || 'Report'}.pdf"`);
  doc.pipe(res);

  renderSiteSurveyContent(doc, survey, 0);

  doc.end();
};

export function renderSiteSurveyContent(doc: any, survey: any, startPageIndex: number = 0) {
  // ── Color Palette & Geometry Tokens ─────────────────────────────────────────
  const colors = {
    primary: '#1e3a8a',      // Executive Navy Blue
    primaryDark: '#0f172a',  // Deep Slate / Navy
    primaryLight: '#3b82f6', // Bright Blue Accent
    indigo: '#4f46e5',       // Subtle branding indigo
    bgLight: '#f8fafc',      // Light Card Background
    cardBorder: '#e2e8f0',   // Clean Neutral Border
    borderMuted: '#cbd5e1',  // Divider Border
    textPrimary: '#0f172a',  // Darkest Charcoal
    textSecondary: '#475569',// Balanced Slate Body Text
    textMuted: '#64748b',    // Subtitle / Label Text
    badgeCompletedBg: '#dcfce7',
    badgeCompletedText: '#15803d',
    badgeVerifiedBg: '#dbeafe',
    badgeVerifiedText: '#1d4ed8',
    badgeDraftBg: '#fef3c7',
    badgeDraftText: '#b45309',
    badgeRejectedBg: '#fee2e2',
    badgeRejectedText: '#b91c1c',
  };

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const marginLeft = 40;
  const marginRight = 40;
  const contentWidth = pageWidth - marginLeft - marginRight; // 515.28 pt
  const pageBottomThreshold = 750;

  // Helper: check space and add page if needed
  const ensureSpace = (neededHeight: number): void => {
    if (curY + neededHeight > pageBottomThreshold) {
      doc.addPage();
      curY = 55; // start below top margin on continuation page
    }
  };

  // Helper: Format Dates cleanly
  const formatDate = (rawDate: any): string => {
    if (!rawDate) return 'Not Specified';
    try {
      const d = new Date(rawDate);
      if (isNaN(d.getTime())) return String(rawDate);
      return d.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      });
    } catch {
      return String(rawDate);
    }
  };

  // Helper: Clean Value Display
  const cleanVal = (val: any, fallback = 'Not provided'): string => {
    if (val === null || val === undefined || val === '') return fallback;
    const str = String(val).trim();
    return str.length > 0 ? str : fallback;
  };

  // ── 1. Top Decorative Brand Bar ───────────────────────────────────────────
  doc.rect(0, 0, pageWidth, 6).fill(colors.primary);

  // ── 2. Corporate Header ───────────────────────────────────────────────────
  let curY = 20;

  // Header background card
  doc.roundedRect(marginLeft, curY, contentWidth, 68, 4).fillAndStroke('#f8fafc', colors.cardBorder);

  // Decorative navy left stripe on header card
  doc.roundedRect(marginLeft, curY, 5, 68, 2).fill(colors.primary);

  // Company Branding (Left side)
  doc
    .fillColor(colors.primaryDark)
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('PMS Company Ltd.', marginLeft + 16, curY + 10);

  doc
    .fillColor(colors.textMuted)
    .font('Helvetica')
    .fontSize(8)
    .text('Project Management & Engineering Solutions', marginLeft + 16, curY + 27)
    .text('Dubai, United Arab Emirates', marginLeft + 16, curY + 39)
    .text('Tel: +971 4 000 0000  |  support@pmserp.com', marginLeft + 16, curY + 50);

  // Document Title & Reference (Right side)
  doc
    .fillColor(colors.primary)
    .font('Helvetica-Bold')
    .fontSize(14)
    .text('SITE SURVEY REPORT', marginLeft, curY + 10, { width: contentWidth - 16, align: 'right' });

  // Survey Code Pill on Right
  const surveyCodeStr = cleanVal(survey.survey_code, 'SRV-RECORD');
  doc
    .fillColor(colors.textSecondary)
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(`Ref: ${surveyCodeStr}`, marginLeft, curY + 28, { width: contentWidth - 16, align: 'right' });

  // Date and Status badge right under Ref
  const surveyDateFormatted = formatDate(survey.survey_date);
  doc
    .fillColor(colors.textMuted)
    .font('Helvetica')
    .fontSize(8)
    .text(`Date: ${surveyDateFormatted}`, marginLeft, curY + 40, { width: contentWidth - 16, align: 'right' });

  // Status Badge
  const rawStatus = (survey.status || 'draft').toLowerCase();
  let stBg = colors.badgeDraftBg;
  let stColor = colors.badgeDraftText;
  if (rawStatus === 'completed') {
    stBg = colors.badgeCompletedBg;
    stColor = colors.badgeCompletedText;
  } else if (rawStatus === 'verified') {
    stBg = colors.badgeVerifiedBg;
    stColor = colors.badgeVerifiedText;
  } else if (rawStatus === 'rejected') {
    stBg = colors.badgeRejectedBg;
    stColor = colors.badgeRejectedText;
  }

  const badgeWidth = 68;
  const badgeHeight = 13;
  const badgeX = marginLeft + contentWidth - 16 - badgeWidth;
  const badgeY = curY + 50;

  doc.roundedRect(badgeX, badgeY, badgeWidth, badgeHeight, 3).fill(stBg);
  doc
    .fillColor(stColor)
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text(rawStatus.toUpperCase(), badgeX, badgeY + 2.5, { width: badgeWidth, align: 'center' });

  curY += 76;

  // Helper: Section Header
  const renderSectionHeader = (title: string, iconLetter?: string): void => {
    ensureSpace(24);
    const headerY = curY;

    // Background bar for section title
    doc.roundedRect(marginLeft, headerY, contentWidth, 18, 3).fill(colors.primary);

    if (iconLetter) {
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(8.5)
        .text(`[${iconLetter}]`, marginLeft + 8, headerY + 4.5);
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(title.toUpperCase(), marginLeft + 24, headerY + 4.5, { characterSpacing: 0.5 });
    } else {
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(9)
        .text(title.toUpperCase(), marginLeft + 8, headerY + 4.5, { characterSpacing: 0.5 });
    }

    curY = headerY + 22;
  };

  // Helper: Render 2-Column Info Grid Card
  const renderInfoCard = (
    rows: Array<[string, string, string, string]>
  ): void => {
    const rowHeight = 19;
    const cardHeight = rows.length * rowHeight + 6;
    const colWidth = (contentWidth - 16) / 2;
    const col1X = marginLeft + 10;
    const col2X = marginLeft + 10 + colWidth + 8;

    const cardY = curY;

    // Draw Card Box
    doc.roundedRect(marginLeft, cardY, contentWidth, cardHeight, 4).fillAndStroke(colors.bgLight, colors.cardBorder);

    let rowY = cardY + 4;
    rows.forEach(([label1, val1, label2, val2], idx) => {
      // Alternate row shading for high readability
      if (idx % 2 === 1) {
        doc.rect(marginLeft + 2, rowY - 1, contentWidth - 4, rowHeight).fill('#f1f5f9');
      }

      // Col 1
      doc.fillColor(colors.textMuted).font('Helvetica-Bold').fontSize(8).text(label1, col1X, rowY + 2.5, { width: 105 });
      doc.fillColor(colors.textPrimary).font('Helvetica').fontSize(8.5).text(val1, col1X + 108, rowY + 2.5, { width: colWidth - 110, ellipsis: true });

      // Col 2
      if (label2) {
        doc.fillColor(colors.textMuted).font('Helvetica-Bold').fontSize(8).text(label2, col2X, rowY + 2.5, { width: 105 });
        doc.fillColor(colors.textPrimary).font('Helvetica').fontSize(8.5).text(val2, col2X + 108, rowY + 2.5, { width: colWidth - 110, ellipsis: true });
      }

      rowY += rowHeight;
    });

    curY = cardY + cardHeight;
  };

  // ── Section A: Survey & Project Overview ──────────────────────────────────
  renderSectionHeader('Section A — Survey Overview & General Information', 'A');

  const overviewRows: Array<[string, string, string, string]> = [
    [
      'Survey Code:',
      cleanVal(survey.survey_code),
      'Survey Date:',
      surveyDateFormatted,
    ],
    [
      'Project Name:',
      survey.project_name ? `${survey.project_name}${survey.project_code ? ` (${survey.project_code})` : ''}` : 'Not Specified',
      'Client / Customer:',
      survey.customer_name ? `${survey.customer_name}${survey.customer_code ? ` (${survey.customer_code})` : ''}` : 'Not Specified',
    ],
    [
      'Discipline / Trade:',
      cleanVal(survey.discipline_name, 'General Site Engineering'),
      'Survey Status:',
      rawStatus.toUpperCase(),
    ],
    [
      'Conducted By:',
      cleanVal(survey.conducted_by_name, 'System Administrator'),
      'Entry Mode:',
      survey.entry_type === 'report_attachment' ? 'Attached Report' : 'System Form Entry',
    ],
  ];

  renderInfoCard(overviewRows);
  curY += 8;

  // ── Section B: Site & Location Details ────────────────────────────────────
  renderSectionHeader('Section B — Project Location & Site Details', 'B');

  // Fallback for location details: use survey.location_details, otherwise project_address, otherwise Not provided
  let locationDisplay = cleanVal(survey.location_details, '');
  if (!locationDisplay && survey.project_address) {
    locationDisplay = `${survey.project_address} (From Project Record)`;
  }
  if (!locationDisplay) {
    locationDisplay = 'Not provided';
  }

  // Format GPS Coordinates
  let gpsDisplay = 'Not recorded';
  if (survey.latitude || survey.longitude) {
    const latStr = survey.latitude ? `${Number(survey.latitude).toFixed(6)}°` : 'N/A';
    const lngStr = survey.longitude ? `${Number(survey.longitude).toFixed(6)}°` : 'N/A';
    gpsDisplay = `Lat: ${latStr}, Long: ${lngStr}`;
  }

  const locationRows: Array<[string, string, string, string]> = [
    [
      'Site Location:',
      locationDisplay,
      'GPS Coordinates:',
      gpsDisplay,
    ],
    [
      'Project Address:',
      cleanVal(survey.project_address, 'Same as site location'),
      'Inspector Email:',
      cleanVal(survey.conducted_by_email, 'Not provided'),
    ],
  ];

  renderInfoCard(locationRows);
  curY += 8;

  // ── Section C: Survey Findings, Scope & Observations ───────────────────────
  // Collect populated technical findings & notes to only show needed data
  const observationsList: Array<{ title: string; text: string }> = [];
  if (survey.site_conditions && survey.site_conditions.trim()) {
    observationsList.push({ title: 'Site Conditions:', text: survey.site_conditions.trim() });
  }
  if (survey.measurements && survey.measurements.trim()) {
    observationsList.push({ title: 'Measurements & Specs:', text: survey.measurements.trim() });
  }
  if (survey.material_requirements && survey.material_requirements.trim()) {
    observationsList.push({ title: 'Material Requirements:', text: survey.material_requirements.trim() });
  }
  if (survey.labour_requirements && survey.labour_requirements.trim()) {
    observationsList.push({ title: 'Labour Requirements:', text: survey.labour_requirements.trim() });
  }
  if (survey.observations && survey.observations.trim()) {
    observationsList.push({ title: 'Field Observations:', text: survey.observations.trim() });
  }
  if (survey.comments && survey.comments.trim()) {
    observationsList.push({ title: 'Inspector Comments:', text: survey.comments.trim() });
  }
  if (survey.remarks && survey.remarks.trim()) {
    observationsList.push({ title: 'Management Remarks:', text: survey.remarks.trim() });
  }

  // Only render Section C if there are observations/notes
  if (observationsList.length > 0) {
    renderSectionHeader('Section C — Survey Findings, Scope & Technical Notes', 'C');

    // Build 2-column paired rows exactly matching Section A & Section B UI table design
    const observationRows: Array<[string, string, string, string]> = [];
    for (let i = 0; i < observationsList.length; i += 2) {
      const col1 = observationsList[i];
      const col2 = observationsList[i + 1];
      observationRows.push([
        col1.title,
        col1.text,
        col2 ? col2.title : '',
        col2 ? col2.text : '',
      ]);
    }

    renderInfoCard(observationRows);
    curY += 16; // Dedicated, noticeable clean space between Section C and Section D
  }

  // ── Section D: Photo Gallery & Site Evidence ──────────────────────────────
  const photos = survey.photos || [];
  if (photos.length > 0) {
    if (photos.length === 1) {
      // Single photo: centered on page with responsive size
      const singlePhoto = photos[0];
      const cardWidth = Math.min(contentWidth, 420); // clean ~420pt centered card
      const cardHeight = 195;
      const cardX = marginLeft + (contentWidth - cardWidth) / 2;

      // Group Section D header + photo card together so the header is never orphaned at bottom of page
      ensureSpace(cardHeight + 28);
      renderSectionHeader(`Section D — Site Survey Photos & Visual Evidence (1)`, 'D');

      const cardY = curY;

      // Card frame
      doc
        .roundedRect(cardX, cardY, cardWidth, cardHeight, 4)
        .fillAndStroke('#ffffff', colors.cardBorder);

      // Header strip
      doc.rect(cardX, cardY, cardWidth, 18).fill('#f1f5f9');
      doc
        .fillColor(colors.textSecondary)
        .font('Helvetica-Bold')
        .fontSize(8)
        .text(`Photo #1: ${cleanVal(singlePhoto.photo_name, 'Site Capture')}`, cardX + 8, cardY + 4, {
          width: cardWidth - 16,
          ellipsis: true,
          align: 'center',
        });

      // Image Area (Centered & responsive: 400 x 135)
      const imgBoxW = cardWidth - 20;
      const imgBoxH = 135;
      const imgBoxX = cardX + 10;
      const imgBoxY = cardY + 23;

      let imageRendered = false;
      if (singlePhoto.file_path) {
        const cleanPath = singlePhoto.file_path.startsWith('/') ? singlePhoto.file_path.slice(1) : singlePhoto.file_path;
        const fullPath = path.join(process.cwd(), cleanPath);

        if (fs.existsSync(fullPath)) {
          try {
            doc.image(fullPath, imgBoxX, imgBoxY, {
              fit: [imgBoxW, imgBoxH],
              align: 'center',
              valign: 'center',
            });
            imageRendered = true;
          } catch (err) {
            imageRendered = false;
          }
        }
      }

      if (!imageRendered) {
        doc.rect(imgBoxX, imgBoxY, imgBoxW, imgBoxH).fill('#f8fafc');
        doc
          .fillColor(colors.textMuted)
          .font('Helvetica-Oblique')
          .fontSize(8.5)
          .text('[Image file preview not available on server]', imgBoxX, imgBoxY + imgBoxH / 2 - 5, {
            width: imgBoxW,
            align: 'center',
          });
      }

      // Caption & Discipline footer (centered)
      const captionText = singlePhoto.caption ? singlePhoto.caption : 'No caption provided';
      doc
        .fillColor(colors.textPrimary)
        .font('Helvetica')
        .fontSize(8)
        .text(`Caption: ${captionText}`, cardX + 10, cardY + 162, {
          width: cardWidth - 20,
          ellipsis: true,
          align: 'center',
        });

      let discNames = 'Discipline: General / None';
      if (singlePhoto.disciplines && singlePhoto.disciplines.length > 0) {
        discNames = `Discipline: ${singlePhoto.disciplines.map((d: any) => d.name).join(', ')}`;
      }
      doc
        .fillColor(colors.textMuted)
        .font('Helvetica')
        .fontSize(7.5)
        .text(discNames, cardX + 10, cardY + 176, {
          width: cardWidth - 20,
          ellipsis: true,
          align: 'center',
        });

      curY = cardY + cardHeight;
      curY += 10;
    } else {
      // Multiple photos (2-column balanced grid with enlarged image height)
      ensureSpace(210);
      renderSectionHeader(`Section D — Site Survey Photos & Visual Evidence (${photos.length})`, 'D');

      const photoBoxWidth = (contentWidth - 14) / 2; // ~250 pt
      const photoBoxHeight = 180;

      for (let i = 0; i < photos.length; i += 2) {
        ensureSpace(photoBoxHeight + 14);
        const rowY = curY;

        for (let j = 0; j < 2; j++) {
          const photoIndex = i + j;
          if (photoIndex >= photos.length) break;

          const photo = photos[photoIndex];
          const cardX = marginLeft + j * (photoBoxWidth + 14);

          // Frame
          doc
            .roundedRect(cardX, rowY, photoBoxWidth, photoBoxHeight, 4)
            .fillAndStroke('#ffffff', colors.cardBorder);

          // Header strip on photo card
          doc.rect(cardX, rowY, photoBoxWidth, 16).fill('#f1f5f9');
          doc
            .fillColor(colors.textSecondary)
            .font('Helvetica-Bold')
            .fontSize(7.5)
            .text(`Photo #${photoIndex + 1}: ${cleanVal(photo.photo_name, 'Site Capture')}`, cardX + 6, rowY + 4, {
              width: photoBoxWidth - 12,
              ellipsis: true,
            });

          // Resolve Image on disk (centered & responsive)
          let imageRendered = false;
          if (photo.file_path) {
            const cleanPath = photo.file_path.startsWith('/') ? photo.file_path.slice(1) : photo.file_path;
            const fullPath = path.join(process.cwd(), cleanPath);

            if (fs.existsSync(fullPath)) {
              try {
                doc.image(fullPath, cardX + 8, rowY + 22, {
                  fit: [photoBoxWidth - 16, 120],
                  align: 'center',
                  valign: 'center',
                });
                imageRendered = true;
              } catch (err) {
                imageRendered = false;
              }
            }
          }

          if (!imageRendered) {
            // Placeholder illustration box
            doc.rect(cardX + 8, rowY + 22, photoBoxWidth - 16, 120).fill('#f8fafc');
            doc
              .fillColor(colors.textMuted)
              .font('Helvetica-Oblique')
              .fontSize(8)
              .text('[Image file preview not available on server]', cardX + 12, rowY + 75, {
                width: photoBoxWidth - 24,
                align: 'center',
              });
          }

          // Caption & Discipline footer
          const captionText = photo.caption ? photo.caption : 'No caption provided';
          doc
            .fillColor(colors.textPrimary)
            .font('Helvetica')
            .fontSize(7.5)
            .text(`Caption: ${captionText}`, cardX + 8, rowY + 148, {
              width: photoBoxWidth - 16,
              ellipsis: true,
            });

          let discNames = 'Discipline: General / None';
          if (photo.disciplines && photo.disciplines.length > 0) {
            discNames = `Discipline: ${photo.disciplines.map((d: any) => d.name).join(', ')}`;
          }
          doc
            .fillColor(colors.textMuted)
            .font('Helvetica')
            .fontSize(7)
            .text(discNames, cardX + 8, rowY + 162, {
              width: photoBoxWidth - 16,
              ellipsis: true,
            });
        }

        curY = rowY + photoBoxHeight + 12;
      }
    }
  }

  // ── Section E: Sign-Off & Verification Block ──────────────────────────────
  ensureSpace(110);
  renderSectionHeader('Section E — Sign-Off & Approvals', 'E');

  const signBoxWidth = (contentWidth - 16) / 2;
  const signBoxHeight = 85;
  const signY = curY;

  // Box 1: Conducted by
  doc.roundedRect(marginLeft, signY, signBoxWidth, signBoxHeight, 4).fillAndStroke(colors.bgLight, colors.cardBorder);
  doc.fillColor(colors.primaryDark).font('Helvetica-Bold').fontSize(8.5).text('Conducted & Inspected By:', marginLeft + 10, signY + 8);
  doc.fillColor(colors.textPrimary).font('Helvetica').fontSize(8).text(`Name: ${cleanVal(survey.conducted_by_name, 'System Administrator')}`, marginLeft + 10, signY + 24);
  doc.fillColor(colors.textMuted).font('Helvetica').fontSize(8).text(`Date: ${surveyDateFormatted}`, marginLeft + 10, signY + 38);
  doc.moveTo(marginLeft + 10, signY + 68).lineTo(marginLeft + signBoxWidth - 10, signY + 68).strokeColor(colors.cardBorder).stroke();
  doc.fillColor(colors.textMuted).font('Helvetica-Oblique').fontSize(7.5).text('Inspector Signature & Stamp', marginLeft + 10, signY + 71, { align: 'center', width: signBoxWidth - 20 });

  // Box 2: Verified / Approved by
  const box2X = marginLeft + signBoxWidth + 16;
  doc.roundedRect(box2X, signY, signBoxWidth, signBoxHeight, 4).fillAndStroke(colors.bgLight, colors.cardBorder);
  doc.fillColor(colors.primaryDark).font('Helvetica-Bold').fontSize(8.5).text('Verified & Approved By:', box2X + 10, signY + 8);
  const approverStatusText = rawStatus === 'verified' ? 'Approved / Verified' : 'Pending Verification';
  doc.fillColor(colors.textPrimary).font('Helvetica').fontSize(8).text(`Status: ${approverStatusText}`, box2X + 10, signY + 24);
  doc.fillColor(colors.textMuted).font('Helvetica').fontSize(8).text(`Approval Date: ${rawStatus === 'verified' ? surveyDateFormatted : '—'}`, box2X + 10, signY + 38);
  doc.moveTo(box2X + 10, signY + 68).lineTo(box2X + signBoxWidth - 10, signY + 68).strokeColor(colors.cardBorder).stroke();
  doc.fillColor(colors.textMuted).font('Helvetica-Oblique').fontSize(7.5).text('Authorized Management Signature', box2X + 10, signY + 71, { align: 'center', width: signBoxWidth - 20 });

  curY = signY + signBoxHeight + 15;


  // ── Global Header & Footer Across All Pages (Dynamic Page X of Y) ─────────
  const pageRange = doc.bufferedPageRange();
  const totalPages = pageRange.count;
  const printTimestamp = new Date().toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  for (let i = startPageIndex; i < totalPages; i++) {
    doc.switchToPage(i);

    const surveyPageNum = i - startPageIndex + 1;
    const surveyPageCount = totalPages - startPageIndex;

    // If continuation page (Page 2+ of survey), render compact running header
    if (surveyPageNum > 1) {
      doc.rect(0, 0, pageWidth, 4).fill(colors.primary);

      doc.fillColor(colors.textMuted).font('Helvetica-Bold').fontSize(8);
      doc.text('PMS Company Ltd. — SITE SURVEY REPORT', marginLeft, 14, { width: 300, lineBreak: false });

      doc.font('Helvetica').fontSize(8);
      doc.text(`Ref: ${surveyCodeStr} | Project: ${survey.project_name || 'General'}`, marginLeft, 14, {
        width: contentWidth,
        align: 'right',
        lineBreak: false,
      });

      doc.moveTo(marginLeft, 26).lineTo(marginLeft + contentWidth, 26).strokeColor(colors.cardBorder).stroke();
    }

    // Running Footer on every page of survey
    const footerTop = pageHeight - 28;

    // Temporarily zero out bottom margin so drawing the footer never triggers auto-pagination
    const prevBottomMargin = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    // Divider line
    doc.moveTo(marginLeft, footerTop).lineTo(marginLeft + contentWidth, footerTop).strokeColor(colors.cardBorder).stroke();

    // Footer Left: Company & Confidentiality
    doc
      .fillColor(colors.textMuted)
      .font('Helvetica')
      .fontSize(7.5)
      .text('PMS Company Ltd.  |  Confidential  |  Generated by PMS ERP', marginLeft, footerTop + 6, {
        lineBreak: false,
      });

    // Footer Center: Generated Timestamp
    doc
      .fillColor(colors.textMuted)
      .font('Helvetica')
      .fontSize(7.5)
      .text(`Generated: ${printTimestamp}`, marginLeft, footerTop + 6, {
        width: contentWidth,
        align: 'center',
        lineBreak: false,
      });

    // Footer Right: Dynamic Pagination (Page X of Y or Survey Page X of Y)
    const pageLabel = startPageIndex > 0 ? `Survey Page ${surveyPageNum} of ${surveyPageCount}` : `Page ${surveyPageNum} of ${surveyPageCount}`;
    doc
      .fillColor(colors.primaryDark)
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(pageLabel, marginLeft, footerTop + 6, {
        width: contentWidth,
        align: 'right',
        lineBreak: false,
      });

    // Restore bottom margin
    doc.page.margins.bottom = prevBottomMargin;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PHOTOGRAPHIC REPORT RENDERER (Matches Reference Document PLN-03-F04)
// ─────────────────────────────────────────────────────────────────────────────

export const generateInvoicePDFBuffer = async (invoice: InvoiceRow): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 35, bottom: 20, left: 40, right: 40 },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    renderInvoiceContent(doc, invoice);
    doc.end();
  });
};

export const generateSiteSurveyPDFBuffer = async (survey: any): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 25, bottom: 25, left: 25, right: 25 },
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    renderPhotographicReport(doc, survey);
    doc.end();
  });
};

export const generatePhotographicReportPDF = (survey: any, res: Response) => {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 25, bottom: 25, left: 25, right: 25 },
    bufferPages: true,
  });

  const filename = `Photographic-Report-${survey.report_number || survey.survey_code || 'Report'}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  renderPhotographicReport(doc, survey);
  doc.end();
};

export function renderPhotographicReport(doc: any, survey: any) {
  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 25;
  const frameWidth = pageWidth - margin * 2;   // 545.28 pt
  const frameHeight = pageHeight - margin * 2; // 791.89 pt
  const footerHeight = 45;

  const formatDateStr = (rawDate: any): string => {
    if (!rawDate) return '15/06/2026';
    try {
      const d = new Date(rawDate);
      if (isNaN(d.getTime())) return String(rawDate);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    } catch {
      return String(rawDate);
    }
  };

  const drawDocumentFooter = (pageIdx: number, totalPages: number) => {
    const footerY = pageHeight - margin - footerHeight;

    // Divider line
    doc.rect(margin, footerY, frameWidth, 0.75).fill('#0f172a');

    const col1W = 140;
    const col2W = 100;
    const col3W = 110;
    const col4W = 195;

    // Row 1: Metadata
    doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5);
    doc.text(`Doc.No: ${survey.document_number || 'PLN-03-F04'}`, margin + 8, footerY + 8);
    doc.text(`Rev. No: ${survey.revision_number || 'R1'}`, margin + col1W + 8, footerY + 8);

    doc.font('Helvetica-Bold').fontSize(8.5).text('Prepared By', margin + col1W + col2W + col3W - 35, footerY + 8);
    doc.fillColor('#1e40af').fontSize(11).text('PLANEDGE', margin + col1W + col2W + col3W + 35, footerY + 6);
    doc.fillColor('#64748b').fontSize(6.5).font('Helvetica-Oblique').text('We Build Better', margin + col1W + col2W + col3W + 36, footerY + 18);

    // Row 2: Title & Date & Page
    doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5);
    doc.text('Title : Photographic Report', margin + 8, footerY + 22);
    doc.text(`${formatDateStr(survey.survey_date || survey.period_to)}`, margin + col1W + 8, footerY + 22);
    doc.text(`Page ${pageIdx + 1} of ${totalPages}`, margin + col1W + col2W + 20, footerY + 22);
  };

  const photos: any[] = survey.photos || [];

  // ═════════════════════════════════════════════════════════════════════════════
  // PAGE 1: COVER PAGE
  // ═════════════════════════════════════════════════════════════════════════════
  // Outer Border Frame
  doc.rect(margin, margin, frameWidth, frameHeight).strokeColor('#0f172a').lineWidth(1).stroke();

  // Top Title Bar
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(16)
    .text('PHOTOGRAPHIC REPORT', margin, margin + 14, { width: frameWidth, align: 'center', characterSpacing: 0.5 });

  doc.rect(margin, margin + 36, frameWidth, 0.75).fill('#0f172a');

  // Metadata Table Box
  const metaY = margin + 44;
  const metaLineH = 15;
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a');
  doc.text('Project Name', margin + 12, metaY);
  doc.text('Project Code', margin + 12, metaY + metaLineH);
  doc.text('Period From', margin + 12, metaY + metaLineH * 2);
  doc.text('Photographic Report No', margin + 12, metaY + metaLineH * 3);

  doc.font('Helvetica').fontSize(9).fillColor('#1e293b');
  doc.text(`: ${survey.project_name || '24 Wallstreet'}`, margin + 140, metaY);
  doc.text(`: ${survey.project_code || 'PL1348'}`, margin + 140, metaY + metaLineH);
  const pFrom = formatDateStr(survey.period_from || '2026-06-01');
  const pTo = formatDateStr(survey.period_to || '2026-06-15');
  doc.text(`: ${pFrom}    To    ${pTo}`, margin + 140, metaY + metaLineH * 2);
  doc.text(`: ${survey.report_number || survey.survey_code || 'PL1348PR55'}`, margin + 140, metaY + metaLineH * 3);

  // Gray Sub-Header Bar
  const subBarY = metaY + metaLineH * 4 + 8;
  doc.rect(margin, subBarY, frameWidth, 24).fill('#e2e8f0');
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(13)
    .text(survey.project_name || '24 Wallstreet', margin, subBarY + 6, { width: frameWidth, align: 'center' });

  // Center Visual (Cover Photo / Main Elevation)
  const coverImgBoxY = subBarY + 30;
  const coverImgBoxH = 430;
  let coverRendered = false;

  // Check for cover image path or first photo
  const candidateCover = survey.cover_image_path || (photos.length > 0 ? photos[0].file_path : null);
  if (candidateCover) {
    const cleanPath = candidateCover.startsWith('/') ? candidateCover.slice(1) : candidateCover;
    const fullPath = path.join(process.cwd(), cleanPath);
    if (fs.existsSync(fullPath)) {
      try {
        doc.image(fullPath, margin + 15, coverImgBoxY, {
          fit: [frameWidth - 30, coverImgBoxH],
          align: 'center',
          valign: 'center',
        });
        coverRendered = true;
      } catch (e) {
        coverRendered = false;
      }
    }
  }

  if (!coverRendered) {
    doc.rect(margin + 15, coverImgBoxY, frameWidth - 30, coverImgBoxH).fill('#f1f5f9');
    doc
      .fillColor('#64748b')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('[Cover Visual — 3D Elevation / Project Render]', margin, coverImgBoxY + coverImgBoxH / 2 - 10, {
        width: frameWidth,
        align: 'center',
      });
  }

  // Signatory Hierarchy Table (3 Columns)
  const sigTableY = coverImgBoxY + coverImgBoxH + 12;
  const sigTableH = 65;
  const colW = frameWidth / 3;

  doc.rect(margin, sigTableY, frameWidth, sigTableH).strokeColor('#0f172a').lineWidth(0.75).stroke();
  doc.rect(margin + colW, sigTableY, 0.75, sigTableH).fill('#0f172a');
  doc.rect(margin + colW * 2, sigTableY, 0.75, sigTableH).fill('#0f172a');

  // Signatory 1
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
  doc.text('Prepared By:', margin, sigTableY + 8, { width: colW, align: 'center' });
  doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
  doc.text(survey.prepared_by_name || survey.conducted_by_name || 'Senior Er./ Site Er.', margin, sigTableY + 26, { width: colW, align: 'center' });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
  doc.text('Senior Er./ Site Er.', margin, sigTableY + 44, { width: colW, align: 'center' });

  // Signatory 2
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
  doc.text('Verified By:', margin + colW, sigTableY + 8, { width: colW, align: 'center' });
  doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
  doc.text(survey.verified_by_name || 'Prashant Jadhav', margin + colW, sigTableY + 26, { width: colW, align: 'center' });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
  doc.text('Project Manager', margin + colW, sigTableY + 44, { width: colW, align: 'center' });

  // Signatory 3
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
  doc.text('Endorsed By:', margin + colW * 2, sigTableY + 8, { width: colW, align: 'center' });
  doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b');
  doc.text(survey.endorsed_by_name || 'Sagar Patil', margin + colW * 2, sigTableY + 26, { width: colW, align: 'center' });
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0f172a');
  doc.text('AGM/GM', margin + colW * 2, sigTableY + 44, { width: colW, align: 'center' });

  // ═════════════════════════════════════════════════════════════════════════════
  // SUBSEQUENT PAGES: 2 PHOTOS PER PAGE (Numbered with Caption Bar)
  // ═════════════════════════════════════════════════════════════════════════════
  const photoCardH = 345;
  const photoGap = 16;
  const photoMarginTop = margin + 12;

  for (let i = 0; i < photos.length; i += 2) {
    doc.addPage();

    // Outer Border Frame
    doc.rect(margin, margin, frameWidth, frameHeight).strokeColor('#0f172a').lineWidth(1).stroke();

    // Slot 1
    const p1 = photos[i];
    const slot1Y = photoMarginTop;
    renderPhotoSlot(doc, p1, i + 1, margin + 10, slot1Y, frameWidth - 20, photoCardH);

    // Slot 2 (if present)
    if (i + 1 < photos.length) {
      const p2 = photos[i + 1];
      const slot2Y = slot1Y + photoCardH + photoGap;
      renderPhotoSlot(doc, p2, i + 2, margin + 10, slot2Y, frameWidth - 20, photoCardH);
    }
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // GLOBAL FOOTER (Page X of Y on all pages via bufferPages)
  // ═════════════════════════════════════════════════════════════════════════════
  const range = doc.bufferedPageRange();
  for (let pIdx = 0; pIdx < range.count; pIdx++) {
    doc.switchToPage(pIdx);
    drawDocumentFooter(pIdx, range.count);
  }
}

function renderPhotoSlot(
  doc: any,
  photo: any,
  seqNumber: number,
  x: number,
  y: number,
  width: number,
  height: number
) {
  // Border around the photo card
  doc.rect(x, y, width, height).strokeColor('#94a3b8').lineWidth(0.75).stroke();

  // Top Caption Bar
  const captionBarH = 22;
  const numBoxW = 24;

  // Number Box
  doc.rect(x, y, numBoxW, captionBarH).strokeColor('#94a3b8').lineWidth(0.75).stroke();
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(9)
    .text(String(seqNumber), x, y + 6, { width: numBoxW, align: 'center' });

  // Caption Text
  const captionStr = photo.caption || photo.photo_name || `Site Photo #${seqNumber}`;
  doc.rect(x + numBoxW, y, width - numBoxW, captionBarH).strokeColor('#94a3b8').lineWidth(0.75).stroke();
  doc
    .fillColor('#0f172a')
    .font('Helvetica-Bold')
    .fontSize(8.5)
    .text(captionStr, x + numBoxW + 8, y + 6, { width: width - numBoxW - 16, ellipsis: true });

  // Image Frame
  const imgBoxX = x + 4;
  const imgBoxY = y + captionBarH + 4;
  const imgBoxW = width - 8;
  const imgBoxH = height - captionBarH - 8;

  let imgRendered = false;
  if (photo.file_path) {
    const cleanPath = photo.file_path.startsWith('/') ? photo.file_path.slice(1) : photo.file_path;
    const fullPath = path.join(process.cwd(), cleanPath);
    if (fs.existsSync(fullPath)) {
      try {
        doc.image(fullPath, imgBoxX, imgBoxY, {
          fit: [imgBoxW, imgBoxH],
          align: 'center',
          valign: 'center',
        });
        imgRendered = true;
      } catch (e) {
        imgRendered = false;
      }
    }
  }

  if (!imgRendered) {
    doc.rect(imgBoxX, imgBoxY, imgBoxW, imgBoxH).fill('#f8fafc');
    doc
      .fillColor('#94a3b8')
      .font('Helvetica')
      .fontSize(9)
      .text('[Image file preview not available on server]', imgBoxX, imgBoxY + imgBoxH / 2 - 8, {
        width: imgBoxW,
        align: 'center',
      });
  }
}

