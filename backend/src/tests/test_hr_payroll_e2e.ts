import assert from 'assert';
import { dbPool } from '../config/db';
import { HrService } from '../services/hr.service';

async function run() {
  const ts = Date.now();
  let companyId: number | null = null;
  let empId: number | null = null;
  let shiftId: number | null = null;
  let structId: number | null = null;
  let leaveId: number | null = null;
  let advId: number | null = null;
  let payrollRunId: number | null = null;

  try {
    const [[adminRole]]: any = await dbPool.query(`SELECT role_id FROM roles WHERE LOWER(role_name) = 'admin' LIMIT 1`);
    const [[empRole]]: any = await dbPool.query(`SELECT role_id FROM roles WHERE LOWER(role_name) = 'employee' LIMIT 1`);
    const [cRes]: any = await dbPool.query(`INSERT INTO company_profiles (company_name, status) VALUES (?, 'active')`, [`HR E2E Co ${ts}`]);
    companyId = cRes.insertId;

    const [eRes]: any = await dbPool.query(
      `INSERT INTO employees (employee_code, name, email, password_hash, role_id, company_id, status, hr_status)
       VALUES (?, 'HR Test Emp', ?, 'hash', ?, ?, 'active', 'active')`,
      [`HR-EMP-${ts}`, `hremp_${ts}@test.local`, (empRole || adminRole).role_id, companyId]
    );
    empId = eRes.insertId;

    // 1. Shift creation & assignment
    const shift = await HrService.createShift(companyId, { shift_name: `Day Shift ${ts}`, shift_type: 'day' }, empId!);
    shiftId = shift.shift_id;
    await HrService.assignShift(shiftId!, [empId!], undefined, companyId, empId!);
    console.log('✅ Shift created & assigned.');

    // 2. Leave application, overlap block, and Manager -> Admin approval
    const types = await HrService.listLeaveTypes(companyId);
    const unpaidType = types.find((t: any) => !t.is_paid) || types[0];
    const leave = await HrService.applyLeave(empId!, companyId, {
      leave_type_id: unpaidType.leave_type_id,
      start_date: '2026-11-10',
      end_date: '2026-11-11',
      reason: 'Personal work',
    });
    leaveId = leave.leave_id;

    let overlapBlocked = false;
    try {
      await HrService.applyLeave(empId!, companyId, {
        leave_type_id: unpaidType.leave_type_id,
        start_date: '2026-11-11',
        end_date: '2026-11-12',
        reason: 'Overlap test',
      });
    } catch {
      overlapBlocked = true;
    }
    assert(overlapBlocked, 'Overlapping leave must be blocked');

    const mgrStep = await HrService.reviewLeave(leaveId!, empId!, false, 'approve', 'Manager OK');
    assert.strictEqual(mgrStep.status, 'manager_approved');
    const admStep = await HrService.reviewLeave(leaveId!, empId!, true, 'approve', 'Admin OK');
    assert.strictEqual(admStep.status, 'approved');
    console.log('✅ Leave overlap block & Manager -> Admin approval verified.');

    // 3. Salary structure & assignment
    const comps = await HrService.listSalaryComponents(companyId);
    const basicComp = comps.find((c: any) => c.component_code === 'BASIC');
    const hraComp = comps.find((c: any) => c.component_code === 'HRA');
    const struct = await HrService.createSalaryStructure(companyId, {
      structure_name: `Standard Monthly ${ts}`,
      pay_basis: 'monthly',
      currency_code: 'AED',
      items: [
        { component_id: basicComp.component_id, calc_type: 'percentage_of_gross', amount_or_percent: 60 },
        { component_id: hraComp.component_id, calc_type: 'percentage_of_basic', amount_or_percent: 50 },
      ],
    }, empId!);
    structId = struct.structure_id;
    await HrService.assignEmployeeSalary(companyId, {
      employee_id: empId,
      structure_id: structId,
      pay_basis: 'monthly',
      base_salary: 10000,
      currency_code: 'AED',
    }, empId!);
    console.log('✅ Salary structure & assignment verified.');

    // 4. Salary advance request -> approve -> disburse
    const adv = await HrService.requestAdvance(empId!, companyId, {
      advance_amount: 1500,
      recovery_method: 'installments',
      num_installments: 3,
      reason: 'Medical',
    }, empId!);
    advId = adv.advance_id;
    await HrService.reviewAdvance(advId!, empId!, true, 'approve');
    await HrService.reviewAdvance(advId!, empId!, true, 'disburse');
    console.log('✅ Salary advance workflow verified.');

    // 5. Payroll calculation, approval lock, advance recovery & payment
    const calc = await HrService.calculatePayrollRun(companyId!, 11, 2026, empId!);
    payrollRunId = calc.run.payroll_run_id;
    assert(calc.items.length === 1, 'Payroll run should include test employee');
    assert(Number(calc.items[0].advance_recovery_amount) === 500, 'Should recover 1st installment of 500');

    const approved = await HrService.approvePayrollRun(payrollRunId!, companyId, empId!);
    assert.strictEqual(approved.run.status, 'approved');

    // Verify recalculation after approval is blocked
    let lockedBlocked = false;
    try {
      await HrService.calculatePayrollRun(companyId!, 11, 2026, empId!);
    } catch {
      lockedBlocked = true;
    }
    assert(lockedBlocked, 'Approved payroll must be locked from recalculation');

    // Verify advance outstanding reduced by 500 -> 1000
    const [advRows]: any = await dbPool.query(`SELECT outstanding_balance FROM hr_salary_advances WHERE advance_id = ?`, [advId]);
    assert.strictEqual(Number(advRows[0].outstanding_balance), 1000, 'Advance balance must be 1000 after 500 recovery');

    // Record salary payment & verify payslip fetch
    const payRes = await HrService.recordPayrollPayment(payrollRunId!, companyId, { payment_mode: 'Bank Transfer' }, empId!);
    assert.strictEqual(payRes.status, 'paid');
    const payslip = await HrService.getPayslipById(calc.items[0].payroll_item_id);
    assert(payslip && Number(payslip.net_salary) > 0, 'Payslip data must be retrievable');
    console.log('✅ Payroll calculation, lock, advance recovery, payment & payslip verified.');

    console.log('✅ ALL HR & PAYROLL E2E TESTS PASSED');
  } finally {
    if (payrollRunId) {
      await dbPool.query(`DELETE FROM hr_advance_recoveries WHERE advance_id = ?`, [advId || 0]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_payroll_payments WHERE payroll_run_id = ?`, [payrollRunId]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_payroll_items WHERE payroll_run_id = ?`, [payrollRunId]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_payroll_runs WHERE payroll_run_id = ?`, [payrollRunId]).catch(() => {});
    }
    if (advId) await dbPool.query(`DELETE FROM hr_salary_advances WHERE advance_id = ?`, [advId]).catch(() => {});
    if (empId) {
      await dbPool.query(`DELETE FROM attendance_logs WHERE employee_id = ?`, [empId]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_leave_balances WHERE employee_id = ?`, [empId]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_leave_requests WHERE employee_id = ?`, [empId]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_employee_salary_assignments WHERE employee_id = ?`, [empId]).catch(() => {});
      await dbPool.query(`DELETE FROM employee_history WHERE employee_id = ?`, [empId]).catch(() => {});
      await dbPool.query(`DELETE FROM employees WHERE employee_id = ?`, [empId]).catch(() => {});
    }
    if (structId) {
      await dbPool.query(`DELETE FROM hr_salary_structure_items WHERE structure_id = ?`, [structId]).catch(() => {});
      await dbPool.query(`DELETE FROM hr_salary_structures WHERE structure_id = ?`, [structId]).catch(() => {});
    }
    if (shiftId) await dbPool.query(`DELETE FROM hr_shifts WHERE shift_id = ?`, [shiftId]).catch(() => {});
    if (companyId) await dbPool.query(`DELETE FROM company_profiles WHERE profile_id = ?`, [companyId]).catch(() => {});
    await dbPool.end();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ HR E2E TEST FAILED:', err);
    process.exit(1);
  });

