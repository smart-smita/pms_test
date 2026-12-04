import { dbPool } from '../config/db';
import { AuditService } from './audit.service';

export class HrService {
  // ── HR Dashboard ────────────────────────────────────────────────────────
  static async getDashboard(companyId: number | null, managerId?: number, employeeId?: number) {
    const today = new Date().toISOString().slice(0, 10);
    const empParams: any[] = [];
    let empWhere = `e.is_deleted = 0`;

    if (companyId) {
      empWhere += ` AND e.company_id = ?`;
      empParams.push(companyId);
    }
    if (employeeId) {
      empWhere += ` AND e.employee_id = ?`;
      empParams.push(employeeId);
    } else if (managerId) {
      empWhere += ` AND (e.reporting_to_id = ? OR e.employee_id = ? OR e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?))`;
      empParams.push(managerId, managerId, managerId);
    }

    const [[empCounts]]: any = await dbPool.query(
      `SELECT
         COUNT(*) AS total_employees,
         SUM(CASE WHEN e.status = 'active' AND COALESCE(e.hr_status,'active') = 'active' THEN 1 ELSE 0 END) AS active_employees,
         SUM(CASE WHEN e.hr_status IN ('resigned','terminated') THEN 1 ELSE 0 END) AS exited_employees
       FROM employees e WHERE ${empWhere}`,
      empParams
    );

    const [[todayAtt]]: any = await dbPool.query(
      `SELECT
         COUNT(DISTINCT al.employee_id) AS present_today,
         SUM(CASE WHEN al.attendance_grade = 'late' THEN 1 ELSE 0 END) AS late_today
       FROM attendance_logs al
       JOIN employees e ON al.employee_id = e.employee_id
       WHERE al.attendance_date = ? AND al.is_deleted = 0 AND ${empWhere}`,
      [today, ...empParams]
    );

    const [[leaveStats]]: any = await dbPool.query(
      `SELECT
         SUM(CASE WHEN lr.status IN ('pending','manager_approved') THEN 1 ELSE 0 END) AS pending_leaves,
         SUM(CASE WHEN lr.status = 'approved' AND ? BETWEEN lr.start_date AND lr.end_date THEN 1 ELSE 0 END) AS on_leave_today
       FROM hr_leave_requests lr
       JOIN employees e ON lr.employee_id = e.employee_id
       WHERE ${empWhere}`,
      [today, ...empParams]
    );

    const [[advStats]]: any = await dbPool.query(
      `SELECT
         SUM(CASE WHEN sa.status IN ('pending','manager_approved') THEN 1 ELSE 0 END) AS pending_advances,
         COALESCE(SUM(CASE WHEN sa.status IN ('approved','disbursed') THEN sa.outstanding_balance ELSE 0 END), 0) AS total_outstanding_advances
       FROM hr_salary_advances sa
       JOIN employees e ON sa.employee_id = e.employee_id
       WHERE ${empWhere}`,
      empParams
    );

    let latestPayroll: any = null;
    if (!employeeId) {
      const [prRows]: any = await dbPool.query(
        `SELECT * FROM hr_payroll_runs ${companyId ? 'WHERE company_id = ?' : ''} ORDER BY payroll_year DESC, payroll_month DESC LIMIT 1`,
        companyId ? [companyId] : []
      );
      latestPayroll = prRows[0] || null;
    }

    return {
      total_employees: Number(empCounts?.total_employees || 0),
      active_employees: Number(empCounts?.active_employees || 0),
      exited_employees: Number(empCounts?.exited_employees || 0),
      present_today: Number(todayAtt?.present_today || 0),
      late_today: Number(todayAtt?.late_today || 0),
      on_leave_today: Number(leaveStats?.on_leave_today || 0),
      pending_leaves: Number(leaveStats?.pending_leaves || 0),
      pending_advances: Number(advStats?.pending_advances || 0),
      total_outstanding_advances: Number(advStats?.total_outstanding_advances || 0),
      latest_payroll: latestPayroll,
    };
  }

  // ── HR Settings ─────────────────────────────────────────────────────────
  static async getSettings(companyId: number | null) {
    if (companyId) {
      const [rows]: any = await dbPool.query(`SELECT * FROM hr_settings WHERE company_id = ? LIMIT 1`, [companyId]);
      if (rows.length > 0) return rows[0];
    }
    const [globalRows]: any = await dbPool.query(`SELECT * FROM hr_settings WHERE company_id IS NULL LIMIT 1`);
    return globalRows[0] || {
      payroll_cycle_day: 1,
      salary_calc_basis: 'calendar_days',
      unpaid_leave_deduction_enabled: 1,
      overtime_enabled: 1,
      overtime_multiplier: 1.5,
      leave_approval_flow: 'manager_then_admin',
      advance_approval_flow: 'manager_then_admin',
      allow_multiple_punches: 0,
      show_bank_details_on_payslip: 1,
    };
  }

