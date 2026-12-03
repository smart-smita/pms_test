import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { InvoiceRow, InvoiceItemRow } from '../repositories/invoice.repository';
import fs from 'fs';
import path from 'path';
import { numberToWords } from './numberToWords';

export const renderInvoiceContent = (doc: any, invoice: InvoiceRow) => {
  let templateConfig: any = null;
  if (invoice.template_snapshot) {
    try {
      templateConfig = typeof invoice.template_snapshot === 'string'
        ? JSON.parse(invoice.template_snapshot)
        : invoice.template_snapshot;
    } catch (e) {
      templateConfig = null;
    }
  }

  const headerCfg = templateConfig?.header_config || templateConfig?.header || {};
  const customerCfg = templateConfig?.customer_config || templateConfig?.customer || {};
  const paymentCfg = templateConfig?.payment_config || templateConfig?.payment || {};
  const footerCfg = templateConfig?.footer_config || templateConfig?.footer || {};
  const columnsCfg = templateConfig?.item_columns_config || templateConfig?.item_columns || [];

  const primaryColor = templateConfig?.primary_color || '#1e3a8a';
  const secondaryColor = templateConfig?.secondary_color || '#3b82f6';
  const accentColor = templateConfig?.accent_color || '#eff6ff';
  const headerBg = templateConfig?.header_bg || primaryColor;
  const tableHeaderBg = templateConfig?.table_header_bg || primaryColor;
  const highlightColor = templateConfig?.highlight_color || accentColor;
  const textColor = templateConfig?.text_color || '#0f172a';
  const borderColor = templateConfig?.border_color || '#cbd5e1';
  const designStyle = templateConfig?.design_style || 'classic';

  const rawSymbol = (invoice as any).currency_symbol || (invoice as any).symbol || (invoice as any).currency_code || 'INR';
  const currencySymbol = rawSymbol === '₹' ? 'Rs.' : rawSymbol;
  const curCode = ((invoice as any).currency_code || (invoice as any).currency || (currencySymbol === 'AED' ? 'AED' : (currencySymbol === 'Rs.' ? 'INR' : currencySymbol))).toUpperCase();
  const isAedOrVat = curCode === 'AED' || currencySymbol === 'AED' || invoice.tax_type === 'VAT' || ((invoice as any).tax_name || '').toUpperCase().includes('VAT');

  const invoiceTypeTitle = headerCfg.invoice_title || (isAedOrVat ? 'TAX INVOICE (VAT)' : 'CUSTOMER TAX INVOICE');
  const showHeader = headerCfg.show_header !== false;
  const showFooter = footerCfg.show_footer !== false;
  const topMarginMm = Number(headerCfg.letterhead_top_margin_mm || headerCfg.top_space_mm || 45);
  const topMarginPt = topMarginMm * 2.83465;

  const compName = headerCfg.company_name || (invoice as any).company_name || 'PMS Construction & Infrastructure Ltd.';
  const compAddress = headerCfg.address || (invoice as any).company_address || 'Plot 42, Sector 18, Commercial Hub, Kharadi';
  const compCityState = headerCfg.city_state || (invoice as any).company_city_state || 'Pune, Maharashtra - 411014';
  const taxIdLabel = headerCfg.tax_id_label || (isAedOrVat ? 'TRN' : 'GSTIN');
  const taxIdVal = headerCfg.tax_id_value || (invoice as any).company_gstin || (invoice as any).company_trn || '27AABCP1234F1Z9';
  const compPan = headerCfg.pan_number || (invoice as any).company_pan || '';
  const compTaxLine = compPan ? `${taxIdLabel}: ${taxIdVal} | PAN: ${compPan}` : `${taxIdLabel}: ${taxIdVal}`;

  const invDateStr = invoice.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString('en-IN') : new Date().toLocaleDateString('en-IN');
  const dueDateStr = invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-IN') : 'Net 30 Days';

  let metaTop = 120;

  if (showHeader) {
    if (designStyle === 'modern' || designStyle === 'modern_professional' || designStyle === 'premium_business') {
      // Full-width colored / dark executive header banner
      doc.rect(40, 32, 515, 76).fill(headerBg);
      if (designStyle === 'premium_business') {
        doc.rect(40, 105, 515, 3).fill(secondaryColor);
      }
      doc.fillColor('#ffffff').fontSize(12).font('Helvetica-Bold').text(compName, 52, 42, { width: 290 });
      doc.fontSize(7.8).font('Helvetica').fillColor('#e2e8f0')
        .text(compAddress, 52, 57, { width: 290 })
        .text(compCityState, 52, 68, { width: 290 })
        .text(compTaxLine, 52, 79, { width: 290 });
      doc.fontSize(15).font('Helvetica-Bold').fillColor('#ffffff').text(invoiceTypeTitle, 345, 42, { width: 198, align: 'right' });
      doc.fontSize(8).font('Helvetica').fillColor('#f8fafc')
        .text(`Invoice No: ${invoice.invoice_number}`, 345, 62, { width: 198, align: 'right' })
        .text(`Date: ${invDateStr} | Due: ${dueDateStr}`, 345, 74, { width: 198, align: 'right' })
        .text(`Status: ${(invoice.status || 'draft').toUpperCase()}`, 345, 86, { width: 198, align: 'right' });
      metaTop = 118;
    } else if (designStyle === 'minimalist' || designStyle === 'minimal_clean') {
      // Clean editorial whitespace header with hairline rule
      doc.fillColor(textColor).fontSize(18).font('Helvetica-Bold').text(invoiceTypeTitle, 40, 38, { width: 280 });
      doc.fontSize(8).font('Helvetica').fillColor('#64748b')
        .text(compName, 40, 62, { width: 280 })
        .text(`${compAddress}, ${compCityState}`, 40, 73, { width: 280 })
        .text(compTaxLine, 40, 84, { width: 280 });
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor(primaryColor).text(`#${invoice.invoice_number}`, 345, 42, { width: 210, align: 'right' });
      doc.fontSize(8).font('Helvetica').fillColor('#64748b')
        .text(`Issued: ${invDateStr}`, 345, 56, { width: 210, align: 'right' })
        .text(`Due: ${dueDateStr}`, 345, 68, { width: 210, align: 'right' })
        .text(`Status: ${(invoice.status || 'draft').toUpperCase()}`, 345, 80, { width: 210, align: 'right' });
      doc.moveTo(40, 102).lineTo(555, 102).strokeColor(borderColor).lineWidth(0.6).stroke();
      metaTop = 112;
    } else if (designStyle === 'construction' || designStyle === 'tax_gst' || designStyle === 'elegant_colored') {
      // Boxed / tinted architectural header with left accent stripe
      doc.rect(40, 35, 515, 74).fillAndStroke(highlightColor, borderColor);
      doc.rect(40, 35, 6, 74).fill(primaryColor);
      doc.fillColor(textColor).fontSize(11).font('Helvetica-Bold').text(compName, 54, 43, { width: 280 });
      doc.fontSize(8).font('Helvetica').fillColor('#475569')
        .text(compAddress, 54, 57, { width: 280 })
        .text(compCityState, 54, 68, { width: 280 })
        .text(compTaxLine, 54, 79, { width: 280 });
      doc.fontSize(14).font('Helvetica-Bold').fillColor(primaryColor).text(invoiceTypeTitle, 340, 43, { width: 205, align: 'right' });
      doc.fontSize(8).font('Helvetica').fillColor('#334155')
        .text(`Invoice No: ${invoice.invoice_number}`, 340, 62, { width: 205, align: 'right' })
        .text(`Date: ${invDateStr} | Due: ${dueDateStr}`, 340, 74, { width: 205, align: 'right' })
        .text(`Status: ${(invoice.status || 'draft').toUpperCase()}`, 340, 86, { width: 205, align: 'right' });
      metaTop = 118;
    } else {
      // Classic Corporate / Detailed Service / Compact
      doc.rect(40, 35, 515, 5).fill(primaryColor);
      doc
        .fontSize(16)
        .font('Helvetica-Bold')
        .fillColor(primaryColor)
        .text(invoiceTypeTitle, 40, 48, { align: 'right' })
        .moveDown(0.1);

      doc
        .fontSize(8.5)
        .font('Helvetica')
        .fillColor('#64748b')
        .text(`Invoice No: ${invoice.invoice_number}`, 40, 68, { align: 'right' })
        .text(`Invoice Date: ${invDateStr} | Due: ${dueDateStr}`, 40, 80, { align: 'right' })
        .text(`Status: ${(invoice.status || 'draft').toUpperCase()}`, 40, 92, { align: 'right' });

      doc
        .fillColor(textColor)
        .fontSize(11)
        .font('Helvetica-Bold')
        .text(compName, 40, 48, { width: 300 })
        .fontSize(8)
        .font('Helvetica')
        .fillColor('#475569')
        .text(compAddress, 40, 62, { width: 300 })
        .text(compCityState, 40, 73, { width: 300 })
        .text(compTaxLine, 40, 84, { width: 300 })
        .text(`Billing Period: ${(invoice as any).billing_month || 'Current Schedule'}`, 40, 95, { width: 300 });

      doc.moveTo(40, 112).lineTo(555, 112).strokeColor(borderColor).lineWidth(0.8).stroke();
      metaTop = 120;
    }
  } else {
    // ── Pre-Printed Letterhead Stationery Mode (Empty Top Margin Reserved) ─────
    const startY = Math.max(35, topMarginPt);
    doc
      .fontSize(14)
      .font('Helvetica-Bold')
      .fillColor(primaryColor)
      .text(invoiceTypeTitle, 40, startY, { align: 'right' });

    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text(`Invoice No: ${invoice.invoice_number}`, 40, startY + 18, { align: 'right' })
      .text(`Date: ${invDateStr} | Due: ${dueDateStr}`, 40, startY + 28, { align: 'right' })
      .text(`Status: ${(invoice.status || 'draft').toUpperCase()}`, 40, startY + 38, { align: 'right' });

    metaTop = startY + 52;
  }

  // ── Two Column Meta Boxes (Billed To Customer & Project Details) ───────────

  // Box 1: Customer Details
  doc.rect(40, metaTop, 250, 75).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor(primaryColor).text('BILLED TO (CUSTOMER DETAILS)', 48, metaTop + 6);

  const customerName = invoice.customer_name || `Customer #${invoice.customer_id}`;
  const customerAddress = invoice.customer_address || 'Registered Office / Site Address';
  const custTaxLabel = customerCfg.tax_id_label || (isAedOrVat ? 'TRN / Tax ID: ' : 'GSTIN / Tax ID: ');
  const customerGst = (invoice as any).customer_gstin || (invoice as any).customer_gst_number || (invoice as any).customer_pan || 'Registered Client';
  const customerContact = `${invoice.customer_email || 'client@domain.com'}${invoice.customer_phone ? ` | ${invoice.customer_phone}` : ''}`;

  doc.font('Helvetica').fontSize(7.8).fillColor('#334155')
    .text('Customer Name: ', 48, metaTop + 19, { continued: true })
    .font('Helvetica-Bold').text(customerName)
    .font('Helvetica')
    .text('Billing Address: ', 48, metaTop + 30, { continued: true })
    .font('Helvetica-Bold').text(customerAddress, { width: 235, height: 10, ellipsis: true })
    .font('Helvetica')
    .text(custTaxLabel.endsWith(': ') ? custTaxLabel : `${custTaxLabel}: `, 48, metaTop + 42, { continued: true })
    .font('Helvetica-Bold').text(customerGst)
    .font('Helvetica')
    .text('Contact: ', 48, metaTop + 54, { continued: true })
    .font('Helvetica-Bold').text(customerContact, { width: 235, ellipsis: true });

  // Box 2: Project Information
  doc.rect(305, metaTop, 250, 75).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor(primaryColor).text('PROJECT & CONTRACT INFORMATION', 313, metaTop + 6);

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
  let tableTop = metaTop + 85;
  doc.rect(40, tableTop, 515, 18).fill(primaryColor);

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
          key = rawDesc.split('-')[0].trim() || 'Discipline';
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
      tableTop = !showHeader ? Math.max(35, topMarginPt) : 40;
      doc.rect(40, tableTop, 515, 18).fill(primaryColor);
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
  const wordsStr = numberToWords(totalAmount, curCode);

  // Left Box: Words, Bank Details, Remittance Terms
  const summaryBoxHeight = 115;
  if (rowY + summaryBoxHeight > 730) {
    doc.addPage();
    rowY = !showHeader ? Math.max(35, topMarginPt) : 40;
  }
  doc.rect(40, rowY, 305, summaryBoxHeight).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(7.5).text('AMOUNT IN WORDS', 48, rowY + 6);
  doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text(wordsStr, 48, rowY + 17, { width: 290 });

  if (paymentCfg.bank_name) {
    const bankLine = `Bank: ${paymentCfg.bank_name} | A/c: ${paymentCfg.account_number || ''}`;
    const codeLine = paymentCfg.ifsc_code ? `IFSC: ${paymentCfg.ifsc_code} | Branch: ${paymentCfg.branch || ''}` : (paymentCfg.iban ? `IBAN: ${paymentCfg.iban} | SWIFT: ${paymentCfg.swift_code || ''}` : (paymentCfg.routing_number ? `Routing: ${paymentCfg.routing_number}` : ''));
    doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
      .text('Bank Remittance Details:', 48, rowY + 38)
      .text(bankLine, 48, rowY + 48)
      .text(codeLine, 48, rowY + 58)
      .text(`Beneficiary: ${paymentCfg.account_name || compName}`, 48, rowY + 68)
      .text(`Payment Terms: ${paymentCfg.payment_terms || 'Net 30 days.'}`, 48, rowY + 79, { width: 290 });
  } else if (isAedOrVat) {
    doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
      .text('Bank Remittance Details (UAE):', 48, rowY + 38)
      .text(`Bank: ${(invoice as any).bank_name || 'Commercial Bank of Dubai'} | IBAN: ${(invoice as any).bank_account || 'AE070330000000001234567'}`, 48, rowY + 48)
      .text(`SWIFT / BIC: ${(invoice as any).bank_ifsc || 'CBDUAEAD'} | Branch: ${(invoice as any).bank_branch || 'Downtown Dubai Branch'}`, 48, rowY + 58)
      .text(`Beneficiary: ${compName}`, 48, rowY + 68)
      .text(`Payment Terms: Net 30 days. Please quote Invoice #${invoice.invoice_number} on remittance advice.`, 48, rowY + 79, { width: 290 });
  } else {
    doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
      .text('Bank Remittance Details:', 48, rowY + 38)
      .text(`Bank: ${(invoice as any).bank_name || 'HDFC Bank Ltd.'} | A/c No: ${(invoice as any).bank_account || '50200098765432'}`, 48, rowY + 48)
      .text(`IFSC: ${(invoice as any).bank_ifsc || 'HDFC0000123'} | Branch: ${(invoice as any).bank_branch || 'Industrial Finance Branch'}`, 48, rowY + 58)
      .text(`Beneficiary: ${compName}`, 48, rowY + 68)
      .text(`Payment Terms: Net 30 days. Please quote Invoice #${invoice.invoice_number} on remittance advice.`, 48, rowY + 79, { width: 290 });
  }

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

  if (isAedOrVat) {
    const taxLabel = (invoice as any).tax_name || `UAE VAT (${(invoice as any).tax_rate || 5}%)`;
    const appliedTax = foreignTax > 0 ? foreignTax : taxAmount;
    doc.font('Helvetica').fontSize(7.2).fillColor('#475569').text(`${taxLabel}:`, 363, sumY, { width: 75, ellipsis: true })
      .text(`${currencySymbol} ${appliedTax.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, sumY, { width: 108, align: 'right' });
    sumY += 10.5;
  } else if (cgst > 0 && sgst === 0) {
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
  doc.rect(355, rowY + 85, 200, 30).fill(primaryColor);
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff')
    .text(paidAmt > 0 ? 'BALANCE DUE:' : 'GRAND TOTAL:', 363, rowY + 95)
    .text(`${currencySymbol} ${(paidAmt > 0 ? balanceDue : totalAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 440, rowY + 95, { width: 108, align: 'right' });

  rowY += summaryBoxHeight + 12;

  // ── Authorized Signatory Section ──────────────────────────────────────────
  if (showFooter) {
    if (rowY + 50 > 750) {
      doc.addPage();
      rowY = !showHeader ? Math.max(35, topMarginPt) : 40;
    }

    doc.rect(40, rowY, 515, 45).fillAndStroke('#fafafa', '#e2e8f0');
    const declarationText = footerCfg.terms_and_conditions || (
      isAedOrVat
        ? 'Declaration: This is a computer-generated tax invoice issued under UAE Federal Decree-Law No. (8) of 2017 on Value Added Tax. No physical signature is required.'
        : 'Declaration: This is a computer-generated tax invoice issued under the applicable Goods and Services Tax Act. No physical signature is required.'
    );
    const signatoryLabel = footerCfg.signatory_label || `FOR ${compName.toUpperCase()}\nAuthorized Signatory`;

    doc.fillColor('#64748b').font('Helvetica').fontSize(6.8)
      .text(declarationText, 48, rowY + 8, { width: 310, height: 28, ellipsis: true });

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(7.5).text(signatoryLabel, 380, rowY + 8, { align: 'right', width: 165 });
    doc.font('Helvetica').fontSize(6.8).fillColor('#64748b').text(footerCfg.thank_you_message || '(Official Corporate Seal & Stamp)', 380, rowY + 28, { align: 'right', width: 165 });
  }
};

async function attachResolvedCompanyToDoc(docData: any, docType: string, docId?: number | null, isFinalized: boolean = false) {
  if (!docData) return;
  try {
    const { CompanyProfileService } = await import('../services/companyProfile.service');
    let ctx = isFinalized && docId ? await CompanyProfileService.getDocumentSnapshot(docType, docId) : null;
    if (!ctx) {
      ctx = await CompanyProfileService.getResolvedContext({
        projectId: docData.project_id ? Number(docData.project_id) : null,
        locationId: docData.company_location_id ? Number(docData.company_location_id) : null,
      });
      if (isFinalized && docId) {
        await CompanyProfileService.saveDocumentSnapshot(docType, docId, ctx, docData.template_snapshot || null).catch(() => { });
      }
    }
    const eff = ctx.effective || ({} as any);
    docData.company_profile = ctx.flatProfile;
    docData.company_bank = ctx.bank;
    if (!docData.company_name) docData.company_name = eff.company_name;
    if (!docData.company_address) docData.company_address = eff.address || eff.full_address;
    if (!docData.company_city_state) docData.company_city_state = [eff.city, eff.state, eff.postal_code].filter(Boolean).join(', ');
    if (!docData.company_gstin) docData.company_gstin = eff.tax_reg_number || eff.gstin;
    if (!docData.company_pan) docData.company_pan = eff.pan;

    const { TerminologyService } = await import('../services/terminology.service');
    docData._terminology = await TerminologyService.getAllResolved();
  } catch (err) {
    console.error('Error resolving centralized company profile for PDF:', err);
  }
}

export const generateInvoicePDF = async (invoice: InvoiceRow, res: Response) => {
  const isFinal = Boolean(invoice.status && invoice.status !== 'draft');
  await attachResolvedCompanyToDoc(invoice, 'invoice', invoice.invoice_id, isFinal);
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
      invoice.survey_id ? Number(invoice.survey_id) : null,
      (invoice as any).demand_id ? Number((invoice as any).demand_id) : null
    );
  } catch (err) {
    console.error('Error fetching matching site survey for invoice PDF:', err);
  }

  if (matchingSurvey) {
    try {
      if (!matchingSurvey.template_snapshot) {
        const { SiteSurveyTemplateRepository } = await import('../repositories/siteSurveyTemplate.repository');
        const tplId = matchingSurvey.template_id ? Number(matchingSurvey.template_id) : null;
        const tpl = (tplId ? await SiteSurveyTemplateRepository.getById(tplId) : null) || (await SiteSurveyTemplateRepository.getDefault());
        if (tpl) matchingSurvey.template_snapshot = tpl;
      }
      if (!matchingSurvey.company_profile) {
        const { SettingService } = await import('../services/setting.service');
        matchingSurvey.company_profile = await new SettingService().getCompanyProfile().catch(() => ({}));
      }
    } catch (err) {
      console.error('Error loading survey template/company profile for invoice PDF:', err);
    }

    let tplObj: any = matchingSurvey.template_snapshot || {};
    if (typeof tplObj === 'string') {
      try { tplObj = JSON.parse(tplObj); } catch { tplObj = {}; }
    }
    const invoicePagesCount = doc.bufferedPageRange().count;
    doc.addPage({
      size: tplObj.page_size === 'Letter' ? 'LETTER' : 'A4',
      layout: tplObj.orientation === 'landscape' ? 'landscape' : 'portrait',
      margins: { top: 25, bottom: 25, left: 25, right: 25 },
    });

    renderPhotographicReport(doc, matchingSurvey, invoicePagesCount);
  }

  doc.end();
};

export const generateQuotationPDF = async (quotation: any, res: Response) => {
  await attachResolvedCompanyToDoc(quotation, 'quotation', quotation?.quotation_id, Boolean(quotation?.status && quotation.status !== 'draft'));
  const doc = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: 35, bottom: 35, left: 40, right: 40 } });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Quotation-${quotation.quotation_code}.pdf"`);
  doc.pipe(res);

  renderQuotationContent(doc, quotation);
  doc.end();
};

