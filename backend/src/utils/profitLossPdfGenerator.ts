import PDFDocument from 'pdfkit';
import { Response } from 'express';

export function renderProjectProfitLossDoc(doc: any, projects: any[], company: Record<string, string>, filters?: any) {
  const currencySymbol = 'Rs.';

  // Header Accent
  doc.rect(30, 30, 782, 5).fill('#1e3a8a');

  // Title
  doc
    .fontSize(16)
    .font('Helvetica-Bold')
    .fillColor('#1e3a8a')
    .text('PROJECT PROFIT & LOSS AND COSTING STATEMENT', 30, 42, { align: 'right' })
    .moveDown(0.1);

  const reportDateStr = new Date().toLocaleDateString('en-IN');
  doc
    .fontSize(8)
    .font('Helvetica')
    .fillColor('#64748b')
    .text(`Authoritative Builder ERP Project Financial Ledger`, 30, 60, { align: 'right' })
    .text(`Generated on: ${reportDateStr}`, 30, 70, { align: 'right' });

  // Company Information
  const compName = company.legal_name || company.company_name || 'HTCO Infrastructure & Constructions';
  doc
    .fillColor('#0f172a')
    .fontSize(11)
    .font('Helvetica-Bold')
    .text(compName, 30, 42, { width: 400 })
    .fontSize(7.5)
    .font('Helvetica')
    .fillColor('#475569')
    .text(company.address || 'Plot 45, Commercial Business District, BKC, Mumbai', 30, 56, { width: 400 })
    .text(`GSTIN: ${company.gst_number || '27AAACH1234F1Z5'} | PAN: ${company.pan_number || 'AAACH1234F'}`, 30, 67, { width: 400 });

  doc.moveTo(30, 85).lineTo(812, 85).strokeColor('#cbd5e1').lineWidth(0.8).stroke();

  // ── Executive KPI Summary Ribbon ──────────────────────────────────────────
  const kpiTop = 92;
  const kpiW = 125;
  const kpiH = 46;

  let totContract = 0;
  let totInvoiced = 0;
  let totCollected = 0;
  let totMaterial = 0;
  let totLabour = 0;
  let totEquip = 0;
  let totSubcon = 0;
  let totCost = 0;
  let totPL = 0;

  projects.forEach((p: any) => {
    totContract += Number(p.contract_value || 0);
    totInvoiced += Number(p.invoice_value || 0);
    totCollected += Number(p.collected_value || 0);
    totMaterial += Number(p.actual_material_cost || 0);
    totLabour += Number(p.actual_labour_cost || 0);
    totEquip += Number(p.actual_equipment_cost || 0);
    totSubcon += Number(p.actual_vendor_cost || 0);
    totCost += Number(p.total_actual_cost || 0);
    totPL += Number(p.profit_loss || 0);
  });

  const totRevenue = totInvoiced > 0 ? totInvoiced : totContract;
  const overallMargin = totRevenue > 0 ? (totPL / totRevenue) * 100 : 0;

  // Box 1: Contract Value
  doc.rect(30, kpiTop, kpiW, kpiH).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(6.8).font('Helvetica-Bold').fillColor('#64748b').text('CONTRACT / BUDGET', 36, kpiTop + 6);
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#1e293b').text(`${currencySymbol} ${(totContract / 100000).toFixed(2)}L`, 36, kpiTop + 18);
  doc.fontSize(6.5).font('Helvetica').fillColor('#64748b').text(`Projects: ${projects.length}`, 36, kpiTop + 32);

  // Box 2: Invoiced Revenue
  doc.rect(30 + kpiW + 6, kpiTop, kpiW, kpiH).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(6.8).font('Helvetica-Bold').fillColor('#1e3a8a').text('INVOICED REVENUE', 36 + kpiW + 6, kpiTop + 6);
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#1e3a8a').text(`${currencySymbol} ${(totInvoiced / 100000).toFixed(2)}L`, 36 + kpiW + 6, kpiTop + 18);
  doc.fontSize(6.5).font('Helvetica').fillColor('#64748b').text(`Realised: ${(totCollected / 100000).toFixed(2)}L`, 36 + kpiW + 6, kpiTop + 32);

  // Box 3: Material Consumed
  doc.rect(30 + (kpiW + 6) * 2, kpiTop, kpiW, kpiH).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(6.8).font('Helvetica-Bold').fillColor('#b45309').text('MATERIAL CONSUMED', 36 + (kpiW + 6) * 2, kpiTop + 6);
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#b45309').text(`${currencySymbol} ${(totMaterial / 100000).toFixed(2)}L`, 36 + (kpiW + 6) * 2, kpiTop + 18);
  doc.fontSize(6.5).font('Helvetica').fillColor('#64748b').text('From Stock Ledger', 36 + (kpiW + 6) * 2, kpiTop + 32);

  // Box 4: Labour & Workforce
  doc.rect(30 + (kpiW + 6) * 3, kpiTop, kpiW, kpiH).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(6.8).font('Helvetica-Bold').fillColor('#475569').text('LABOUR & TIMESHEETS', 36 + (kpiW + 6) * 3, kpiTop + 6);
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#0f172a').text(`${currencySymbol} ${(totLabour / 100000).toFixed(2)}L`, 36 + (kpiW + 6) * 3, kpiTop + 18);
  doc.fontSize(6.5).font('Helvetica').fillColor('#64748b').text('Direct & Contractor', 36 + (kpiW + 6) * 3, kpiTop + 32);

  // Box 5: Total Expenditure
  doc.rect(30 + (kpiW + 6) * 4, kpiTop, kpiW, kpiH).fillAndStroke('#f8fafc', '#e2e8f0');
  doc.fontSize(6.8).font('Helvetica-Bold').fillColor('#b91c1c').text('TOTAL ACTUAL COST', 36 + (kpiW + 6) * 4, kpiTop + 6);
  doc.fontSize(10).font('Helvetica-Bold').fillColor('#b91c1c').text(`${currencySymbol} ${(totCost / 100000).toFixed(2)}L`, 36 + (kpiW + 6) * 4, kpiTop + 18);
  doc.fontSize(6.5).font('Helvetica').fillColor('#64748b').text(`Equip + Subcon included`, 36 + (kpiW + 6) * 4, kpiTop + 32);

  // Box 6: Net Profit / Loss
  const isProfitable = totPL >= 0;
  doc.rect(30 + (kpiW + 6) * 5, kpiTop, kpiW, kpiH).fillAndStroke(isProfitable ? '#ecfdf5' : '#fef2f2', isProfitable ? '#10b981' : '#ef4444');
  doc.fontSize(6.8).font('Helvetica-Bold').fillColor(isProfitable ? '#047857' : '#b91c1c').text('NET PROFIT / MARGIN', 36 + (kpiW + 6) * 5, kpiTop + 6);
  doc.fontSize(10).font('Helvetica-Bold').fillColor(isProfitable ? '#047857' : '#b91c1c').text(`${currencySymbol} ${(totPL / 100000).toFixed(2)}L`, 36 + (kpiW + 6) * 5, kpiTop + 18);
  doc.fontSize(6.5).font('Helvetica-Bold').fillColor(isProfitable ? '#047857' : '#b91c1c').text(`Margin: ${overallMargin.toFixed(1)}%`, 36 + (kpiW + 6) * 5, kpiTop + 32);

  // ── Project Ledger Table ──────────────────────────────────────────────────
  let tableTop = 150;
  doc.rect(30, tableTop, 782, 18).fill('#1e3a8a');

  doc
    .fillColor('#ffffff')
    .font('Helvetica-Bold')
    .fontSize(6.8)
    .text('#', 34, tableTop + 5, { width: 14 })
    .text('Project & Client', 50, tableTop + 5, { width: 145 })
    .text('Contract Val', 198, tableTop + 5, { width: 55, align: 'right' })
    .text('Invoiced', 256, tableTop + 5, { width: 55, align: 'right' })
    .text('Collected', 314, tableTop + 5, { width: 52, align: 'right' })
    .text('Material (Slip)', 369, tableTop + 5, { width: 62, align: 'right' })
    .text('Labour Log', 434, tableTop + 5, { width: 55, align: 'right' })
    .text('Equipment', 492, tableTop + 5, { width: 50, align: 'right' })
    .text('Subcontract', 545, tableTop + 5, { width: 55, align: 'right' })
    .text('Total Cost', 603, tableTop + 5, { width: 58, align: 'right' })
    .text('Net P&L', 664, tableTop + 5, { width: 58, align: 'right' })
    .text('Margin %', 725, tableTop + 5, { width: 45, align: 'right' });

  let rowY = tableTop + 20;

  for (let i = 0; i < projects.length; i++) {
    const p = projects[i];
    const isEven = i % 2 === 0;

    if (rowY > 520) {
      doc.addPage({ layout: 'landscape', margin: 30 });
      tableTop = 30;
      doc.rect(30, tableTop, 782, 18).fill('#1e3a8a');
      doc
        .fillColor('#ffffff')
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .text('#', 34, tableTop + 5, { width: 14 })
        .text('Project & Client', 50, tableTop + 5, { width: 145 })
        .text('Contract Val', 198, tableTop + 5, { width: 55, align: 'right' })
        .text('Invoiced', 256, tableTop + 5, { width: 55, align: 'right' })
        .text('Collected', 314, tableTop + 5, { width: 52, align: 'right' })
        .text('Material (Slip)', 369, tableTop + 5, { width: 62, align: 'right' })
        .text('Labour Log', 434, tableTop + 5, { width: 55, align: 'right' })
        .text('Equipment', 492, tableTop + 5, { width: 50, align: 'right' })
        .text('Subcontract', 545, tableTop + 5, { width: 55, align: 'right' })
        .text('Total Cost', 603, tableTop + 5, { width: 58, align: 'right' })
        .text('Net P&L', 664, tableTop + 5, { width: 58, align: 'right' })
        .text('Margin %', 725, tableTop + 5, { width: 45, align: 'right' });
      rowY = tableTop + 20;
    }

    if (isEven) {
      doc.rect(30, rowY - 2, 782, 18).fill('#f8fafc');
    }

    const cVal = Number(p.contract_value || 0);
    const iVal = Number(p.invoice_value || 0);
    const colVal = Number(p.collected_value || 0);
    const mCost = Number(p.actual_material_cost || 0);
    const lCost = Number(p.actual_labour_cost || 0);
    const eCost = Number(p.actual_equipment_cost || 0);
    const vCost = Number(p.actual_vendor_cost || 0);
    const tCost = Number(p.total_actual_cost || 0);
    const pl = Number(p.profit_loss || 0);
    const margin = Number(p.profit_margin_percentage || 0);

    const prjTitle = p.project_name || 'Project Name';
    const custTitle = p.customer_name ? ` [${p.customer_name}]` : '';

    doc
      .fillColor('#1e293b')
      .font('Helvetica')
      .fontSize(6.8)
      .text(`${i + 1}`, 34, rowY + 2, { width: 14 })
      .font('Helvetica-Bold')
      .text(`${prjTitle}${custTitle}`, 50, rowY + 2, { width: 145, ellipsis: true })
      .font('Helvetica')
      .text(cVal.toLocaleString('en-IN'), 198, rowY + 2, { width: 55, align: 'right' })
      .text(iVal.toLocaleString('en-IN'), 256, rowY + 2, { width: 55, align: 'right' })
      .text(colVal.toLocaleString('en-IN'), 314, rowY + 2, { width: 52, align: 'right' })
      .text(mCost.toLocaleString('en-IN'), 369, rowY + 2, { width: 62, align: 'right' })
      .text(lCost.toLocaleString('en-IN'), 434, rowY + 2, { width: 55, align: 'right' })
      .text(eCost.toLocaleString('en-IN'), 492, rowY + 2, { width: 50, align: 'right' })
      .text(vCost.toLocaleString('en-IN'), 545, rowY + 2, { width: 55, align: 'right' })
      .font('Helvetica-Bold')
      .text(tCost.toLocaleString('en-IN'), 603, rowY + 2, { width: 58, align: 'right' })
      .fillColor(pl >= 0 ? '#047857' : '#b91c1c')
      .text(pl.toLocaleString('en-IN'), 664, rowY + 2, { width: 58, align: 'right' })
      .text(`${margin.toFixed(1)}%`, 725, rowY + 2, { width: 45, align: 'right' });

    rowY += 18;
  }

  // Divider
  doc.moveTo(30, rowY + 4).lineTo(812, rowY + 4).strokeColor('#cbd5e1').lineWidth(0.8).stroke();
  rowY += 10;

  // ── Footer Notes & Accounting Disclosures ─────────────────────────────────
  doc.rect(30, rowY, 782, 38).fillAndStroke('#fafafa', '#e2e8f0');
  doc.fillColor('#334155').font('Helvetica-Bold').fontSize(6.8).text('STATUTORY ACCOUNTING & COSTING DISCLOSURES:');
  doc.font('Helvetica').fontSize(6.2).fillColor('#64748b')
    .text('1. Material Cost: Represents only materials issued and consumed to project tasks via the append-only Stock Ledger. Unconsumed stock in warehouses remains an asset on the balance sheet and is excluded from project expenses to prevent double-counting.', 36, rowY + 12, { width: 770 })
    .text('2. Revenue Recognition: Reflects approved customer milestone demand notes and completed work certifications. GST liabilities and customer Section 194-IA TDS credits are accounted separately.', 36, rowY + 22, { width: 770 });
}

export function generateProjectProfitLossPDF(projects: any[], company: Record<string, string>, res: Response, filters?: any) {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 30 });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="ProjectProfitLossStatement-${new Date().toISOString().split('T')[0]}.pdf"`);
  doc.pipe(res);
  renderProjectProfitLossDoc(doc, projects, company, filters);
  doc.end();
}