  static async upsertSettings(companyId: number | null, data: any, userId: number) {
    const existing = companyId
      ? await dbPool.query(`SELECT hr_setting_id FROM hr_settings WHERE company_id = ? LIMIT 1`, [companyId])
      : await dbPool.query(`SELECT hr_setting_id FROM hr_settings WHERE company_id IS NULL LIMIT 1`);
    const rows: any = (existing as any)[0];

    if (rows.length > 0) {
      await dbPool.query(
        `UPDATE hr_settings SET
          payroll_cycle_day = ?, salary_calc_basis = ?, unpaid_leave_deduction_enabled = ?,
          overtime_enabled = ?, overtime_multiplier = ?, leave_approval_flow = ?,
          advance_approval_flow = ?, allow_multiple_punches = ?, show_bank_details_on_payslip = ?,
          updated_by = ?
         WHERE hr_setting_id = ?`,
        [
          Number(data.payroll_cycle_day || 1),
          data.salary_calc_basis || 'calendar_days',
          data.unpaid_leave_deduction_enabled ? 1 : 0,
          data.overtime_enabled ? 1 : 0,
          Number(data.overtime_multiplier || 1.5),
          data.leave_approval_flow || 'manager_then_admin',
          data.advance_approval_flow || 'manager_then_admin',
          data.allow_multiple_punches ? 1 : 0,
          data.show_bank_details_on_payslip ? 1 : 0,
          userId,
          rows[0].hr_setting_id,
        ]
      );
    } else {
      await dbPool.query(
        `INSERT INTO hr_settings (
          company_id, payroll_cycle_day, salary_calc_basis, unpaid_leave_deduction_enabled,
          overtime_enabled, overtime_multiplier, leave_approval_flow, advance_approval_flow,
          allow_multiple_punches, show_bank_details_on_payslip, updated_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          companyId,
          Number(data.payroll_cycle_day || 1),
          data.salary_calc_basis || 'calendar_days',
          data.unpaid_leave_deduction_enabled ? 1 : 0,
          data.overtime_enabled ? 1 : 0,
          Number(data.overtime_multiplier || 1.5),
          data.leave_approval_flow || 'manager_then_admin',
          data.advance_approval_flow || 'manager_then_admin',
          data.allow_multiple_punches ? 1 : 0,
          data.show_bank_details_on_payslip ? 1 : 0,
          userId,
        ]
      );
    }
    return this.getSettings(companyId);
  }

  // ── Shifts ──────────────────────────────────────────────────────────────
  static async listShifts(companyId: number | null) {
    const [rows]: any = await dbPool.query(
      `SELECT * FROM hr_shifts WHERE is_deleted = 0 ${companyId ? 'AND (company_id = ? OR company_id IS NULL)' : ''} ORDER BY shift_id DESC`,
      companyId ? [companyId] : []
    );
    return rows;
  }

  static async createShift(companyId: number | null, data: any, userId: number) {
    const [res]: any = await dbPool.query(
      `INSERT INTO hr_shifts (company_id, shift_name, shift_type, start_time, end_time, break_minutes, working_days_json, weekly_off_days_json, grace_minutes, overtime_eligible, overtime_rate_multiplier, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        data.shift_name,
        data.shift_type || 'general',
        data.start_time || '09:00:00',
        data.end_time || '18:00:00',
        Number(data.break_minutes ?? 60),
        JSON.stringify(data.working_days_json || [1, 2, 3, 4, 5]),
        JSON.stringify(data.weekly_off_days_json || [0, 6]),
        Number(data.grace_minutes ?? 15),
        data.overtime_eligible !== false ? 1 : 0,
        Number(data.overtime_rate_multiplier ?? 1.5),
        data.status || 'active',
        userId,
      ]
    );
    return { shift_id: res.insertId, ...data };
  }

  static async updateShift(shiftId: number, data: any) {
    await dbPool.query(
      `UPDATE hr_shifts SET shift_name = ?, shift_type = ?, start_time = ?, end_time = ?, break_minutes = ?,
       working_days_json = ?, weekly_off_days_json = ?, grace_minutes = ?, overtime_eligible = ?, overtime_rate_multiplier = ?, status = ?
       WHERE shift_id = ?`,
      [
        data.shift_name,
        data.shift_type || 'general',
        data.start_time || '09:00:00',
        data.end_time || '18:00:00',
        Number(data.break_minutes ?? 60),
        JSON.stringify(data.working_days_json || [1, 2, 3, 4, 5]),
        JSON.stringify(data.weekly_off_days_json || [0, 6]),
        Number(data.grace_minutes ?? 15),
        data.overtime_eligible !== false ? 1 : 0,
        Number(data.overtime_rate_multiplier ?? 1.5),
        data.status || 'active',
        shiftId,
      ]
    );
    return { shift_id: shiftId, ...data };
  }

  static async assignShift(shiftId: number, employeeIds: number[], department: string | undefined, companyId: number | null, userId: number) {
    if (Array.isArray(employeeIds) && employeeIds.length > 0) {
      await dbPool.query(
        `UPDATE employees SET shift_id = ? WHERE employee_id IN (?) ${companyId ? 'AND company_id = ?' : ''}`,
        companyId ? [shiftId, employeeIds, companyId] : [shiftId, employeeIds]
      );
      for (const empId of employeeIds) {
        await dbPool.query(
          `INSERT INTO employee_history (employee_id, company_id, event_type, effective_date, to_value, remarks, created_by)
           VALUES (?, ?, 'shift_change', CURDATE(), ?, 'Shift assigned', ?)`,
          [empId, companyId, `Shift #${shiftId}`, userId]
        );
      }
    } else if (department) {
      await dbPool.query(
        `UPDATE employees SET shift_id = ? WHERE department = ? AND is_deleted = 0 ${companyId ? 'AND company_id = ?' : ''}`,
        companyId ? [shiftId, department, companyId] : [shiftId, department]
      );
    }
    return { updated: true };
  }

  // ── Employee HR Profile Extensions & History ────────────────────────────
  static async recordEmployeeTransferOrExit(employeeId: number, companyId: number | null, data: any, userId: number) {
    const { action_type, department, assigned_project_id, designation, resignation_date, exit_date, exit_reason, remarks } = data;
    if (action_type === 'transfer') {
      await dbPool.query(
        `UPDATE employees SET department = COALESCE(?, department), assigned_project_id = COALESCE(?, assigned_project_id), designation = COALESCE(?, designation) WHERE employee_id = ?`,
        [department || null, assigned_project_id || null, designation || null, employeeId]
      );
      await dbPool.query(
        `INSERT INTO employee_history (employee_id, company_id, event_type, effective_date, to_value, remarks, created_by)
         VALUES (?, ?, 'transfer', CURDATE(), ?, ?, ?)`,
        [employeeId, companyId, `Dept: ${department || '-'}, Project: ${assigned_project_id || '-'}`, remarks || null, userId]
      );
    } else if (action_type === 'resign' || action_type === 'terminate') {
      const hrStatus = action_type === 'terminate' ? 'terminated' : 'resigned';
      await dbPool.query(
        `UPDATE employees SET hr_status = ?, status = 'inactive', resignation_date = ?, exit_date = ?, exit_reason = ? WHERE employee_id = ?`,
        [hrStatus, resignation_date || null, exit_date || null, exit_reason || null, employeeId]
      );
      await dbPool.query(
        `INSERT INTO employee_history (employee_id, company_id, event_type, effective_date, to_value, remarks, created_by)
         VALUES (?, ?, ?, COALESCE(?, CURDATE()), ?, ?, ?)`,
        [employeeId, companyId, action_type === 'terminate' ? 'termination' : 'resignation', exit_date || resignation_date || null, hrStatus, exit_reason || remarks || null, userId]
      );
    }
    return { employee_id: employeeId, updated: true };
  }

  static async getEmployeeHistory(employeeId: number) {
    const [rows]: any = await dbPool.query(
      `SELECT eh.*, u.name AS created_by_name
       FROM employee_history eh
       LEFT JOIN employees u ON eh.created_by = u.employee_id
       WHERE eh.employee_id = ?
       ORDER BY eh.effective_date DESC, eh.history_id DESC`,
      [employeeId]
    );
    return rows;
  }

  // ── Leave Management ────────────────────────────────────────────────────
  static async listLeaveTypes(companyId: number | null) {
    const [rows]: any = await dbPool.query(
      `SELECT * FROM hr_leave_types WHERE is_deleted = 0 ${companyId ? 'AND (company_id = ? OR company_id IS NULL)' : ''} ORDER BY leave_type_id ASC`,
      companyId ? [companyId] : []
    );
    return rows;
  }

  static async createLeaveType(companyId: number | null, data: any) {
    const [res]: any = await dbPool.query(
      `INSERT INTO hr_leave_types (company_id, leave_name, leave_code, is_paid, annual_allocation, carry_forward_allowed, max_carry_forward, requires_document)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        data.leave_name,
        String(data.leave_code || data.leave_name.slice(0, 4)).toUpperCase(),
        data.is_paid !== false ? 1 : 0,
        Number(data.annual_allocation ?? 12),
        data.carry_forward_allowed ? 1 : 0,
        Number(data.max_carry_forward ?? 0),
        data.requires_document ? 1 : 0,
      ]
    );
    return { leave_type_id: res.insertId, ...data };
  }

  static async getLeaveBalances(employeeId: number, year: number, companyId: number | null) {
    const types = await this.listLeaveTypes(companyId);
    for (const t of types) {
      await dbPool.query(
        `INSERT IGNORE INTO hr_leave_balances (employee_id, company_id, leave_type_id, leave_year, allocated_days, carry_forward_days, used_days, remaining_days)
         VALUES (?, ?, ?, ?, ?, 0, 0, ?)`,
        [employeeId, companyId, t.leave_type_id, year, t.annual_allocation, t.annual_allocation]
      );
    }
    const [rows]: any = await dbPool.query(
      `SELECT lb.*, lt.leave_name, lt.leave_code, lt.is_paid
       FROM hr_leave_balances lb
       JOIN hr_leave_types lt ON lb.leave_type_id = lt.leave_type_id
       WHERE lb.employee_id = ? AND lb.leave_year = ? AND lt.is_deleted = 0
       ORDER BY lt.leave_type_id ASC`,
      [employeeId, year]
    );
    return rows;
  }

  static async listLeaveRequests(filters: { companyId?: number | null; employeeId?: number; managerId?: number; status?: string }) {
    let sql = `
      SELECT lr.*, e.name AS employee_name, e.employee_code, e.department, lt.leave_name, lt.leave_code, lt.is_paid
      FROM hr_leave_requests lr
      JOIN employees e ON lr.employee_id = e.employee_id
      JOIN hr_leave_types lt ON lr.leave_type_id = lt.leave_type_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters.companyId) {
      sql += ` AND lr.company_id = ?`;
      params.push(filters.companyId);
    }
    if (filters.employeeId) {
      sql += ` AND lr.employee_id = ?`;
      params.push(filters.employeeId);
    } else if (filters.managerId) {
      sql += ` AND (e.reporting_to_id = ? OR lr.employee_id = ? OR lr.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?))`;
      params.push(filters.managerId, filters.managerId, filters.managerId);
    }
    if (filters.status) {
      sql += ` AND lr.status = ?`;
      params.push(filters.status);
    }
    sql += ` ORDER BY lr.created_at DESC`;
    const [rows]: any = await dbPool.query(sql, params);
    return rows;
  }

  static async applyLeave(employeeId: number, companyId: number | null, data: any) {
    const start = String(data.start_date).slice(0, 10);
    const end = String(data.end_date).slice(0, 10);
    if (end < start) throw new Error('End date cannot be earlier than start date.');

    // Prevent overlapping leave applications
    const [overlap]: any = await dbPool.query(
      `SELECT leave_id FROM hr_leave_requests
       WHERE employee_id = ? AND status IN ('pending','manager_approved','approved')
         AND NOT (end_date < ? OR start_date > ?)
       LIMIT 1`,
      [employeeId, start, end]
    );
    if (overlap.length > 0) {
      throw new Error('You already have a pending or approved leave overlapping these dates.');
    }

    // Calculate leave days excluding holidays in company_calendar/holidays
    const [holidayRows]: any = await dbPool.query(
      `SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') AS hdate FROM holidays WHERE holiday_date BETWEEN ? AND ?`,
      [start, end]
    );
    const holidaySet = new Set(holidayRows.map((h: any) => h.hdate));

    let totalDays = 0;
    const cur = new Date(`${start}T00:00:00Z`);
    const last = new Date(`${end}T00:00:00Z`);
    while (cur <= last) {
      const iso = cur.toISOString().slice(0, 10);
      if (!holidaySet.has(iso)) totalDays += 1;
      cur.setUTCDate(cur.getUTCDate() + 1);
    }
    if (totalDays <= 0) totalDays = 1;

    const year = Number(start.slice(0, 4));
    await this.getLeaveBalances(employeeId, year, companyId);

    const [res]: any = await dbPool.query(
      `INSERT INTO hr_leave_requests (employee_id, company_id, leave_type_id, start_date, end_date, total_days, reason, document_path, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [employeeId, companyId, Number(data.leave_type_id), start, end, totalDays, data.reason, data.document_path || null]
    );
    return { leave_id: res.insertId, total_days: totalDays, status: 'pending' };
  }

  static async reviewLeave(leaveId: number, reviewerId: number, isAdminOrSuper: boolean, decision: 'approve' | 'reject', comments?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows]: any = await conn.query(`SELECT * FROM hr_leave_requests WHERE leave_id = ? FOR UPDATE`, [leaveId]);
      if (!rows.length) throw new Error('Leave request not found');
      const lr = rows[0];
      if (['approved', 'rejected', 'cancelled'].includes(lr.status)) {
        throw new Error(`Leave request is already ${lr.status}`);
      }

      if (decision === 'reject') {
        await conn.query(
          `UPDATE hr_leave_requests SET status = 'rejected', ${isAdminOrSuper ? 'admin_approved_by = ?, admin_approved_at = NOW(), admin_comments = ?' : 'manager_reviewed_by = ?, manager_reviewed_at = NOW(), manager_comments = ?'} WHERE leave_id = ?`,
          [reviewerId, comments || null, leaveId]
        );
        await conn.commit();
        return { leave_id: leaveId, status: 'rejected' };
      }

      const settings = await this.getSettings(lr.company_id);
      const needsAdminAfterManager = !isAdminOrSuper && settings.leave_approval_flow === 'manager_then_admin';

      if (needsAdminAfterManager) {
        await conn.query(
          `UPDATE hr_leave_requests SET status = 'manager_approved', manager_reviewed_by = ?, manager_reviewed_at = NOW(), manager_comments = ? WHERE leave_id = ?`,
          [reviewerId, comments || null, leaveId]
        );
        await conn.commit();
        return { leave_id: leaveId, status: 'manager_approved' };
      }

      // Final Approval
      await conn.query(
        `UPDATE hr_leave_requests SET status = 'approved', admin_approved_by = ?, admin_approved_at = NOW(), admin_comments = ? WHERE leave_id = ?`,
        [reviewerId, comments || null, leaveId]
      );

      // Update Leave Balance
      const year = Number(String(lr.start_date).slice(0, 4));
      await conn.query(
        `UPDATE hr_leave_balances
         SET used_days = used_days + ?, remaining_days = GREATEST(0, remaining_days - ?)
         WHERE employee_id = ? AND leave_type_id = ? AND leave_year = ?`,
        [lr.total_days, lr.total_days, lr.employee_id, lr.leave_type_id, year]
      );

      // Reflect approved leave into attendance_logs as 'on_leave'
      const cur = new Date(`${String(lr.start_date).slice(0, 10)}T00:00:00Z`);
      const last = new Date(`${String(lr.end_date).slice(0, 10)}T00:00:00Z`);
      while (cur <= last) {
        const d = cur.toISOString().slice(0, 10);
        const [existAtt]: any = await conn.query(
          `SELECT attendance_id FROM attendance_logs WHERE employee_id = ? AND attendance_date = ? AND is_deleted = 0 LIMIT 1`,
          [lr.employee_id, d]
        );
        if (!existAtt.length) {
          await conn.query(
            `INSERT INTO attendance_logs (employee_id, company_id, attendance_date, check_in_time, check_out_time, attendance_grade, status, approved_by, approved_at)
             VALUES (?, ?, ?, ?, ?, 'on_leave', 'completed', ?, NOW())`,
            [lr.employee_id, lr.company_id, d, `${d} 00:00:00`, `${d} 00:00:00`, reviewerId]
          );
        }
        cur.setUTCDate(cur.getUTCDate() + 1);
      }

      await conn.commit();
      await AuditService.log({
        user_id: reviewerId,
        module: 'hr_leave',
        action: 'approve_leave',
        description: `Approved leave #${leaveId} (${lr.total_days} days)`,
        record_id: leaveId,
      });
      return { leave_id: leaveId, status: 'approved' };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // ── Salary Components, Structures & Employee Assignments ────────────────
  static async listSalaryComponents(companyId: number | null) {
    const [rows]: any = await dbPool.query(
      `SELECT * FROM hr_salary_components WHERE is_deleted = 0 ${companyId ? 'AND (company_id = ? OR company_id IS NULL)' : ''} ORDER BY component_type ASC, component_id ASC`,
      companyId ? [companyId] : []
    );
    return rows;
  }

  static async createSalaryComponent(companyId: number | null, data: any) {
    const [res]: any = await dbPool.query(
      `INSERT INTO hr_salary_components (company_id, component_name, component_code, component_type, calc_type, default_value, is_statutory, is_taxable)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        data.component_name,
        String(data.component_code || data.component_name.slice(0, 6)).toUpperCase(),
        data.component_type,
        data.calc_type || 'fixed',
        Number(data.default_value || 0),
        data.is_statutory ? 1 : 0,
        data.is_taxable !== false ? 1 : 0,
      ]
    );
    return { component_id: res.insertId, ...data };
  }

  static async listSalaryStructures(companyId: number | null) {
    const [rows]: any = await dbPool.query(
      `SELECT * FROM hr_salary_structures WHERE is_deleted = 0 ${companyId ? 'AND (company_id = ? OR company_id IS NULL)' : ''} ORDER BY structure_id DESC`,
      companyId ? [companyId] : []
    );
    for (const s of rows) {
      const [items]: any = await dbPool.query(
        `SELECT hsi.*, hsc.component_name, hsc.component_code, hsc.component_type, hsc.is_statutory
         FROM hr_salary_structure_items hsi
         JOIN hr_salary_components hsc ON hsi.component_id = hsc.component_id
         WHERE hsi.structure_id = ?`,
        [s.structure_id]
      );
      s.items = items;
    }
    return rows;
  }

  static async createSalaryStructure(companyId: number | null, data: any, userId: number) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [res]: any = await conn.query(
        `INSERT INTO hr_salary_structures (company_id, structure_name, pay_basis, currency_code, country_id, effective_date, description, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          companyId,
          data.structure_name,
          data.pay_basis || 'monthly',
          data.currency_code || 'AED',
          data.country_id || null,
          data.effective_date || null,
          data.description || null,
          userId,
        ]
      );
      const structureId = res.insertId;
      const items = Array.isArray(data.items) ? data.items : [];
      for (const it of items) {
        await conn.query(
          `INSERT INTO hr_salary_structure_items (structure_id, component_id, calc_type, amount_or_percent) VALUES (?, ?, ?, ?)`,
          [structureId, Number(it.component_id), it.calc_type || 'fixed', Number(it.amount_or_percent || 0)]
        );
      }
      await conn.commit();
      return { structure_id: structureId, ...data };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async assignEmployeeSalary(companyId: number | null, data: any, userId: number) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const empId = Number(data.employee_id);
      await conn.query(
        `UPDATE hr_employee_salary_assignments SET is_current = 0, effective_to = CURDATE() WHERE employee_id = ? AND is_current = 1`,
        [empId]
      );
      const [res]: any = await conn.query(
        `INSERT INTO hr_employee_salary_assignments (employee_id, company_id, structure_id, pay_basis, base_salary, currency_code, effective_from, is_current, remarks, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          empId,
          companyId,
          Number(data.structure_id),
          data.pay_basis || 'monthly',
          Number(data.base_salary || 0),
          data.currency_code || 'AED',
          data.effective_from || new Date().toISOString().slice(0, 10),
          data.remarks || null,
          userId,
        ]
      );
      await conn.query(`UPDATE employees SET salary_structure_id = ? WHERE employee_id = ?`, [Number(data.structure_id), empId]);
      await conn.query(
        `INSERT INTO employee_history (employee_id, company_id, event_type, effective_date, to_value, remarks, created_by)
         VALUES (?, ?, 'salary_revision', COALESCE(?, CURDATE()), ?, ?, ?)`,
        [empId, companyId, data.effective_from || null, `${data.currency_code || 'AED'} ${data.base_salary} (${data.pay_basis || 'monthly'})`, data.remarks || null, userId]
      );
      await conn.commit();
      return { assignment_id: res.insertId, ...data };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async listEmployeeSalaryAssignments(companyId: number | null, employeeId?: number) {
    let sql = `
      SELECT esa.*, e.name AS employee_name, e.employee_code, e.department, ss.structure_name
      FROM hr_employee_salary_assignments esa
      JOIN employees e ON esa.employee_id = e.employee_id
      JOIN hr_salary_structures ss ON esa.structure_id = ss.structure_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (companyId) {
      sql += ` AND esa.company_id = ?`;
      params.push(companyId);
    }
    if (employeeId) {
      sql += ` AND esa.employee_id = ?`;
      params.push(employeeId);
    }
    sql += ` ORDER BY esa.is_current DESC, esa.effective_from DESC`;
    const [rows]: any = await dbPool.query(sql, params);
    return rows;
  }

  // ── Salary Advances & Recoveries ────────────────────────────────────────
  static async listAdvances(filters: { companyId?: number | null; employeeId?: number; managerId?: number }) {
    let sql = `
      SELECT sa.*, e.name AS employee_name, e.employee_code, e.department
      FROM hr_salary_advances sa
      JOIN employees e ON sa.employee_id = e.employee_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters.companyId) {
      sql += ` AND sa.company_id = ?`;
      params.push(filters.companyId);
    }
    if (filters.employeeId) {
      sql += ` AND sa.employee_id = ?`;
      params.push(filters.employeeId);
    } else if (filters.managerId) {
      sql += ` AND (e.reporting_to_id = ? OR sa.employee_id = ? OR sa.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?))`;
      params.push(filters.managerId, filters.managerId, filters.managerId);
    }
    sql += ` ORDER BY sa.created_at DESC`;
    const [rows]: any = await dbPool.query(sql, params);
    return rows;
  }

  static async requestAdvance(employeeId: number, companyId: number | null, data: any, userId: number) {
    const amount = Number(data.advance_amount || 0);
    if (amount <= 0) throw new Error('Advance amount must be greater than zero');
    const installments = Math.max(1, Number(data.num_installments || 1));
    const monthly = data.recovery_method === 'full'
      ? amount
      : Number(data.monthly_recovery_amount || (amount / installments).toFixed(2));

    const [res]: any = await dbPool.query(
      `INSERT INTO hr_salary_advances (employee_id, company_id, advance_date, advance_amount, reason, recovery_method, num_installments, monthly_recovery_amount, recovered_amount, outstanding_balance, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending', ?)`,
      [
        employeeId,
        companyId,
        data.advance_date || new Date().toISOString().slice(0, 10),
        amount,
        data.reason,
        data.recovery_method || 'installments',
        installments,
        monthly,
        amount,
        userId,
      ]
    );
    return { advance_id: res.insertId, status: 'pending', outstanding_balance: amount };
  }

  static async reviewAdvance(advanceId: number, reviewerId: number, isAdminOrSuper: boolean, decision: 'approve' | 'reject' | 'disburse', remarks?: string) {
    const [rows]: any = await dbPool.query(`SELECT * FROM hr_salary_advances WHERE advance_id = ? LIMIT 1`, [advanceId]);
    if (!rows.length) throw new Error('Salary advance not found');
    const adv = rows[0];

    if (decision === 'reject') {
      await dbPool.query(`UPDATE hr_salary_advances SET status = 'rejected', remarks = COALESCE(?, remarks) WHERE advance_id = ?`, [remarks || null, advanceId]);
      return { advance_id: advanceId, status: 'rejected' };
    }
    if (decision === 'disburse') {
      if (!isAdminOrSuper) throw new Error('Only Admin or Super Admin can disburse advances.');
      await dbPool.query(`UPDATE hr_salary_advances SET status = 'disbursed', admin_approved_by = COALESCE(admin_approved_by, ?), admin_approved_at = COALESCE(admin_approved_at, NOW()) WHERE advance_id = ?`, [reviewerId, advanceId]);
      return { advance_id: advanceId, status: 'disbursed' };
    }

    if (!isAdminOrSuper) {
      await dbPool.query(`UPDATE hr_salary_advances SET status = 'manager_approved', manager_reviewed_by = ?, manager_reviewed_at = NOW(), remarks = COALESCE(?, remarks) WHERE advance_id = ?`, [reviewerId, remarks || null, advanceId]);
      return { advance_id: advanceId, status: 'manager_approved' };
    }
    await dbPool.query(`UPDATE hr_salary_advances SET status = 'approved', admin_approved_by = ?, admin_approved_at = NOW(), remarks = COALESCE(?, remarks) WHERE advance_id = ?`, [reviewerId, remarks || null, advanceId]);
    return { advance_id: advanceId, status: 'approved' };
  }

  // ── Monthly Payroll Processing ──────────────────────────────────────────
  static async listPayrollRuns(companyId: number | null) {
    const [rows]: any = await dbPool.query(
      `SELECT pr.*, cp.company_name
       FROM hr_payroll_runs pr
       LEFT JOIN company_profiles cp ON pr.company_id = cp.profile_id
       ${companyId ? 'WHERE pr.company_id = ?' : ''}
       ORDER BY pr.payroll_year DESC, pr.payroll_month DESC`,
      companyId ? [companyId] : []
    );
    return rows;
  }

  static async getPayrollRunDetails(payrollRunId: number, companyId: number | null) {
    const [runs]: any = await dbPool.query(
      `SELECT * FROM hr_payroll_runs WHERE payroll_run_id = ? ${companyId ? 'AND company_id = ?' : ''} LIMIT 1`,
      companyId ? [payrollRunId, companyId] : [payrollRunId]
    );
    if (!runs.length) throw new Error('Payroll run not found');
    const [items]: any = await dbPool.query(
      `SELECT pi.*, e.name AS employee_name, e.employee_code, e.department, e.designation
       FROM hr_payroll_items pi
       JOIN employees e ON pi.employee_id = e.employee_id
       WHERE pi.payroll_run_id = ?
       ORDER BY e.name ASC`,
      [payrollRunId]
    );
    return { run: runs[0], items };
  }

  static async calculatePayrollRun(companyId: number, month: number, year: number, userId: number) {
    if (!companyId) throw new Error('Company ID is required for payroll calculation.');
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const daysInMonth = new Date(year, month, 0).getDate();
      const periodStart = `${year}-${String(month).padStart(2, '0')}-01`;
      const periodEnd = `${year}-${String(month).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

      const [existingRuns]: any = await conn.query(
        `SELECT * FROM hr_payroll_runs WHERE company_id = ? AND payroll_month = ? AND payroll_year = ? FOR UPDATE`,
        [companyId, month, year]
      );

      let payrollRunId: number;
      if (existingRuns.length > 0) {
        const run = existingRuns[0];
        if (['approved', 'paid', 'partially_paid'].includes(run.status)) {
          throw new Error('Payroll for this period is already approved/paid and locked from recalculation.');
        }
        payrollRunId = run.payroll_run_id;
        await conn.query(`DELETE FROM hr_payroll_items WHERE payroll_run_id = ? AND is_locked = 0`, [payrollRunId]);
      } else {
        const [ins]: any = await conn.query(
          `INSERT INTO hr_payroll_runs (company_id, payroll_month, payroll_year, period_start, period_end, status, calculated_by, calculated_at)
           VALUES (?, ?, ?, ?, ?, 'calculated', ?, NOW())`,
          [companyId, month, year, periodStart, periodEnd, userId]
        );
        payrollRunId = ins.insertId;
      }

      const settings = await this.getSettings(companyId);

      // Count holidays in period
      const [holRows]: any = await conn.query(
        `SELECT COUNT(DISTINCT holiday_date) AS cnt FROM holidays WHERE holiday_date BETWEEN ? AND ?`,
        [periodStart, periodEnd]
      );
      const holidayDays = Number(holRows[0]?.cnt || 0);

      // Fetch active employees in company with current salary assignment
      const [employees]: any = await conn.query(
        `SELECT e.employee_id, e.name, e.hourly_rate, e.shift_id,
                esa.structure_id, esa.pay_basis, esa.base_salary, esa.currency_code
         FROM employees e
         LEFT JOIN hr_employee_salary_assignments esa ON e.employee_id = esa.employee_id AND esa.is_current = 1
         WHERE e.company_id = ? AND e.is_deleted = 0 AND e.status = 'active' AND COALESCE(e.hr_status,'active') = 'active'`,
        [companyId]
      );

      let totalGross = 0;
      let totalDed = 0;
      let totalNet = 0;

      for (const emp of employees) {
        const payBasis = emp.pay_basis || 'monthly';
        const baseSalary = Number(emp.base_salary || 0);
        const currencyCode = emp.currency_code || 'AED';

        // Attendance stats for the month
        const [attRows]: any = await conn.query(
          `SELECT
             SUM(CASE WHEN attendance_grade IN ('present','late','full_day') THEN 1 WHEN attendance_grade = 'half_day' THEN 0.5 ELSE 0 END) AS present_days,
             SUM(CASE WHEN attendance_grade = 'weekly_off' THEN 1 ELSE 0 END) AS weekly_offs,
             COALESCE(SUM(COALESCE(net_working_hours, total_working_hours, 0)), 0) AS worked_hours
           FROM attendance_logs
           WHERE employee_id = ? AND attendance_date BETWEEN ? AND ? AND is_deleted = 0`,
          [emp.employee_id, periodStart, periodEnd]
        );

        // Approved leaves in period
        const [leaveRows]: any = await conn.query(
          `SELECT lt.is_paid, COALESCE(SUM(lr.total_days), 0) AS days
           FROM hr_leave_requests lr
           JOIN hr_leave_types lt ON lr.leave_type_id = lt.leave_type_id
           WHERE lr.employee_id = ? AND lr.status = 'approved'
             AND NOT (lr.end_date < ? OR lr.start_date > ?)
           GROUP BY lt.is_paid`,
          [emp.employee_id, periodStart, periodEnd]
        );
        let paidLeaveDays = 0;
        let unpaidLeaveDays = 0;
        for (const lr of leaveRows) {
          if (lr.is_paid) paidLeaveDays += Number(lr.days || 0);
          else unpaidLeaveDays += Number(lr.days || 0);
        }

        const presentDays = Number(attRows[0]?.present_days || 0);
        const weeklyOffDays = Number(attRows[0]?.weekly_offs || 0) || 8; // default 8 weekend days if not logged explicitly
        const workedHours = Number(attRows[0]?.worked_hours || 0);
        const standardHours = presentDays * 8;
        const overtimeHours = settings.overtime_enabled ? Math.max(0, Number((workedHours - standardHours).toFixed(2))) : 0;

        const workingDays = settings.salary_calc_basis === 'fixed_30_days' ? 30 : daysInMonth;
        const payableDays = payBasis === 'monthly'
          ? Math.max(0, workingDays - unpaidLeaveDays)
          : presentDays + paidLeaveDays;

        // Fetch structure components
        let earningsBreakdown: Array<{ name: string; amount: number }> = [];
        let deductionsBreakdown: Array<{ name: string; amount: number }> = [];
        let basicAmount = 0;
        let allowancesAmount = 0;
        let statutoryDed = 0;

        if (emp.structure_id) {
          const [compRows]: any = await conn.query(
            `SELECT hsi.*, hsc.component_name, hsc.component_code, hsc.component_type
             FROM hr_salary_structure_items hsi
             JOIN hr_salary_components hsc ON hsi.component_id = hsc.component_id
             WHERE hsi.structure_id = ?`,
            [emp.structure_id]
          );
          // Calculate basic first
          const basicComp = compRows.find((c: any) => c.component_code === 'BASIC');
          if (basicComp) {
            basicAmount = basicComp.calc_type === 'percentage_of_gross'
              ? Number(((baseSalary * Number(basicComp.amount_or_percent)) / 100).toFixed(2))
              : Number(basicComp.amount_or_percent || baseSalary);
          } else {
            basicAmount = baseSalary;
          }

          for (const c of compRows) {
            let val = 0;
            if (c.component_code === 'BASIC') val = basicAmount;
            else if (c.calc_type === 'percentage_of_basic') val = Number(((basicAmount * Number(c.amount_or_percent)) / 100).toFixed(2));
            else if (c.calc_type === 'percentage_of_gross') val = Number(((baseSalary * Number(c.amount_or_percent)) / 100).toFixed(2));
            else val = Number(c.amount_or_percent || 0);

            if (c.component_type === 'earning') {
              earningsBreakdown.push({ name: c.component_name, amount: val });
              if (c.component_code !== 'BASIC') allowancesAmount += val;
            } else {
              deductionsBreakdown.push({ name: c.component_name, amount: val });
              statutoryDed += val;
            }
          }
        } else {
          if (payBasis === 'hourly') {
            basicAmount = Number((workedHours * Number(emp.hourly_rate || baseSalary || 0)).toFixed(2));
          } else if (payBasis === 'daily') {
            basicAmount = Number((payableDays * baseSalary).toFixed(2));
          } else {
            basicAmount = baseSalary;
          }
          earningsBreakdown.push({ name: 'Basic Salary', amount: basicAmount });
        }

        const hourlyRate = Number(emp.hourly_rate || (workingDays > 0 ? baseSalary / (workingDays * 8) : 0));
        const overtimeAmount = settings.overtime_enabled && overtimeHours > 0
          ? Number((overtimeHours * hourlyRate * Number(settings.overtime_multiplier || 1.5)).toFixed(2))
          : 0;
        if (overtimeAmount > 0) {
          earningsBreakdown.push({ name: 'Overtime', amount: overtimeAmount });
        }

        const unpaidDeduction = (payBasis === 'monthly' && settings.unpaid_leave_deduction_enabled && unpaidLeaveDays > 0 && workingDays > 0)
          ? Number((((basicAmount + allowancesAmount) / workingDays) * unpaidLeaveDays).toFixed(2))
          : 0;
        if (unpaidDeduction > 0) {
          deductionsBreakdown.push({ name: 'Unpaid Leave Deduction', amount: unpaidDeduction });
        }

        // Check active advances with outstanding balance (only preview recovery here; actual recovery row inserted on approval)
        const [advRows]: any = await conn.query(
          `SELECT advance_id, monthly_recovery_amount, outstanding_balance
           FROM hr_salary_advances
           WHERE employee_id = ? AND status IN ('approved','disbursed') AND outstanding_balance > 0`,
          [emp.employee_id]
        );
        let advanceRecovery = 0;
        for (const adv of advRows) {
          advanceRecovery += Math.min(Number(adv.monthly_recovery_amount || adv.outstanding_balance), Number(adv.outstanding_balance));
        }
        advanceRecovery = Number(advanceRecovery.toFixed(2));
        if (advanceRecovery > 0) {
          deductionsBreakdown.push({ name: 'Salary Advance Recovery', amount: advanceRecovery });
        }

        const grossSalary = Number((basicAmount + allowancesAmount + overtimeAmount).toFixed(2));
        const totalDeductions = Number((statutoryDed + unpaidDeduction + advanceRecovery).toFixed(2));
        const netSalary = Math.max(0, Number((grossSalary - totalDeductions).toFixed(2)));

        await conn.query(
          `INSERT INTO hr_payroll_items (
            payroll_run_id, company_id, employee_id, payroll_month, payroll_year, pay_basis, currency_code,
            total_working_days, present_days, paid_leave_days, unpaid_leave_days, weekly_off_days, holiday_days, payable_days,
            worked_hours, overtime_hours, overtime_amount, basic_amount, allowances_amount,
            unpaid_leave_deduction, statutory_deductions, advance_recovery_amount,
            earnings_breakdown, deductions_breakdown, gross_salary, total_deductions, net_salary
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            payrollRunId, companyId, emp.employee_id, month, year, payBasis, currencyCode,
            workingDays, presentDays, paidLeaveDays, unpaidLeaveDays, weeklyOffDays, holidayDays, payableDays,
            workedHours, overtimeHours, overtimeAmount, basicAmount, allowancesAmount,
            unpaidDeduction, statutoryDed, advanceRecovery,
            JSON.stringify(earningsBreakdown), JSON.stringify(deductionsBreakdown),
            grossSalary, totalDeductions, netSalary,
          ]
        );

        totalGross += grossSalary;
        totalDed += totalDeductions;
        totalNet += netSalary;
      }

