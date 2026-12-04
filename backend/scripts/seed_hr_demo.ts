import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });

import { dbPool } from '../src/config/db';
import { HrService } from '../src/services/hr.service';

async function main() {
  console.log('🌱 Seeding HR Management & Payroll demo records...');

  // 1. Resolve default company
  const [[comp]]: any = await dbPool.query(
    `SELECT profile_id, company_name FROM company_profiles ORDER BY is_default DESC, profile_id ASC LIMIT 1`
  );
  const companyId = Number(comp?.profile_id || 1);

  // 2. Fetch active non-SuperAdmin employees
  const [emps]: any = await dbPool.query(
    `SELECT e.employee_id, e.employee_code, e.name, e.department, e.company_id, r.role_name
     FROM employees e
     JOIN roles r ON e.role_id = r.role_id
     WHERE e.is_deleted = 0 AND e.status = 'active' AND LOWER(r.role_name) NOT IN ('super admin', 'superadmin')
     ORDER BY e.employee_id ASC`
  );

  if (!emps.length) {
    console.log('⚠️ No active employees found to seed HR demo data.');
    return;
  }

  // Ensure employees have company_id & HR metadata populated
  const designations = ['Project Engineer', 'Site Supervisor', 'Senior Quantity Surveyor', 'Operations Manager', 'HR Coordinator', 'Store Officer'];
  const departments = ['Engineering', 'Operations', 'Site Execution', 'Projects', 'Administration'];
  for (let i = 0; i < emps.length; i++) {
    const e = emps[i];
    await dbPool.query(
      `UPDATE employees SET
         company_id = COALESCE(company_id, ?),
         designation = COALESCE(designation, ?),
         department = COALESCE(department, ?),
         joining_date = COALESCE(joining_date, '2025-01-15'),
         employment_type = COALESCE(employment_type, 'permanent'),
         bank_name = COALESCE(bank_name, 'Emirates NBD'),
         bank_account_number = COALESCE(bank_account_number, ?),
         hr_status = 'active'
       WHERE employee_id = ?`,
      [
        companyId,
        designations[i % designations.length],
        departments[i % departments.length],
        `AE07026000101${String(100000 + e.employee_id)}`,
        e.employee_id,
      ]
    );
  }

  // 3. Shifts
  const existingShifts = await HrService.listShifts(companyId);
  let morningShift = existingShifts.find((s: any) => s.shift_name.includes('Morning Site'));
  if (!morningShift) {
    morningShift = await HrService.createShift(companyId, {
      shift_name: 'Morning Site Shift (7 AM - 4 PM)',
      shift_type: 'day',
      start_time: '07:00:00',
      end_time: '16:00:00',
      break_minutes: 60,
      grace_minutes: 15,
      overtime_eligible: true,
      overtime_rate_multiplier: 1.5,
    }, emps[0].employee_id);
  }
  let nightShift = existingShifts.find((s: any) => s.shift_name.includes('Night Shift'));
  if (!nightShift) {
    nightShift = await HrService.createShift(companyId, {
      shift_name: 'Night Shift (10 PM - 7 AM)',
      shift_type: 'night',
      start_time: '22:00:00',
      end_time: '07:00:00',
      break_minutes: 60,
      grace_minutes: 15,
      overtime_eligible: true,
      overtime_rate_multiplier: 1.75,
    }, emps[0].employee_id);
  }
  const defaultShiftId = existingShifts[0]?.shift_id || morningShift.shift_id;
  await HrService.assignShift(defaultShiftId, emps.map((e: any) => e.employee_id), undefined, companyId, emps[0].employee_id);

  // 4. Salary Structures & Assignments
  const comps = await HrService.listSalaryComponents(companyId);
  const byCode = (code: string) => comps.find((c: any) => c.component_code === code);
  const existingStructs = await HrService.listSalaryStructures(companyId);
  let execStruct = existingStructs.find((s: any) => s.structure_name === 'Standard Monthly Package');
  if (!execStruct && byCode('BASIC') && byCode('HRA')) {
    execStruct = await HrService.createSalaryStructure(companyId, {
      structure_name: 'Standard Monthly Package',
      pay_basis: 'monthly',
      currency_code: 'AED',
      effective_date: '2026-01-01',
      description: 'Basic 50% + HRA 40% of Basic + Conveyance + Medical',
      items: [
        { component_id: byCode('BASIC').component_id, calc_type: 'percentage_of_gross', amount_or_percent: 50 },
        { component_id: byCode('HRA').component_id, calc_type: 'percentage_of_basic', amount_or_percent: 40 },
        ...(byCode('CONV') ? [{ component_id: byCode('CONV').component_id, calc_type: 'fixed', amount_or_percent: 800 }] : []),
        ...(byCode('MED') ? [{ component_id: byCode('MED').component_id, calc_type: 'fixed', amount_or_percent: 500 }] : []),
      ],
    }, emps[0].employee_id);
  }

  if (execStruct) {
    for (let i = 0; i < emps.length; i++) {
      const e = emps[i];
      const [existingAssign]: any = await dbPool.query(
        `SELECT assignment_id FROM hr_employee_salary_assignments WHERE employee_id = ? AND is_current = 1 LIMIT 1`,
        [e.employee_id]
      );
      if (!existingAssign.length) {
        const base = 7500 + (i % 5) * 2000;
        await HrService.assignEmployeeSalary(companyId, {
          employee_id: e.employee_id,
          structure_id: execStruct.structure_id,
          pay_basis: 'monthly',
          base_salary: base,
          currency_code: 'AED',
          effective_from: '2026-01-01',
          remarks: 'Initial demo salary assignment',
        }, emps[0].employee_id);
      }
    }
  }

  // 5. Leave Balances & Sample Leave Requests
  const leaveTypes = await HrService.listLeaveTypes(companyId);
  const year = new Date().getFullYear();
  for (const e of emps) {
    await HrService.getLeaveBalances(e.employee_id, year, companyId);
  }
  const [existingLeaves]: any = await dbPool.query(`SELECT COUNT(*) AS cnt FROM hr_leave_requests WHERE company_id = ?`, [companyId]);
  if (Number(existingLeaves[0]?.cnt || 0) === 0 && leaveTypes.length > 0) {
    const cl = leaveTypes.find((t: any) => t.leave_code === 'CL') || leaveTypes[0];
    const sl = leaveTypes.find((t: any) => t.leave_code === 'SL') || leaveTypes[0];
    const emp1 = emps[0];
    const emp2 = emps[1] || emps[0];
    const prevMonth = new Date();
    prevMonth.setMonth(prevMonth.getMonth() - 1);
    const pmY = prevMonth.getFullYear();
    const pmM = String(prevMonth.getMonth() + 1).padStart(2, '0');

    const l1 = await HrService.applyLeave(emp1.employee_id, companyId, {
      leave_type_id: cl.leave_type_id,
      start_date: `${pmY}-${pmM}-12`,
      end_date: `${pmY}-${pmM}-13`,
      reason: 'Family function (Demo)',
    });
    await HrService.reviewLeave(l1.leave_id, emps[0].employee_id, true, 'approve', 'Approved for demo');

    const curY = new Date().getFullYear();
    const curM = String(new Date().getMonth() + 1).padStart(2, '0');
    await HrService.applyLeave(emp2.employee_id, companyId, {
      leave_type_id: sl.leave_type_id,
      start_date: `${curY}-${curM}-22`,
      end_date: `${curY}-${curM}-23`,
      reason: 'Medical checkup (Demo)',
    });
  }

  // 6. Salary Advances
  const [existingAdv]: any = await dbPool.query(`SELECT COUNT(*) AS cnt FROM hr_salary_advances WHERE company_id = ?`, [companyId]);
  if (Number(existingAdv[0]?.cnt || 0) === 0) {
    const emp1 = emps[0];
    const emp2 = emps[1] || emps[0];
    const adv1 = await HrService.requestAdvance(emp1.employee_id, companyId, {
      advance_amount: 3000,
      recovery_method: 'installments',
      num_installments: 3,
      reason: 'Housing deposit assistance (Demo)',
    }, emp1.employee_id);
    await HrService.reviewAdvance(adv1.advance_id, emp1.employee_id, true, 'approve', 'Approved');
    await HrService.reviewAdvance(adv1.advance_id, emp1.employee_id, true, 'disburse', 'Disbursed via bank transfer');

    await HrService.requestAdvance(emp2.employee_id, companyId, {
      advance_amount: 1500,
      recovery_method: 'installments',
      num_installments: 2,
      reason: 'Personal emergency (Demo)',
    }, emp2.employee_id);
  }

  // 7. Attendance Logs for Today + Previous Month so Dashboard & Payroll show realistic metrics
  const today = new Date().toISOString().slice(0, 10);
  for (let i = 0; i < Math.min(emps.length, 4); i++) {
    const e = emps[i];
    const [attToday]: any = await dbPool.query(
      `SELECT attendance_id FROM attendance_logs WHERE employee_id = ? AND attendance_date = ? AND is_deleted = 0 LIMIT 1`,
      [e.employee_id, today]
    );
    if (!attToday.length) {
      await dbPool.query(
        `INSERT INTO attendance_logs (employee_id, company_id, attendance_date, check_in_time, check_out_time, in_latitude, in_longitude, out_latitude, out_longitude, total_working_hours, break_minutes, net_working_hours, attendance_grade, status)
         VALUES (?, ?, ?, ?, ?, 25.2048, 55.2708, 25.2048, 55.2708, 9.0, 60, 8.0, ?, 'completed')`,
        [e.employee_id, companyId, today, `${today} 09:05:00`, `${today} 18:05:00`, i === 1 ? 'late' : 'full_day']
      );
    }
  }

  // 8. Previous Month Approved & Paid Payroll Run (populates Payroll Management, Payslips & HR Reports)
  const prev = new Date();
  prev.setMonth(prev.getMonth() - 1);
  const pMonth = prev.getMonth() + 1;
  const pYear = prev.getFullYear();

  const [existingPrevRun]: any = await dbPool.query(
    `SELECT payroll_run_id, status FROM hr_payroll_runs WHERE company_id = ? AND payroll_month = ? AND payroll_year = ? LIMIT 1`,
    [companyId, pMonth, pYear]
  );
  if (!existingPrevRun.length) {
    const calc = await HrService.calculatePayrollRun(companyId, pMonth, pYear, emps[0].employee_id);
    await HrService.approvePayrollRun(calc.run.payroll_run_id, companyId, emps[0].employee_id);
    await HrService.recordPayrollPayment(calc.run.payroll_run_id, companyId, {
      payment_mode: 'Bank Transfer',
      reference_number: `DEMO-PAY-${pYear}${String(pMonth).padStart(2, '0')}`,
      remarks: 'Demo salary disbursement',
    }, emps[0].employee_id);
  }

  // Current Month Calculated Payroll Run (Draft/Calculated preview)
  const curMonth = new Date().getMonth() + 1;
  const curYear = new Date().getFullYear();
  const [existingCurRun]: any = await dbPool.query(
    `SELECT payroll_run_id FROM hr_payroll_runs WHERE company_id = ? AND payroll_month = ? AND payroll_year = ? LIMIT 1`,
    [companyId, curMonth, curYear]
  );
  if (!existingCurRun.length) {
    await HrService.calculatePayrollRun(companyId, curMonth, curYear, emps[0].employee_id);
  }

  console.log(`✅ HR & Payroll demo data seeded for company #${companyId} (${emps.length} employees).`);
}

main()
  .then(async () => {
    await dbPool.end().catch(() => {});
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('❌ HR demo seed failed:', err);
    await dbPool.end().catch(() => {});
    process.exit(1);
  });

