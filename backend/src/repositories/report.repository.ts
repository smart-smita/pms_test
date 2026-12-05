import { RowDataPacket } from 'mysql2';
import { dbPool } from '../config/db';

export class ReportRepository {
  // 1. Employee Details Report
  async getEmployeeDetailsReport(filters: any): Promise<any[]> {
    let sql = `
      SELECT 
        e.employee_id,
        e.employee_code,
        e.name AS employee_name,
        e.email,
        r.role_name,
        m.name AS manager_name,
        p.project_name AS assigned_project_name,
        w.wbs_name AS assigned_wbs_name,
        e.status,
        DATE_FORMAT(e.created_at, '%Y-%m-%d') AS joining_date
      FROM employees e
      LEFT JOIN roles r ON e.role_id = r.role_id
      LEFT JOIN employees m ON e.reporting_to_id = m.employee_id
      LEFT JOIN projects p ON e.assigned_project_id = p.project_id
      LEFT JOIN project_wbs pw ON e.assigned_wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.employee_id) { sql += ` AND e.employee_id = ?`; params.push(filters.employee_id); }
    if (filters.project_id) { sql += ` AND e.assigned_project_id = ?`; params.push(filters.project_id); }
    sql += ` ORDER BY e.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 2. Discipline Details Report
  async getDisciplineDetailsReport(filters?: any): Promise<any[]> {
    let sql = `
      SELECT 
        w.id,
        w.wbs_code,
        w.wbs_name,
        '' AS description,
        COALESCE(pw.status, 'Active') AS status,
        p.project_name,
        p.project_code,
        COUNT(DISTINCT pw.project_id) AS allocated_projects_count,
        COALESCE(SUM(pw.total_hours), 0) AS total_planned_hours
      FROM work_breakdown_structures w
      LEFT JOIN project_wbs pw ON w.id = pw.wbs_id AND pw.deleted_at IS NULL
      LEFT JOIN projects p ON pw.project_id = p.project_id AND p.is_deleted = 0
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters?.project_id) {
      sql += ` AND pw.project_id = ?`;
      params.push(filters.project_id);
    }
    sql += ` GROUP BY w.id, w.wbs_code, w.wbs_name, pw.status, p.project_name, p.project_code ORDER BY w.wbs_name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 3. Employee Attendance Report 1 – Day Wise Hrs & Addresses
  async getEmployeeAttendanceReport1(filters: any): Promise<any[]> {
    const joinConditions: string[] = [
      `al.employee_id = e.employee_id`,
      `(al.is_deleted = 0 OR al.is_deleted IS NULL)`
    ];
    const whereParams: any[] = [];
    
    if (filters.start_date) { joinConditions.push(`al.attendance_date >= ?`); whereParams.push(filters.start_date); }
    if (filters.end_date) { joinConditions.push(`al.attendance_date <= ?`); whereParams.push(filters.end_date); }

    let sql = `
      SELECT 
        al.attendance_id,
        e.employee_id,
        DATE_FORMAT(al.attendance_date, '%Y-%m-%d') AS attendance_date,
        e.employee_code,
        e.name AS employee_name,
        p.project_name,
        t.task_name,
        DATE_FORMAT(al.check_in_time, '%h:%i:%s %p') AS in_time,
        DATE_FORMAT(al.check_out_time, '%h:%i:%s %p') AS out_time,
        DATE_FORMAT(al.check_in_time, '%H:%i') AS in_time_short,
        DATE_FORMAT(al.check_out_time, '%H:%i') AS out_time_short,
        COALESCE(p.project_address, '') AS project_address,
        al.total_working_hours,
        al.status
      FROM employees e
      LEFT JOIN attendance_logs al ON ${joinConditions.join(' AND ')}
      LEFT JOIN tasks t ON al.task_id = t.task_id
      LEFT JOIN projects p ON p.project_id = COALESCE(t.project_id, e.assigned_project_id)
      WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;

    if (filters.employee_id) { sql += ` AND e.employee_id = ?`; whereParams.push(filters.employee_id); }
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      whereParams.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.project_id) { 
      sql += ` AND (t.project_id = ? OR e.assigned_project_id = ?)`; 
      whereParams.push(filters.project_id, filters.project_id); 
    }

    sql += ` ORDER BY al.attendance_date DESC, al.check_in_time DESC, e.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, whereParams);

    // Fetch labour details independently based on task_assignments
    let labourSql = `
      SELECT 
        ta.employee_id,
        DATE_FORMAT(wl.work_date, '%Y-%m-%d') AS attendance_date,
        CONCAT('[', GROUP_CONCAT(
          JSON_OBJECT(
            'labour_name', l.name,
            'labour_type', l.labour_type,
            'amount', wl.amount,
            'payment_status', wl.payment_status
          )
        ), ']') AS labour_details
      FROM labour_work_logs wl
      JOIN labours l ON wl.labour_id = l.labour_id
      JOIN task_assignments ta ON wl.task_id = ta.task_id
      JOIN employees e ON ta.employee_id = e.employee_id
      WHERE (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
        AND (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;
    const labourParams: any[] = [];
    if (filters.start_date) { labourSql += ` AND wl.work_date >= ?`; labourParams.push(filters.start_date); }
    if (filters.end_date) { labourSql += ` AND wl.work_date <= ?`; labourParams.push(filters.end_date); }
    if (filters.employee_id) { labourSql += ` AND ta.employee_id = ?`; labourParams.push(filters.employee_id); }
    if (filters.manager_id) {
      labourSql += ` AND (ta.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      labourParams.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.project_id) {
      labourSql += ` AND (wl.project_id = ? OR e.assigned_project_id = ?)`;
      labourParams.push(filters.project_id, filters.project_id);
    }
    labourSql += ` GROUP BY ta.employee_id, wl.work_date`;
    
    const [labourRows] = await dbPool.execute<RowDataPacket[]>(labourSql, labourParams);

    // Merge labour details into main rows
    const labourMap = new Map<string, string>();
    labourRows.forEach(lr => {
      labourMap.set(`${lr.employee_id}_${lr.attendance_date}`, lr.labour_details);
    });

    const existingDates = new Set<string>();
    rows.forEach(r => {
      if (r.attendance_date) {
        existingDates.add(`${r.employee_id}_${r.attendance_date}`);
        r.labour_details = labourMap.get(`${r.employee_id}_${r.attendance_date}`) || null;
      }
    });

    labourRows.forEach(lr => {
      const key = `${lr.employee_id}_${lr.attendance_date}`;
      if (!existingDates.has(key)) {
        const empBase = rows.find(r => r.employee_id === lr.employee_id);
        if (empBase) {
          rows.push({
            ...empBase,
            attendance_date: lr.attendance_date,
            in_time: null,
            out_time: null,
            in_time_short: null,
            out_time_short: null,
            total_working_hours: 0,
            status: null,
            labour_details: lr.labour_details
          });
        }
      }
    });

    return rows;
  }

  // 4. Employee Attendance Report 2 – Day Wise In/Out & Hours
  async getEmployeeAttendanceReport2(filters: any): Promise<any[]> {
    const joinConditions: string[] = [
      `al.employee_id = e.employee_id`,
      `(al.is_deleted = 0 OR al.is_deleted IS NULL)`
    ];
    const whereParams: any[] = [];
    
    if (filters.start_date) { joinConditions.push(`al.attendance_date >= ?`); whereParams.push(filters.start_date); }
    if (filters.end_date) { joinConditions.push(`al.attendance_date <= ?`); whereParams.push(filters.end_date); }

    let sql = `
      SELECT 
        al.attendance_id,
        DATE_FORMAT(al.attendance_date, '%Y-%m-%d') AS attendance_date,
        e.employee_code,
        e.name AS employee_name,
        DATE_FORMAT(al.check_in_time, '%h:%i:%s %p') AS in_time,
        DATE_FORMAT(al.check_out_time, '%h:%i:%s %p') AS out_time,
        al.total_working_hours
      FROM employees e
      LEFT JOIN attendance_logs al ON ${joinConditions.join(' AND ')}
      LEFT JOIN tasks t ON al.task_id = t.task_id
      WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;

    if (filters.employee_id) { sql += ` AND e.employee_id = ?`; whereParams.push(filters.employee_id); }
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      whereParams.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.project_id) { 
      sql += ` AND (t.project_id = ? OR e.assigned_project_id = ?)`; 
      whereParams.push(filters.project_id, filters.project_id); 
    }

    sql += ` ORDER BY al.attendance_date DESC, e.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, whereParams);
    return rows;
  }

