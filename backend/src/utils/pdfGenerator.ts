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

  // ── Discipline-Wise Consolidated Billing Summary Table ───────────────────────────
  let tableTop = 205;
  doc.rect(40, tableTop, 515, 18).fill('#1e3a8a');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(7.5)
    .text('#', 48, tableTop + 5, { width: 25 })
    .text('Discipline Name / Scope Description', 78, tableTop + 5, { width: 345 })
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
        .text('Discipline Name / Scope Description', 78, tableTop + 5, { width: 345 })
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
  const grossSubtotal = Number((invoice as any).gross_amount || invoice.subtotal_amount || 0);
  const discountAmt = Number((invoice as any).discount_amount || 0);
  const discountPct = Number((invoice as any).discount_percentage || 0);
  const taxableSubtotal = Number((invoice as any).taxable_amount || Math.max(0, grossSubtotal - discountAmt));
  const subtotal = taxableSubtotal;
  const taxAmount = Number(invoice.tax_amount || 0);
  const totalAmount = Number(invoice.total_amount || (subtotal + taxAmount));
  const paidAmt = Number((invoice as any).paid_amount || 0);
  const balanceDue = Math.max(0, totalAmount - paidAmt);
  const wordsStr = numberToIndianWords(totalAmount);

  // Left Box: Words, Bank Details, Remittance Terms
  const summaryBoxHeight = 115;
  doc.rect(40, rowY, 305, summaryBoxHeight).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor('#1e3a8a').font('Helvetica-Bold').fontSize(7.5).text('AMOUNT IN WORDS', 48, rowY + 6);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text(wordsStr, 48, rowY + 17, { width: 290 });

  doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
    .text('Bank Remittance Details:', 48, rowY + 38)
    .text(`Bank: ${(invoice as any).bank_name || 'HDFC Bank Ltd.'} | A/c No: ${(invoice as any).bank_account || '50200098765432'}`, 48, rowY + 48)
    .text(`IFSC: ${(invoice as any).bank_ifsc || 'HDFC0000123'} | Branch: ${(invoice as any).bank_branch || 'Industrial Finance Branch'}`, 48, rowY + 58)
    .text(`Beneficiary: ${compName}`, 48, rowY + 68)
    .text(`Payment Terms: Net 30 days. Please quote Invoice #${invoice.invoice_number} on remittance advice.`, 48, rowY + 79, { width: 290 });

  // Right Box: Consolidated Calculation Summary
  doc.rect(355, rowY, 200, summaryBoxHeight).fillAndStroke('#ffffff', '#cbd5e1');
  let sumY = rowY + 5;

  if (discountAmt > 0) {
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569')
      .text('Gross Amount:', 363, sumY)
      .text(`${currencySymbol} ${grossSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;

    doc.font('Helvetica').fontSize(7.2).fillColor('#dc2626')
      .text(`Less: Discount (${discountPct > 0 ? `${discountPct}%` : 'Fixed'}):`, 363, sumY)
      .text(`- ${currencySymbol} ${discountAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;

    doc.font('Helvetica-Bold').fontSize(7.2).fillColor('#0f172a')
      .text('Taxable Subtotal:', 363, sumY)
      .text(`${currencySymbol} ${taxableSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  } else {
    doc.font('Helvetica').fontSize(7.5).fillColor('#475569')
      .text('Discipline Subtotal:', 363, sumY)
      .text(`${currencySymbol} ${taxableSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 11.5;
  }

  const cgst = Number(invoice.cgst_amount || 0);
  const sgst = Number(invoice.sgst_amount || 0);
  const igst = Number(invoice.igst_amount || 0);
  const foreignTax = Number((invoice as any).foreign_tax_amount || 0);

  if (cgst > 0 && sgst === 0) {
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569').text(`CGST:`, 363, sumY)
      .text(`${currencySymbol} ${cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  } else if (cgst > 0 || sgst > 0) {
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569').text(`CGST:`, 363, sumY)
      .text(`${currencySymbol} ${cgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569').text(`SGST:`, 363, sumY)
      .text(`${currencySymbol} ${sgst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  } else if (igst > 0) {
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569').text(`IGST:`, 363, sumY)
      .text(`${currencySymbol} ${igst.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  } else if (foreignTax > 0 || taxAmount > 0) {
    const taxLabel = (invoice as any).tax_name || `Tax (${(invoice as any).tax_rate || (invoice as any).tax_percentage || 0}%)`;
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569').text(`${taxLabel}:`, 363, sumY, { width: 75, ellipsis: true })
      .text(`${currencySymbol} ${(foreignTax || taxAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  }

  if (paidAmt > 0) {
    doc.font('Helvetica').fontSize(7.2).fillColor('#10b981').text('Previous Payments:', 363, sumY)
      .text(`- ${currencySymbol} ${paidAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  }

  // Grand Total Highlighted Box
  doc.rect(355, rowY + 85, 200, 30).fill('#1e3a8a');
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff')
    .text(paidAmt > 0 ? 'BALANCE DUE:' : 'GRAND TOTAL:', 363, rowY + 95)
    .text(`${currencySymbol} ${(paidAmt > 0 ? balanceDue : totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, rowY + 95, { width: 108, align: 'right' });

  rowY += summaryBoxHeight + 12;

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
  const doc = new PDFDocument({ bufferPages: true, margin: 40 });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Quotation-${quotation.quotation_code}.pdf"`);
  doc.pipe(res);

  renderQuotationContent(doc, quotation);
  doc.end();
};

export const generateQuotationPDFBuffer = async (quotation: any): Promise<Buffer> => {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ bufferPages: true, margin: 40 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));
    renderQuotationContent(doc, quotation);
    doc.end();
  });
};

export const renderQuotationContent = (doc: PDFKit.PDFDocument, quotation: any) => {
  const qType: 'labour' | 'materials' | 'discipline' | 'combined' = quotation.quotation_type || 'discipline';
  const rawCurSym = quotation.currency_symbol || quotation.currency_code || 'INR';
  const curSym = rawCurSym === '₹' ? 'Rs.' : rawCurSym;
  const disciplines = quotation.disciplines || [];

  // ═══════════════════════════════════════════════════════════════════════════
  // A. LABOUR QUOTATION (Existing Original Process & Format)
  // ═══════════════════════════════════════════════════════════════════════════
  if (qType === 'labour') {
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#1e3a8a').text('OFFICIAL LABOUR QUOTATION', { align: 'right' }).moveDown();

    doc.fontSize(10).font('Helvetica').fillColor('#000000')
      .text('PMS Construction & Engineering Ltd.', 50, 50)
      .text('Project Management & Labour Contracting Division', 50, 65)
      .text(`Date: ${new Date(quotation.quotation_date).toLocaleDateString()}`, 50, 80)
      .moveDown();

    const detailsTop = 110;
    doc.font('Helvetica-Bold').text('Quotation Details', 50, detailsTop);
    doc.font('Helvetica')
      .text(`Quotation Code: ${quotation.quotation_code}`, 50, detailsTop + 15)
      .text(`Revision No: ${quotation.revision_number || 1}`, 50, detailsTop + 30)
      .text(`Scope: LABOUR CONTRACT`, 50, detailsTop + 45)
      .text(`Status: ${(quotation.status || 'draft').toUpperCase()}`, 50, detailsTop + 60);

    doc.font('Helvetica-Bold').text('Client & Site', 300, detailsTop);
    doc.font('Helvetica')
      .text(`Customer: ${quotation.customer_name || 'N/A'}`, 300, detailsTop + 15)
      .text(`Project: ${quotation.project_name || 'General Project'}`, 300, detailsTop + 30)
      .text(`Contact: ${quotation.contact_person || 'N/A'}`, 300, detailsTop + 45)
      .text(`Site: ${quotation.project_address || quotation.customer_address || 'N/A'}`, 300, detailsTop + 60);

    let tableTop = 200;
    doc.rect(50, tableTop, 500, 20).fill('#1e3a8a').stroke();
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5)
      .text('#', 55, tableTop + 5, { width: 25 })
      .text('WBS Task / Labour Role', 85, tableTop + 5, { width: 220 })
      .text('Type', 310, tableTop + 5, { width: 60 })
      .text('Hours', 375, tableTop + 5, { width: 45, align: 'right' })
      .text('Rate/hr', 425, tableTop + 5, { width: 55, align: 'right' })
      .text(`Amount (${curSym})`, 485, tableTop + 5, { width: 60, align: 'right' });

    let itemTop = tableTop + 24;
    doc.fillColor('#000000').font('Helvetica').fontSize(8.5);
    let rowIdx = 1;

    for (const d of disciplines) {
      const labours = d.labours && d.labours.length > 0 ? d.labours : [{ labour_name: d.discipline_name || 'Labour Task', labour_type: 'Direct', hours: d.labour_hours || d.quantity || 1, rate: d.labour_rate || d.rate || 0, amount: d.amount || 0 }];
      for (const l of labours) {
        if (itemTop > 680) { doc.addPage(); itemTop = 50; }
        doc.text(String(rowIdx++), 55, itemTop, { width: 25 });
        doc.text(`${d.discipline_name}: ${l.labour_name || l.role || 'Skilled Labour'}`, 85, itemTop, { width: 220, ellipsis: true });
        doc.text(l.labour_type || 'Direct', 310, itemTop, { width: 60 });
        doc.text(String(l.hours || 0), 375, itemTop, { width: 45, align: 'right' });
        doc.text(Number(l.rate || 0).toFixed(2), 425, itemTop, { width: 55, align: 'right' });
        doc.text(Number(l.amount || 0).toFixed(2), 485, itemTop, { width: 60, align: 'right' });
        itemTop += 16;
      }
    }

    let currentY = itemTop + 15;
    doc.moveTo(300, currentY).lineTo(550, currentY).strokeColor('#cbd5e1').stroke();
    currentY += 8;

    doc.font('Helvetica-Bold').text('Labour Subtotal:', 300, currentY);
    doc.font('Helvetica').text(`${curSym} ${Number(quotation.subtotal_amount || 0).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });
    currentY += 16;

    if (Number(quotation.discount_amount || 0) > 0) {
      doc.font('Helvetica').text('Discount:', 300, currentY);
      doc.text(`- ${curSym} ${Number(quotation.discount_amount).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });
      currentY += 16;
    }

    doc.font('Helvetica').text(`Tax (${Number(quotation.tax_percentage || 0)}%):`, 300, currentY);
    doc.text(`${curSym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });
    currentY += 16;

    doc.moveTo(300, currentY).lineTo(550, currentY).strokeColor('#000000').stroke();
    currentY += 6;
    doc.font('Helvetica-Bold').fontSize(10).text('Grand Total:', 300, currentY);
    doc.text(`${curSym} ${Number(quotation.total_amount || 0).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });

    currentY += 30;
    doc.moveTo(380, currentY).lineTo(530, currentY).strokeColor('#94a3b8').stroke();
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', 380, currentY + 5, { width: 150, align: 'center' });

    doc.end();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // B. MATERIALS QUOTATION (Existing Original Process & Format)
  // ═══════════════════════════════════════════════════════════════════════════
  if (qType === 'materials') {
    doc.fontSize(18).font('Helvetica-Bold').fillColor('#0f766e').text('OFFICIAL MATERIALS QUOTATION', { align: 'right' }).moveDown();

    doc.fontSize(10).font('Helvetica').fillColor('#000000')
      .text('PMS Construction & Engineering Ltd.', 50, 50)
      .text('Materials Supply & Procurement Division', 50, 65)
      .text(`Date: ${new Date(quotation.quotation_date).toLocaleDateString()}`, 50, 80)
      .moveDown();

    const detailsTop = 110;
    doc.font('Helvetica-Bold').text('Quotation Details', 50, detailsTop);
    doc.font('Helvetica')
      .text(`Quotation Code: ${quotation.quotation_code}`, 50, detailsTop + 15)
      .text(`Revision No: ${quotation.revision_number || 1}`, 50, detailsTop + 30)
      .text(`Scope: MATERIALS SUPPLY`, 50, detailsTop + 45)
      .text(`Status: ${(quotation.status || 'draft').toUpperCase()}`, 50, detailsTop + 60);

    doc.font('Helvetica-Bold').text('Client & Project', 300, detailsTop);
    doc.font('Helvetica')
      .text(`Customer: ${quotation.customer_name || 'N/A'}`, 300, detailsTop + 15)
      .text(`Project: ${quotation.project_name || 'General Project'}`, 300, detailsTop + 30)
      .text(`Contact: ${quotation.contact_person || 'N/A'}`, 300, detailsTop + 45)
      .text(`Delivery Site: ${quotation.project_address || quotation.customer_address || 'N/A'}`, 300, detailsTop + 60);

    let tableTop = 200;
    doc.rect(50, tableTop, 500, 20).fill('#0f766e').stroke();
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5)
      .text('#', 55, tableTop + 5, { width: 25 })
      .text('Material Name & Specifications', 85, tableTop + 5, { width: 230 })
      .text('Quantity', 320, tableTop + 5, { width: 55, align: 'right' })
      .text('Unit', 380, tableTop + 5, { width: 45, align: 'right' })
      .text('Unit Rate', 430, tableTop + 5, { width: 55, align: 'right' })
      .text(`Amount (${curSym})`, 490, tableTop + 5, { width: 55, align: 'right' });

    let itemTop = tableTop + 24;
    doc.fillColor('#000000').font('Helvetica').fontSize(8.5);
    let rowIdx = 1;

    for (const d of disciplines) {
      const mats = d.materials && d.materials.length > 0 ? d.materials : [{ material_name: d.discipline_name || 'Material Item', quantity: d.material_quantity || d.quantity || 1, unit: d.unit || 'Nos', rate: d.material_rate || d.rate || 0, amount: d.amount || 0 }];
      for (const m of mats) {
        if (itemTop > 680) { doc.addPage(); itemTop = 50; }
        doc.text(String(rowIdx++), 55, itemTop, { width: 25 });
        doc.text(m.material_name || 'General Material', 85, itemTop, { width: 230, ellipsis: true });
        doc.text(String(m.quantity || 0), 320, itemTop, { width: 55, align: 'right' });
        doc.text(m.unit || d.unit || 'Nos', 380, itemTop, { width: 45, align: 'right' });
        doc.text(Number(m.rate || 0).toFixed(2), 430, itemTop, { width: 55, align: 'right' });
        doc.text(Number(m.amount || 0).toFixed(2), 490, itemTop, { width: 55, align: 'right' });
        itemTop += 16;
      }
    }

    let currentY = itemTop + 15;
    doc.moveTo(300, currentY).lineTo(550, currentY).strokeColor('#cbd5e1').stroke();
    currentY += 8;

    doc.font('Helvetica-Bold').text('Materials Subtotal:', 300, currentY);
    doc.font('Helvetica').text(`${curSym} ${Number(quotation.subtotal_amount || 0).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });
    currentY += 16;

    if (Number(quotation.discount_amount || 0) > 0) {
      doc.font('Helvetica').text('Discount:', 300, currentY);
      doc.text(`- ${curSym} ${Number(quotation.discount_amount).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });
      currentY += 16;
    }

    doc.font('Helvetica').text(`Tax (${Number(quotation.tax_percentage || 0)}%):`, 300, currentY);
    doc.text(`${curSym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });
    currentY += 16;

    doc.moveTo(300, currentY).lineTo(550, currentY).strokeColor('#000000').stroke();
    currentY += 6;
    doc.font('Helvetica-Bold').fontSize(10).text('Grand Total:', 300, currentY);
    doc.text(`${curSym} ${Number(quotation.total_amount || 0).toFixed(2)}`, 460, currentY, { width: 85, align: 'right' });

    currentY += 30;
    doc.moveTo(380, currentY).lineTo(530, currentY).strokeColor('#94a3b8').stroke();
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', 380, currentY + 5, { width: 150, align: 'center' });

    doc.end();
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // C. DISCIPLINE QUOTATION (Master-Driven Multi-Page Layout & Sections)
  // ═══════════════════════════════════════════════════════════════════════════
  const tplSnapshot = quotation.template_snapshot || {};
  const rawPageSettings = tplSnapshot.page_settings || quotation.page_settings || {};
  const pageSettings = typeof rawPageSettings === 'string' ? JSON.parse(rawPageSettings) : rawPageSettings;
  const accentColor = pageSettings.accentColor || '#0284c7';
  const designPreset = pageSettings.designPreset || quotation.layout_type || 'modern_geometric';

  const sectionsConfig: any[] = tplSnapshot.sections_config || quotation.sections_config || null;
  const footerNote = quotation.footer_note || tplSnapshot.footer_text || 'Thank you for your business!';
  let currentY = 42;

  // Render Functions
  const renderCompanyHeader = (secTitle?: string) => {
    doc.rect(50, currentY - 10, 500, 3).fill(accentColor);
    const headerTop = currentY;

    // Left Column: Company Details
    doc
      .fontSize(11)
      .font('Helvetica-Bold')
      .fillColor('#1e293b')
      .text('PMS Construction & Engineering Ltd.', 50, headerTop, { width: 270 })
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text('Turnkey Discipline Contracting Division', 50, headerTop + 14, { width: 270 })
      .text(`Date of Issue: ${new Date(quotation.quotation_date).toLocaleDateString('en-IN')}`, 50, headerTop + 26, { width: 270 });

    // Right Column: Title & Reference
    const formatTitle = quotation.format_template_name || tplSnapshot.template_name
      ? String(quotation.format_template_name || tplSnapshot.template_name).toUpperCase() 
      : 'DISCIPLINE WORK SCOPE';
    doc
      .fontSize(15)
      .font('Helvetica-Bold')
      .fillColor(accentColor)
      .text('QUOTATION', 330, headerTop, { width: 220, align: 'right' });

    doc
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .fillColor(accentColor)
      .text(formatTitle, 330, headerTop + 17, { width: 220, align: 'right' });

    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text(`Ref: ${quotation.quotation_code} | Rev: ${quotation.revision_number || 1}`, 330, headerTop + 29, { width: 220, align: 'right' });

    // Divider
    doc.moveTo(50, headerTop + 45).lineTo(550, headerTop + 45).strokeColor('#e2e8f0').lineWidth(0.8).stroke();
    currentY = headerTop + 53;
  };

  const renderMetaGrid = (styles?: any) => {
    const arrangement = styles?.divArrangement || 'left_right';
    const widthMode = styles?.widthMode || 'half';
    const yourTitle = styles?.yourDetailsTitle || 'QUOTATION DETAILS';
    const clientTitle = styles?.clientDetailsTitle || 'CUSTOMER & PROJECT DETAILS';

    const renderQuoteCard = (x: number, y: number, w: number, h: number) => {
      doc.rect(x, y, w, h).fillAndStroke('#f8fafc', '#e2e8f0');
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor(accentColor).text(yourTitle, x + 8, y + 6);
      doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
        .text('Quotation Code: ', x + 8, y + 19, { continued: true })
        .font('Helvetica-Bold').text(quotation.quotation_code)
        .font('Helvetica')
        .text('Revision Number: ', x + 8, y + 30, { continued: true })
        .font('Helvetica-Bold').text(`Rev ${quotation.revision_number || 1}`)
        .font('Helvetica')
        .text('Scope / Mode: ', x + 8, y + 41, { continued: true })
        .font('Helvetica-Bold').text('Turnkey Discipline Execution')
        .font('Helvetica')
        .text('Status: ', x + 8, y + 52, { continued: true })
        .font('Helvetica-Bold').text((quotation.status || 'draft').toUpperCase());
    };

    const renderClientCard = (x: number, y: number, w: number, h: number) => {
      doc.rect(x, y, w, h).fillAndStroke('#f8fafc', '#e2e8f0');
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor(accentColor).text(clientTitle, x + 8, y + 6);
      doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
        .text('Customer: ', x + 8, y + 19, { continued: true })
        .font('Helvetica-Bold').text(quotation.customer_name || 'N/A', { width: Math.max(120, w - 16), ellipsis: true })
        .font('Helvetica')
        .text('Project: ', x + 8, y + 30, { continued: true })
        .font('Helvetica-Bold').text(quotation.project_name || 'General Project', { width: Math.max(120, w - 16), ellipsis: true })
        .font('Helvetica')
        .text('Contact Person: ', x + 8, y + 41, { continued: true })
        .font('Helvetica-Bold').text(quotation.contact_person || 'N/A')
        .font('Helvetica')
        .text('Site Address: ', x + 8, y + 52, { continued: true })
        .font('Helvetica-Bold').text(quotation.project_address || quotation.customer_address || 'Site Delivery', { width: Math.max(120, w - 16), ellipsis: true });
    };

    if (arrangement === 'top_bottom' || arrangement === 'bottom_top' || widthMode === 'full') {
      const cardHeight = 65;
      if (currentY + cardHeight * 2 + 20 > 720) { doc.addPage(); currentY = 45; }
      const topY = currentY;
      const bottomY = topY + cardHeight + 8;
      if (arrangement === 'bottom_top') {
        renderClientCard(50, topY, 500, cardHeight);
        renderQuoteCard(50, bottomY, 500, cardHeight);
      } else {
        renderQuoteCard(50, topY, 500, cardHeight);
        renderClientCard(50, bottomY, 500, cardHeight);
      }
      currentY = bottomY + cardHeight + 14;
    } else {
      // Side by Side
      const cardHeight = 72;
      if (currentY + cardHeight + 14 > 720) { doc.addPage(); currentY = 45; }
      let leftW = 242;
      let rightW = 248;
      let leftX = 50;
      let rightX = 302;
      if (widthMode === 'split_60_40') {
        leftW = 290;
        rightW = 200;
        rightX = 350;
      } else if (widthMode === 'split_40_60') {
        leftW = 200;
        rightW = 290;
        rightX = 260;
      }
      if (arrangement === 'right_left') {
        renderClientCard(leftX, currentY, leftW, cardHeight);
        renderQuoteCard(rightX, currentY, rightW, cardHeight);
      } else {
        renderQuoteCard(leftX, currentY, leftW, cardHeight);
        renderClientCard(rightX, currentY, rightW, cardHeight);
      }
      currentY = currentY + cardHeight + 14;
    }
  };

  const renderDisciplineItems = (title?: string) => {
    // If no discipline items exist, DO NOT render the section (no empty tables or blank headings)
    if (!disciplines || disciplines.length === 0) return;

    if (currentY + 50 > 720) { doc.addPage(); currentY = 45; }

    const tableHeading = title || 'Turnkey Disciplines & Scope Breakdown';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b').text(tableHeading, 50, currentY);
    currentY += 12;

    const drawTableHeader = (y: number) => {
      doc.rect(50, y, 500, 20).fill(accentColor);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.8)
        .text('#', 55, y + 6, { width: 20 })
        .text('Discipline Scope', 78, y + 6, { width: 85 })
        .text('Item Name & Specifications', 168, y + 6, { width: 175 })
        .text('Qty', 348, y + 6, { width: 38, align: 'right' })
        .text('Unit', 390, y + 6, { width: 38, align: 'right' })
        .text('Rate', 432, y + 6, { width: 48, align: 'right' })
        .text(`Amount (${curSym})`, 484, y + 6, { width: 60, align: 'right' });
    };

    drawTableHeader(currentY);
    let itemTop = currentY + 24;
    let discRowIdx = 1;

    for (const d of disciplines) {
      if (itemTop > 690) {
        doc.addPage();
        itemTop = 45;
        drawTableHeader(itemTop);
        itemTop += 24;
      }
      const displayQty = d.quantity != null ? d.quantity : 1;
      const displayRate = d.rate != null ? d.rate : 0;
      const displayAmount = d.amount != null ? d.amount : Number(displayQty) * Number(displayRate);

      if (discRowIdx % 2 === 0) {
        doc.rect(50, itemTop - 2, 500, 16).fill('#f8fafc');
      }

      doc.fillColor('#334155').font('Helvetica').fontSize(7.5);
      doc.text(String(discRowIdx++), 55, itemTop, { width: 20 });
      doc.font('Helvetica-Bold').fillColor('#1e293b').text(d.discipline_name || 'Discipline Scope', 78, itemTop, { width: 85, ellipsis: true });
      doc.font('Helvetica').fillColor('#334155').text(
        d.item_name ? `${d.item_name}${d.description ? ` - ${d.description}` : ''}` : (d.description || 'Discipline Work Item'),
        168,
        itemTop,
        { width: 175, ellipsis: true }
      );
      doc.text(String(displayQty), 348, itemTop, { width: 38, align: 'right' });
      doc.text(d.unit || 'Nos', 390, itemTop, { width: 38, align: 'right' });
      doc.text(Number(displayRate).toFixed(2), 432, itemTop, { width: 48, align: 'right' });
      doc.font('Helvetica-Bold').fillColor('#0f172a').text(Number(displayAmount).toFixed(2), 484, itemTop, { width: 60, align: 'right' });

      itemTop += 17;
    }

    doc.moveTo(50, itemTop).lineTo(550, itemTop).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
    currentY = itemTop + 14;
  };

  const renderTotalsSummary = (styles?: any) => {
    if (currentY + 90 > 720) { doc.addPage(); currentY = 45; }

    const subtotal = Number(quotation.subtotal_amount || 0);
    const discountAmt = Number(quotation.discount_amount || 0);
    const taxableAmt = Math.max(0, subtotal - discountAmt);

    const alignment = styles?.divAlignment || 'right';
    let summaryBoxX = 280;
    let summaryBoxW = 270;
    if (alignment === 'left') {
      summaryBoxX = 50;
      summaryBoxW = 270;
    } else if (alignment === 'center' || styles?.widthMode === 'full') {
      summaryBoxX = 50;
      summaryBoxW = 500;
    }

    doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569').text('Discipline Subtotal:', summaryBoxX, currentY);
    doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(`${curSym} ${subtotal.toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? 320 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
    currentY += 14;

    if (discountAmt > 0 && styles?.showDiscount !== false) {
      doc.font('Helvetica').fillColor('#dc2626').text('Discount:', summaryBoxX, currentY);
      doc.text(`- ${curSym} ${discountAmt.toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? 320 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
      currentY += 14;

      doc.font('Helvetica-Bold').fillColor('#475569').text('Taxable Amount:', summaryBoxX, currentY);
      doc.font('Helvetica').fillColor('#0f172a').text(`${curSym} ${taxableAmt.toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? 320 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
      currentY += 14;
    }

    const qTaxes = quotation.taxes || [];
    if (styles?.showTaxBreakdown !== false) {
      if (qTaxes.length > 0) {
        for (const t of qTaxes) {
          doc.font('Helvetica').fillColor('#475569').text(`${t.tax_name} (${t.tax_percentage}%):`, summaryBoxX, currentY);
          doc.text(`${curSym} ${Number(t.tax_amount || 0).toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? 320 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
          currentY += 14;
        }
      } else {
        const taxPct = Number(quotation.tax_percentage || 0);
        doc.font('Helvetica').fillColor('#475569').text(`Tax (${taxPct}%):`, summaryBoxX, currentY);
        doc.text(`${curSym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? 320 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
        currentY += 14;
      }
    }

    doc.rect(summaryBoxX - 5, currentY, summaryBoxW + 5, 20).fill('#f1f5f9');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(accentColor).text('Grand Total:', summaryBoxX, currentY + 5);
    doc.text(`${curSym} ${Number(quotation.total_amount || 0).toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? 310 : 100), currentY + 5, { width: summaryBoxW > 300 ? 180 : 165, align: 'right' });
    currentY += 30;
  };

  const renderPaymentMilestones = (title?: string) => {
    const slabs = quotation.payment_slabs || [];
    if (!slabs || slabs.length === 0) return;

    const estimatedSlabHeight = 35 + (slabs.length * 16);
    if (currentY + estimatedSlabHeight > 740) { doc.addPage(); currentY = 45; }

    const heading = title || 'Payment Schedule & Milestones:';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b').text(heading, 50, currentY);
    currentY += 10;

    doc.rect(50, currentY, 500, 16).fill(accentColor);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.5)
      .text('#', 55, currentY + 4, { width: 20 })
      .text('Milestone / Slab Name', 78, currentY + 4, { width: 135 })
      .text('Description / Trigger Stage', 218, currentY + 4, { width: 165 })
      .text('Percentage', 388, currentY + 4, { width: 60, align: 'right' })
      .text(`Amount (${curSym})`, 452, currentY + 4, { width: 92, align: 'right' });
    currentY += 18;

    let sIdx = 1;
    for (const s of slabs) {
      if (currentY > 740) { doc.addPage(); currentY = 45; }
      if (sIdx % 2 === 0) { doc.rect(50, currentY - 2, 500, 14).fill('#f8fafc'); }
      doc.fillColor('#334155').font('Helvetica').fontSize(7.5);
      doc.text(String(sIdx++), 55, currentY, { width: 20 });
      doc.font('Helvetica-Bold').fillColor('#1e293b').text(s.slab_name || 'Milestone', 78, currentY, { width: 135, ellipsis: true });
      doc.font('Helvetica').fillColor('#475569').text(s.description || s.milestone_name || 'Upon completion of stage', 218, currentY, { width: 165, ellipsis: true });
      doc.text(s.percentage != null ? `${Number(s.percentage).toFixed(1)}%` : '-', 388, currentY, { width: 60, align: 'right' });
      doc.font('Helvetica-Bold').fillColor('#0f172a').text(Number(s.calculated_amount || s.fixed_amount || 0).toFixed(2), 452, currentY, { width: 92, align: 'right' });
      currentY += 15;
    }
    doc.moveTo(50, currentY).lineTo(550, currentY).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
    currentY += 14;
  };

  const renderTermsConditions = (title?: string) => {
    const snapshots = quotation.terms_snapshots || [];
    const hasTerms = snapshots.length > 0 || quotation.terms_conditions;
    if (!hasTerms) return;

    if (currentY + 40 > 740) { doc.addPage(); currentY = 45; }
    const heading = title || 'Terms & Conditions:';
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text(heading, 50, currentY);
    currentY += 10;

    for (const s of snapshots) {
      if (currentY > 740) { doc.addPage(); currentY = 45; }
      doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#334155').text(`• ${s.title}: `, 50, currentY, { continued: true });
      doc.font('Helvetica').fillColor('#475569').text(s.description || '', { width: 480 });
      currentY += 11;
    }

    if (quotation.terms_conditions && snapshots.length === 0) {
      doc.fontSize(7.5).font('Helvetica').fillColor('#475569').text(quotation.terms_conditions, 50, currentY, { width: 480 });
      currentY += 14;
    }
    currentY += 6;
  };

  const renderBankDetails = (title?: string, styles?: any) => {
    if (currentY + 60 > 720) { doc.addPage(); currentY = 45; }
    const heading = title || 'Bank Account & Remittance Details:';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(accentColor).text(heading, 50, currentY);
    currentY += 12;

    const bInfo = pageSettings.bankInfo || {};
    const alignment = styles?.divAlignment || 'left';
    let boxX = 50;
    let boxW = 280;
    if (alignment === 'right') {
      boxX = 270;
    } else if (alignment === 'center' || styles?.widthMode === 'full') {
      boxX = 50;
      boxW = 500;
    }

    doc.rect(boxX, currentY, boxW, 50).fillAndStroke('#f8fafc', '#e2e8f0');
    doc.fontSize(7.5).font('Helvetica').fillColor('#334155')
      .text(`Bank Name: ${bInfo.bankName || 'Emirates NBD Bank / State Bank of India'}`, boxX + 8, currentY + 6)
      .text(`A/C Name: ${bInfo.accountName || 'PMS Engineering & Contracting Ltd'}`, boxX + 8, currentY + 16)
      .text(`A/C Number: ${bInfo.accountNumber || '98765432100012'}`, boxX + 8, currentY + 26)
      .text(`IFSC / IBAN: ${bInfo.ifscOrIban || 'AE290260000009876543210'}`, boxX + 8, currentY + 36);
    currentY += 58;
  };

  const renderSignatures = (styles?: any) => {
    if (currentY > 710) { doc.addPage(); currentY = 45; }
    const sigY = Math.max(currentY + 20, 715);
    const arrangement = styles?.divArrangement || 'left_right';

    if (arrangement === 'right_left') {
      doc.moveTo(50, sigY).lineTo(200, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', 50, sigY + 5, { width: 150, align: 'center' });

      doc.moveTo(380, sigY).lineTo(530, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Client Acceptance Signature', 380, sigY + 5, { width: 150, align: 'center' });
    } else {
      doc.moveTo(50, sigY).lineTo(200, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Client Acceptance Signature', 50, sigY + 5, { width: 150, align: 'center' });

      doc.moveTo(380, sigY).lineTo(530, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', 380, sigY + 5, { width: 150, align: 'center' });
    }
    currentY = sigY + 25;
  };

  const renderCustomText = (text: string, title?: string) => {
    if (!text || !text.trim()) return;
    if (currentY + 30 > 740) { doc.addPage(); currentY = 45; }
    if (title) {
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text(title, 50, currentY);
      currentY += 10;
    }
    doc.fontSize(7.8).font('Helvetica').fillColor('#334155').text(text, 50, currentY, { width: 500 });
    currentY += 14;
  };

  // Dispatch Sections Execution
  if (Array.isArray(sectionsConfig) && sectionsConfig.length > 0) {
    let lastRenderedPage = 1;
    for (const sec of sectionsConfig) {
      if (sec.visible === false) continue;

      // Multi-Page Boundary: If section is assigned to next page, advance page cleanly
      if (sec.page && sec.page > lastRenderedPage) {
        doc.addPage();
        currentY = 45;
        lastRenderedPage = sec.page;
      }

      switch (sec.type) {
        case 'company_header':
          renderCompanyHeader(sec.title);
          break;
        case 'meta_grid':
        case 'customer_details':
          renderMetaGrid(sec.styles);
          break;
        case 'discipline_items':
          renderDisciplineItems(sec.title);
          break;
        case 'totals_summary':
          renderTotalsSummary(sec.styles);
          break;
        case 'payment_milestones':
          renderPaymentMilestones(sec.title);
          break;
        case 'terms_conditions':
          renderTermsConditions(sec.title);
          break;
        case 'bank_details':
          renderBankDetails(sec.title, sec.styles);
          break;
        case 'signatures':
          renderSignatures(sec.styles);
          break;
        case 'custom_text':
        case 'introduction':
          renderCustomText(sec.content || sec.text || '', sec.title);
          break;
        case 'page_break':
          doc.addPage();
          currentY = 45;
          break;
        default:
          break;
      }
    }
  } else {
    // Standard Fallback Execution
    renderCompanyHeader();
    renderMetaGrid();
    renderDisciplineItems();
    renderTotalsSummary();
    renderPaymentMilestones();
    renderTermsConditions();
    renderSignatures();
  }

  // ── Multi-Page Footer with Exact "Page X of Y" and confidentiality note ────
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.moveTo(50, 765).lineTo(550, 765).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
    doc.fontSize(7.5).font('Helvetica').fillColor('#94a3b8').text(
      footerNote,
      50,
      770,
      { width: 350, ellipsis: true }
    );
    doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(
      `Page ${i + 1} of ${range.count}`,
      400,
      770,
      { width: 150, align: 'right' }
    );
  }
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

export const generatePhotographicReportPDFBuffer = generateSiteSurveyPDFBuffer;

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

// ═════════════════════════════════════════════════════════════════════════════
// DISCIPLINE DEMAND NOTE / RECEIPT PDF GENERATOR
// ═════════════════════════════════════════════════════════════════════════════

export const generateDemandNotePDFBuffer = async (demand: any): Promise<Buffer> => {
  return new Promise(async (resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 30, bottom: 30, left: 35, right: 35 },
      bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    renderDemandNoteContent(doc, demand);

    // If survey is attached/linked, append Photographic Survey pages
    if (demand.survey_id) {
      try {
        const { SiteSurveyRepository } = await import('../repositories/siteSurvey.repository');
        const survey = await SiteSurveyRepository.getById(Number(demand.survey_id));
        if (survey) {
          doc.addPage({
            size: 'A4',
            margins: { top: 25, bottom: 25, left: 25, right: 25 },
          });
          renderPhotographicReport(doc, survey);
        }
      } catch (err) {
        console.error('Error appending site survey to demand buffer:', err);
      }
    }

    doc.end();
  });
};

export const generateDemandNotePDF = async (demand: any, res: Response) => {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: 30, bottom: 30, left: 35, right: 35 },
    bufferPages: true,
  });

  const filename = `Customer-Demand-${demand.demand_number || 'DMD'}.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  renderDemandNoteContent(doc, demand);

  // If survey is attached/linked, append Photographic Survey pages
  if (demand.survey_id) {
    try {
      const { SiteSurveyRepository } = await import('../repositories/siteSurvey.repository');
      const survey = await SiteSurveyRepository.getById(Number(demand.survey_id));
      if (survey) {
        doc.addPage({
          size: 'A4',
          margins: { top: 25, bottom: 25, left: 25, right: 25 },
        });
        renderPhotographicReport(doc, survey);
      }
    } catch (err) {
      console.error('Error appending site survey pages to demand PDF:', err);
    }
  }

  doc.end();
};

export function renderDemandNoteContent(doc: any, demand: any) {
  const pageWidth = 595.28;
  const leftX = 35;
  const contentWidth = 525.28;
  const curSymbol = demand.currency_symbol || 'Rs.';

  const formatCurr = (val: any): string => {
    const n = Number(val) || 0;
    return `${curSymbol} ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (val: any): string => {
    if (!val) return new Date().toLocaleDateString('en-IN');
    try {
      const d = new Date(val);
      return isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('en-IN');
    } catch {
      return String(val);
    }
  };

  // 1. Top Decorative Brand Bar
  doc.rect(leftX, 30, contentWidth, 6).fill('#1e3a8a');

  // Title
  const isReceiptDemand = demand.demand_type === 'receipt_demand';
  const docTitle = isReceiptDemand ? 'PAYMENT DEMAND NOTE / RECEIPT' : 'DISCIPLINE WORK DEMAND NOTE';
  
  doc
    .fontSize(16)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text(docTitle, leftX, 45, { align: 'right' });

  doc
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Demand No: ${demand.demand_number || 'N/A'}`, leftX, 65, { align: 'right' })
    .text(`Date: ${formatDate(demand.created_at)}`, leftX, 77, { align: 'right' })
    .text(`Status: ${(demand.status || 'draft').toUpperCase()}`, leftX, 89, { align: 'right' });

  // Company Information (Left)
  const compName = 'PMS Engineering & Infrastructure Ltd.';
  const compAddr = 'Corporate Towers, 24 Wallstreet Commercial Hub, Pune - 411014';
  const compGst = 'GSTIN: 27AABCP1234F1Z9 | PAN: AABCP1234F';

  doc
    .fillColor('#0f172a')
    .fontSize(12)
    .font('Helvetica-Bold')
    .text(compName, leftX, 45, { width: 320 })
    .fontSize(8.5)
    .font('Helvetica')
    .fillColor('#475569')
    .text(compAddr, leftX, 61, { width: 320 })
    .text(compGst, leftX, 74, { width: 320 })
    .text(`Email: billing@pmserp.com | Phone: +91 20 4455 6677`, leftX, 87, { width: 320 });

  doc.rect(leftX, 105, contentWidth, 0.5).fill('#cbd5e1');

  // 2. Project & Customer Box
  const boxY = 115;
  doc.rect(leftX, boxY, contentWidth, 65).fill('#f8fafc');
  doc.rect(leftX, boxY, contentWidth, 65).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

  // Column 1: Customer
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e40af').text('BILLED TO (CUSTOMER):', leftX + 10, boxY + 8);
  doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(9.5).text(demand.customer_name || 'Client Name', leftX + 10, boxY + 22, { width: 240 });
  doc.font('Helvetica').fillColor('#475569').fontSize(8).text(demand.customer_address || 'Customer Site Address', leftX + 10, boxY + 36, { width: 240 });
  if (demand.customer_gstin) {
    doc.text(`GSTIN: ${demand.customer_gstin}`, leftX + 10, boxY + 49);
  }

  // Column 2: Project & Quotation
  const col2X = leftX + 270;
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e40af').text('PROJECT & SCOPE DETAILS:', col2X, boxY + 8);
  doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(9).text(`${demand.project_name || 'Project'} (${demand.project_code || 'CODE'})`, col2X, boxY + 20, { width: 240 });
  doc.font('Helvetica').fillColor('#475569').fontSize(7.5);
  doc.text(`Quotation Ref: ${demand.quotation_number || 'Approved Quotation'}`, col2X, boxY + 32);
  if (demand.discipline_name) {
    doc.text(`Discipline: ${demand.discipline_name}`, col2X, boxY + 42);
  }
  if (demand.survey_code || demand.report_number) {
    doc.font('Helvetica-Bold').fillColor('#1e40af').text(`Survey: ${demand.survey_code || 'SRV'} (Report #${demand.report_number || 'PLN-03-F04'})`, col2X, boxY + (demand.discipline_name ? 52 : 42));
    doc.font('Helvetica').fillColor('#475569');
  }

  // 3. Main Financial Summary Band (Paid / Now Pay / Pending)
  let curY = boxY + 75;
  const cardW = (contentWidth - 16) / 3;

  // Box 1: Previously Paid
  doc.rect(leftX, curY, cardW, 48).fill('#f1f5f9');
  doc.rect(leftX, curY, cardW, 48).strokeColor('#cbd5e1').lineWidth(0.5).stroke();
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#64748b').text('PREVIOUSLY PAID', leftX + 8, curY + 8);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f766e').text(formatCurr(demand.previously_paid_amount), leftX + 8, curY + 24);

  // Box 2: NOW PAY (CURRENT DEMAND) - Highlighted
  const box2X = leftX + cardW + 8;
  doc.rect(box2X, curY, cardW, 48).fill('#eff6ff');
  doc.rect(box2X, curY, cardW, 48).strokeColor('#3b82f6').lineWidth(1.2).stroke();
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e40af').text('NOW PAY AMOUNT (DUE)', box2X + 8, curY + 8);
  doc.font('Helvetica-Bold').fontSize(13).fillColor('#1d4ed8').text(formatCurr(demand.now_pay_amount), box2X + 8, curY + 24);

  // Box 3: Pending Balance
  const box3X = box2X + cardW + 8;
  doc.rect(box3X, curY, cardW, 48).fill('#fef2f2');
  doc.rect(box3X, curY, cardW, 48).strokeColor('#fecaca').lineWidth(0.5).stroke();
  doc.font('Helvetica-Bold').fontSize(8).fillColor('#991b1b').text('PENDING BALANCE', box3X + 8, curY + 8);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#b91c1c').text(formatCurr(demand.pending_balance_amount), box3X + 8, curY + 24);

  curY += 58;

  // 4. If Option 1 (or unit details present): Commercial Breakdown Table (24 Wallstreet Format)
  if (isReceiptDemand || demand.unit_number || demand.basic_value > 0) {
    doc.rect(leftX, curY, contentWidth, 20).fill('#2563eb');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#ffffff').text(demand.project_name || 'Unit Commercial Breakdown', leftX + 10, curY + 5);

    curY += 20;

    const rowH = 16;
    const drawRow = (label: string, val: string, isHeader = false, isHighlight = false, isGrand = false) => {
      if (isGrand) {
        doc.rect(leftX, curY, contentWidth, rowH + 2).fill('#1e3a8a');
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff');
      } else if (isHighlight) {
        doc.rect(leftX, curY, contentWidth, rowH).fill('#dbeafe');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e3a8a');
      } else if (isHeader) {
        doc.rect(leftX, curY, contentWidth, rowH).fill('#f8fafc');
        doc.font('Helvetica').fontSize(8).fillColor('#475569');
      } else {
        doc.rect(leftX, curY, contentWidth, rowH).fill('#ffffff');
        doc.font('Helvetica').fontSize(8).fillColor('#1e293b');
      }

      doc.rect(leftX, curY, contentWidth, rowH).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      doc.text(label, leftX + 10, curY + 4, { width: 300 });
      doc.text(val, leftX + 320, curY + 4, { width: contentWidth - 330, align: 'right' });
      curY += rowH;
    };

    drawRow('Unit No.', demand.unit_number || 'Unit 902');
    drawRow('Floor No.', demand.floor_number || '9');
    drawRow('Type', demand.unit_type || 'Commercial / Office');
    drawRow('Unit Carpet Area (Sq.ft)', `${demand.carpet_area_sqft || '1065'} sq.ft`);
    drawRow('Basic Value', formatCurr(demand.basic_value));
    drawRow('Common Development & Other Charges', formatCurr(demand.other_charges));
    drawRow('Agreement Value (AV Including Infra & Other Charges)', formatCurr(demand.agreement_value), false, true);
    drawRow('Stamp Duty', formatCurr(demand.stamp_duty));
    drawRow('Registration Charges', formatCurr(demand.registration_fee));
    drawRow('GST', formatCurr(demand.gst_tax_amount));
    drawRow('Total Tax Amount', formatCurr(demand.total_tax_amount), false, true);
    drawRow('GRAND TOTAL VALUE', formatCurr(demand.grand_total), false, false, true);

    curY += 8;
  }

  // 5. If Option 2 (Demanded Items Table)
  if (demand.items && demand.items.length > 0) {
    doc.rect(leftX, curY, contentWidth, 18).fill('#1e293b');
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
    doc.text('#', leftX + 6, curY + 5, { width: 20 });
    doc.text('Completed Scope / Task Description', leftX + 30, curY + 5, { width: 230 });
    doc.text('Unit', leftX + 265, curY + 5, { width: 45, align: 'center' });
    doc.text('Approved Qty', leftX + 315, curY + 5, { width: 65, align: 'right' });
    doc.text('Rate', leftX + 385, curY + 5, { width: 60, align: 'right' });
    doc.text('Amount', leftX + 450, curY + 5, { width: 70, align: 'right' });

    curY += 18;

    let idx = 1;
    for (const itm of demand.items) {
      if (curY > 700) {
        doc.addPage();
        curY = 40;
      }
      const itemRowH = itm.completion_date ? 22 : 18;
      const bg = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      doc.rect(leftX, curY, contentWidth, itemRowH).fill(bg);
      doc.rect(leftX, curY, contentWidth, itemRowH).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

      doc.font('Helvetica').fontSize(8).fillColor('#1e293b');
      doc.text(String(idx++), leftX + 6, curY + 4, { width: 20 });
      doc.text(itm.item_name || itm.description || 'Discipline Scope Work', leftX + 30, curY + 3, { width: 230 });
      if (itm.completion_date) {
        doc.fontSize(6.8).fillColor('#64748b').text(`Completed: ${formatDate(itm.completion_date)}`, leftX + 30, curY + 13);
        doc.fontSize(8).fillColor('#1e293b');
      }
      doc.text(itm.unit || 'Lot', leftX + 265, curY + 5, { width: 45, align: 'center' });
      doc.text(Number(itm.approved_quantity || 1).toFixed(2), leftX + 315, curY + 5, { width: 65, align: 'right' });
      doc.text(formatCurr(itm.approved_rate), leftX + 385, curY + 5, { width: 60, align: 'right' });
      doc.font('Helvetica-Bold').text(formatCurr(itm.amount), leftX + 450, curY + 5, { width: 70, align: 'right' });

      curY += itemRowH;
    }
    curY += 8;
  }

  // 6. Remarks / Description
  if (demand.remarks || demand.work_description) {
    if (curY > 710) { doc.addPage(); curY = 40; }
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569').text('REMARKS / OBSERVATIONS:', leftX, curY);
    doc.font('Helvetica').fontSize(8).fillColor('#334155').text(demand.remarks || demand.work_description || '', leftX, curY + 12, { width: contentWidth });
    curY += 28;
  }

  // 7. Bank Details & Remittance Advice
  if (curY > 690) { doc.addPage(); curY = 40; }
  const bankBoxY = curY;
  doc.rect(leftX, bankBoxY, contentWidth, 42).fill('#f1f5f9');
  doc.rect(leftX, bankBoxY, contentWidth, 42).strokeColor('#cbd5e1').lineWidth(0.5).stroke();

  doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e40af').text('BANK REMITTANCE DETAILS:', leftX + 8, bankBoxY + 6);
  doc.font('Helvetica').fontSize(8).fillColor('#334155');
  doc.text('Account Name: PMS INFRASTRUCTURE PVT LTD', leftX + 8, bankBoxY + 18);
  doc.text('Account No: 50200012345678 | IFSC: HDFC0001234 | Bank: HDFC Bank, Kharadi Branch, Pune', leftX + 8, bankBoxY + 28);

  // 8. Signatures Footer
  const sigY = bankBoxY + 50;
  if (sigY < 770) {
    doc.rect(leftX, sigY, contentWidth, 0.5).fill('#cbd5e1');
    doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
    doc.text(`Prepared By: ${demand.created_by_name || 'Project Planning Team'}`, leftX, sigY + 8);
    doc.text(`Verified By: ${demand.verified_by_name || 'Site Survey Head'}`, leftX + 180, sigY + 8);
    doc.text('Authorized Signatory: PMS Finance', leftX + 360, sigY + 8);
  }
}


