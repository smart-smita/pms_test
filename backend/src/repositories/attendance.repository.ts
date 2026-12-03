import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { AttendanceRow } from '../types';

export class AttendanceRepository {
  async findOpenCheckInByEmployee(employeeId: number | null | undefined): Promise<AttendanceRow | null> {
    if (!employeeId) return null;
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT al.*, p.project_name, t.task_name
       FROM attendance_logs al
       LEFT JOIN tasks t ON al.task_id = t.task_id
       LEFT JOIN projects p ON COALESCE(al.project_id, t.project_id) = p.project_id
       WHERE al.employee_id = ? AND al.status IN ('open', 'outside_area') AND al.check_out_time IS NULL
         AND (al.is_deleted = 0 OR al.is_deleted IS NULL)
       ORDER BY al.check_in_time DESC LIMIT 1`,
      [employeeId]
    );
    return (rows[0] as AttendanceRow) || null;
  }

  async findById(id: number): Promise<AttendanceRow | null> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT 
        al.*,
        e.name AS employee_name,
        e.employee_code,
        e.company_id AS emp_company_id,
        r.role_name,
        t.task_name,
        COALESCE(al.project_id, t.project_id) AS resolved_project_id,
        p.project_name
       FROM attendance_logs al
       JOIN employees e ON al.employee_id = e.employee_id
       LEFT JOIN roles r ON e.role_id = r.role_id
       LEFT JOIN tasks t ON al.task_id = t.task_id
       LEFT JOIN projects p ON COALESCE(al.project_id, t.project_id) = p.project_id
       WHERE al.attendance_id = ? AND (al.is_deleted = 0 OR al.is_deleted IS NULL)`,
      [id]
    );
    if (!rows[0]) return null;
    return rows[0] as AttendanceRow;
  }

  async createCheckIn(data: {
    employee_id: number;
    company_id?: number | null;
    project_id?: number | null;
    task_id?: number | null;
    attendance_date: string;
    check_in_time: string;
    in_latitude?: number | null;
    in_longitude?: number | null;
    in_accuracy_meters?: number | null;
    in_address?: string;
    in_distance_meters?: number | null;
    project_radius_meters?: number;
    in_status?: 'inside' | 'outside';
    device_info?: string | null;
    geofence_exception?: number;
    attendance_grade?: string;
    status?: 'open' | 'outside_area';
  }): Promise<number> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `INSERT INTO attendance_logs 
       (employee_id, company_id, project_id, task_id, attendance_date, check_in_time,
        in_latitude, in_longitude, in_accuracy_meters, in_address, in_distance_meters,
        project_radius_meters, in_status, device_info, geofence_exception, attendance_grade, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.employee_id,
        data.company_id || null,
        data.project_id || null,
        data.task_id || null,
        data.attendance_date,
        data.check_in_time,
        data.in_latitude ?? null,
        data.in_longitude ?? null,
        data.in_accuracy_meters ?? null,
        data.in_address || null,
        data.in_distance_meters ?? null,
        data.project_radius_meters || 500,
        data.in_status || 'inside',
        data.device_info || null,
        data.geofence_exception ? 1 : 0,
        data.attendance_grade || 'present',
        data.status || 'open',
      ]
    );
    return result.insertId;
  }

  async checkOut(data: {
    attendance_id: number;
    check_out_time: string;
    out_latitude?: number | null;
    out_longitude?: number | null;
    out_accuracy_meters?: number | null;
    out_address?: string;
    out_distance_meters?: number | null;
    out_status?: 'inside' | 'outside';
    total_working_hours: number;
    break_minutes: number;
    net_working_hours: number;
    attendance_grade?: string;
    status: 'completed' | 'missing_checkout' | 'outside_area';
  }): Promise<boolean> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE attendance_logs 
       SET check_out_time = ?, out_latitude = ?, out_longitude = ?, out_accuracy_meters = ?,
           out_address = ?, out_distance_meters = ?, out_status = ?,
           total_working_hours = ?, break_minutes = ?, net_working_hours = ?,
           attendance_grade = COALESCE(?, attendance_grade), status = ?
       WHERE attendance_id = ?`,
      [
        data.check_out_time,
        data.out_latitude ?? null,
        data.out_longitude ?? null,
        data.out_accuracy_meters ?? null,
        data.out_address || null,
        data.out_distance_meters ?? null,
        data.out_status || 'inside',
        data.total_working_hours,
        data.break_minutes,
        data.net_working_hours,
        data.attendance_grade || null,
        data.status,
        data.attendance_id,
      ]
    );
    return result.affectedRows > 0;
  }

  async update(id: number, data: any): Promise<boolean> {
    const fields: string[] = [];
    const params: any[] = [];
    if (data.task_id !== undefined) { fields.push('task_id = ?'); params.push(data.task_id || null); }
    if (data.project_id !== undefined) { fields.push('project_id = ?'); params.push(data.project_id || null); }
    if (data.attendance_date !== undefined) { fields.push('attendance_date = ?'); params.push(data.attendance_date); }
    if (data.check_in_time !== undefined) { fields.push('check_in_time = ?'); params.push(data.check_in_time); }
    if (data.check_out_time !== undefined) { fields.push('check_out_time = ?'); params.push(data.check_out_time); }
    if (data.in_address !== undefined) { fields.push('in_address = ?'); params.push(data.in_address); }
    if (data.out_address !== undefined) { fields.push('out_address = ?'); params.push(data.out_address); }
    if (data.total_working_hours !== undefined) { fields.push('total_working_hours = ?'); params.push(data.total_working_hours); }
    if (data.break_minutes !== undefined) { fields.push('break_minutes = ?'); params.push(data.break_minutes); }
    if (data.net_working_hours !== undefined) { fields.push('net_working_hours = ?'); params.push(data.net_working_hours); }
    if (data.attendance_grade !== undefined) { fields.push('attendance_grade = ?'); params.push(data.attendance_grade); }
    if (data.approved_by !== undefined) { fields.push('approved_by = ?'); params.push(data.approved_by); }
    if (data.approved_at !== undefined) { fields.push('approved_at = ?'); params.push(data.approved_at); }
    if (data.status !== undefined) { fields.push('status = ?'); params.push(data.status); }

    if (fields.length === 0) return false;

    params.push(id);
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE attendance_logs SET ${fields.join(', ')} WHERE attendance_id = ?`,
      params
    );
    return result.affectedRows > 0;
  }

  async softDelete(id: number): Promise<boolean> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE attendance_logs SET is_deleted = 1, deleted_at = NOW() WHERE attendance_id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  async findAll(filters: {
    company_id?: number;
    employee_id?: number;
    manager_id?: number;
    task_id?: number;
    project_id?: number;
    start_date?: string;
    end_date?: string;
    status?: string;
  }): Promise<AttendanceRow[]> {
    let sql = `
      SELECT 
        al.*,
        e.name AS employee_name,
        e.employee_code,
        COALESCE(al.company_id, e.company_id) AS resolved_company_id,
        r.role_name,
        t.task_name,
        COALESCE(al.project_id, t.project_id) AS resolved_project_id,
        p.project_name
      FROM attendance_logs al
      JOIN employees e ON al.employee_id = e.employee_id
      LEFT JOIN roles r ON e.role_id = r.role_id
      LEFT JOIN tasks t ON al.task_id = t.task_id
      LEFT JOIN projects p ON COALESCE(al.project_id, t.project_id) = p.project_id
      WHERE (al.is_deleted = 0 OR al.is_deleted IS NULL)
    `;
    const params: any[] = [];

    if (filters.company_id) {
      sql += ` AND COALESCE(al.company_id, e.company_id) = ?`;
      params.push(filters.company_id);
    }
    if (filters.manager_id) {
      sql += ` AND (
        e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) 
        OR e.reporting_to_id = ?
        OR e.employee_id = ?
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.employee_id) {
      sql += ` AND al.employee_id = ?`;
      params.push(filters.employee_id);
    }
    if (filters.task_id) {
      sql += ` AND al.task_id = ?`;
      params.push(filters.task_id);
    }
    if (filters.project_id) {
      sql += ` AND COALESCE(al.project_id, t.project_id) = ?`;
      params.push(filters.project_id);
    }
    if (filters.start_date) {
      sql += ` AND al.attendance_date >= ?`;
      params.push(filters.start_date);
    }
    if (filters.end_date) {
      sql += ` AND al.attendance_date <= ?`;
      params.push(filters.end_date);
    }
    if (filters.status) {
      sql += ` AND al.status = ?`;
      params.push(filters.status);
    }

    sql += ` ORDER BY al.check_in_time DESC`;

    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows as AttendanceRow[];
  }

  async getDashboard(filters: {
    company_id?: number;
    project_id?: number;
    employee_id?: number;
    start_date?: string;
    end_date?: string;
    status?: string;
  }) {
    const today = new Date().toISOString().slice(0, 10);
    const startDate = filters.start_date || today;
    const endDate = filters.end_date || today;

    let empWhere = `WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL) AND e.status = 'active'`;
    const empParams: any[] = [];
    if (filters.company_id) {
      empWhere += ` AND e.company_id = ?`;
      empParams.push(filters.company_id);
    }

    const [empCounts]: any = await dbPool.query(
      `SELECT
         COUNT(CASE WHEN LOWER(r.role_name) = 'employee' THEN 1 END) AS total_employees,
         COUNT(CASE WHEN LOWER(r.role_name) = 'manager' THEN 1 END) AS total_managers,
         COUNT(*) AS total_staff
       FROM employees e
       JOIN roles r ON e.role_id = r.role_id
       ${empWhere}`,
      empParams
    );

    const logs = await this.findAll({
      company_id: filters.company_id,
      project_id: filters.project_id,
      employee_id: filters.employee_id,
      start_date: startDate,
      end_date: endDate,
      status: filters.status,
    });

    const uniquePresentEmpIds = new Set(logs.map((l: any) => Number(l.employee_id)));
    const totalStaff = Number(empCounts[0]?.total_staff || 0);
    const presentCount = uniquePresentEmpIds.size;

    return {
      total_employees: Number(empCounts[0]?.total_employees || 0),
      total_managers: Number(empCounts[0]?.total_managers || 0),
      present_today: presentCount,
      absent_today: Math.max(0, totalStaff - presentCount),
      late_arrivals: logs.filter((l: any) => l.attendance_grade === 'late').length,
      currently_punched_in: logs.filter((l: any) => l.status === 'open' || (l.status === 'outside_area' && !l.check_out_time)).length,
      punched_out: logs.filter((l: any) => l.status === 'completed').length,
      incomplete_attendance: logs.filter((l: any) => l.status === 'missing_checkout').length,
      total_working_hours: Math.round(logs.reduce((s: number, l: any) => s + Number(l.net_working_hours ?? l.total_working_hours ?? 0), 0) * 100) / 100,
    };
  }

  async getSettings(companyId?: number | null) {
    if (companyId) {
      const [cRows]: any = await dbPool.query(`SELECT * FROM attendance_settings WHERE company_id = ? LIMIT 1`, [companyId]);
      if (cRows.length > 0) return cRows[0];
    }
    const [gRows]: any = await dbPool.query(`SELECT * FROM attendance_settings WHERE company_id IS NULL LIMIT 1`);
    return gRows[0] || {
      work_start_time: '09:00:00',
      work_end_time: '18:00:00',
      late_grace_minutes: 15,
      early_leave_grace_minutes: 15,
      half_day_hours: 4,
      full_day_hours: 8,
      default_break_minutes: 60,
      max_gps_accuracy_meters: 200,
      geofence_mandatory: 0,
      allow_outside_attendance: 1,
    };
  }

  async upsertSettings(companyId: number | null, data: any, userId?: number) {
    const existing = companyId
      ? (await dbPool.query<RowDataPacket[]>(`SELECT setting_id FROM attendance_settings WHERE company_id = ? LIMIT 1`, [companyId]))[0]
      : (await dbPool.query<RowDataPacket[]>(`SELECT setting_id FROM attendance_settings WHERE company_id IS NULL LIMIT 1`))[0];

    if (existing.length > 0) {
      const id = existing[0].setting_id;
      const fields: string[] = [];
      const params: any[] = [];
      const keys = [
        'work_start_time', 'work_end_time', 'late_grace_minutes', 'early_leave_grace_minutes',
        'half_day_hours', 'full_day_hours', 'default_break_minutes', 'max_gps_accuracy_meters',
      ];
      for (const k of keys) {
        if (data[k] !== undefined) { fields.push(`${k} = ?`); params.push(data[k]); }
      }
      if (data.geofence_mandatory !== undefined) { fields.push('geofence_mandatory = ?'); params.push(data.geofence_mandatory ? 1 : 0); }
      if (data.allow_outside_attendance !== undefined) { fields.push('allow_outside_attendance = ?'); params.push(data.allow_outside_attendance ? 1 : 0); }
      if (userId) { fields.push('updated_by = ?'); params.push(userId); }
      if (fields.length > 0) {
        params.push(id);
        await dbPool.query(`UPDATE attendance_settings SET ${fields.join(', ')} WHERE setting_id = ?`, params);
      }
    } else {
      await dbPool.query(
        `INSERT INTO attendance_settings (
           company_id, work_start_time, work_end_time, late_grace_minutes, early_leave_grace_minutes,
           half_day_hours, full_day_hours, default_break_minutes, max_gps_accuracy_meters,
           geofence_mandatory, allow_outside_attendance, updated_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          companyId,
          data.work_start_time || '09:00:00',
          data.work_end_time || '18:00:00',
          data.late_grace_minutes ?? 15,
          data.early_leave_grace_minutes ?? 15,
          data.half_day_hours ?? 4,
          data.full_day_hours ?? 8,
          data.default_break_minutes ?? 60,
          data.max_gps_accuracy_meters ?? 200,
          data.geofence_mandatory ? 1 : 0,
          data.allow_outside_attendance === false ? 0 : 1,
          userId || null,
        ]
      );
    }
    return this.getSettings(companyId);
  }

  async getCorrections(filters: { company_id?: number; employee_id?: number; manager_id?: number; status?: string }) {
    let sql = `
      SELECT ac.*, e.name AS employee_name, e.employee_code, p.project_name, rev.name AS reviewed_by_name
      FROM attendance_corrections ac
      JOIN employees e ON ac.employee_id = e.employee_id
      LEFT JOIN projects p ON ac.project_id = p.project_id
      LEFT JOIN employees rev ON ac.reviewed_by = rev.employee_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters.company_id) { sql += ` AND COALESCE(ac.company_id, e.company_id) = ?`; params.push(filters.company_id); }
    if (filters.employee_id) { sql += ` AND ac.employee_id = ?`; params.push(filters.employee_id); }
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.status) { sql += ` AND ac.status = ?`; params.push(filters.status); }
    sql += ` ORDER BY ac.created_at DESC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async createCorrection(data: any) {
    let origIn: any = null;
    let origOut: any = null;
    if (data.attendance_id) {
      const existing = await this.findById(data.attendance_id);
      if (existing) {
        origIn = existing.check_in_time || null;
        origOut = existing.check_out_time || null;
      }
    }
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO attendance_corrections (
         attendance_id, employee_id, company_id, project_id, correction_type,
         requested_date, requested_check_in, requested_check_out,
         original_check_in, original_check_out, reason, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        data.attendance_id || null,
        data.employee_id,
        data.company_id || null,
        data.project_id || null,
        data.correction_type,
        data.requested_date,
        data.requested_check_in || null,
        data.requested_check_out || null,
        origIn,
        origOut,
        data.reason,
      ]
    );
    const [rows]: any = await dbPool.query(`SELECT * FROM attendance_corrections WHERE correction_id = ?`, [res.insertId]);
    return rows[0];
  }

  async reviewCorrection(correctionId: number, action: 'approved' | 'rejected', notes: string | null, reviewerId: number, companyIdScope?: number) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows]: any = await conn.query(`SELECT * FROM attendance_corrections WHERE correction_id = ? FOR UPDATE`, [correctionId]);
      if (!rows.length) throw new Error('Correction request not found');
      const corr = rows[0];
      if (companyIdScope && corr.company_id && Number(corr.company_id) !== Number(companyIdScope)) {
        throw new Error('Unauthorized: Correction belongs to another company');
      }
      if (corr.status !== 'pending') {
        throw new Error(`Correction request is already ${corr.status}`);
      }

      await conn.query(
        `UPDATE attendance_corrections SET status = ?, reviewed_by = ?, reviewed_at = NOW(), review_notes = ? WHERE correction_id = ?`,
        [action, reviewerId, notes, correctionId]
      );

      if (action === 'approved') {
        if (corr.attendance_id) {
          const [attRows]: any = await conn.query(`SELECT * FROM attendance_logs WHERE attendance_id = ? FOR UPDATE`, [corr.attendance_id]);
          if (attRows.length > 0) {
            const att = attRows[0];
            const nextIn = corr.requested_check_in || att.check_in_time;
            const nextOut = corr.requested_check_out || att.check_out_time;
            let totalHrs = Number(att.total_working_hours || 0);
            let netHrs = Number(att.net_working_hours ?? totalHrs);
            if (nextIn && nextOut) {
              totalHrs = Math.round(Math.max(0, (new Date(nextOut).getTime() - new Date(nextIn).getTime()) / 3600000) * 100) / 100;
              netHrs = Math.round(Math.max(0, totalHrs - Number(att.break_minutes || 0) / 60) * 100) / 100;
            }
            await conn.query(
              `UPDATE attendance_logs
               SET check_in_time = ?, check_out_time = ?, total_working_hours = ?, net_working_hours = ?,
                   status = ?, approved_by = ?, approved_at = NOW()
               WHERE attendance_id = ?`,
              [nextIn, nextOut, totalHrs, netHrs, nextOut ? 'completed' : 'open', reviewerId, corr.attendance_id]
            );
          }
        } else if (corr.requested_check_in) {
          const nextIn = corr.requested_check_in;
          const nextOut = corr.requested_check_out || null;
          let totalHrs = 0;
          if (nextIn && nextOut) {
            totalHrs = Math.round(Math.max(0, (new Date(nextOut).getTime() - new Date(nextIn).getTime()) / 3600000) * 100) / 100;
          }
          await conn.query(
            `INSERT INTO attendance_logs (
               employee_id, company_id, project_id, attendance_date, check_in_time, check_out_time,
               in_address, total_working_hours, net_working_hours, status, approved_by, approved_at
             ) VALUES (?, ?, ?, ?, ?, ?, 'Approved Missed Punch Correction', ?, ?, ?, ?, NOW())`,
            [
              corr.employee_id,
              corr.company_id || null,
              corr.project_id || null,
              corr.requested_date,
              nextIn,
              nextOut,
              totalHrs,
              totalHrs,
              nextOut ? 'completed' : 'open',
              reviewerId,
            ]
          );
        }
      }

      await conn.commit();
      const [updated]: any = await dbPool.query(`SELECT * FROM attendance_corrections WHERE correction_id = ?`, [correctionId]);
      return updated[0];
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async markMissingCheckouts(currentDate: string): Promise<number> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE attendance_logs 
       SET status = 'missing_checkout'
       WHERE status IN ('open', 'outside_area') AND check_out_time IS NULL AND attendance_date < ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [currentDate]
    );
    return result.affectedRows;
  }
}