export const generateQuotationPDFBuffer = async (quotation: any): Promise<Buffer> => {
  await attachResolvedCompanyToDoc(quotation, 'quotation', quotation?.quotation_id, Boolean(quotation?.status && quotation.status !== 'draft'));
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', bufferPages: true, margins: { top: 35, bottom: 35, left: 40, right: 40 } });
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
  // A. LABOUR & CONTRACTOR QUOTATION
  // ═══════════════════════════════════════════════════════════════════════════
  if (qType === 'labour') {
    let tplSnap: any = quotation.template_snapshot || {};
    if (typeof tplSnap === 'string') {
      try { tplSnap = JSON.parse(tplSnap); } catch { tplSnap = {}; }
    }
    const printLayout = quotation.print_layout_type || tplSnap.print_layout_type || 'with_header_footer';
    const showHeader = printLayout === 'with_header_footer' || printLayout === 'header_only' || (quotation.show_header !== 0 && tplSnap.show_header !== 0);
    const headerReserveMm = Number(quotation.header_space_mm ?? tplSnap.header_space_mm ?? 45);
    const headerReservePt = headerReserveMm * 2.83465;
    const leftMarginMm = Number(quotation.left_margin_mm ?? tplSnap.left_margin_mm ?? 15);
    const rightMarginMm = Number(quotation.right_margin_mm ?? tplSnap.right_margin_mm ?? 15);
    const leftMargin = Math.max(30, leftMarginMm * 2.83465);
    const rightMargin = Math.max(30, rightMarginMm * 2.83465);
    const contentWidth = 595.28 - leftMargin - rightMargin;

    const subMode = (quotation as any).labour_sub_mode || 'labour_contractor';
    const docTitle = subMode === 'contractor_only'
      ? 'OFFICIAL CONTRACTOR QUOTATION'
      : subMode === 'labour_only'
        ? 'OFFICIAL LABOUR QUOTATION'
        : 'LABOUR & CONTRACTOR QUOTATION';

    const topY = showHeader ? 45 : Math.max(45, headerReservePt);
    doc.fontSize(17).font('Helvetica-Bold').fillColor('#1e3a8a').text(docTitle, leftMargin, topY, { align: 'right', width: contentWidth });

    if (showHeader) {
      doc.fontSize(10).font('Helvetica-Bold').fillColor('#0f172a')
        .text('PMS Construction & Engineering Ltd.', leftMargin, topY)
        .font('Helvetica').fontSize(8.5).fillColor('#475569')
        .text('Labour & Contractor Contracting Division', leftMargin, topY + 14)
        .text(`Date: ${new Date(quotation.quotation_date).toLocaleDateString()}`, leftMargin, topY + 27);
    }

    const detailsTop = topY + 55;
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#1e3a8a').text('Quotation Details', leftMargin, detailsTop);
    doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b')
      .text(`Quotation Code: ${quotation.quotation_code}`, leftMargin, detailsTop + 14)
      .text(`Revision No: ${quotation.revision_number || 1}`, leftMargin, detailsTop + 27)
      .text(`Scope: ${subMode.replace(/_/g, ' ').toUpperCase()}`, leftMargin, detailsTop + 40)
      .text(`Status: ${(quotation.status || 'draft').toUpperCase()}`, leftMargin, detailsTop + 53);

    const col2X = leftMargin + contentWidth * 0.52;
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#1e3a8a').text('Client & Site', col2X, detailsTop);
    doc.font('Helvetica').fontSize(8.5).fillColor('#1e293b')
      .text(`Customer: ${quotation.customer_name || 'N/A'}`, col2X, detailsTop + 14)
      .text(`Project: ${quotation.project_name || 'General Project'}`, col2X, detailsTop + 27)
      .text(`Contact: ${quotation.contact_person || 'N/A'}`, col2X, detailsTop + 40)
      .text(`Site: ${quotation.project_address || quotation.customer_address || 'N/A'}`, col2X, detailsTop + 53, { width: contentWidth * 0.48 });

    let itemTop = detailsTop + 80;
    let totalLabourCost = 0;
    let totalContractorCost = 0;

    // Gather all labour & contractor rows
    const allLabours: any[] = [];
    const allContractors: any[] = [];
    for (const d of disciplines) {
      const dLabours = (d.labours || []).filter((l: any) => l.costing_category !== 'contractor');
      const dContractors = (d.contractors && d.contractors.length > 0)
        ? d.contractors
        : (d.labours || []).filter((l: any) => l.costing_category === 'contractor');

      for (const l of dLabours) {
        allLabours.push({ ...l, discipline_name: d.discipline_name });
      }
      for (const c of dContractors) {
        allContractors.push({ ...c, discipline_name: d.discipline_name });
      }
    }

    // 1. Labour Costing Table
    if (allLabours.length > 0 && subMode !== 'contractor_only') {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#1e3a8a').text('LABOUR COSTING', leftMargin, itemTop);
      itemTop += 14;
      doc.rect(leftMargin, itemTop, contentWidth, 20).fill('#1e3a8a');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8)
        .text('#', leftMargin + 5, itemTop + 6, { width: 20 })
        .text('Discipline / Labour Role', leftMargin + 28, itemTop + 6, { width: 175 })
        .text('Workers', leftMargin + 208, itemTop + 6, { width: 42, align: 'right' })
        .text('Qty', leftMargin + 255, itemTop + 6, { width: 45, align: 'right' })
        .text('Unit', leftMargin + 305, itemTop + 6, { width: 40, align: 'center' })
        .text('Rate', leftMargin + 350, itemTop + 6, { width: 65, align: 'right' })
        .text(`Amount (${curSym})`, leftMargin + 420, itemTop + 6, { width: contentWidth - 425, align: 'right' });

      itemTop += 24;
      doc.fillColor('#0f172a').font('Helvetica').fontSize(8);
      allLabours.forEach((l, idx) => {
        if (itemTop > 700) { doc.addPage(); itemTop = 50; }
        const amt = Number(l.amount || 0);
        totalLabourCost += amt;
        doc.text(String(idx + 1), leftMargin + 5, itemTop, { width: 20 });
        doc.text(`${l.discipline_name || 'Scope'}: ${l.labour_name || l.role || 'Labour'}`, leftMargin + 28, itemTop, { width: 175, ellipsis: true });
        doc.text(String(l.worker_count || l.crew_size || 1), leftMargin + 208, itemTop, { width: 42, align: 'right' });
        doc.text(Number(l.hours || 0).toFixed(2), leftMargin + 255, itemTop, { width: 45, align: 'right' });
        doc.text(l.unit || 'Days', leftMargin + 305, itemTop, { width: 40, align: 'center' });
        doc.text(Number(l.rate || 0).toFixed(2), leftMargin + 350, itemTop, { width: 65, align: 'right' });
        doc.text(amt.toFixed(2), leftMargin + 420, itemTop, { width: contentWidth - 425, align: 'right' });
        itemTop += 16;
      });
      itemTop += 10;
    }

    // 2. Contractor Costing Table
    if (allContractors.length > 0 && subMode !== 'labour_only') {
      if (itemTop > 650) { doc.addPage(); itemTop = 50; }
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#6d28d9').text('CONTRACTOR COSTING', leftMargin, itemTop);
      itemTop += 14;
      doc.rect(leftMargin, itemTop, contentWidth, 20).fill('#6d28d9');
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8)
        .text('#', leftMargin + 5, itemTop + 6, { width: 20 })
        .text('Contractor / Scope of Work', leftMargin + 28, itemTop + 6, { width: 175 })
        .text('Method', leftMargin + 208, itemTop + 6, { width: 55 })
        .text('Qty', leftMargin + 268, itemTop + 6, { width: 40, align: 'right' })
        .text('Unit', leftMargin + 312, itemTop + 6, { width: 40, align: 'center' })
        .text('Rate', leftMargin + 356, itemTop + 6, { width: 60, align: 'right' })
        .text(`Amount (${curSym})`, leftMargin + 420, itemTop + 6, { width: contentWidth - 425, align: 'right' });

      itemTop += 24;
      doc.fillColor('#0f172a').font('Helvetica').fontSize(8);
      allContractors.forEach((c, idx) => {
        if (itemTop > 700) { doc.addPage(); itemTop = 50; }
        const amt = Number(c.amount || 0);
        totalContractorCost += amt;
        const cName = c.contractor_name || c.labour_name || 'Contractor';
        const desc = c.work_description || c.remarks || c.discipline_name || '';
        doc.text(String(idx + 1), leftMargin + 5, itemTop, { width: 20 });
        doc.text(`${cName}${desc ? ` — ${desc}` : ''}`, leftMargin + 28, itemTop, { width: 175, ellipsis: true });
        doc.text((c.contract_type || 'qty_rate').replace(/_/g, ' '), leftMargin + 208, itemTop, { width: 55, ellipsis: true });
        doc.text(Number(c.quantity || c.hours || 1).toFixed(2), leftMargin + 268, itemTop, { width: 40, align: 'right' });
        doc.text(c.unit || 'Job', leftMargin + 312, itemTop, { width: 40, align: 'center' });
        doc.text(Number(c.rate || 0).toFixed(2), leftMargin + 356, itemTop, { width: 60, align: 'right' });
        doc.text(amt.toFixed(2), leftMargin + 420, itemTop, { width: contentWidth - 425, align: 'right' });
        itemTop += 16;
      });
      itemTop += 10;
    }

    if (itemTop > 640) { doc.addPage(); itemTop = 50; }
    let currentY = itemTop + 8;
    const sumX = leftMargin + contentWidth - 230;
    doc.moveTo(sumX, currentY).lineTo(leftMargin + contentWidth, currentY).strokeColor('#cbd5e1').stroke();
    currentY += 8;

    if (totalLabourCost > 0 && totalContractorCost > 0) {
      doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text('Total Labour Cost:', sumX, currentY);
      doc.text(`${curSym} ${totalLabourCost.toFixed(2)}`, sumX + 130, currentY, { width: 100, align: 'right' });
      currentY += 14;
      doc.text('Total Contractor Cost:', sumX, currentY);
      doc.text(`${curSym} ${totalContractorCost.toFixed(2)}`, sumX + 130, currentY, { width: 100, align: 'right' });
      currentY += 14;
    }

    doc.font('Helvetica-Bold').fontSize(9).fillColor('#0f172a').text('Subtotal:', sumX, currentY);
    doc.font('Helvetica').text(`${curSym} ${Number(quotation.subtotal_amount || 0).toFixed(2)}`, sumX + 130, currentY, { width: 100, align: 'right' });
    currentY += 15;

    if (Number(quotation.discount_amount || 0) > 0) {
      doc.font('Helvetica').text('Discount:', sumX, currentY);
      doc.text(`- ${curSym} ${Number(quotation.discount_amount).toFixed(2)}`, sumX + 130, currentY, { width: 100, align: 'right' });
      currentY += 15;
    }

    doc.font('Helvetica').text(`Tax (${Number(quotation.tax_percentage || 0)}%):`, sumX, currentY);
    doc.text(`${curSym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, sumX + 130, currentY, { width: 100, align: 'right' });
    currentY += 15;

    doc.moveTo(sumX, currentY).lineTo(leftMargin + contentWidth, currentY).strokeColor('#000000').stroke();
    currentY += 6;
    doc.font('Helvetica-Bold').fontSize(10).text('Grand Total:', sumX, currentY);
    doc.text(`${curSym} ${Number(quotation.total_amount || 0).toFixed(2)}`, sumX + 130, currentY, { width: 100, align: 'right' });

    currentY += 32;
    doc.moveTo(leftMargin + contentWidth - 150, currentY).lineTo(leftMargin + contentWidth, currentY).strokeColor('#94a3b8').stroke();
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', leftMargin + contentWidth - 150, currentY + 5, { width: 150, align: 'center' });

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
  const tplSnapshot = typeof quotation.template_snapshot === 'string'
    ? JSON.parse(quotation.template_snapshot)
    : (quotation.template_snapshot || {});

  const rawPageSettings = tplSnapshot.page_settings || quotation.page_settings || {};
  const pageSettings = typeof rawPageSettings === 'string' ? JSON.parse(rawPageSettings) : rawPageSettings;
  const accentColor = pageSettings.accentColor || '#0284c7';
  const designPreset = pageSettings.designPreset || quotation.layout_type || 'modern_geometric';

  // Letterhead and Print Spacing Configuration
  const printLayoutType = quotation.print_layout_type || tplSnapshot.print_layout_type || 'with_header_footer';
  const isPreprintedLetterhead = printLayoutType === 'without_header_footer';

  const showHeader = isPreprintedLetterhead
    ? (quotation.show_header !== undefined ? Boolean(quotation.show_header) : Boolean(tplSnapshot.show_header ?? 0))
    : (quotation.show_header !== undefined ? Boolean(quotation.show_header) : Boolean(tplSnapshot.show_header ?? 1));

  const showFooter = isPreprintedLetterhead
    ? (quotation.show_footer !== undefined ? Boolean(quotation.show_footer) : Boolean(tplSnapshot.show_footer ?? 0))
    : (quotation.show_footer !== undefined ? Boolean(quotation.show_footer) : Boolean(tplSnapshot.show_footer ?? 1));

  const reserveHeaderSpace = quotation.reserve_header_space !== undefined
    ? Boolean(quotation.reserve_header_space)
    : (tplSnapshot.reserve_header_space !== undefined ? Boolean(tplSnapshot.reserve_header_space) : isPreprintedLetterhead);

  const reserveFooterSpace = quotation.reserve_footer_space !== undefined
    ? Boolean(quotation.reserve_footer_space)
    : (tplSnapshot.reserve_footer_space !== undefined ? Boolean(tplSnapshot.reserve_footer_space) : isPreprintedLetterhead);

  const headerSpaceMm = Number(quotation.header_space_mm ?? tplSnapshot.header_space_mm ?? 45.00);
  const footerSpaceMm = Number(quotation.footer_space_mm ?? tplSnapshot.footer_space_mm ?? 30.00);
  const leftMarginMm = Number(quotation.left_margin_mm ?? tplSnapshot.left_margin_mm ?? 15.00);
  const rightMarginMm = Number(quotation.right_margin_mm ?? tplSnapshot.right_margin_mm ?? 15.00);

  // Conversion: 1 mm = 72 / 25.4 = 2.83465 pt
  const mmToPt = 2.83465;
  const topMarginPt = isPreprintedLetterhead && reserveHeaderSpace ? Math.max(15, headerSpaceMm * mmToPt) : 42;
  const bottomMarginPt = isPreprintedLetterhead && reserveFooterSpace ? Math.max(15, footerSpaceMm * mmToPt) : 38;
  const leftMarginPt = Math.max(25, leftMarginMm * mmToPt);
  const rightMarginPt = Math.max(25, rightMarginMm * mmToPt);
  const printableWidthPt = 595.28 - leftMarginPt - rightMarginPt;
  const maxContentY = 841.89 - bottomMarginPt - 15;

  const sectionsConfig: any[] = tplSnapshot.sections_config || quotation.sections_config || null;
  const footerNote = quotation.footer_note || tplSnapshot.footer_text || 'Thank you for your business!';
  let currentY = topMarginPt;

  const ensurePageSpace = (neededHeight: number) => {
    if (currentY + neededHeight > maxContentY) {
      doc.addPage();
      currentY = topMarginPt;
      return true;
    }
    return false;
  };

  // Render Functions
  const renderCompanyHeader = (secTitle?: string) => {
    if (isPreprintedLetterhead || !showHeader) {
      // In pre-printed letterhead mode: do NOT render company logo/header/details.
      // Top space is reserved blank for physical stationery paper.
      currentY = topMarginPt;
      return;
    }

    doc.rect(leftMarginPt, currentY - 10, printableWidthPt, 3).fill(accentColor);
    const headerTop = currentY;

    // Left Column: Company Details
    doc
      .fontSize(11)
      .font('Helvetica-Bold')
      .fillColor('#1e293b')
      .text('PMS Construction & Engineering Ltd.', leftMarginPt, headerTop, { width: printableWidthPt * 0.54 })
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text('Turnkey Discipline Contracting Division', leftMarginPt, headerTop + 14, { width: printableWidthPt * 0.54 })
      .text(`Date of Issue: ${new Date(quotation.quotation_date).toLocaleDateString('en-IN')}`, leftMarginPt, headerTop + 26, { width: printableWidthPt * 0.54 });

    // Right Column: Title & Reference
    const formatTitle = quotation.format_template_name || tplSnapshot.template_name
      ? String(quotation.format_template_name || tplSnapshot.template_name).toUpperCase()
      : 'DISCIPLINE WORK SCOPE';
    doc
      .fontSize(15)
      .font('Helvetica-Bold')
      .fillColor(accentColor)
      .text('QUOTATION', leftMarginPt + printableWidthPt * 0.55, headerTop, { width: printableWidthPt * 0.45, align: 'right' });

    doc
      .fontSize(8.5)
      .font('Helvetica-Bold')
      .fillColor(accentColor)
      .text(formatTitle, leftMarginPt + printableWidthPt * 0.55, headerTop + 17, { width: printableWidthPt * 0.45, align: 'right' });

    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#64748b')
      .text(`Ref: ${quotation.quotation_code} | Rev: ${quotation.revision_number || 1}`, leftMarginPt + printableWidthPt * 0.55, headerTop + 29, { width: printableWidthPt * 0.45, align: 'right' });

    // Divider
    doc.moveTo(leftMarginPt, headerTop + 45).lineTo(leftMarginPt + printableWidthPt, headerTop + 45).strokeColor('#e2e8f0').lineWidth(0.8).stroke();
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
      ensurePageSpace(cardHeight * 2 + 20);
      const topY = currentY;
      const bottomY = topY + cardHeight + 8;
      if (arrangement === 'bottom_top') {
        renderClientCard(leftMarginPt, topY, printableWidthPt, cardHeight);
        renderQuoteCard(leftMarginPt, bottomY, printableWidthPt, cardHeight);
      } else {
        renderQuoteCard(leftMarginPt, topY, printableWidthPt, cardHeight);
        renderClientCard(leftMarginPt, bottomY, printableWidthPt, cardHeight);
      }
      currentY = bottomY + cardHeight + 14;
    } else {
      // Side by Side
      const cardHeight = 72;
      ensurePageSpace(cardHeight + 14);
      let leftW = (printableWidthPt - 12) * 0.49;
      let rightW = (printableWidthPt - 12) * 0.51;
      let leftX = leftMarginPt;
      let rightX = leftMarginPt + leftW + 12;
      if (widthMode === 'split_60_40') {
        leftW = (printableWidthPt - 12) * 0.6;
        rightW = (printableWidthPt - 12) * 0.4;
        rightX = leftMarginPt + leftW + 12;
      } else if (widthMode === 'split_40_60') {
        leftW = (printableWidthPt - 12) * 0.4;
        rightW = (printableWidthPt - 12) * 0.6;
        rightX = leftMarginPt + leftW + 12;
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

    ensurePageSpace(50);

    const tableHeading = title || 'Turnkey Disciplines & Scope Breakdown';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b').text(tableHeading, leftMarginPt, currentY);
    currentY += 12;

    const colDefs = {
      numX: leftMarginPt + 5,
      numW: 20,
      scopeX: leftMarginPt + 26,
      scopeW: printableWidthPt * 0.21,
      itemX: leftMarginPt + 28 + printableWidthPt * 0.21,
      itemW: printableWidthPt * 0.33,
      qtyX: leftMarginPt + printableWidthPt * 0.63,
      qtyW: printableWidthPt * 0.07,
      unitX: leftMarginPt + printableWidthPt * 0.70,
      unitW: printableWidthPt * 0.08,
      rateX: leftMarginPt + printableWidthPt * 0.78,
      rateW: printableWidthPt * 0.10,
      amtX: leftMarginPt + printableWidthPt * 0.88,
      amtW: printableWidthPt * 0.12 - 4,
    };

    const drawTableHeader = (y: number) => {
      doc.rect(leftMarginPt, y, printableWidthPt, 20).fill(accentColor);
      doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7.5)
        .text('#', colDefs.numX, y + 6, { width: colDefs.numW })
        .text('Discipline Scope', colDefs.scopeX, y + 6, { width: colDefs.scopeW })
        .text('Item Name & Specifications', colDefs.itemX, y + 6, { width: colDefs.itemW })
        .text('Qty', colDefs.qtyX, y + 6, { width: colDefs.qtyW, align: 'right' })
        .text('Unit', colDefs.unitX, y + 6, { width: colDefs.unitW, align: 'right' })
        .text('Rate', colDefs.rateX, y + 6, { width: colDefs.rateW, align: 'right' })
        .text(`Amount (${curSym})`, colDefs.amtX, y + 6, { width: colDefs.amtW, align: 'right' });
    };

    drawTableHeader(currentY);
    let itemTop = currentY + 24;
    let discRowIdx = 1;

    for (const d of disciplines) {
      const displayQty = d.quantity != null ? d.quantity : 1;
      const displayRate = d.rate != null ? d.rate : 0;
      const displayAmount = d.amount != null ? d.amount : Number(displayQty) * Number(displayRate);
      const scopeText = d.discipline_name || 'Discipline Scope';
      const itemText = d.item_name
        ? `${d.item_name}${d.description ? ` - ${d.description}` : ''}`
        : (d.description || 'Discipline Work Item');

      doc.font('Helvetica-Bold').fontSize(7.5);
      const hScope = doc.heightOfString(scopeText, { width: colDefs.scopeW });
      doc.font('Helvetica').fontSize(7.5);
      const hItem = doc.heightOfString(itemText, { width: colDefs.itemW });
      const rowH = Math.max(18, Math.ceil(Math.max(hScope, hItem)) + 7);

      if (itemTop + rowH > maxContentY) {
        doc.addPage();
        itemTop = topMarginPt;
        drawTableHeader(itemTop);
        itemTop += 24;
      }

      if (discRowIdx % 2 === 0) {
        doc.rect(leftMarginPt, itemTop - 3, printableWidthPt, rowH).fill('#f8fafc');
      }

      doc.fillColor('#334155').font('Helvetica').fontSize(7.5);
      doc.text(String(discRowIdx++), colDefs.numX, itemTop, { width: colDefs.numW });
      doc.font('Helvetica-Bold').fillColor('#1e293b').text(scopeText, colDefs.scopeX, itemTop, { width: colDefs.scopeW });
      doc.font('Helvetica').fillColor('#334155').text(itemText, colDefs.itemX, itemTop, { width: colDefs.itemW });
      doc.text(String(displayQty), colDefs.qtyX, itemTop, { width: colDefs.qtyW, align: 'right' });
      doc.text(d.unit || 'Nos', colDefs.unitX, itemTop, { width: colDefs.unitW, align: 'right' });
      doc.text(Number(displayRate).toFixed(2), colDefs.rateX, itemTop, { width: colDefs.rateW, align: 'right' });
      doc.font('Helvetica-Bold').fillColor('#0f172a').text(Number(displayAmount).toFixed(2), colDefs.amtX, itemTop, { width: colDefs.amtW, align: 'right' });

      itemTop += rowH;
    }

    doc.moveTo(leftMarginPt, itemTop).lineTo(leftMarginPt + printableWidthPt, itemTop).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
    currentY = itemTop + 14;
  };

  const renderTotalsSummary = (styles?: any) => {
    ensurePageSpace(90);

    const subtotal = Number(quotation.subtotal_amount || 0);
    const discountAmt = Number(quotation.discount_amount || 0);
    const taxableAmt = Math.max(0, subtotal - discountAmt);

    const alignment = styles?.divAlignment || 'right';
    let summaryBoxW = Math.min(270, printableWidthPt);
    let summaryBoxX = leftMarginPt + printableWidthPt - summaryBoxW;
    if (alignment === 'left') {
      summaryBoxX = leftMarginPt;
    } else if (alignment === 'center' || styles?.widthMode === 'full') {
      summaryBoxX = leftMarginPt;
      summaryBoxW = printableWidthPt;
    }

    doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569').text('Discipline Subtotal:', summaryBoxX, currentY);
    doc.font('Helvetica').fontSize(8).fillColor('#0f172a').text(`${curSym} ${subtotal.toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? summaryBoxW - 170 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
    currentY += 14;

    if (discountAmt > 0 && styles?.showDiscount !== false) {
      doc.font('Helvetica').fillColor('#dc2626').text('Discount:', summaryBoxX, currentY);
      doc.text(`- ${curSym} ${discountAmt.toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? summaryBoxW - 170 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
      currentY += 14;

      doc.font('Helvetica-Bold').fillColor('#475569').text('Taxable Amount:', summaryBoxX, currentY);
      doc.font('Helvetica').fillColor('#0f172a').text(`${curSym} ${taxableAmt.toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? summaryBoxW - 170 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
      currentY += 14;
    }

    const qTaxes = quotation.taxes || [];
    if (styles?.showTaxBreakdown !== false) {
      if (qTaxes.length > 0) {
        for (const t of qTaxes) {
          doc.font('Helvetica').fillColor('#475569').text(`${t.tax_name} (${t.tax_percentage}%):`, summaryBoxX, currentY);
          doc.text(`${curSym} ${Number(t.tax_amount || 0).toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? summaryBoxW - 170 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
          currentY += 14;
        }
      } else {
        const taxPct = Number(quotation.tax_percentage || 0);
        doc.font('Helvetica').fillColor('#475569').text(`Tax (${taxPct}%):`, summaryBoxX, currentY);
        doc.text(`${curSym} ${Number(quotation.tax_amount || 0).toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? summaryBoxW - 170 : 110), currentY, { width: summaryBoxW > 300 ? 170 : 155, align: 'right' });
        currentY += 14;
      }
    }

    doc.rect(summaryBoxX - 5, currentY, summaryBoxW + 5, 20).fill('#f1f5f9');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(accentColor).text('Grand Total:', summaryBoxX, currentY + 5);
    doc.text(`${curSym} ${Number(quotation.total_amount || 0).toFixed(2)}`, summaryBoxX + (summaryBoxW > 300 ? summaryBoxW - 180 : 100), currentY + 5, { width: summaryBoxW > 300 ? 180 : 165, align: 'right' });
    currentY += 30;
  };

  const renderPaymentMilestones = (title?: string) => {
    const slabs = quotation.payment_slabs || [];
    if (!slabs || slabs.length === 0) return;

    const estimatedSlabHeight = 35 + (slabs.length * 16);
    ensurePageSpace(estimatedSlabHeight);

    const heading = title || 'Payment Schedule & Milestones:';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1e293b').text(heading, leftMarginPt, currentY);
    currentY += 10;

    doc.rect(leftMarginPt, currentY, printableWidthPt, 16).fill(accentColor);
    const colX = leftMarginPt;
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(7)
      .text('#', colX + 4, currentY + 4, { width: 16 })
      .text('Milestone / Slab Name', colX + 22, currentY + 4, { width: printableWidthPt * 0.22 })
      .text('Description / Trigger Stage', colX + 24 + printableWidthPt * 0.22, currentY + 4, { width: printableWidthPt * 0.26 })
      .text('% Share', colX + printableWidthPt * 0.54, currentY + 4, { width: printableWidthPt * 0.08, align: 'right' })
      .text(`Main Amount`, colX + printableWidthPt * 0.64, currentY + 4, { width: printableWidthPt * 0.12, align: 'right' })
      .text(`Tax / Disc`, colX + printableWidthPt * 0.78, currentY + 4, { width: printableWidthPt * 0.10, align: 'right' })
      .text(`Total (${curSym})`, colX + printableWidthPt * 0.90, currentY + 4, { width: printableWidthPt * 0.10, align: 'right' });
    currentY += 18;

    let sIdx = 1;
    for (const s of slabs) {
      if (currentY + 16 > maxContentY) {
        doc.addPage();
        currentY = topMarginPt;
      }
      if (sIdx % 2 === 0) { doc.rect(leftMarginPt, currentY - 2, printableWidthPt, 14).fill('#f8fafc'); }

      const pct = s.percentage != null ? Number(s.percentage) : 0;
      const subtotalVal = Number(quotation.subtotal_amount || 0);
      const grandTotalVal = Number(quotation.total_amount || 0);

      const mainAmt = s.base_amount != null
        ? Number(s.base_amount)
        : (pct > 0 && subtotalVal > 0 ? (subtotalVal * pct) / 100 : Number(s.fixed_amount || s.calculated_amount || 0));

      let totalAmt = Number(s.calculated_amount || s.fixed_amount || 0);
      if (totalAmt <= 0 && pct > 0 && grandTotalVal > 0) {
        totalAmt = (grandTotalVal * pct) / 100;
      } else if (totalAmt <= 0 && mainAmt > 0) {
        totalAmt = mainAmt;
      }

      const taxDiscAmt = totalAmt - mainAmt;

      doc.fillColor('#334155').font('Helvetica').fontSize(7.2);
      doc.text(String(sIdx++), colX + 4, currentY, { width: 16 });
      doc.font('Helvetica-Bold').fillColor('#1e293b').text(s.slab_name || 'Milestone', colX + 22, currentY, { width: printableWidthPt * 0.22, ellipsis: true });
      doc.font('Helvetica').fillColor('#475569').text(s.description || s.milestone_name || 'Upon completion of stage', colX + 24 + printableWidthPt * 0.22, currentY, { width: printableWidthPt * 0.26, ellipsis: true });
      doc.text(pct > 0 ? `${pct.toFixed(1)}%` : '-', colX + printableWidthPt * 0.54, currentY, { width: printableWidthPt * 0.08, align: 'right' });
      doc.font('Helvetica').fillColor('#0f172a').text(mainAmt.toFixed(2), colX + printableWidthPt * 0.64, currentY, { width: printableWidthPt * 0.12, align: 'right' });
      doc.font('Helvetica').fillColor(taxDiscAmt > 0 ? '#059669' : (taxDiscAmt < 0 ? '#dc2626' : '#64748b'))
        .text(`${taxDiscAmt > 0 ? '+' : ''}${taxDiscAmt.toFixed(2)}`, colX + printableWidthPt * 0.78, currentY, { width: printableWidthPt * 0.10, align: 'right' });
      doc.font('Helvetica-Bold').fillColor('#0f172a').text(totalAmt.toFixed(2), colX + printableWidthPt * 0.90, currentY, { width: printableWidthPt * 0.10, align: 'right' });
      currentY += 15;
    }
    doc.moveTo(leftMarginPt, currentY).lineTo(leftMarginPt + printableWidthPt, currentY).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
    currentY += 14;
  };

  const renderTermsConditions = (title?: string) => {
    const snapshots = quotation.terms_snapshots || [];
    const hasTerms = snapshots.length > 0 || quotation.terms_conditions;
    if (!hasTerms) return;

    ensurePageSpace(40);
    const heading = title || 'Terms & Conditions:';
    doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text(heading, leftMarginPt, currentY);
    currentY += 10;

    for (const s of snapshots) {
      if (currentY + 14 > maxContentY) {
        doc.addPage();
        currentY = topMarginPt;
      }
      doc.fontSize(7.5).font('Helvetica-Bold').fillColor('#334155').text(`• ${s.title}: `, leftMarginPt, currentY, { continued: true });
      doc.font('Helvetica').fillColor('#475569').text(s.description || '', { width: printableWidthPt - 20 });
      currentY += 11;
    }

    if (quotation.terms_conditions && snapshots.length === 0) {
      doc.fontSize(7.5).font('Helvetica').fillColor('#475569').text(quotation.terms_conditions, leftMarginPt, currentY, { width: printableWidthPt });
      currentY += 14;
    }
    currentY += 6;
  };

  const renderBankDetails = (title?: string, styles?: any) => {
    ensurePageSpace(60);
    const heading = title || 'Bank Account & Remittance Details:';
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(accentColor).text(heading, leftMarginPt, currentY);
    currentY += 12;

    const bInfo = pageSettings.bankInfo || {};
    const alignment = styles?.divAlignment || 'left';
    let boxW = Math.min(280, printableWidthPt);
    let boxX = leftMarginPt;
    if (alignment === 'right') {
      boxX = leftMarginPt + printableWidthPt - boxW;
    } else if (alignment === 'center' || styles?.widthMode === 'full') {
      boxX = leftMarginPt;
      boxW = printableWidthPt;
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
    ensurePageSpace(60);
    const sigY = Math.min(Math.max(currentY + 25, 680), maxContentY - 10);
    const arrangement = styles?.divArrangement || 'left_right';
    const sigColW = Math.min(160, printableWidthPt * 0.38);

    if (arrangement === 'right_left') {
      doc.moveTo(leftMarginPt, sigY).lineTo(leftMarginPt + sigColW, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', leftMarginPt, sigY + 5, { width: sigColW, align: 'center' });

      doc.moveTo(leftMarginPt + printableWidthPt - sigColW, sigY).lineTo(leftMarginPt + printableWidthPt, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Client Acceptance Signature', leftMarginPt + printableWidthPt - sigColW, sigY + 5, { width: sigColW, align: 'center' });
    } else {
      doc.moveTo(leftMarginPt, sigY).lineTo(leftMarginPt + sigColW, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Client Acceptance Signature', leftMarginPt, sigY + 5, { width: sigColW, align: 'center' });

      doc.moveTo(leftMarginPt + printableWidthPt - sigColW, sigY).lineTo(leftMarginPt + printableWidthPt, sigY).strokeColor('#94a3b8').lineWidth(0.8).stroke();
      doc.fontSize(8).font('Helvetica-Bold').fillColor('#1e293b').text('Authorized Signatory', leftMarginPt + printableWidthPt - sigColW, sigY + 5, { width: sigColW, align: 'center' });
    }
    currentY = sigY + 25;
  };

  const renderCustomText = (text: string, title?: string) => {
    if (!text || !text.trim()) return;
    ensurePageSpace(30);
    if (title) {
      doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e293b').text(title, leftMarginPt, currentY);
      currentY += 10;
    }
    doc.fontSize(7.8).font('Helvetica').fillColor('#334155').text(text, leftMarginPt, currentY, { width: printableWidthPt });
    currentY += 14;
  };

  // Dispatch Sections Execution
  if (Array.isArray(sectionsConfig) && sectionsConfig.length > 0) {
    for (const sec of sectionsConfig) {
      if (sec.visible === false) continue;

      // Only advance page if explicitly asked via page_break section
      if (sec.type === 'page_break') {
        doc.addPage();
        currentY = topMarginPt;
        continue;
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
  if (isPreprintedLetterhead && !showFooter) {
    // Under without_header_footer (pre-printed letterhead) without digital footer:
    // Strictly preserve blank footer space for physical stationery paper.
  } else {
    const range = doc.bufferedPageRange();
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // Prevent PDFKit from creating extra blank pages during footer write
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = 805;
      doc.moveTo(leftMarginPt, footerY).lineTo(leftMarginPt + printableWidthPt, footerY).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      doc.fontSize(7.5).font('Helvetica').fillColor('#94a3b8').text(
        footerNote,
        leftMarginPt,
        footerY + 7,
        { width: printableWidthPt - 160, ellipsis: true }
      );
      doc.fontSize(7.5).font('Helvetica').fillColor('#64748b').text(
        `Page ${i + 1} of ${range.count}`,
        leftMarginPt + printableWidthPt - 150,
        footerY + 7,
        { width: 150, align: 'right' }
      );
    }
    doc.page.margins.bottom = prevBottom;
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

  const cp = survey.company_profile || {};
  const compName = cp.company_name || 'PMS Construction & Engineering';
  const compLegal = cp.legal_name || cp.business_description || 'Project Management & Engineering Solutions';
  const compAddr = [cp.address, cp.city, cp.state, cp.country].filter(Boolean).join(', ') || 'Registered Office';
  const compContact = [cp.phone ? `Tel: ${cp.phone}` : '', cp.email || ''].filter(Boolean).join('  |  ') || '';

  // Company Branding (Left side)
  doc
    .fillColor(colors.primaryDark)
    .font('Helvetica-Bold')
    .fontSize(14)
    .text(compName, marginLeft + 16, curY + 10);

  doc
    .fillColor(colors.textMuted)
    .font('Helvetica')
    .fontSize(8)
    .text(compLegal, marginLeft + 16, curY + 27)
    .text(compAddr, marginLeft + 16, curY + 39)
    .text(compContact, marginLeft + 16, curY + 50);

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
      doc.text(`${(survey.company_profile?.company_name || 'PMS Construction')} — SITE SURVEY REPORT`, marginLeft, 14, { width: 300, lineBreak: false });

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
      .text(`${survey.company_profile?.company_name || 'PMS Construction'}  |  Confidential  |  Generated by PMS ERP`, marginLeft, footerTop + 6, {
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
  let tpl: any = survey.template_snapshot || {};
  if (typeof tpl === 'string') {
    try { tpl = JSON.parse(tpl); } catch { tpl = {}; }
  }
  const pageSize = tpl.page_size === 'Letter' ? 'LETTER' : 'A4';
  const orientation = tpl.orientation === 'landscape' ? 'landscape' : 'portrait';
  const doc = new PDFDocument({
    size: pageSize,
    layout: orientation,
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

export function renderPhotographicReport(doc: any, survey: any, startPageIndex: number = 0) {
  let tpl: any = survey.template_snapshot || {};
  if (typeof tpl === 'string') {
    try { tpl = JSON.parse(tpl); } catch { tpl = {}; }
  }
  const tplPrimary = tpl.primary_color || '#0f172a';
  const tplSecondary = tpl.secondary_color || '#3b82f6';
  const tplHeaderBg = tpl.header_bg || tplPrimary;
  const tplAccent = tpl.accent_color || '#e2e8f0';
  const tplFooterBg = tpl.footer_bg || '#ffffff';
  const tplBorder = tpl.border_color || '#0f172a';
  const tplText = tpl.text_color || '#0f172a';
  const tplStyle = tpl.design_style || 'corporate';
  const tplHeaderCfg = tpl.header_config || {};
  const tplFooterCfg = tpl.footer_config || {};
  const tplSectionsCfg = tpl.sections_config || {};
  const tplFieldsCfg = tpl.fields_config || {};

  const fontBase = tpl.font_family === 'Times-Roman' ? 'Times-Roman' : tpl.font_family === 'Courier' ? 'Courier' : 'Helvetica';
  const fontBold = tpl.font_family === 'Times-Roman' ? 'Times-Bold' : tpl.font_family === 'Courier' ? 'Courier-Bold' : 'Helvetica-Bold';
  const fontOblique = tpl.font_family === 'Times-Roman' ? 'Times-Italic' : tpl.font_family === 'Courier' ? 'Courier-Oblique' : 'Helvetica-Oblique';
  const baseFontSize = Number(tpl.font_size || 9);

  const rawReportTitle = tplHeaderCfg.report_title || 'PHOTOGRAPHIC REPORT';
  const reportTitle = survey._terminology
    ? (() => {
      try {
        const { TerminologyService } = require('../services/terminology.service');
        return TerminologyService.applyTerminology(rawReportTitle, survey._terminology);
      } catch {
        return rawReportTitle;
      }
    })()
    : rawReportTitle;
  const companyProfile = survey.company_profile || {};
  const companyName = tplHeaderCfg.company_name || companyProfile.company_name || 'PMS Company Ltd.';
  const companyTagline = tplHeaderCfg.company_tagline || companyProfile.legal_name || '';
  const companyDetailsLine = tplHeaderCfg.company_address || [companyProfile.address, companyProfile.city, companyProfile.phone, companyProfile.email].filter(Boolean).join(' • ');

  const decodeBase64Buffer = (val?: string | null): Buffer | null => {
    if (!val || typeof val !== 'string') return null;
    try {
      const cleaned = val.includes('base64,') ? val.split('base64,')[1] : val;
      return Buffer.from(cleaned, 'base64');
    } catch {
      return null;
    }
  };

  const resolveImageSource = (filePath?: string | null, base64Str?: string | null): string | Buffer | null => {
    if (filePath) {
      const cleanPath = filePath.startsWith('/') ? filePath.slice(1) : filePath;
      const fullPath = path.join(process.cwd(), cleanPath);
      if (fs.existsSync(fullPath)) return fullPath;
    }
    return decodeBase64Buffer(base64Str);
  };

  const companyLogoSource = resolveImageSource(companyProfile.logo_path || null, tplHeaderCfg.company_logo_base64 || companyProfile.company_logo_base64 || null);

  const pageWidth = doc.page?.width || 595.28;
  const pageHeight = doc.page?.height || 841.89;
  const margin = 25;
  const frameWidth = pageWidth - margin * 2;
  const frameHeight = pageHeight - margin * 2;
  const footerHeight = tplFooterCfg.show_footer === false ? 0 : 48;

  const formatDateStr = (rawDate: any): string => {
    if (!rawDate) return new Date().toLocaleDateString('en-GB');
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

  const drawDocumentFooter = (localPageIdx: number, localTotalPages: number) => {
    if (tplFooterCfg.show_footer === false) return;
    const footerY = pageHeight - margin - footerHeight;

    if (tplFooterBg && tplFooterBg !== '#ffffff') {
      doc.rect(margin + 0.5, footerY, frameWidth - 1, footerHeight - 0.5).fill(tplFooterBg);
    }
    doc.rect(margin, footerY, frameWidth, 0.75).fill(tplBorder);

    const col1W = Math.min(165, frameWidth * 0.30);
    const col2W = Math.min(110, frameWidth * 0.20);
    const rightBlockW = Math.min(175, frameWidth * 0.32);

    const docNoVal = survey.document_number || tplFooterCfg.doc_no || 'PLN-03-F04';
    const revNoVal = survey.revision_number || tplFooterCfg.rev_no || 'R1';
    const footerTitleVal = tplFooterCfg.footer_title || reportTitle || 'Photographic Report';
    const preparedByLabel = tplFooterCfg.prepared_by_label || 'Prepared By';

    // Row 1: Metadata
    doc.fillColor(tplText).font(fontBase).fontSize(8);
    doc.text(`Doc.No: ${docNoVal}`, margin + 8, footerY + 8, { width: col1W - 10, ellipsis: true });
    doc.text(`Rev. No: ${revNoVal}`, margin + col1W + 8, footerY + 8, { width: col2W - 10, ellipsis: true });

    // Row 2: Title & Date & Page
    doc.text(`Title: ${footerTitleVal}`, margin + 8, footerY + 23, { width: col1W - 10, ellipsis: true });
    doc.text(`${formatDateStr(survey.survey_date || survey.period_to)}`, margin + col1W + 8, footerY + 23, { width: col2W - 10 });

    if (tplFooterCfg.show_page_numbers !== false) {
      doc.text(`Page ${localPageIdx + 1} of ${localTotalPages}`, margin + col1W + col2W, footerY + 23, {
        width: frameWidth - col1W - col2W - rightBlockW,
        align: 'center',
      });
    }

    // Right Brand Block (Prepared By + Logo/Company Name)
    const rightX = pageWidth - margin - rightBlockW;
    doc.font(fontBold).fontSize(7.5).fillColor(tplText).text(preparedByLabel, rightX, footerY + 14, { width: 58, align: 'right' });

    if (tplHeaderCfg.show_logo !== false && companyLogoSource) {
      try {
        doc.image(companyLogoSource, rightX + 64, footerY + 5, { fit: [rightBlockW - 72, 36], align: 'center', valign: 'center' });
      } catch {
        doc.fillColor(tplPrimary).font(fontBold).fontSize(10).text(companyName, rightX + 64, footerY + 10, { width: rightBlockW - 72, align: 'center' });
      }
    } else {
      doc.fillColor(tplPrimary).font(fontBold).fontSize(10).text(companyName, rightX + 64, footerY + 10, { width: rightBlockW - 72, align: 'center', ellipsis: true });
      if (companyTagline) {
        doc.fillColor('#64748b').font(fontOblique).fontSize(6.5).text(companyTagline, rightX + 64, footerY + 23, { width: rightBlockW - 72, align: 'center', ellipsis: true });
      }
    }
  };

  const photos: any[] = survey.photos || [];
  const showCoverPage = tplSectionsCfg.cover_page !== false;

  // ═════════════════════════════════════════════════════════════════════════════
  // PAGE 1: COVER PAGE
  // ═════════════════════════════════════════════════════════════════════════════
  if (showCoverPage) {
    doc.rect(margin, margin, frameWidth, frameHeight).strokeColor(tplBorder).lineWidth(tplStyle === 'minimal' ? 0.5 : 1).stroke();

    let curY = margin;
    // Top Header Bar (if enabled)
    if (tplHeaderCfg.show_header !== false) {
      const hasCompanyBand = tplSectionsCfg.company !== false && tplFieldsCfg.show_company_details_on_first_page !== false;
      const headerH = hasCompanyBand ? 54 : 38;

      if (tplStyle !== 'minimal' && tplStyle !== 'image_based') {
        doc.rect(margin, margin, frameWidth, headerH).fill(tplHeaderBg);
        if (hasCompanyBand && tplHeaderCfg.show_logo !== false && companyLogoSource) {
          const logoPos = tplHeaderCfg.logo_position || 'left';
          const logoX = logoPos === 'right' ? pageWidth - margin - 62 : logoPos === 'center' ? margin + (frameWidth - 46) / 2 : margin + 10;
          try {
            doc.image(companyLogoSource, logoX, margin + 5, { fit: [52, 44], align: 'center', valign: 'center' });
          } catch { }
        }
        const textLeft = hasCompanyBand && tplHeaderCfg.show_logo !== false && companyLogoSource && (tplHeaderCfg.logo_position || 'left') === 'left' ? margin + 70 : margin + 12;
        const textWidth = frameWidth - (textLeft - margin) - 12;
        doc.fillColor('#ffffff').font(fontBold).fontSize(14).text(reportTitle, textLeft, margin + (hasCompanyBand ? 8 : 12), {
          width: textWidth,
          align: 'center',
          characterSpacing: 0.5,
        });
        if (hasCompanyBand) {
          doc.fillColor('#e2e8f0').font(fontBold).fontSize(8.5).text(companyName, textLeft, margin + 26, { width: textWidth, align: 'center' });
          if (companyDetailsLine) {
            doc.fillColor('#cbd5e1').font(fontBase).fontSize(7).text(companyDetailsLine, textLeft, margin + 38, { width: textWidth, align: 'center', ellipsis: true });
          }
        }
      } else {
        if (hasCompanyBand && tplHeaderCfg.show_logo !== false && companyLogoSource) {
          try {
            doc.image(companyLogoSource, margin + 10, margin + 5, { fit: [50, 40], align: 'left', valign: 'center' });
          } catch { }
        }
        doc.fillColor(tplText).font(fontBold).fontSize(15).text(reportTitle, margin, margin + 10, { width: frameWidth, align: 'center', characterSpacing: 0.5 });
        if (hasCompanyBand) {
          doc.fillColor(tplPrimary).font(fontBold).fontSize(8.5).text(companyName, margin, margin + 28, { width: frameWidth, align: 'center' });
          if (companyDetailsLine) {
            doc.fillColor('#64748b').font(fontBase).fontSize(7).text(companyDetailsLine, margin, margin + 39, { width: frameWidth, align: 'center', ellipsis: true });
          }
        }
        doc.rect(margin, margin + headerH - 2, frameWidth, 0.75).fill(tplBorder);
      }
      curY = margin + headerH + 8;
    } else {
      curY = margin + 12;
    }

    // Metadata Table Box
    if (tplSectionsCfg.project !== false) {
      const metaLineH = 15;
      doc.font(fontBold).fontSize(baseFontSize).fillColor(tplText);
      doc.text('Project Name', margin + 12, curY);
      doc.text('Project Code', margin + 12, curY + metaLineH);
      doc.text('Period From', margin + 12, curY + metaLineH * 2);
      doc.text('Report No', margin + 12, curY + metaLineH * 3);

      doc.font(fontBase).fontSize(baseFontSize).fillColor(tplText);
      doc.text(`: ${survey.project_name || 'Project Site'}`, margin + 140, curY);
      doc.text(`: ${survey.project_code || 'PRJ-001'}`, margin + 140, curY + metaLineH);
      const pFrom = formatDateStr(survey.period_from || survey.survey_date);
      const pTo = formatDateStr(survey.period_to || survey.survey_date);
      doc.text(`: ${pFrom}    To    ${pTo}`, margin + 140, curY + metaLineH * 2);
      doc.text(`: ${survey.report_number || survey.survey_code || 'SRV-001'}`, margin + 140, curY + metaLineH * 3);
      curY += metaLineH * 4 + 4;

      if (tplSectionsCfg.customer !== false && survey.customer_name) {
        doc.font(fontBold).fontSize(baseFontSize).fillColor(tplText).text('Customer', margin + 12, curY);
        doc.font(fontBase).fontSize(baseFontSize).fillColor(tplText).text(`: ${survey.customer_name}`, margin + 140, curY);
        curY += metaLineH;
      }
    }

    // Sub-Header Banner Bar
    curY += 4;
    doc.rect(margin, curY, frameWidth, 24).fill(tplAccent);
    doc.fillColor(tplText).font(fontBold).fontSize(12).text(survey.project_name || 'Project Site Inspection', margin, curY + 6, { width: frameWidth, align: 'center' });
    curY += 30;

    // Reserve space for Signatory Table + Footer
    const showSigTable = tplFooterCfg.show_signatures !== false && tplSectionsCfg.approvals !== false;
    const sigTableH = showSigTable ? 65 : 0;
    const bottomReserve = footerHeight + sigTableH + 22;
    const coverImgBoxH = Math.max(180, pageHeight - margin - bottomReserve - curY);

    const candidateCover = resolveImageSource(
      survey.cover_image_path || (photos.length > 0 ? photos[0].file_path : null),
      (photos.length > 0 ? photos[0].file_base64 : null) || tplHeaderCfg.sample_cover_base64 || null
    );

    let coverRendered = false;
    if (candidateCover) {
      try {
        doc.image(candidateCover, margin + 15, curY, {
          fit: [frameWidth - 30, coverImgBoxH],
          align: 'center',
          valign: 'center',
        });
        coverRendered = true;
      } catch {
        coverRendered = false;
      }
    }

    if (!coverRendered) {
      doc.rect(margin + 15, curY, frameWidth - 30, coverImgBoxH).fill('#f1f5f9');
      doc.fillColor('#64748b').font(fontBold).fontSize(11).text('[Cover Visual — Project Elevation / Primary Site Image]', margin, curY + coverImgBoxH / 2 - 8, {
        width: frameWidth,
        align: 'center',
      });
    }

    // Signatory Hierarchy Table (3 Columns)
    if (showSigTable) {
      const sigTableY = pageHeight - margin - footerHeight - sigTableH - 8;
      const colW = frameWidth / 3;

      doc.rect(margin, sigTableY, frameWidth, sigTableH).strokeColor(tplBorder).lineWidth(0.75).stroke();
      doc.rect(margin + colW, sigTableY, 0.75, sigTableH).fill(tplBorder);
      doc.rect(margin + colW * 2, sigTableY, 0.75, sigTableH).fill(tplBorder);

      const sigs = [
        { label: tplFooterCfg.sig1_label || 'Prepared By:', name: survey.prepared_by_name || survey.conducted_by_name || 'Site Engineer', role: tplFooterCfg.sig1_role || 'Senior Er./ Site Er.' },
        { label: tplFooterCfg.sig2_label || 'Verified By:', name: survey.verified_by_name || '—', role: tplFooterCfg.sig2_role || 'Project Manager' },
        { label: tplFooterCfg.sig3_label || 'Endorsed By:', name: survey.endorsed_by_name || '—', role: tplFooterCfg.sig3_role || 'AGM/GM' },
      ];

      sigs.forEach((s, idx) => {
        const sx = margin + colW * idx;
        doc.font(fontBold).fontSize(8.5).fillColor(tplText).text(s.label, sx, sigTableY + 8, { width: colW, align: 'center' });
        doc.font(fontBase).fontSize(8.5).fillColor(tplText).text(s.name, sx, sigTableY + 26, { width: colW, align: 'center', ellipsis: true });
        doc.font(fontBold).fontSize(8.5).fillColor(tplText).text(s.role, sx, sigTableY + 44, { width: colW, align: 'center', ellipsis: true });
      });
    }
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // SUBSEQUENT PAGES: PHOTOS (1, 2, or 4 PER PAGE)
  // ═════════════════════════════════════════════════════════════════════════════
  if (tplSectionsCfg.photos !== false && photos.length > 0) {
    const photosPerPage = [1, 2, 4].includes(Number(tplFieldsCfg.photos_per_page)) ? Number(tplFieldsCfg.photos_per_page) : 2;
    const availH = frameHeight - footerHeight - 24;
    const photoMarginTop = margin + 12;

    for (let i = 0; i < photos.length; i += photosPerPage) {
      if (showCoverPage || i > 0) {
        doc.addPage();
      }
      doc.rect(margin, margin, frameWidth, frameHeight).strokeColor(tplBorder).lineWidth(tplStyle === 'minimal' ? 0.5 : 1).stroke();

      const slice = photos.slice(i, i + photosPerPage);
      if (photosPerPage === 1) {
        renderPhotoSlot(doc, slice[0], i + 1, margin + 10, photoMarginTop, frameWidth - 20, availH, tplFieldsCfg, tplBorder, tplText, fontBold, fontBase);
      } else if (photosPerPage === 2) {
        const photoGap = 14;
        const cardH = (availH - photoGap) / 2;
        slice.forEach((p, idx) => {
          renderPhotoSlot(doc, p, i + idx + 1, margin + 10, photoMarginTop + idx * (cardH + photoGap), frameWidth - 20, cardH, tplFieldsCfg, tplBorder, tplText, fontBold, fontBase);
        });
      } else {
        // 4 per page (2x2 Grid)
        const gap = 10;
        const cardW = (frameWidth - 20 - gap) / 2;
        const cardH = (availH - gap) / 2;
        slice.forEach((p, idx) => {
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          renderPhotoSlot(doc, p, i + idx + 1, margin + 10 + col * (cardW + gap), photoMarginTop + row * (cardH + gap), cardW, cardH, tplFieldsCfg, tplBorder, tplText, fontBold, fontBase);
        });
      }
    }
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // GLOBAL FOOTER (Page X of Y on Survey pages only)
  // ═════════════════════════════════════════════════════════════════════════════
  const range = doc.bufferedPageRange();
  const surveyTotalPages = Math.max(1, range.count - startPageIndex);
  for (let pIdx = startPageIndex; pIdx < range.count; pIdx++) {
    doc.switchToPage(pIdx);
    drawDocumentFooter(pIdx - startPageIndex, surveyTotalPages);
  }
}

function renderPhotoSlot(
  doc: any,
  photo: any,
  seqNumber: number,
  x: number,
  y: number,
  width: number,
  height: number,
  fieldsCfg: any = {},
  borderColor: string = '#94a3b8',
  textColor: string = '#0f172a',
  fontBold: string = 'Helvetica-Bold',
  fontBase: string = 'Helvetica'
) {
  doc.rect(x, y, width, height).strokeColor(borderColor).lineWidth(0.75).stroke();

  const showNums = fieldsCfg.show_photo_numbers !== false;
  const showCaptions = fieldsCfg.show_photo_captions !== false;
  const hasBar = showNums || showCaptions;
  const captionBarH = hasBar ? 22 : 0;
  const numBoxW = showNums ? 24 : 0;

  if (showNums) {
    doc.rect(x, y, numBoxW, captionBarH).strokeColor(borderColor).lineWidth(0.75).stroke();
    doc.fillColor(textColor).font(fontBold).fontSize(9).text(String(seqNumber), x, y + 6, { width: numBoxW, align: 'center' });
  }

  if (showCaptions) {
    const captionStr = photo.caption || photo.photo_name || `Site Photo #${seqNumber}`;
    doc.rect(x + numBoxW, y, width - numBoxW, captionBarH).strokeColor(borderColor).lineWidth(0.75).stroke();
    doc.fillColor(textColor).font(fontBold).fontSize(8.5).text(captionStr, x + numBoxW + 8, y + 6, { width: width - numBoxW - 16, align: 'center', ellipsis: true });
  }

  const imgBoxX = x + 4;
  const imgBoxY = y + captionBarH + 4;
  const imgBoxW = width - 8;
  const imgBoxH = height - captionBarH - 8;

  let imgRendered = false;
  let imgSource: string | Buffer | null = null;
  if (photo.file_path) {
    const cleanPath = photo.file_path.startsWith('/') ? photo.file_path.slice(1) : photo.file_path;
    const fullPath = path.join(process.cwd(), cleanPath);
    if (fs.existsSync(fullPath)) imgSource = fullPath;
  }
  if (!imgSource && photo.file_base64) {
    try {
      const cleaned = photo.file_base64.includes('base64,') ? photo.file_base64.split('base64,')[1] : photo.file_base64;
      imgSource = Buffer.from(cleaned, 'base64');
    } catch {
      imgSource = null;
    }
  }

  if (imgSource) {
    try {
      doc.image(imgSource, imgBoxX, imgBoxY, {
        fit: [imgBoxW, imgBoxH],
        align: 'center',
        valign: 'center',
      });
      imgRendered = true;
    } catch {
      imgRendered = false;
    }
  }

  if (!imgRendered) {
    doc.rect(imgBoxX, imgBoxY, imgBoxW, imgBoxH).fill('#f8fafc');
    doc.fillColor('#94a3b8').font(fontBase).fontSize(9).text('[Image file preview not available on server]', imgBoxX, imgBoxY + imgBoxH / 2 - 8, {
      width: imgBoxW,
      align: 'center',
    });
  }
}

// ═════════════════════════════════════════════════════════════════════════════
// DISCIPLINE DEMAND NOTE / RECEIPT PDF GENERATOR
// ═════════════════════════════════════════════════════════════════════════════

export const generateDemandNotePDFBuffer = async (demand: any): Promise<Buffer> => {
  await attachResolvedCompanyToDoc(demand, 'demand', demand?.demand_id, Boolean(demand?.status && demand.status !== 'draft'));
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

    doc.end();
  });
};

export const generateDemandNotePDF = async (demand: any, res: Response) => {
  await attachResolvedCompanyToDoc(demand, 'demand', demand?.demand_id, Boolean(demand?.status && demand.status !== 'draft'));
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

  doc.end();
};

export const generateInvoiceOnlyPDF = async (invoice: InvoiceRow, res: Response) => {
  const isFinal = Boolean(invoice.status && invoice.status !== 'draft');
  await attachResolvedCompanyToDoc(invoice, 'invoice', invoice.invoice_id, isFinal);
  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="Invoice-${invoice.invoice_number}.pdf"`);
  doc.pipe(res);

  renderInvoiceContent(doc, invoice);
  doc.end();
};

export const generateInvoiceWithSurveyPDF = async (invoice: InvoiceRow, survey: any, res: Response) => {
  const isFinal = Boolean(invoice.status && invoice.status !== 'draft');
  await attachResolvedCompanyToDoc(invoice, 'invoice', invoice.invoice_id, isFinal);
  if (survey) {
    await attachResolvedCompanyToDoc(survey, 'site_survey', survey.survey_id, Boolean(survey.status && survey.status !== 'draft'));
  }
  const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });

  const filename = `Invoice-${invoice.invoice_number}-Survey.pdf`;
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  renderInvoiceContent(doc, invoice);

  if (survey) {
    try {
      if (!survey.template_snapshot) {
        const { SiteSurveyTemplateRepository } = await import('../repositories/siteSurveyTemplate.repository');
        const tplId = survey.template_id ? Number(survey.template_id) : null;
        const tpl = (tplId ? await SiteSurveyTemplateRepository.getById(tplId) : null) || (await SiteSurveyTemplateRepository.getDefault());
        if (tpl) survey.template_snapshot = tpl;
      }
      if (!survey.company_profile) {
        const { SettingService } = await import('../services/setting.service');
        survey.company_profile = await new SettingService().getCompanyProfile().catch(() => ({}));
      }
    } catch (err) {
      console.error('Error loading survey template/company profile:', err);
    }

    let tplObj: any = survey.template_snapshot || {};
    if (typeof tplObj === 'string') {
      try { tplObj = JSON.parse(tplObj); } catch { tplObj = {}; }
    }
    const invoicePagesCount = doc.bufferedPageRange().count;
    doc.addPage({
      size: tplObj.page_size === 'Letter' ? 'LETTER' : 'A4',
      layout: tplObj.orientation === 'landscape' ? 'landscape' : 'portrait',
      margins: { top: 25, bottom: 25, left: 25, right: 25 },
    });
    renderPhotographicReport(doc, survey, invoicePagesCount);
  }

  doc.end();
};

export function renderDemandNoteContent(doc: any, demand: any) {
  let templateConfig: any = demand.template_snapshot || demand.templateConfig || demand.template || null;
  if (typeof templateConfig === 'string') {
    try { templateConfig = JSON.parse(templateConfig); } catch (e) { templateConfig = null; }
  }
  const primaryColor = templateConfig?.primary_color || '#1e3a8a';
  const secondaryColor = templateConfig?.secondary_color || '#3b82f6';
  const accentColor = templateConfig?.accent_color || '#eff6ff';
  const headerBg = templateConfig?.header_bg || primaryColor;
  const tableHeaderBg = templateConfig?.table_header_bg || primaryColor;
  const highlightColor = templateConfig?.highlight_color || accentColor;
  const textColor = templateConfig?.text_color || '#0f172a';
  const borderColor = templateConfig?.border_color || '#cbd5e1';
  const designStyle = templateConfig?.design_style || 'classic';
  const headerCfg = templateConfig?.header_config || {};
  const showHeader = headerCfg.show_header !== false;
  const topMarginMm = Number(headerCfg.letterhead_top_margin_mm || 35);
  const topMarginPt = topMarginMm * 2.83465;

  const pageWidth = 595.28;
  const leftX = 35;
  const contentWidth = 525.28;
  const curCode = (demand.currency_code || (demand.currency_symbol === 'AED' ? 'AED' : (demand.currency_id === 1 ? 'AED' : 'INR'))).trim().toUpperCase();
  const curSymbol = demand.currency_symbol || (curCode === 'AED' ? 'AED' : '₹');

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

  const startY = showHeader ? 30 : Math.max(30, topMarginPt);

  // 1. Top Decorative Brand Bar
  if (showHeader) {
    doc.rect(leftX, startY, contentWidth, 6).fill(primaryColor);
  }

  // Title & Metadata (Right Column - bounded so it NEVER overlaps company info)
  const isReceiptDemand = demand.demand_type === 'receipt_demand';
  const hasSurvey = Boolean(demand.survey_id || demand.survey_code || demand.report_number);
  const docTitle = isReceiptDemand
    ? 'PAYMENT DEMAND NOTE / RECEIPT'
    : 'DISCIPLINE WORK DEMAND NOTE';

  const rightColX = leftX + 260;
  const rightColWidth = contentWidth - 260;

  doc
    .fontSize(11)
    .font('Helvetica-Bold')
    .fillColor(primaryColor)
    .text(docTitle, rightColX, startY + 12, { width: rightColWidth, align: 'right' });

  const titleBottomY = doc.y;
  const metaStartY = Math.max(startY + 40, titleBottomY + 4);

  doc
    .fontSize(8)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Demand No: ${demand.demand_number || 'N/A'}`, rightColX, metaStartY, { width: rightColWidth, align: 'right' })
    .text(`Date: ${formatDate(demand.created_at)}`, rightColX, metaStartY + 12, { width: rightColWidth, align: 'right' })
    .text(`Status: ${(demand.status || 'draft').toUpperCase()}`, rightColX, metaStartY + 24, { width: rightColWidth, align: 'right' });

  // Company Information (Left Column - bounded)
  const isAed = curCode === 'AED';
  const cp = demand.company_profile || {};
  const compName = headerCfg.company_name || cp.company_name || 'PMS Construction & Engineering';
  const compAddr = headerCfg.address || [cp.address, cp.city, cp.state, cp.pincode, cp.country].filter(Boolean).join(', ') || 'Registered Office';
  const compTaxLabel = headerCfg.tax_id_label || (isAed ? 'TRN' : 'GSTIN');
  const compTaxVal = headerCfg.tax_id_value || cp.gst_number || '';
  const compGst = compTaxVal ? `${compTaxLabel}: ${compTaxVal}` : '';
  const compEmail = headerCfg.email || cp.email || '';
  const compPhone = headerCfg.contact || cp.phone || '';

  if (showHeader) {
    doc
      .fillColor('#0f172a')
      .fontSize(11)
      .font('Helvetica-Bold')
      .text(compName, leftX, startY + 12, { width: 250 })
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#475569')
      .text(compAddr, leftX, startY + 28, { width: 250 })
      .text(compGst, leftX, startY + 41, { width: 250 })
      .text([compEmail ? `Email: ${compEmail}` : '', compPhone ? `Phone: ${compPhone}` : ''].filter(Boolean).join(' | '), leftX, startY + 54, { width: 250 });
  }

  doc.rect(leftX, metaStartY + 40, contentWidth, 0.5).fill('#cbd5e1');

  // 2. Project & Customer Box
  const boxY = 115;
  doc.rect(leftX, boxY, contentWidth, 65).fill('#f8fafc');
  doc.rect(leftX, boxY, contentWidth, 65).strokeColor('#e2e8f0').lineWidth(0.5).stroke();

  // Column 1: Customer
  doc.fontSize(8.5).font('Helvetica-Bold').fillColor('#1e40af').text('BILLED TO (CUSTOMER):', leftX + 10, boxY + 8);
  doc.font('Helvetica-Bold').fillColor('#0f172a').fontSize(9.5).text(demand.customer_name || 'Client Name', leftX + 10, boxY + 22, { width: 240 });
  doc.font('Helvetica').fillColor('#475569').fontSize(8).text(demand.customer_address || 'Customer Site Address', leftX + 10, boxY + 36, { width: 240 });
  if (demand.customer_gstin) {
    doc.text(`${isAed ? 'TRN' : 'GSTIN'}: ${demand.customer_gstin}`, leftX + 10, boxY + 49);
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
  } else {
    doc.font('Helvetica-Bold').fillColor('#059669').text(`Scope Verification: Direct Completed Work (Without Survey)`, col2X, boxY + (demand.discipline_name ? 52 : 42));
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

  // 4. If Option 1 (Real Estate Unit Details): Only for receipt_demand with unit_number
  if (isReceiptDemand && demand.unit_number) {
    doc.rect(leftX, curY, contentWidth, 20).fill('#2563eb');
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#ffffff').text(demand.project_name || 'Unit Commercial Breakdown', leftX + 10, curY + 5);

    curY += 20;

    const rowH = 16;
    const drawRow = (label: string, val: string, isHeader = false, isHighlight = false, isGrand = false) => {
      if (isGrand) {
        doc.rect(leftX, curY, contentWidth, rowH + 2).fill(primaryColor);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff');
      } else if (isHighlight) {
        doc.rect(leftX, curY, contentWidth, rowH).fill('#dbeafe');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor(primaryColor);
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
    drawRow('GST / Tax', formatCurr(demand.gst_tax_amount || demand.total_tax_amount));
    drawRow('Total Tax Amount', formatCurr(demand.total_tax_amount), false, true);
    drawRow('GRAND TOTAL VALUE', formatCurr(demand.grand_total), false, false, true);

    curY += 8;
  }

  // 5. Completed Work Items Table (for discipline / completed tasks demands)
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
      if (curY > 640) {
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
    curY += 6;
  }

  // 6. Professional Financial & Costing Breakdown (Subtotal, Discount, Tax, Grand Total)
  if (!isReceiptDemand || !demand.unit_number) {
    if (curY > 620) { doc.addPage(); curY = 40; }

    const summaryW = 260;
    const summaryX = leftX + contentWidth - summaryW;
    const lineH = 16;

    const drawSummaryRow = (label: string, value: string, isBold = false, isHighlight = false, isGrand = false) => {
      if (isGrand) {
        doc.rect(summaryX, curY, summaryW, lineH + 2).fill(primaryColor);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#ffffff');
      } else if (isHighlight) {
        doc.rect(summaryX, curY, summaryW, lineH).fill('#eff6ff');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e40af');
      } else {
        doc.rect(summaryX, curY, summaryW, lineH).fill('#ffffff');
        doc.font(isBold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8).fillColor('#1e293b');
      }
      doc.rect(summaryX, curY, summaryW, lineH).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      doc.text(label, summaryX + 8, curY + 4, { width: 140 });
      doc.text(value, summaryX + 150, curY + 4, { width: summaryW - 158, align: 'right' });
      curY += isGrand ? lineH + 2 : lineH;
    };

    const basicSubtotal = Number(demand.basic_value) || 0;
    const discountAmt = Number(demand.discount_amount) || 0;
    const discountPct = Number(demand.discount_percentage) || 0;
    const taxableAmt = Number(demand.taxable_amount) || Math.max(0, basicSubtotal - discountAmt);
    const taxName = demand.tax_name || (isAed ? 'UAE VAT 5%' : 'Applicable Tax');
    const taxRate = Number(demand.tax_percentage) || (isAed ? 5.0 : 0);
    const taxAmt = Number(demand.total_tax_amount || demand.foreign_tax_amount || demand.gst_tax_amount) || 0;
    const grandTot = Number(demand.grand_total) || (taxableAmt + taxAmt);
    const prevPaid = Number(demand.previously_paid_amount) || 0;
    const nowPay = Number(demand.now_pay_amount) || Math.max(0, grandTot - prevPaid);

    drawSummaryRow('Completed Scope Subtotal:', formatCurr(basicSubtotal), true);
    if (discountAmt > 0) {
      drawSummaryRow(`Less: Discount (${discountPct}%):`, `- ${formatCurr(discountAmt)}`, false, false);
      drawSummaryRow('Taxable Subtotal:', formatCurr(taxableAmt), true);
    }
    drawSummaryRow(`Add: ${taxName} (${taxRate}%):`, `+ ${formatCurr(taxAmt)}`, false, false);
    drawSummaryRow('GRAND TOTAL DEMAND:', formatCurr(grandTot), false, false, true);
    if (prevPaid > 0) {
      drawSummaryRow('Less: Previously Paid:', `- ${formatCurr(prevPaid)}`);
    }
    drawSummaryRow('NOW PAYABLE AMOUNT (DUE):', formatCurr(nowPay), true, true);

    curY += 8;

    // Amount in words
    const wordsStr = numberToWords(nowPay || grandTot, curCode);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#475569').text('AMOUNT IN WORDS:', leftX, curY - (lineH * (discountAmt > 0 ? 5 : 4)) - 10);
    doc.font('Helvetica-Oblique').fontSize(8).fillColor('#1e40af').text(wordsStr, leftX, curY - (lineH * (discountAmt > 0 ? 5 : 4)) + 2, { width: leftX + contentWidth - summaryW - 50 });
  }

  // 7. Remarks / Description
  if (demand.remarks || demand.work_description) {
    if (curY > 690) { doc.addPage(); curY = 40; }
    doc.font('Helvetica-Bold').fontSize(8).fillColor('#475569').text('REMARKS / OBSERVATIONS:', leftX, curY);
    doc.font('Helvetica').fontSize(8).fillColor('#334155').text(demand.remarks || demand.work_description || '', leftX, curY + 12, { width: contentWidth });
    curY += 28;
  }

  // 8. Bank Details & Remittance Advice
  if (curY > 680) { doc.addPage(); curY = 40; }
  const bankBoxY = curY;
  doc.rect(leftX, bankBoxY, contentWidth, 42).fill('#f1f5f9');
  doc.rect(leftX, bankBoxY, contentWidth, 42).strokeColor('#cbd5e1').lineWidth(0.5).stroke();

  doc.font('Helvetica-Bold').fontSize(8).fillColor('#1e40af').text('BANK REMITTANCE DETAILS:', leftX + 8, bankBoxY + 6);
  doc.font('Helvetica').fontSize(8).fillColor('#334155');
  if (isAed) {
    doc.text('Account Name: PMS ENGINEERING & CONTRACTING LLC', leftX + 8, bankBoxY + 18);
    doc.text('IBAN: AE280330000012345678901 | SWIFT: CBDUAEAD | Bank: Commercial Bank of Dubai, Business Bay, Dubai', leftX + 8, bankBoxY + 28);
  } else {
    doc.text('Account Name: PMS INFRASTRUCTURE PVT LTD', leftX + 8, bankBoxY + 18);
    doc.text('Account No: 50200012345678 | IFSC: HDFC0001234 | Bank: HDFC Bank, Kharadi Branch, Pune', leftX + 8, bankBoxY + 28);
  }

  // 9. Signatures Footer
  const sigY = bankBoxY + 50;
  if (sigY < 770) {
    doc.rect(leftX, sigY, contentWidth, 0.5).fill('#cbd5e1');
    doc.font('Helvetica').fontSize(7.5).fillColor('#64748b');
    doc.text(`Prepared By: ${demand.created_by_name || 'Project Planning Team'}`, leftX, sigY + 8);
    doc.text(`Verified By: ${demand.verified_by_name || (hasSurvey ? 'Site Survey Head' : 'Discipline Lead')}`, leftX + 180, sigY + 8);
    doc.text('Authorized Signatory: PMS Finance', leftX + 360, sigY + 8);
  }
}