  // 5. Employee Attendance Report 3 – Summary
  async getEmployeeAttendanceReport3(filters: any): Promise<any[]> {
    const joinConditions: string[] = [
      `al.employee_id = e.employee_id`,
      `(al.is_deleted = 0 OR al.is_deleted IS NULL)`
    ];
    const whereParams: any[] = [];
    
    if (filters.start_date) { joinConditions.push(`al.attendance_date >= ?`); whereParams.push(filters.start_date); }
    if (filters.end_date) { joinConditions.push(`al.attendance_date <= ?`); whereParams.push(filters.end_date); }

    let sql = `
      SELECT 
        e.employee_id,
        e.employee_code,
        e.name AS employee_name,
        COUNT(DISTINCT al.attendance_date) AS days_present,
        COALESCE(SUM(al.total_working_hours), 0) AS total_working_hours,
        ROUND(COALESCE(AVG(al.total_working_hours), 0), 2) AS avg_hours_per_day
      FROM employees e
      LEFT JOIN attendance_logs al ON ${joinConditions.join(' AND ')}
      LEFT JOIN tasks t ON al.task_id = t.task_id
      WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;

    if (filters.employee_id) { sql += ` AND e.employee_id = ?`; whereParams.push(filters.employee_id); }
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      whereParams.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.project_id) { 
      sql += ` AND (t.project_id = ? OR e.assigned_project_id = ?)`; 
      whereParams.push(filters.project_id, filters.project_id); 
    }

    sql += ` GROUP BY e.employee_id, e.employee_code, e.name ORDER BY e.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, whereParams);
    return rows;
  }

  // 6. Labour Details Report
  async getLabourDetailsReport(filters: any): Promise<any[]> {
    let sql = `
      SELECT 
        l.labour_id,
        l.name AS labour_name,
        l.contact_number,
        l.aadhar_id,
        l.labour_type,
        c.name AS contractor_name,
        DATE_FORMAT(l.created_at, '%Y-%m-%d') AS created_date
      FROM labours l
      LEFT JOIN labours c ON l.contractor_id = c.labour_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters.labour_id) { sql += ` AND l.labour_id = ?`; params.push(filters.labour_id); }
    if (filters.contractor_id) { sql += ` AND l.contractor_id = ?`; params.push(filters.contractor_id); }
    if (filters.project_id) { sql += ` AND l.labour_id IN (SELECT DISTINCT labour_id FROM labour_work_logs WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL))`; params.push(filters.project_id); }
    sql += ` ORDER BY l.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 7. Labour Attendance Report 1 – Day-Wise Work Logs
  async getLabourAttendanceReport1(filters: any): Promise<any[]> {
    let sql = `
      SELECT 
        wl.work_log_id AS labour_attendance_id,
        wl.labour_id,
        l.name AS labour_name,
        l.labour_type,
        c.name AS contractor_name,
        p.project_name,
        w.wbs_name,
        t.task_name,
        DATE_FORMAT(wl.work_date, '%Y-%m-%d') AS attendance_date,
        wl.in_time,
        wl.out_time,
        wl.in_address,
        wl.out_address,
        wl.total_working_hours,
        wl.rate_type,
        wl.rate,
        wl.amount AS calculated_payment,
        wl.payment_status,
        wl.work_description AS comment
      FROM labour_work_logs wl
      JOIN labours l ON wl.labour_id = l.labour_id
      LEFT JOIN labours c ON l.contractor_id = c.labour_id
      JOIN projects p ON wl.project_id = p.project_id
      LEFT JOIN project_wbs pw ON wl.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      JOIN tasks t ON wl.task_id = t.task_id
      WHERE (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters.labour_id) { sql += ` AND wl.labour_id = ?`; params.push(filters.labour_id); }
    if (filters.project_id) { sql += ` AND wl.project_id = ?`; params.push(filters.project_id); }
    if (filters.wbs_id) { sql += ` AND pw.wbs_id = ?`; params.push(filters.wbs_id); }
    if (filters.task_id) { sql += ` AND wl.task_id = ?`; params.push(filters.task_id); }
    if (filters.manager_id) {
      sql += ` AND (
        wl.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR 
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.start_date) { sql += ` AND wl.work_date >= ?`; params.push(filters.start_date); }
    if (filters.end_date) { sql += ` AND wl.work_date <= ?`; params.push(filters.end_date); }

    sql += ` ORDER BY wl.work_date ASC, l.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 8. Labour Attendance Report 2 – Day-Wise In/Out & Hours
  async getLabourAttendanceReport2(filters: any): Promise<any[]> {
    let sql = `
      SELECT 
        wl.work_log_id AS labour_attendance_id,
        wl.labour_id,
        l.name AS labour_name,
        l.labour_type,
        c.name AS contractor_name,
        p.project_name,
        w.wbs_name AS discipline_name,
        t.task_name,
        DATE_FORMAT(wl.work_date, '%Y-%m-%d') AS attendance_date,
        wl.in_time,
        wl.out_time,
        wl.in_address,
        wl.out_address,
        wl.total_working_hours,
        wl.rate_type,
        wl.rate,
        wl.amount AS daily_pay_amount,
        wl.payment_status,
        wl.work_description AS comment
      FROM labour_work_logs wl
      JOIN labours l ON wl.labour_id = l.labour_id
      LEFT JOIN labours c ON l.contractor_id = c.labour_id
      JOIN projects p ON wl.project_id = p.project_id
      LEFT JOIN project_wbs pw ON wl.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      JOIN tasks t ON wl.task_id = t.task_id
      WHERE (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters.labour_id) { sql += ` AND wl.labour_id = ?`; params.push(filters.labour_id); }
    if (filters.project_id) { sql += ` AND wl.project_id = ?`; params.push(filters.project_id); }
    if (filters.wbs_id) { sql += ` AND pw.wbs_id = ?`; params.push(filters.wbs_id); }
    if (filters.task_id) { sql += ` AND wl.task_id = ?`; params.push(filters.task_id); }
    if (filters.manager_id) {
      sql += ` AND (
        wl.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR 
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.start_date) { sql += ` AND wl.work_date >= ?`; params.push(filters.start_date); }
    if (filters.end_date) { sql += ` AND wl.work_date <= ?`; params.push(filters.end_date); }

    sql += ` ORDER BY wl.work_date ASC, l.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 9. Labour Attendance Report 3 – Summary
  async getLabourAttendanceReport3(filters: any): Promise<any[]> {
    let sql = `
      SELECT 
        wl.work_log_id AS labour_attendance_id,
        l.labour_id,
        l.name AS labour_name,
        l.labour_type,
        c.name AS contractor_name,
        p.project_name,
        w.wbs_name AS discipline_name,
        t.task_name,
        DATE_FORMAT(wl.work_date, '%Y-%m-%d') AS attendance_date,
        wl.in_time,
        wl.out_time,
        wl.in_address,
        wl.out_address,
        wl.total_working_hours,
        wl.rate_type,
        wl.rate,
        wl.amount AS total_payment,
        wl.payment_status,
        wl.work_description AS comment
      FROM labour_work_logs wl
      JOIN labours l ON wl.labour_id = l.labour_id
      LEFT JOIN labours c ON l.contractor_id = c.labour_id
      JOIN projects p ON wl.project_id = p.project_id
      LEFT JOIN project_wbs pw ON wl.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      JOIN tasks t ON wl.task_id = t.task_id
      WHERE (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters.labour_id) { sql += ` AND wl.labour_id = ?`; params.push(filters.labour_id); }
    if (filters.project_id) { sql += ` AND wl.project_id = ?`; params.push(filters.project_id); }
    if (filters.wbs_id) { sql += ` AND pw.wbs_id = ?`; params.push(filters.wbs_id); }
    if (filters.task_id) { sql += ` AND wl.task_id = ?`; params.push(filters.task_id); }
    if (filters.manager_id) {
      sql += ` AND (
        wl.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR 
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.start_date) { sql += ` AND wl.work_date >= ?`; params.push(filters.start_date); }
    if (filters.end_date) { sql += ` AND wl.work_date <= ?`; params.push(filters.end_date); }

    sql += ` ORDER BY wl.work_date ASC, l.name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 10. Labour Attendance Cost / Payment Report
  async getLabourCostPaymentReport(filters: any): Promise<any[]> {
    let sql = `
      SELECT 
        wl.work_log_id AS labour_attendance_id,
        l.name AS labour_name,
        l.labour_type,
        c.name AS contractor_name,
        p.project_name,
        t.task_name,
        w.wbs_name AS discipline_name,
        DATE_FORMAT(wl.work_date, '%Y-%m-%d') AS attendance_date,
        wl.in_time,
        wl.out_time,
        wl.in_address,
        wl.out_address,
        wl.total_working_hours,
        wl.rate_type,
        wl.rate,
        wl.amount AS calculated_payment,
        wl.amount AS total_payment,
        wl.payment_status
      FROM labour_work_logs wl
      JOIN labours l ON wl.labour_id = l.labour_id
      LEFT JOIN labours c ON l.contractor_id = c.labour_id
      JOIN projects p ON wl.project_id = p.project_id
      LEFT JOIN project_wbs pw ON wl.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      JOIN tasks t ON wl.task_id = t.task_id
      WHERE (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters.labour_id) { sql += ` AND wl.labour_id = ?`; params.push(filters.labour_id); }
    if (filters.contractor_id) { sql += ` AND l.contractor_id = ?`; params.push(filters.contractor_id); }
    if (filters.project_id) { sql += ` AND wl.project_id = ?`; params.push(filters.project_id); }
    if (filters.manager_id) {
      sql += ` AND (
        wl.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR 
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        wl.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters.start_date) { sql += ` AND wl.work_date >= ?`; params.push(filters.start_date); }
    if (filters.end_date) { sql += ` AND wl.work_date <= ?`; params.push(filters.end_date); }

    sql += ` ORDER BY wl.work_date DESC, wl.work_log_id DESC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows;
  }

  // 11. Employee Attendance Day Wise Report View 2 – Matrix (In/Out + Hrs per date)
  async getEmployeeAttendanceDayWiseReport2(filters: any): Promise<any[]> {
    const joinConditions: string[] = [
      `al.employee_id = e.employee_id`,
      `(al.is_deleted = 0 OR al.is_deleted IS NULL)`
    ];
    const whereParams: any[] = [];
    
    if (filters.start_date) { joinConditions.push(`al.attendance_date >= ?`); whereParams.push(filters.start_date); }
    if (filters.end_date) { joinConditions.push(`al.attendance_date <= ?`); whereParams.push(filters.end_date); }

    let sql = `
      SELECT 
        al.attendance_id,
        e.employee_id,
        DATE_FORMAT(al.attendance_date, '%Y-%m-%d') AS attendance_date,
        e.employee_code,
        e.name AS employee_name,
        DATE_FORMAT(al.check_in_time, '%H:%i') AS in_time_short,
        DATE_FORMAT(al.check_out_time, '%H:%i') AS out_time_short,
        al.check_in_time,
        al.check_out_time,
        al.total_working_hours,
        al.status,
        COALESCE(p.project_address, '') AS project_address
      FROM employees e
      LEFT JOIN attendance_logs al ON ${joinConditions.join(' AND ')}
      LEFT JOIN tasks t ON al.task_id = t.task_id
      LEFT JOIN projects p ON p.project_id = COALESCE(t.project_id, e.assigned_project_id)
      WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;

    if (filters.employee_id) { sql += ` AND e.employee_id = ?`; whereParams.push(filters.employee_id); }
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      whereParams.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }
    // We didn't have project filter here before, adding it for consistency
    if (filters.project_id) { 
      sql += ` AND (t.project_id = ? OR e.assigned_project_id = ?)`; 
      whereParams.push(filters.project_id, filters.project_id); 
    }

    sql += ` ORDER BY e.name ASC, al.attendance_date ASC, al.check_in_time ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, whereParams);
    return rows;
  }

  // 12. Employee Attendance Summary Matrix – All employees, per-date status for day-wise matrix view
  async getEmployeeAttendanceSummaryMatrix(filters: any): Promise<any[]> {
    // Build date range conditions as sub-query conditions inside the LEFT JOIN
    // so ALL employees appear even if they have no attendance in the date range
    const joinConditions: string[] = [
      `al.employee_id = e.employee_id`,
      `(al.is_deleted = 0 OR al.is_deleted IS NULL)`,
    ];
    const joinParams: any[] = [];

    if (filters.start_date) {
      joinConditions.push(`al.attendance_date >= ?`);
      joinParams.push(filters.start_date);
    }
    if (filters.end_date) {
      joinConditions.push(`al.attendance_date <= ?`);
      joinParams.push(filters.end_date);
    }

    let sql = `
      SELECT 
        e.employee_id,
        e.employee_code,
        e.name AS employee_name,
        DATE_FORMAT(al.attendance_date, '%Y-%m-%d') AS attendance_date,
        al.status,
        al.total_working_hours,
        DATE_FORMAT(al.check_in_time, '%H:%i') AS in_time_short,
        DATE_FORMAT(al.check_out_time, '%H:%i') AS out_time_short,
        COALESCE(p.project_address, '') AS project_address
      FROM employees e
      LEFT JOIN attendance_logs al ON ${joinConditions.join(' AND ')}
      LEFT JOIN tasks t ON al.task_id = t.task_id
      LEFT JOIN projects p ON p.project_id = COALESCE(t.project_id, e.assigned_project_id)
      WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
    `;

    const whereParams: any[] = [...joinParams];

    if (filters.employee_id) {
      sql += ` AND e.employee_id = ?`;
      whereParams.push(filters.employee_id);
    }
    if (filters.manager_id) {
      sql += ` AND (e.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?) OR e.reporting_to_id = ? OR e.employee_id = ?)`;
      whereParams.push(filters.manager_id, filters.manager_id, filters.manager_id);
    }

    sql += ` ORDER BY e.name ASC, al.attendance_date ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, whereParams);
    return rows;
  }

  async getProjectWorkReport(projectId?: number, managerId?: number, employeeId?: number, startDate?: string, endDate?: string): Promise<any[]> {
    let sql = `
      SELECT 
        p.project_id,
        p.project_name,
        p.project_code,
        pw.id AS project_wbs_id,
        w.wbs_name,
        w.wbs_code,
        t.task_id,
        t.task_name,
        t.status AS task_status,
        t.estimated_hours AS planned_hours,
        COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
        COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_hours,
        COALESCE((SELECT SUM(working_hours * COALESCE(rate_snapshot, 25.00)) FROM timesheets WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
        t.required_worker_count,
        GROUP_CONCAT(DISTINCT e.name SEPARATOR ', ') AS assigned_employee_name,
        GROUP_CONCAT(DISTINCT l.name SEPARATOR ', ') AS assigned_labour_name,
        ss.survey_id,
        ss.survey_code AS survey_number,
        ss.survey_date,
        ss.status AS survey_status,
        emp_survey.name AS survey_inspector
      FROM tasks t
      JOIN projects p ON t.project_id = p.project_id AND (p.is_deleted = 0 OR p.is_deleted IS NULL)
      LEFT JOIN project_wbs pw ON t.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      LEFT JOIN task_assignments ta ON t.task_id = ta.task_id
      LEFT JOIN employees e ON ta.employee_id = e.employee_id AND (e.is_deleted = 0 OR e.is_deleted IS NULL)
      LEFT JOIN labour_work_logs la ON t.task_id = la.task_id AND (la.is_deleted = 0 OR la.is_deleted IS NULL)
      LEFT JOIN labours l ON la.labour_id = l.labour_id
      LEFT JOIN site_surveys ss ON (ss.task_id = t.task_id OR (ss.project_id = t.project_id AND ss.wbs_id = pw.id))
      LEFT JOIN employees emp_survey ON ss.conducted_by = emp_survey.employee_id
      WHERE (t.is_deleted = 0 OR t.is_deleted IS NULL)
    `;
    const params: any[] = [];

    if (projectId) {
      sql += ` AND t.project_id = ?`;
      params.push(projectId);
    }

    if (managerId) {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?)
      )`;
      params.push(managerId, managerId, managerId, managerId);
    }

    if (employeeId) {
      sql += ` AND (
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?) OR
        t.task_id IN (SELECT task_id FROM attendance_logs WHERE employee_id = ?) OR
        t.task_id IN (SELECT task_id FROM timesheets WHERE employee_id = ?) OR
        (
          NOT EXISTS (SELECT 1 FROM task_assignments ta_chk WHERE ta_chk.employee_id = ?) AND
          p.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
        )
      )`;
      params.push(employeeId, employeeId, employeeId, employeeId, employeeId);
    }

    if (startDate) {
      sql += ` AND (t.start_date >= ? OR t.created_at >= ?)`;
      params.push(startDate, startDate);
    }

    if (endDate) {
      sql += ` AND (t.target_date <= ? OR t.created_at <= ?)`;
      params.push(endDate, endDate);
    }

    sql += ` GROUP BY t.task_id, p.project_id, p.project_name, p.project_code, pw.id, w.wbs_name, w.wbs_code, t.task_name, t.status, t.estimated_hours, t.required_worker_count ORDER BY p.project_name ASC, w.wbs_name ASC, t.task_name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const plannedHrs = Number(r.planned_hours || 0);
      const actualHrs = Number(r.actual_hours || 0);
      const remainingHrs = Math.max(plannedHrs - actualHrs, 0);
      const varianceHrs = actualHrs - plannedHrs;
      const compPct = plannedHrs > 0 ? Math.min(Math.round((actualHrs / plannedHrs) * 10000) / 100, 100) : 0;

      return {
        ...r,
        planned_hours: Math.round(plannedHrs * 100) / 100,
        actual_hours: Math.round(actualHrs * 100) / 100,
        remaining_hours: Math.round(remainingHrs * 100) / 100,
        completion_percentage: compPct,
        variance: Math.round(varianceHrs * 100) / 100,
        actual_cost: Number(r.actual_cost || 0),
      };
    });
  }

  // 13. Project Budget Report
  async getProjectBudgetReport(filters?: any): Promise<any[]> {
    let sql = `
      SELECT 
        p.project_id,
        p.project_name,
        p.project_code,
        p.budget_amount,
        COALESCE((SELECT SUM(budget_amount) FROM project_wbs WHERE project_id = p.project_id AND deleted_at IS NULL), 0) AS allocated_budget,
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
        COALESCE((SELECT SUM(total_amount) FROM labour_payments WHERE project_id = p.project_id AND status = 'paid'), 0) AS paid_amount
      FROM projects p
      WHERE (p.is_deleted = 0 OR p.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters?.module_type === 'labour') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'labour') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'labour') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'labour')
      )`;
    } else if (filters?.module_type === 'discipline') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'discipline') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'discipline') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'discipline')
      )`;
    } else if (filters?.module_type === 'materials') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'materials') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'materials') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'materials')
      )`;
    }
    if (filters?.project_id) { sql += ` AND p.project_id = ?`; params.push(filters.project_id); }
    sql += ` ORDER BY p.project_name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const budget = Number(r.budget_amount || 0);
      const allocated = Number(r.allocated_budget || 0);
      const actualCost = Number(r.actual_cost || 0);
      const paid = Number(r.paid_amount || 0);
      const pending = Math.max(actualCost - paid, 0);
      const remainingBudget = budget - actualCost;
      const variance = budget - actualCost;

      return {
        ...r,
        budget_amount: budget,
        allocated_budget: allocated,
        actual_cost: actualCost,
        paid_amount: paid,
        pending_amount: pending,
        remaining_budget: remainingBudget,
        budget_variance: variance,
        is_exceeded: actualCost > budget,
      };
    });
  }

  // 14. Project Summary Report
  async getProjectSummaryReport(filters?: any): Promise<any[]> {
    let sql = `
      SELECT 
        p.project_id,
        p.project_name,
        p.project_code,
        p.budget_amount,
        COUNT(DISTINCT pw.id) AS total_disciplines,
        COUNT(DISTINCT CASE WHEN pw.status = 'Completed' OR pw.status = 2 THEN pw.id END) AS completed_disciplines,
        COUNT(DISTINCT CASE WHEN pw.status = 'Active' OR pw.status = 1 THEN pw.id END) AS active_disciplines,
        COUNT(DISTINCT t.task_id) AS total_tasks,
        COUNT(DISTINCT CASE WHEN t.status = 'completed' THEN t.task_id END) AS completed_tasks,
        COALESCE(SUM(t.estimated_hours), 0) AS total_planned_hours,
        COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE project_id = p.project_id), 0) +
        COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS total_actual_hours,
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
        COALESCE((SELECT SUM(total_amount) FROM labour_payments WHERE project_id = p.project_id AND status = 'paid'), 0) AS paid_amount
      FROM projects p
      LEFT JOIN project_wbs pw ON p.project_id = pw.project_id AND pw.deleted_at IS NULL
      LEFT JOIN tasks t ON p.project_id = t.project_id AND (t.is_deleted = 0 OR t.is_deleted IS NULL)
      WHERE (p.is_deleted = 0 OR p.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters?.module_type === 'labour') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'labour') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'labour') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'labour')
      )`;
    } else if (filters?.module_type === 'discipline') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'discipline') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'discipline') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'discipline')
      )`;
    } else if (filters?.module_type === 'materials') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'materials') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'materials') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'materials')
      )`;
    }
    if (filters?.project_id) { sql += ` AND p.project_id = ?`; params.push(filters.project_id); }
    if (filters?.manager_id) {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR
        p.project_id IN (SELECT DISTINCT t.project_id FROM tasks t JOIN task_assignments ta ON t.task_id = ta.task_id WHERE ta.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        p.project_id IN (SELECT DISTINCT t.project_id FROM tasks t JOIN task_assignments ta ON t.task_id = ta.task_id WHERE ta.employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE reporting_to_id = ?) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters?.employee_id) {
      sql += ` AND (
        p.project_id IN (SELECT DISTINCT t.project_id FROM tasks t JOIN task_assignments ta ON t.task_id = ta.task_id WHERE ta.employee_id = ?) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
      )`;
      params.push(filters.employee_id, filters.employee_id);
    }
    sql += ` GROUP BY p.project_id, p.project_name, p.project_code, p.budget_amount ORDER BY p.project_name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const plannedHrs = Number(r.total_planned_hours || 0);
      const actualHrs = Number(r.total_actual_hours || 0);
      const remainingHrs = Math.max(plannedHrs - actualHrs, 0);
      const compPct = plannedHrs > 0 ? Math.min(Math.round((actualHrs / plannedHrs) * 10000) / 100, 100) : 0;
      
      const budget = Number(r.budget_amount || 0);
      const actualCost = Number(r.actual_cost || 0);
      const paid = Number(r.paid_amount || 0);
      const pending = Math.max(actualCost - paid, 0);

      return {
        ...r,
        total_planned_hours: Math.round(plannedHrs * 100) / 100,
        total_actual_hours: Math.round(actualHrs * 100) / 100,
        total_remaining_hours: Math.round(remainingHrs * 100) / 100,
        completion_percentage: compPct,
        budget_amount: budget,
        actual_cost: actualCost,
        paid_amount: paid,
        pending_amount: pending,
      };
    });
  }

  // 15. Project Profit & Loss Report
  async getProjectProfitLossReport(filters?: any): Promise<any[]> {
    let sql = `
      SELECT 
        p.project_id,
        p.project_name,
        p.project_code,
        COALESCE(p.customer_management_type, 'single_customer') AS customer_management_type,
        CASE
          WHEN p.customer_management_type = 'multiple_customers' THEN CONCAT(
            'Multiple Customers (',
            (SELECT COUNT(*) FROM project_customers pc WHERE pc.project_id = p.project_id AND pc.is_deleted = 0 AND pc.status IN ('reserved','booked','agreement_pending','active')),
            ')'
          )
          ELSE c.customer_name
        END AS customer_name,
        COALESCE(cur.currency_code, 'INR') AS currency_code,
        COALESCE(cur.symbol, '₹') AS currency_symbol,
        COALESCE(p.budget_amount, 0) AS budget,
        CASE
          WHEN p.customer_management_type = 'multiple_customers' THEN COALESCE(
            NULLIF((SELECT SUM(pc.agreement_value) FROM project_customers pc WHERE pc.project_id = p.project_id AND pc.is_deleted = 0 AND pc.status IN ('reserved','booked','agreement_pending','active')), 0),
            p.approved_quotation_value,
            p.budget_amount,
            0
          )
          ELSE COALESCE(
            (SELECT SUM(total_amount) FROM quotations WHERE (project_id = p.project_id OR quotation_id = p.source_quotation_id) AND status='approved'),
            p.approved_quotation_value,
            p.budget_amount,
            0
          )
        END AS contract_value,
        COALESCE((SELECT SUM(CASE WHEN is_credit_note = 1 THEN -ABS(total_amount) ELSE total_amount END) FROM invoices WHERE project_id = p.project_id AND status != 'cancelled'), 0) AS invoice_value,
        COALESCE(
          (SELECT SUM(ip.amount) FROM invoice_payments ip JOIN invoices inv ON ip.invoice_id = inv.invoice_id WHERE inv.project_id = p.project_id AND ip.status = 'completed'),
          0
        ) + COALESCE(
          (SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id WHERE crv.project_id = p.project_id AND COALESCE(crv.is_cancelled, 0) = 0),
          0
        ) AS collected_value,
        COALESCE(p.budget_amount, (SELECT SUM(budget_amount) FROM tasks WHERE project_id = p.project_id), 0) AS planned_cost,
        COALESCE((
          SELECT SUM(ts.working_hours * COALESCE(NULLIF(ts.rate_snapshot, 0), NULLIF(e.hourly_rate, 0), 25.00))
          FROM timesheets ts
          JOIN employees e ON ts.employee_id = e.employee_id
          WHERE ts.project_id = p.project_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)
        ), 0) AS actual_employee_cost,
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_contractor_cost,
        COALESCE(
          (SELECT NULLIF(SUM(CASE WHEN txn_type IN ('consumption', 'damage') THEN qty_out * rate ELSE 0 END), 0) FROM stock_ledger WHERE project_id = p.project_id),
          (SELECT GREATEST(0, COALESCE(SUM(CASE WHEN txn_type = 'issue' THEN qty_out * rate WHEN txn_type = 'return' THEN -qty_in * rate ELSE 0 END), 0)) FROM stock_ledger WHERE project_id = p.project_id),
          (SELECT SUM(amount) FROM task_used_materials WHERE project_id = p.project_id),
          0
        ) AS actual_material_cost,
        COALESCE((SELECT SUM(total_cost) FROM equipment_usage_logs WHERE project_id = p.project_id), 0) AS actual_equipment_cost,
        COALESCE((SELECT SUM(payable_amount) FROM vendor_invoices WHERE project_id = p.project_id), 0) AS actual_vendor_cost
      FROM projects p
      LEFT JOIN customers c ON p.customer_id = c.customer_id
      LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
      WHERE (p.is_deleted = 0 OR p.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters?.module_type === 'labour') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'labour') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'labour') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'labour')
      )`;
    } else if (filters?.module_type === 'discipline') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'discipline') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'discipline') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'discipline')
      )`;
    } else if (filters?.module_type === 'materials') {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM project_modules WHERE module_type = 'materials') OR
        p.source_quotation_id IN (SELECT quotation_id FROM quotations WHERE quotation_type = 'materials') OR
        p.project_id IN (SELECT DISTINCT project_id FROM quotations WHERE quotation_type = 'materials')
      )`;
    }
    if (filters?.project_id) { sql += ` AND p.project_id = ?`; params.push(filters.project_id); }
    if (filters?.manager_id) {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR
        p.project_id IN (SELECT DISTINCT t.project_id FROM tasks t JOIN task_assignments ta ON t.task_id = ta.task_id WHERE ta.employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        p.project_id IN (SELECT DISTINCT t.project_id FROM tasks t JOIN task_assignments ta ON t.task_id = ta.task_id WHERE ta.employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE reporting_to_id = ?) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters?.employee_id) {
      sql += ` AND (
        p.project_id IN (SELECT DISTINCT t.project_id FROM tasks t JOIN task_assignments ta ON t.task_id = ta.task_id WHERE ta.employee_id = ?) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
      )`;
      params.push(filters.employee_id, filters.employee_id);
    }
    sql += ` ORDER BY p.project_name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const invoiceRev = Number(r.invoice_value || 0);
      const contractRev = Number(r.contract_value || 0);
      const budgetRev = Number(r.budget || 0);
      const collectedRev = Number(r.collected_value || 0);
      const plannedCost = Number(r.planned_cost || 0);
      
      // Recognized Selling Value = Approved Quotation / Contract Value (Single Source of Truth)
      const sellingAmount = contractRev > 0 ? contractRev : (budgetRev > 0 ? budgetRev : invoiceRev);
      const revenue = sellingAmount;
      
      const isLabourFilter = filters?.module_type === 'labour';
      const isMaterialsFilter = filters?.module_type === 'materials';
      const empCost = isMaterialsFilter ? 0 : Number(r.actual_employee_cost || 0);
      const contractorCost = isMaterialsFilter ? 0 : Number(r.actual_contractor_cost || 0);
      const labour = empCost + contractorCost;
      const material = isLabourFilter ? 0 : Number(r.actual_material_cost || 0);
      const equipment = (isLabourFilter || isMaterialsFilter) ? 0 : Number(r.actual_equipment_cost || 0);
      const vendor = (isLabourFilter || isMaterialsFilter) ? 0 : Number(r.actual_vendor_cost || 0);
      
      const actualCost = isLabourFilter ? labour : (empCost + contractorCost + material + equipment + vendor);
      const profitLoss = sellingAmount - actualCost;
      const profitMargin = sellingAmount > 0 ? (profitLoss / sellingAmount) * 100 : 0;
      const outstanding = Math.max(0, invoiceRev - collectedRev);
      const estimatedProfitLoss = sellingAmount - plannedCost;

      return {
        ...r,
        currency_code: r.currency_code || 'INR',
        currency_symbol: r.currency_symbol || '₹',
        selling_price: sellingAmount,
        selling_value: sellingAmount,
        contract_value: sellingAmount,
        quoted_revenue: sellingAmount,
        invoice_value: invoiceRev,
        invoiced_revenue: invoiceRev,
        collected_value: collectedRev,
        collected_revenue: collectedRev,
        customer_outstanding: outstanding,
        planned_cost: plannedCost,
        estimated_cost: plannedCost,
        actual_employee_cost: empCost,
        actual_contractor_cost: contractorCost,
        actual_labour_cost: labour,
        actual_material_cost: material,
        actual_equipment_cost: equipment,
        actual_vendor_cost: vendor,
        other_cost: equipment + vendor,
        total_actual_cost: actualCost,
        actual_cost: actualCost,
        profit_loss: profitLoss,
        actual_profit_loss: profitLoss,
        gross_profit: profitLoss,
        estimated_profit_loss: estimatedProfitLoss,
        profit_margin_percentage: Math.round(profitMargin * 100) / 100,
        gross_margin_percentage: Math.round(profitMargin * 100) / 100,
      };
    });
  }

  // 15B. Discipline Profit & Loss Drill-Down Report
  async getDisciplineProfitLossReport(projectId: number): Promise<any> {
    if (!projectId || isNaN(projectId)) {
      throw new Error('Valid Project ID is required');
    }

    // Get project basic info
    const [projectRows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT p.project_id, p.project_name, p.project_code, c.customer_name,
              COALESCE((SELECT SUM(total_amount) FROM quotations WHERE (project_id = p.project_id OR quotation_id = p.source_quotation_id) AND status='approved'), p.approved_quotation_value, p.budget_amount, 0) AS contract_value
       FROM projects p
       LEFT JOIN customers c ON p.customer_id = c.customer_id
       WHERE p.project_id = ?`,
      [projectId]
    );

    if (projectRows.length === 0) {
      throw new Error('Project not found');
    }
    const project = projectRows[0];

    // Get disciplines (project_wbs) with actuals
    const [wbsRows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT 
         pw.id AS project_wbs_id,
         pw.project_id,
         pw.wbs_id,
         COALESCE(w.wbs_name, pw.wbs_name, 'Discipline') AS discipline_name,
         COALESCE(w.wbs_code, pw.wbs_code, 'WBS') AS discipline_code,
         COALESCE(pw.note, '') AS scope_description,
         COALESCE(pw.unit, 'Lot') AS unit_of_measure,
         COALESCE(pw.planned_quantity, 1) AS quantity,
         COALESCE(pw.rate, 0) AS unit_rate,
         COALESCE(pw.budget_amount, 0) AS budget_amount,
         COALESCE(pw.total_hours, 0) AS planned_hours,
         COALESCE((
           SELECT SUM(ts.working_hours) 
           FROM timesheets ts 
           WHERE (ts.wbs_id = pw.id OR ts.wbs_id = pw.wbs_id) AND ts.project_id = pw.project_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)
         ), 0) AS actual_hours,
         COALESCE((
           SELECT SUM(ts.working_hours * COALESCE(NULLIF(ts.rate_snapshot, 0), NULLIF(e.hourly_rate, 0), 25.00))
           FROM timesheets ts
           JOIN employees e ON ts.employee_id = e.employee_id
           WHERE (ts.wbs_id = pw.id OR ts.wbs_id = pw.wbs_id) AND ts.project_id = pw.project_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)
         ), 0) AS actual_employee_cost,
         COALESCE((
           SELECT SUM(amount) 
           FROM labour_work_logs 
           WHERE (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND project_id = pw.project_id AND (is_deleted = 0 OR is_deleted IS NULL)
         ), 0) AS actual_contractor_cost,
         COALESCE((
           SELECT SUM(sl.qty_out * sl.rate)
           FROM stock_ledger sl
           WHERE (sl.wbs_id = pw.id OR sl.wbs_id = pw.wbs_id) AND sl.project_id = pw.project_id AND sl.txn_type IN ('issue', 'consumption')
         ), 0) AS actual_material_cost
       FROM project_wbs pw
       LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
       WHERE pw.project_id = ? AND pw.deleted_at IS NULL
       ORDER BY pw.id ASC`,
      [projectId]
    );

    // Get tasks under this project
    const [taskRows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT 
         t.task_id,
         t.wbs_id,
         t.task_name,
         t.status,
         t.estimated_hours AS planned_hours,
         COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_hours,
         COALESCE((SELECT SUM(working_hours * COALESCE(NULLIF(rate_snapshot, 0), 25.00)) FROM timesheets WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
         ss.survey_id,
         ss.survey_code AS survey_number,
         ss.status AS survey_status,
         ss.survey_date
       FROM tasks t
       LEFT JOIN site_surveys ss ON ss.task_id = t.task_id
       WHERE t.project_id = ? AND (t.is_deleted = 0 OR t.is_deleted IS NULL)
       ORDER BY t.task_id ASC`,
      [projectId]
    );

    // Map tasks to disciplines
    const disciplines = wbsRows.map((dw: any) => {
      const dwTasks = taskRows.filter((t: any) => t.wbs_id === dw.project_wbs_id || t.wbs_id === dw.wbs_id);
      const budget = Number(dw.budget_amount || 0);
      const empCost = Number(dw.actual_employee_cost || 0);
      const contCost = Number(dw.actual_contractor_cost || 0);
      const matCost = Number(dw.actual_material_cost || 0);
      const totalCost = empCost + contCost + matCost;
      const profit = budget - totalCost;
      const margin = budget > 0 ? (profit / budget) * 100 : 0;

      return {
        ...dw,
        selling_budget: budget,
        actual_employee_cost: empCost,
        actual_contractor_cost: contCost,
        actual_material_cost: matCost,
        total_actual_cost: totalCost,
        gross_profit: profit,
        gross_margin_percentage: Math.round(margin * 100) / 100,
        tasks: dwTasks,
      };
    });

    return {
      project,
      disciplines,
    };
  }

  // 15C. HR Employee Attendance & Workforce Cost Report
  async getEmployeeAttendanceCostReport(filters?: any): Promise<any[]> {
    let sql = `
      SELECT 
        e.employee_id,
        e.employee_code,
        e.name AS employee_name,
        e.department,
        COALESCE(e.hourly_rate, 25.00) AS hourly_rate,
        COUNT(DISTINCT al.attendance_date) AS total_attendance_days,
        COALESCE(SUM(al.total_working_hours), 0) AS attendance_logged_hours,
        COALESCE(SUM(ts.working_hours), 0) AS timesheet_working_hours,
        COALESCE(SUM(ts.working_hours * COALESCE(NULLIF(ts.rate_snapshot, 0), NULLIF(e.hourly_rate, 0), 25.00)), 0) AS total_timesheet_cost,
        COALESCE(SUM(al.total_working_hours * COALESCE(NULLIF(e.hourly_rate, 0), 25.00)), 0) AS total_attendance_cost
      FROM employees e
      LEFT JOIN attendance_logs al ON e.employee_id = al.employee_id AND (al.is_deleted = 0 OR al.is_deleted IS NULL)
    `;
    
    const conditions: string[] = ['(e.is_deleted = 0 OR e.is_deleted IS NULL)'];
    const params: any[] = [];

    if (filters?.employee_id) {
      conditions.push('e.employee_id = ?');
      params.push(filters.employee_id);
    }
    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }

    sql += `
      LEFT JOIN timesheets ts ON e.employee_id = ts.employee_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)
      WHERE ${conditions.join(' AND ')}
      GROUP BY e.employee_id
      ORDER BY e.name ASC
    `;

    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);
    return rows.map((r: any) => ({
      ...r,
      hourly_rate: Number(r.hourly_rate || 25),
      total_attendance_days: Number(r.total_attendance_days || 0),
      attendance_logged_hours: Number(r.attendance_logged_hours || 0),
      timesheet_working_hours: Number(r.timesheet_working_hours || 0),
      total_timesheet_cost: Number(r.total_timesheet_cost || 0),
      total_attendance_cost: Number(r.total_attendance_cost || 0),
    }));
  }

  // 16. Planned vs Actual Report
  async getPlannedVsActualReport(filters?: any): Promise<any[]> {
    let sql = `
      SELECT 
        p.project_name,
        COALESCE(w.wbs_name, w_direct.wbs_name, 'General') AS wbs_name,
        t.task_name,
        COALESCE(t.estimated_hours, 0) AS planned_labour_hours,
        COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE task_id = t.task_id), 0) +
        COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_labour_hours,
        COALESCE(t.budget_amount, 0) AS planned_labour_cost,
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_labour_cost,
        COALESCE((SELECT SUM(pm.planned_quantity) FROM project_materials pm WHERE pm.wbs_id = pw.id), 0) AS planned_material_quantity,
        COALESCE((SELECT SUM(pm.used_quantity) FROM project_materials pm WHERE pm.wbs_id = pw.id), 0) AS actual_material_quantity,
        COALESCE((SELECT SUM(pm.planned_cost) FROM project_materials pm WHERE pm.wbs_id = pw.id), 0) AS planned_material_cost,
        COALESCE((SELECT SUM(pm.actual_cost) FROM project_materials pm WHERE pm.wbs_id = pw.id), 0) AS actual_material_cost
      FROM tasks t
      JOIN projects p ON t.project_id = p.project_id
      LEFT JOIN project_wbs pw ON (t.wbs_id = pw.id OR (t.wbs_id = pw.wbs_id AND pw.project_id = t.project_id AND pw.deleted_at IS NULL))
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      LEFT JOIN work_breakdown_structures w_direct ON t.wbs_id = w_direct.id
      WHERE (t.is_deleted = 0 OR t.is_deleted IS NULL)
    `;
    const params: any[] = [];
    if (filters?.project_id) { sql += ` AND t.project_id = ?`; params.push(filters.project_id); }
    if (filters?.manager_id) {
      sql += ` AND (
        t.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM manager_employees WHERE manager_id = ?)) OR
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id IN (SELECT employee_id FROM employees WHERE reporting_to_id = ?)) OR
        t.project_id IN (SELECT assigned_project_id FROM employees WHERE reporting_to_id = ?) OR
        t.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
      )`;
      params.push(filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id, filters.manager_id);
    }
    if (filters?.employee_id) {
      sql += ` AND (
        t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?) OR
        t.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ?)
      )`;
      params.push(filters.employee_id, filters.employee_id);
    }
    sql += ` ORDER BY p.project_name ASC, wbs_name ASC, t.task_name ASC`;
    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const plannedTotal = Number(r.planned_labour_cost || 0) + Number(r.planned_material_cost || 0);
      const actualTotal = Number(r.actual_labour_cost || 0) + Number(r.actual_material_cost || 0);

      return {
        ...r,
        hour_variance: Number(r.planned_labour_hours || 0) - Number(r.actual_labour_hours || 0),
        labour_cost_variance: Number(r.planned_labour_cost || 0) - Number(r.actual_labour_cost || 0),
        material_quantity_variance: Number(r.planned_material_quantity || 0) - Number(r.actual_material_quantity || 0),
        material_cost_variance: Number(r.planned_material_cost || 0) - Number(r.actual_material_cost || 0),
        planned_total_cost: plannedTotal,
        actual_total_cost: actualTotal,
        total_variance: plannedTotal - actualTotal,
      };
    });
  }

  /**
   * Quotation Analysis Report: type-wise (labour, materials, discipline, combined), status breakdown, conversion rates
   */
  async getQuotationAnalysisReport(filters?: { projectId?: number; customerId?: number; quotationType?: string; status?: string }): Promise<any> {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.projectId) {
      conditions.push('q.project_id = ?');
      params.push(filters.projectId);
    }
    if (filters?.customerId) {
      conditions.push('q.customer_id = ?');
      params.push(filters.customerId);
    }
    if (filters?.quotationType) {
      conditions.push('q.quotation_type = ?');
      params.push(filters.quotationType);
    }
    if (filters?.status) {
      conditions.push('q.status = ?');
      params.push(filters.status);
    }

    const where = conditions.join(' AND ');

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT 
        q.quotation_id, q.quotation_number, q.quotation_type, q.status, q.quotation_date,
        q.subtotal_amount, q.discount_amount, q.tax_amount, q.total_amount,
        p.project_name, p.project_code, c.customer_name,
        COALESCE(GROUP_CONCAT(DISTINCT qm.module_type SEPARATOR ', '), q.quotation_type) AS module_breakdown
       FROM quotations q
       LEFT JOIN projects p ON q.project_id = p.project_id
       LEFT JOIN customers c ON q.customer_id = c.customer_id
       LEFT JOIN quotation_modules qm ON q.quotation_id = qm.quotation_id
       WHERE ${where}
       GROUP BY q.quotation_id
       ORDER BY q.quotation_date DESC, q.quotation_id DESC`,
      params
    );

    // Summary calculations
    const totalQuotations = rows.length;
    const approvedQuotations = rows.filter((r: any) => r.status === 'approved').length;
    const totalValue = rows.reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0);
    const approvedValue = rows.filter((r: any) => r.status === 'approved').reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0);
    const conversionRate = totalQuotations > 0 ? (approvedQuotations / totalQuotations) * 100 : 0;

    const typeBreakdown: Record<string, { count: number; value: number }> = {};
    for (const r of rows as any[]) {
      const t = r.quotation_type || 'discipline';
      if (!typeBreakdown[t]) typeBreakdown[t] = { count: 0, value: 0 };
      typeBreakdown[t].count += 1;
      typeBreakdown[t].value += Number(r.total_amount || 0);
    }

    return {
      summary: {
        total_quotations: totalQuotations,
        approved_quotations: approvedQuotations,
        total_value: totalValue,
        approved_value: approvedValue,
        conversion_rate_percent: Number(conversionRate.toFixed(2)),
        type_breakdown: typeBreakdown,
      },
      items: rows,
    };
  }

  /**
   * Tax Report: Component-wise breakdown (CGST, SGST, IGST, VAT), country breakdown
   */
  async getTaxReport(filters?: { countryId?: number; startDate?: string; endDate?: string }): Promise<any> {
    const conditions: string[] = ["inv.status != 'cancelled'"];
    const params: any[] = [];

    if (filters?.countryId) {
      conditions.push('inv.country_id = ?');
      params.push(filters.countryId);
    }
    if (filters?.startDate) {
      conditions.push('inv.invoice_date >= ?');
      params.push(filters.startDate);
    }
    if (filters?.endDate) {
      conditions.push('inv.invoice_date <= ?');
      params.push(filters.endDate);
    }

    const where = conditions.join(' AND ');

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT 
        inv.invoice_id, inv.invoice_number, inv.invoice_date, inv.subtotal_amount,
        inv.tax_amount, inv.total_amount, inv.cgst_amount, inv.sgst_amount, inv.igst_amount,
        c.country_name, c.tax_system_name, p.project_name
       FROM invoices inv
       LEFT JOIN countries c ON inv.country_id = c.country_id
       LEFT JOIN projects p ON inv.project_id = p.project_id
       WHERE ${where}
       ORDER BY inv.invoice_date DESC`,
      params
    );

    let totalTaxable = 0;
    let totalTax = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    for (const r of rows as any[]) {
      totalTaxable += Number(r.subtotal_amount || 0);
      totalTax += Number(r.tax_amount || 0);
      totalCgst += Number(r.cgst_amount || 0);
      totalSgst += Number(r.sgst_amount || 0);
      totalIgst += Number(r.igst_amount || 0);
    }

    return {
      summary: {
        total_taxable_amount: totalTaxable,
        total_tax_collected: totalTax,
        cgst_total: totalCgst,
        sgst_total: totalSgst,
        igst_total: totalIgst,
      },
      items: rows,
    };
  }

  /**
   * Module Billing Report: Module-wise + consolidated: contract, invoiced, received, balance
   */
  async getModuleBillingReport(filters?: { projectId?: number }): Promise<any> {
    const conditions: string[] = ['1=1'];
    const params: any[] = [];

    if (filters?.projectId) {
      conditions.push('bm.project_id = ?');
      params.push(filters.projectId);
    }

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT 
        bm.id, bm.project_id, bm.total_contract_amount, bm.total_invoiced_amount,
        bm.total_received_amount, bm.total_outstanding_amount,
        p.project_name, p.project_code, c.customer_name,
        mbd.module_type, mbd.contract_amount as module_contract,
        mbd.invoiced_amount as module_invoiced, mbd.received_amount as module_received,
        mbd.outstanding_amount as module_outstanding
       FROM billing_master bm
       JOIN projects p ON bm.project_id = p.project_id
       LEFT JOIN customers c ON bm.customer_id = c.customer_id
       LEFT JOIN module_billing_details mbd ON bm.id = mbd.billing_master_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY bm.project_id DESC, mbd.module_type ASC`,
      params
    );

    return rows;
  }

  /**
   * Complete Labour & Contractor Summary Report (Project-wise, Labour-wise, Contractor-wise, Accrual P&L & Cash Position)
   */
  async getLabourContractorSummary(filters?: { projectId?: number; customerId?: number; startDate?: string; endDate?: string }) {
    const projCond = filters?.projectId ? 'AND p.project_id = ?' : '';
    const custCond = filters?.customerId ? 'AND p.customer_id = ?' : '';
    const baseParams: any[] = [];
    if (filters?.projectId) baseParams.push(filters.projectId);
    if (filters?.customerId) baseParams.push(filters.customerId);

    const [projectRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT p.project_id, p.project_name, p.project_code, p.customer_id, c.customer_name,
              cur.currency_code, cur.symbol AS currency_symbol,
              COALESCE((SELECT SUM(qwl.amount) FROM quotation_wbs_labour qwl JOIN quotations q ON qwl.quotation_id = q.quotation_id WHERE q.project_id = p.project_id AND q.is_deleted = 0 AND qwl.costing_category != 'contractor' AND COALESCE(qwl.labour_type, '') != 'contractor'), 0) AS labour_quoted,
              COALESCE((SELECT SUM(qwl.amount) FROM quotation_wbs_labour qwl JOIN quotations q ON qwl.quotation_id = q.quotation_id WHERE q.project_id = p.project_id AND q.is_deleted = 0 AND (qwl.costing_category = 'contractor' OR qwl.labour_type = 'contractor')), 0) AS contractor_quoted,
              COALESCE((SELECT SUM(q.total_amount) FROM quotations q WHERE q.project_id = p.project_id AND q.is_deleted = 0 AND q.status = 'approved'), 0) AS approved_quotation_value,
              COALESCE((SELECT SUM(pwl.amount) FROM planning_wbs_labour pwl JOIN planning pl ON pwl.planning_id = pl.id WHERE pl.project_id = p.project_id AND pwl.costing_category != 'contractor' AND COALESCE(pwl.labour_type, '') != 'contractor'), 0) AS planned_labour_cost,
              COALESCE((SELECT SUM(pwl.amount) FROM planning_wbs_labour pwl JOIN planning pl ON pwl.planning_id = pl.id WHERE pl.project_id = p.project_id AND (pwl.costing_category = 'contractor' OR pwl.labour_type = 'contractor')), 0) AS planned_contractor_cost,
              COALESCE((SELECT SUM(ts.cost) FROM timesheets ts WHERE ts.project_id = p.project_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)), 0)
                + COALESCE((SELECT SUM(wl.amount) FROM labour_work_logs wl JOIN labours l ON wl.labour_id = l.labour_id WHERE wl.project_id = p.project_id AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL) AND l.labour_type != 'contractor'), 0) AS actual_labour_cost,
              COALESCE((SELECT SUM(wl.amount) FROM labour_work_logs wl JOIN labours l ON wl.labour_id = l.labour_id WHERE wl.project_id = p.project_id AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL) AND l.labour_type = 'contractor'), 0)
                + COALESCE((SELECT SUM(lp.gross_amount) FROM labour_payments lp WHERE lp.project_id = p.project_id AND lp.payment_category = 'contractor_bill' AND lp.status != 'cancelled' AND lp.payment_id NOT IN (SELECT payment_id FROM labour_payment_items)), 0) AS actual_contractor_cost,
              COALESCE((SELECT SUM(lp.total_amount) FROM labour_payments lp JOIN labours l ON lp.labour_id = l.labour_id WHERE lp.project_id = p.project_id AND lp.status = 'paid' AND l.labour_type != 'contractor' AND lp.payment_category != 'contractor_bill'), 0) AS labour_paid,
              COALESCE((SELECT SUM(lp.total_amount) FROM labour_payments lp JOIN labours l ON lp.labour_id = l.labour_id WHERE lp.project_id = p.project_id AND lp.status = 'paid' AND (l.labour_type = 'contractor' OR lp.payment_category = 'contractor_bill')), 0) AS contractor_paid,
              COALESCE((SELECT SUM(dd.grand_total) FROM discipline_demands dd WHERE dd.project_id = p.project_id AND dd.is_deleted = 0 AND dd.status != 'cancelled'), 0) AS total_demand,
              COALESCE((SELECT SUM(COALESCE(NULLIF(inv.taxable_amount, 0), inv.subtotal_amount)) FROM invoices inv WHERE inv.project_id = p.project_id AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)), 0) AS invoiced_revenue_ex_tax,
              COALESCE((SELECT SUM(inv.total_amount) FROM invoices inv WHERE inv.project_id = p.project_id AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)), 0) AS total_invoiced,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip JOIN invoices inv ON ip.invoice_id = inv.invoice_id WHERE inv.project_id = p.project_id AND inv.status != 'cancelled'), 0) AS total_collected
       FROM projects p
       LEFT JOIN customers c ON p.customer_id = c.customer_id
       LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
       WHERE p.is_deleted = 0
         ${projCond}
         ${custCond}
       ORDER BY p.project_id DESC`,
      baseParams
    );

    const projects = projectRows.map((r: any) => {
      const actualLabour = Number(r.actual_labour_cost || 0);
      const actualContractor = Number(r.actual_contractor_cost || 0);
      const totalActualCost = actualLabour + actualContractor;
      const revenueExTax = Number(r.invoiced_revenue_ex_tax || 0);
      const collected = Number(r.total_collected || 0);
      const labourPaid = Number(r.labour_paid || 0);
      const contractorPaid = Number(r.contractor_paid || 0);
      const totalPaidOut = labourPaid + contractorPaid;
      const profit = revenueExTax - totalActualCost;
      const marginPct = revenueExTax > 0 ? Math.round((profit / revenueExTax) * 10000) / 100 : 0;
      const cashPosition = collected - totalPaidOut;

      return {
        ...r,
        labour_quoted: Number(r.labour_quoted || 0),
        contractor_quoted: Number(r.contractor_quoted || 0),
        approved_quotation_value: Number(r.approved_quotation_value || 0),
        planned_labour_cost: Number(r.planned_labour_cost || 0),
        planned_contractor_cost: Number(r.planned_contractor_cost || 0),
        actual_labour_cost: actualLabour,
        actual_contractor_cost: actualContractor,
        total_actual_cost: totalActualCost,
        labour_paid: labourPaid,
        labour_outstanding: Math.max(0, actualLabour - labourPaid),
        contractor_paid: contractorPaid,
        contractor_outstanding: Math.max(0, actualContractor - contractorPaid),
        total_demand: Number(r.total_demand || 0),
        invoiced_revenue_ex_tax: revenueExTax,
        total_invoiced: Number(r.total_invoiced || 0),
        total_collected: collected,
        customer_outstanding: Math.max(0, Number(r.total_invoiced || 0) - collected),
        actual_profit: profit,
        profit_margin_percentage: marginPct,
        cash_position: cashPosition,
      };
    });

    const totals = projects.reduce(
      (acc: any, p: any) => ({
        labour_quoted: acc.labour_quoted + p.labour_quoted,
        contractor_quoted: acc.contractor_quoted + p.contractor_quoted,
        approved_quotation_value: acc.approved_quotation_value + p.approved_quotation_value,
        planned_labour_cost: acc.planned_labour_cost + p.planned_labour_cost,
        planned_contractor_cost: acc.planned_contractor_cost + p.planned_contractor_cost,
        actual_labour_cost: acc.actual_labour_cost + p.actual_labour_cost,
        actual_contractor_cost: acc.actual_contractor_cost + p.actual_contractor_cost,
        labour_paid: acc.labour_paid + p.labour_paid,
        labour_outstanding: acc.labour_outstanding + p.labour_outstanding,
        contractor_paid: acc.contractor_paid + p.contractor_paid,
        contractor_outstanding: acc.contractor_outstanding + p.contractor_outstanding,
        total_demand: acc.total_demand + p.total_demand,
        invoiced_revenue_ex_tax: acc.invoiced_revenue_ex_tax + p.invoiced_revenue_ex_tax,
        total_invoiced: acc.total_invoiced + p.total_invoiced,
        total_collected: acc.total_collected + p.total_collected,
        customer_outstanding: acc.customer_outstanding + p.customer_outstanding,
        actual_profit: acc.actual_profit + p.actual_profit,
        cash_position: acc.cash_position + p.cash_position,
      }),
      {
        labour_quoted: 0,
        contractor_quoted: 0,
        approved_quotation_value: 0,
        planned_labour_cost: 0,
        planned_contractor_cost: 0,
        actual_labour_cost: 0,
        actual_contractor_cost: 0,
        labour_paid: 0,
        labour_outstanding: 0,
        contractor_paid: 0,
        contractor_outstanding: 0,
        total_demand: 0,
        invoiced_revenue_ex_tax: 0,
        total_invoiced: 0,
        total_collected: 0,
        customer_outstanding: 0,
        actual_profit: 0,
        cash_position: 0,
      }
    );

    totals.profit_margin_percentage =
      totals.invoiced_revenue_ex_tax > 0
        ? Math.round((totals.actual_profit / totals.invoiced_revenue_ex_tax) * 10000) / 100
        : 0;

    return { totals, projects };
  }

  async getLabourContractorPnl(filters: {
    companyId?: number | null;
    projectId?: number;
    quotationId?: number;
    disciplineId?: number;
    contractorId?: number;
    labourId?: number;
    taskId?: number;
    startDate?: string;
    endDate?: string;
    paymentStatus?: string;
  }) {
    const qParams: any[] = [];
    let qWhere = `q.is_deleted = 0 AND q.status = 'approved'`;
    if (filters.companyId) { qWhere += ` AND p.company_id = ?`; qParams.push(filters.companyId); }
    if (filters.projectId) { qWhere += ` AND q.project_id = ?`; qParams.push(filters.projectId); }
    if (filters.quotationId) { qWhere += ` AND q.quotation_id = ?`; qParams.push(filters.quotationId); }

    const [quotRows]: any = await dbPool.query(
      `SELECT q.quotation_id, q.quotation_code, q.project_id, p.project_name, q.quotation_type,
              COALESCE(q.is_extra, 0) AS is_extra, COALESCE(q.total_amount, 0) AS total_amount
       FROM quotations q
       LEFT JOIN projects p ON q.project_id = p.project_id
       WHERE ${qWhere}
       ORDER BY q.quotation_id ASC`,
      qParams
    );

    const approvedOriginal = quotRows.filter((q: any) => !q.is_extra).reduce((s: number, q: any) => s + Number(q.total_amount || 0), 0);
    const approvedExtra = quotRows.filter((q: any) => Number(q.is_extra) === 1).reduce((s: number, q: any) => s + Number(q.total_amount || 0), 0);
    const totalApprovedRevenue = approvedOriginal + approvedExtra;

    const wlParams: any[] = [];
    let wlWhere = `(wl.is_deleted = 0 OR wl.is_deleted IS NULL)`;
    if (filters.companyId) { wlWhere += ` AND p.company_id = ?`; wlParams.push(filters.companyId); }
    if (filters.projectId) { wlWhere += ` AND wl.project_id = ?`; wlParams.push(filters.projectId); }
    if (filters.quotationId) { wlWhere += ` AND t.quotation_id = ?`; wlParams.push(filters.quotationId); }
    if (filters.disciplineId) { wlWhere += ` AND t.discipline_id = ?`; wlParams.push(filters.disciplineId); }
    if (filters.labourId) { wlWhere += ` AND wl.labour_id = ?`; wlParams.push(filters.labourId); }
    if (filters.contractorId) { wlWhere += ` AND (l.labour_id = ? OR l.contractor_id = ?)`; wlParams.push(filters.contractorId, filters.contractorId); }
    if (filters.taskId) { wlWhere += ` AND wl.task_id = ?`; wlParams.push(filters.taskId); }
    if (filters.startDate) { wlWhere += ` AND wl.work_date >= ?`; wlParams.push(filters.startDate); }
    if (filters.endDate) { wlWhere += ` AND wl.work_date <= ?`; wlParams.push(filters.endDate); }
    if (filters.paymentStatus) { wlWhere += ` AND wl.payment_status = ?`; wlParams.push(filters.paymentStatus); }

    const [workLogs]: any = await dbPool.query(
      `SELECT wl.work_log_id, wl.project_id, wl.task_id, wl.labour_id, wl.total_working_hours AS hours_worked, wl.amount, wl.payment_status,
              t.task_name, t.task_code, t.quotation_id, t.discipline_id, t.quotation_discipline_id, t.budget_amount AS task_planned_cost,
              COALESCE(qd.discipline_name, d.discipline_name, 'General') AS discipline_name,
              COALESCE(l.name, 'Worker') AS labour_name, COALESCE(l.labour_type, 'direct') AS labour_type,
              l.contractor_id, COALESCE(cl.name, l.company_name) AS contractor_name
       FROM labour_work_logs wl
       LEFT JOIN tasks t ON wl.task_id = t.task_id
       LEFT JOIN projects p ON wl.project_id = p.project_id
       LEFT JOIN quotation_disciplines qd ON t.quotation_discipline_id = qd.id
       LEFT JOIN disciplines d ON t.discipline_id = d.discipline_id
       LEFT JOIN labours l ON wl.labour_id = l.labour_id
       LEFT JOIN labours cl ON l.contractor_id = cl.labour_id
       WHERE ${wlWhere}`,
      wlParams
    );

    // Direct contractor/labour bills without work-log items (prevent double counting)
    const lpParams: any[] = [];
    let lpWhere = `lp.status != 'cancelled'`;
    if (filters.companyId) { lpWhere += ` AND p.company_id = ?`; lpParams.push(filters.companyId); }
    if (filters.projectId) { lpWhere += ` AND lp.project_id = ?`; lpParams.push(filters.projectId); }
    if (filters.labourId) { lpWhere += ` AND lp.labour_id = ?`; lpParams.push(filters.labourId); }

    const [lpRows]: any = await dbPool.query(
      `SELECT lp.payment_id, lp.payment_category, lp.labour_id, lp.project_id, lp.total_amount, lp.status,
              l.name AS labour_name, l.labour_type,
              (SELECT COUNT(*) FROM labour_payment_items lpi WHERE lpi.payment_id = lp.payment_id) AS item_count
       FROM labour_payments lp
       JOIN labours l ON lp.labour_id = l.labour_id
       LEFT JOIN projects p ON lp.project_id = p.project_id
       WHERE ${lpWhere}`,
      lpParams
    );

    const directBillsNoLogs = lpRows.filter((lp: any) => Number(lp.item_count || 0) === 0);
    const directLabourCost = workLogs
      .filter((w: any) => w.labour_type !== 'contractor' && !w.contractor_id)
      .reduce((s: number, w: any) => s + Number(w.amount || 0), 0);
    const contractorLogCost = workLogs
      .filter((w: any) => w.labour_type === 'contractor' || !!w.contractor_id)
      .reduce((s: number, w: any) => s + Number(w.amount || 0), 0);
    const contractorDirectBillCost = directBillsNoLogs.reduce((s: number, lp: any) => s + Number(lp.total_amount || 0), 0);

    const actualDirectLabourCost = Number(directLabourCost.toFixed(2));
    const actualContractorCost = Number((contractorLogCost + contractorDirectBillCost).toFixed(2));
    const totalActualCost = Number((actualDirectLabourCost + actualContractorCost).toFixed(2));
    const grossProfit = Number((totalApprovedRevenue - totalActualCost).toFixed(2));
    const profitMarginPct = totalApprovedRevenue > 0 ? Number(((grossProfit / totalApprovedRevenue) * 100).toFixed(2)) : 0;

    // Customer-side reconciliation (independent from labour payouts)
    const invParams: any[] = [];
    let invWhere = `inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)`;
    if (filters.companyId) { invWhere += ` AND p.company_id = ?`; invParams.push(filters.companyId); }
    if (filters.projectId) { invWhere += ` AND inv.project_id = ?`; invParams.push(filters.projectId); }
    if (filters.quotationId) { invWhere += ` AND inv.quotation_id = ?`; invParams.push(filters.quotationId); }

    const [[custInv]]: any = await dbPool.query(
      `SELECT COALESCE(SUM(inv.total_amount), 0) AS invoiced,
              COALESCE(SUM((SELECT COALESCE(SUM(ip.amount), 0) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id)), 0) AS received
       FROM invoices inv
       LEFT JOIN projects p ON inv.project_id = p.project_id
       WHERE ${invWhere}`,
      invParams
    );
    const customerInvoiced = Number(custInv?.invoiced || 0);
    const customerReceived = Number(custInv?.received || 0);
    const customerOutstanding = Math.max(0, Number((customerInvoiced - customerReceived).toFixed(2)));

    // Labour/Contractor payout reconciliation
    const labourPaidFromVouchers = lpRows
      .filter((lp: any) => lp.status === 'paid')
      .reduce((s: number, lp: any) => s + Number(lp.total_amount || 0), 0);
    const labourPaidFromLogs = workLogs
      .filter((w: any) => w.payment_status === 'paid')
      .reduce((s: number, w: any) => s + Number(w.amount || 0), 0);
    const labourPaid = Number(Math.max(labourPaidFromVouchers, labourPaidFromLogs).toFixed(2));
    const labourOutstanding = Math.max(0, Number((totalActualCost - labourPaid).toFixed(2)));

    // Breakdowns: Quotation-wise, Discipline-wise, Contractor-wise, Labourer-wise, Task-wise
    const quotationWise = quotRows.map((q: any) => {
      const qLogs = workLogs.filter((w: any) => Number(w.quotation_id) === Number(q.quotation_id));
      const cost = qLogs.reduce((s: number, w: any) => s + Number(w.amount || 0), 0);
      const rev = Number(q.total_amount || 0);
      const profit = rev - cost;
      return {
        quotation_id: q.quotation_id,
        quotation_code: q.quotation_code,
        project_name: q.project_name,
        is_extra: Boolean(q.is_extra),
        approved_revenue: rev,
        actual_cost: Number(cost.toFixed(2)),
        gross_profit: Number(profit.toFixed(2)),
        margin_pct: rev > 0 ? Number(((profit / rev) * 100).toFixed(2)) : 0,
      };
    });

    const discMap = new Map<string, any>();
    const contractorMap = new Map<string, any>();
    const labourerMap = new Map<number, any>();
    const taskMap = new Map<number, any>();

    for (const w of workLogs) {
      const amt = Number(w.amount || 0);
      const hrs = Number(w.hours_worked || 0);

      const dKey = w.discipline_name || 'General';
      if (!discMap.has(dKey)) discMap.set(dKey, { discipline_name: dKey, actual_hours: 0, actual_cost: 0 });
      const dObj = discMap.get(dKey);
      dObj.actual_hours += hrs;
      dObj.actual_cost += amt;

      if (w.labour_type === 'contractor' || w.contractor_id) {
        const cKey = w.contractor_name || w.labour_name;
        if (!contractorMap.has(cKey)) contractorMap.set(cKey, { contractor_name: cKey, hours: 0, actual_cost: 0, paid_amount: 0 });
        const cObj = contractorMap.get(cKey);
        cObj.hours += hrs;
        cObj.actual_cost += amt;
        if (w.payment_status === 'paid') cObj.paid_amount += amt;
      }

      if (!labourerMap.has(w.labour_id)) labourerMap.set(w.labour_id, { labour_id: w.labour_id, labour_name: w.labour_name, labour_type: w.labour_type, hours: 0, actual_cost: 0, paid_amount: 0 });
      const lObj = labourerMap.get(w.labour_id);
      lObj.hours += hrs;
      lObj.actual_cost += amt;
      if (w.payment_status === 'paid') lObj.paid_amount += amt;

      if (w.task_id) {
        if (!taskMap.has(w.task_id)) taskMap.set(w.task_id, { task_id: w.task_id, task_code: w.task_code, task_name: w.task_name, discipline_name: dKey, planned_cost: Number(w.task_planned_cost || 0), actual_hours: 0, actual_cost: 0 });
        const tObj = taskMap.get(w.task_id);
        tObj.actual_hours += hrs;
        tObj.actual_cost += amt;
      }
    }

    return {
      summary: {
        approved_original_quotation: Number(approvedOriginal.toFixed(2)),
        approved_extra_quotation: Number(approvedExtra.toFixed(2)),
        total_approved_revenue: Number(totalApprovedRevenue.toFixed(2)),
        actual_direct_labour_cost: actualDirectLabourCost,
        actual_contractor_cost: actualContractorCost,
        total_actual_cost: totalActualCost,
        gross_profit: grossProfit,
        profit_margin_percentage: profitMarginPct,
      },
      reconciliation: {
        customer: {
          invoiced: customerInvoiced,
          received: customerReceived,
          outstanding: customerOutstanding,
        },
        labour_contractor: {
          payable: totalActualCost,
          paid: labourPaid,
          outstanding: labourOutstanding,
        },
      },
      breakdowns: {
        quotations: quotationWise,
        disciplines: Array.from(discMap.values()),
        contractors: Array.from(contractorMap.values()),
        labourers: Array.from(labourerMap.values()),
        tasks: Array.from(taskMap.values()),
      },
    };
  }
}