      await conn.query(
        `UPDATE hr_payroll_runs SET total_employees = ?, total_gross = ?, total_deductions = ?, total_net = ?, status = 'calculated', calculated_by = ?, calculated_at = NOW() WHERE payroll_run_id = ?`,
        [employees.length, totalGross.toFixed(2), totalDed.toFixed(2), totalNet.toFixed(2), userId, payrollRunId]
      );

      await conn.commit();
      return this.getPayrollRunDetails(payrollRunId, companyId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async approvePayrollRun(payrollRunId: number, companyId: number | null, userId: number) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [runs]: any = await conn.query(
        `SELECT * FROM hr_payroll_runs WHERE payroll_run_id = ? ${companyId ? 'AND company_id = ?' : ''} FOR UPDATE`,
        companyId ? [payrollRunId, companyId] : [payrollRunId]
      );
      if (!runs.length) throw new Error('Payroll run not found');
      const run = runs[0];
      if (['approved', 'paid'].includes(run.status)) throw new Error('Payroll run is already approved.');

      // Lock payroll items and record advance recoveries idempotently
      const [items]: any = await conn.query(`SELECT * FROM hr_payroll_items WHERE payroll_run_id = ?`, [payrollRunId]);
      for (const item of items) {
        if (Number(item.advance_recovery_amount || 0) > 0) {
          const [advRows]: any = await conn.query(
            `SELECT * FROM hr_salary_advances WHERE employee_id = ? AND status IN ('approved','disbursed') AND outstanding_balance > 0 FOR UPDATE`,
            [item.employee_id]
          );
          let remainingToRecover = Number(item.advance_recovery_amount);
          for (const adv of advRows) {
            if (remainingToRecover <= 0) break;
            const deduct = Math.min(remainingToRecover, Number(adv.monthly_recovery_amount || adv.outstanding_balance), Number(adv.outstanding_balance));
            if (deduct > 0) {
              const [ins]: any = await conn.query(
                `INSERT IGNORE INTO hr_advance_recoveries (advance_id, payroll_item_id, employee_id, recovery_date, amount, recovery_type)
                 VALUES (?, ?, ?, CURDATE(), ?, 'payroll_deduction')`,
                [adv.advance_id, item.payroll_item_id, item.employee_id, deduct]
              );
              if (ins.affectedRows > 0) {
                const newRecovered = Number(adv.recovered_amount) + deduct;
                const newOutstanding = Math.max(0, Number(adv.outstanding_balance) - deduct);
                await conn.query(
                  `UPDATE hr_salary_advances SET recovered_amount = ?, outstanding_balance = ?, status = ? WHERE advance_id = ?`,
                  [newRecovered, newOutstanding, newOutstanding <= 0.01 ? 'settled' : adv.status, adv.advance_id]
                );
                remainingToRecover -= deduct;
              }
            }
          }
        }
      }

      await conn.query(`UPDATE hr_payroll_items SET is_locked = 1 WHERE payroll_run_id = ?`, [payrollRunId]);
      await conn.query(`UPDATE hr_payroll_runs SET status = 'approved', approved_by = ?, approved_at = NOW() WHERE payroll_run_id = ?`, [userId, payrollRunId]);
      await conn.commit();

      await AuditService.log({
        user_id: userId,
        module: 'hr_payroll',
        action: 'approve_payroll',
        description: `Approved payroll run #${payrollRunId} (${run.payroll_month}/${run.payroll_year})`,
        record_id: payrollRunId,
      });
      return this.getPayrollRunDetails(payrollRunId, companyId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async recordPayrollPayment(payrollRunId: number, companyId: number | null, data: any, userId: number) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [runs]: any = await conn.query(
        `SELECT * FROM hr_payroll_runs WHERE payroll_run_id = ? ${companyId ? 'AND company_id = ?' : ''} FOR UPDATE`,
        companyId ? [payrollRunId, companyId] : [payrollRunId]
      );
      if (!runs.length) throw new Error('Payroll run not found');
      const run = runs[0];
      if (!['approved', 'partially_paid'].includes(run.status)) {
        throw new Error('Payroll must be approved before recording salary payments.');
      }

      const [items]: any = await conn.query(
        `SELECT * FROM hr_payroll_items WHERE payroll_run_id = ? AND payment_status != 'paid'`,
        [payrollRunId]
      );

      let batchPaid = 0;
      for (const item of items) {
        if (data.payroll_item_id && Number(data.payroll_item_id) !== item.payroll_item_id) continue;
        const due = Number((Number(item.net_salary) - Number(item.paid_amount)).toFixed(2));
        if (due <= 0) continue;
        const payAmt = data.amount ? Math.min(due, Number(data.amount)) : due;

        await conn.query(
          `INSERT INTO hr_payroll_payments (payroll_run_id, payroll_item_id, employee_id, company_id, payment_date, amount, payment_mode, reference_number, remarks, paid_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [payrollRunId, item.payroll_item_id, item.employee_id, item.company_id, data.payment_date || new Date().toISOString().slice(0, 10), payAmt, data.payment_mode || 'Bank Transfer', data.reference_number || null, data.remarks || null, userId]
        );
        const newPaid = Number(item.paid_amount) + payAmt;
        const newStatus = newPaid >= Number(item.net_salary) - 0.01 ? 'paid' : 'partially_paid';
        await conn.query(`UPDATE hr_payroll_items SET paid_amount = ?, payment_status = ? WHERE payroll_item_id = ?`, [newPaid, newStatus, item.payroll_item_id]);
        batchPaid += payAmt;
      }

      const [[tot]]: any = await conn.query(`SELECT COALESCE(SUM(paid_amount), 0) AS paid_sum FROM hr_payroll_items WHERE payroll_run_id = ?`, [payrollRunId]);
      const totalPaid = Number(tot.paid_sum || 0);
      const runStatus = totalPaid >= Number(run.total_net) - 0.01 ? 'paid' : (totalPaid > 0 ? 'partially_paid' : run.status);
      await conn.query(`UPDATE hr_payroll_runs SET total_paid = ?, status = ? WHERE payroll_run_id = ?`, [totalPaid, runStatus, payrollRunId]);

      await conn.commit();
      return { payroll_run_id: payrollRunId, batch_paid: batchPaid, status: runStatus };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  // ── Payslips ────────────────────────────────────────────────────────────
  static async listPayslips(filters: { companyId?: number | null; employeeId?: number; managerId?: number; month?: number; year?: number }) {
    let sql = `
      SELECT pi.*, pr.status AS run_status, e.name AS employee_name, e.employee_code, e.department, e.designation, e.joining_date
      FROM hr_payroll_items pi
      JOIN hr_payroll_runs pr ON pi.payroll_run_id = pr.payroll_run_id
      JOIN employees e ON pi.employee_id = e.employee_id
      WHERE pr.status IN ('approved','paid','partially_paid')
    `;
    const params: any[] = [];
    if (filters.companyId) { sql += ` AND pi.company_id = ?`; params.push(filters.companyId); }
    if (filters.employeeId) { sql += ` AND pi.employee_id = ?`; params.push(filters.employeeId); }
    else if (filters.managerId) {
      sql += ` AND (e.reporting_to_id = ? OR pi.employee_id = ? OR pi.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?))`;
      params.push(filters.managerId, filters.managerId, filters.managerId);
    }
    if (filters.month) { sql += ` AND pi.payroll_month = ?`; params.push(filters.month); }
    if (filters.year) { sql += ` AND pi.payroll_year = ?`; params.push(filters.year); }
    sql += ` ORDER BY pi.payroll_year DESC, pi.payroll_month DESC, e.name ASC`;
    const [rows]: any = await dbPool.query(sql, params);
    return rows;
  }

  static async getPayslipById(payrollItemId: number) {
    const [rows]: any = await dbPool.query(
      `SELECT pi.*, e.name AS employee_name, e.employee_code, e.department, e.designation, e.joining_date,
              e.bank_name, e.bank_account_number, e.bank_ifsc_swift,
              cp.company_name, cp.primary_email AS company_email, cp.phone AS company_phone,
              CONCAT_WS(', ', cp.street_address, cp.city, cp.state, cp.country) AS company_address
       FROM hr_payroll_items pi
       JOIN employees e ON pi.employee_id = e.employee_id
       LEFT JOIN company_profiles cp ON pi.company_id = cp.profile_id
       WHERE pi.payroll_item_id = ? LIMIT 1`,
      [payrollItemId]
    );
    if (!rows.length) return null;
    const p = rows[0];
    const settings = await this.getSettings(p.company_id);
    p.show_bank_details = Boolean(settings.show_bank_details_on_payslip);
    if (typeof p.earnings_breakdown === 'string') p.earnings_breakdown = JSON.parse(p.earnings_breakdown);
    if (typeof p.deductions_breakdown === 'string') p.deductions_breakdown = JSON.parse(p.deductions_breakdown);
    return p;
  }

  // ── HR Reports ──────────────────────────────────────────────────────────
  static async getHrReport(reportType: string, companyId: number | null, managerId?: number) {
    const compFilter = companyId ? `AND e.company_id = ?` : '';
    const mgrFilter = managerId ? `AND (e.reporting_to_id = ? OR e.employee_id = ? OR e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?))` : '';
    const params: any[] = [];
    if (companyId) params.push(companyId);
    if (managerId) params.push(managerId, managerId, managerId);

    if (reportType === 'leave-balance') {
      const year = new Date().getFullYear();
      const [rows]: any = await dbPool.query(
        `SELECT e.employee_code, e.name AS employee_name, e.department, lt.leave_name, lb.allocated_days, lb.carry_forward_days, lb.used_days, lb.remaining_days
         FROM hr_leave_balances lb
         JOIN employees e ON lb.employee_id = e.employee_id
         JOIN hr_leave_types lt ON lb.leave_type_id = lt.leave_type_id
         WHERE lb.leave_year = ? AND e.is_deleted = 0 ${compFilter} ${mgrFilter}
         ORDER BY e.name ASC`,
        [year, ...params]
      );
      return rows;
    }
    if (reportType === 'advance-outstanding') {
      const [rows]: any = await dbPool.query(
        `SELECT e.employee_code, e.name AS employee_name, sa.advance_date, sa.advance_amount, sa.recovered_amount, sa.outstanding_balance, sa.recovery_method, sa.status
         FROM hr_salary_advances sa
         JOIN employees e ON sa.employee_id = e.employee_id
         WHERE e.is_deleted = 0 ${compFilter} ${mgrFilter}
         ORDER BY sa.advance_date DESC`,
        params
      );
      return rows;
    }
    if (reportType === 'payroll-register') {
      const [rows]: any = await dbPool.query(
        `SELECT pi.payroll_year, pi.payroll_month, e.employee_code, e.name AS employee_name, e.department, pi.payable_days, pi.overtime_hours, pi.gross_salary, pi.total_deductions, pi.net_salary, pi.paid_amount, pi.payment_status
         FROM hr_payroll_items pi
         JOIN employees e ON pi.employee_id = e.employee_id
         WHERE e.is_deleted = 0 ${compFilter} ${mgrFilter}
         ORDER BY pi.payroll_year DESC, pi.payroll_month DESC, e.name ASC`,
        params
      );
      return rows;
    }
    // Default: employee directory
    const [rows]: any = await dbPool.query(
      `SELECT e.employee_code, e.name, e.email, e.department, e.designation, e.employment_type, e.joining_date, COALESCE(e.hr_status, e.status) AS hr_status, hs.shift_name
       FROM employees e
       LEFT JOIN hr_shifts hs ON e.shift_id = hs.shift_id
       WHERE e.is_deleted = 0 ${compFilter} ${mgrFilter}
       ORDER BY e.name ASC`,
      params
    );
    return rows;
  }
}
