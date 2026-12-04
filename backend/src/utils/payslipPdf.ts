import PDFDocument from 'pdfkit';
import { Response } from 'express';

const MONTH_NAMES = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function fmtMoney(val: any, cur = 'AED'): string {
  const num = Number(val || 0);
  return `${cur} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function generatePayslipPDF(payslip: any, res: Response) {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const empCode = payslip.employee_code || `EMP-${payslip.employee_id}`;
  const periodLabel = `${MONTH_NAMES[Number(payslip.payroll_month)] || payslip.payroll_month} ${payslip.payroll_year}`;
  const filename = `Payslip-${empCode}-${payslip.payroll_year}-${String(payslip.payroll_month).padStart(2, '0')}.pdf`;

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
  doc.pipe(res);

  const cur = payslip.currency_code || 'AED';

  // Header: Company Info
  doc.rect(40, 40, 515, 72).fill('#1e1b4b');
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(16)
    .text(payslip.company_name || 'PMS ERP Company', 55, 52, { width: 340 });
  doc.font('Helvetica').fontSize(8.5).fillColor('#c7d2fe')
    .text(payslip.company_address || '', 55, 74, { width: 340 });
  doc.text(
    [payslip.company_email, payslip.company_phone].filter(Boolean).join('  |  '),
    55,
    92,
    { width: 340 }
  );

  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(13)
    .text('PAYSLIP', 400, 54, { width: 140, align: 'right' });
  doc.font('Helvetica').fontSize(9.5).fillColor('#e0e7ff')
    .text(periodLabel, 400, 74, { width: 140, align: 'right' });
  doc.fontSize(8).text(`Status: ${String(payslip.payment_status || 'unpaid').toUpperCase()}`, 400, 90, { width: 140, align: 'right' });

  let y = 128;

  // Employee Details Box
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(10).text('Employee Information', 40, y);
  y += 16;
  doc.rect(40, y, 515, 68).strokeColor('#e5e7eb').lineWidth(1).stroke();

  const leftRows = [
    ['Employee ID', empCode],
    ['Employee Name', payslip.employee_name || '-'],
    ['Department', payslip.department || '-'],
    ['Designation', payslip.designation || '-'],
  ];
  const rightRows = [
    ['Joining Date', payslip.joining_date ? String(payslip.joining_date).slice(0, 10) : '-'],
    ['Pay Basis', String(payslip.pay_basis || 'monthly').toUpperCase()],
    ['Bank Account', payslip.show_bank_details ? (payslip.bank_account_number || '-') : 'Masked'],
    ['Bank Name', payslip.show_bank_details ? (payslip.bank_name || '-') : 'Masked'],
  ];

  let ry = y + 8;
  for (let i = 0; i < leftRows.length; i++) {
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6b7280').text(`${leftRows[i][0]}:`, 50, ry, { width: 95 });
    doc.font('Helvetica').fontSize(8.5).fillColor('#111827').text(String(leftRows[i][1]), 148, ry, { width: 145 });

    doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6b7280').text(`${rightRows[i][0]}:`, 305, ry, { width: 90 });
    doc.font('Helvetica').fontSize(8.5).fillColor('#111827').text(String(rightRows[i][1]), 398, ry, { width: 145 });
    ry += 15;
  }

  y += 84;

  // Attendance Summary Box
  doc.fillColor('#111827').font('Helvetica-Bold').fontSize(10).text('Attendance Summary', 40, y);
  y += 16;
  doc.rect(40, y, 515, 42).fillAndStroke('#f8fafc', '#e5e7eb');

  const attStats = [
    ['Working Days', payslip.total_working_days],
    ['Present', payslip.present_days],
    ['Paid Leave', payslip.paid_leave_days],
    ['Unpaid Leave', payslip.unpaid_leave_days],
    ['Weekly Offs', payslip.weekly_off_days],
    ['Holidays', payslip.holiday_days],
    ['Overtime (h)', payslip.overtime_hours],
    ['Payable Days', payslip.payable_days],
  ];
  const colW = 515 / attStats.length;
  attStats.forEach(([label, val], idx) => {
    const x = 40 + idx * colW;
    doc.font('Helvetica').fontSize(7).fillColor('#6b7280').text(String(label), x + 4, y + 7, { width: colW - 8, align: 'center' });
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#111827').text(String(Number(val || 0)), x + 4, y + 21, { width: colW - 8, align: 'center' });
  });

  y += 58;

  // Earnings & Deductions Side-by-Side Table
  const earnings: Array<{ name: string; amount: number }> = Array.isArray(payslip.earnings_breakdown)
    ? payslip.earnings_breakdown
    : [];
  const deductions: Array<{ name: string; amount: number }> = Array.isArray(payslip.deductions_breakdown)
    ? payslip.deductions_breakdown
    : [];

  const rowCount = Math.max(earnings.length, deductions.length, 1);
  const tableHeight = 24 + rowCount * 18 + 24;

  doc.rect(40, y, 252, 24).fill('#eef2ff');
  doc.rect(303, y, 252, 24).fill('#fef2f2');
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#3730a3').text('EARNINGS', 50, y + 7);
  doc.text('AMOUNT', 200, y + 7, { width: 82, align: 'right' });
  doc.fillColor('#991b1b').text('DEDUCTIONS', 313, y + 7);
  doc.text('AMOUNT', 463, y + 7, { width: 82, align: 'right' });

  let ey = y + 28;
  for (let i = 0; i < rowCount; i++) {
    const e = earnings[i];
    const d = deductions[i];
    if (e) {
      doc.font('Helvetica').fontSize(8.5).fillColor('#111827').text(e.name, 50, ey, { width: 145 });
      doc.text(fmtMoney(e.amount, cur), 195, ey, { width: 87, align: 'right' });
    }
    if (d) {
      doc.font('Helvetica').fontSize(8.5).fillColor('#111827').text(d.name, 313, ey, { width: 145 });
      doc.text(fmtMoney(d.amount, cur), 458, ey, { width: 87, align: 'right' });
    }
    ey += 18;
  }

  doc.rect(40, y, 252, tableHeight).strokeColor('#e5e7eb').stroke();
  doc.rect(303, y, 252, tableHeight).strokeColor('#e5e7eb').stroke();

  const totY = y + tableHeight - 20;
  doc.font('Helvetica-Bold').fontSize(9).fillColor('#111827')
    .text('Gross Salary', 50, totY)
    .text(fmtMoney(payslip.gross_salary, cur), 195, totY, { width: 87, align: 'right' })
    .text('Total Deductions', 313, totY)
    .text(fmtMoney(payslip.total_deductions, cur), 458, totY, { width: 87, align: 'right' });

  y += tableHeight + 18;

  // Net Salary Banner
  doc.rect(40, y, 515, 44).fill('#ecfdf5').strokeColor('#10b981').stroke();
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#065f46').text('NET PAYABLE SALARY', 55, y + 15);
  doc.fontSize(14).text(fmtMoney(payslip.net_salary, cur), 300, y + 13, { width: 240, align: 'right' });

  y += 64;
  doc.font('Helvetica').fontSize(7.5).fillColor('#6b7280')
    .text('This is a system-generated payslip from PMS ERP. Generated on ' + new Date().toISOString().slice(0, 10), 40, y, { align: 'center', width: 515 });

  doc.end();
}

