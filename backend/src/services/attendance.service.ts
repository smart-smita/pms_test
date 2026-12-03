import { AttendanceRepository } from '../repositories/attendance.repository';
import { ProjectRepository } from '../repositories/project.repository';
import { TaskRepository } from '../repositories/task.repository';
import { calculateDistanceMeters } from '../utils/distance';
import { dbPool } from '../config/db';

export class AttendanceService {
  private formatLocalMysql(d: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  private attendanceRepo = new AttendanceRepository();
  private projectRepo = new ProjectRepository();
  private taskRepo = new TaskRepository();

  async checkIn(
    employeeId: number,
    data: {
      project_id?: number;
      task_id?: number;
      latitude?: number;
      longitude?: number;
      accuracy_meters?: number;
      address?: string;
      device_info?: string;
    }
  ) {
    // 1. Prevent duplicate open check-in
    const openCheckIn = await this.attendanceRepo.findOpenCheckInByEmployee(employeeId);
    if (openCheckIn) {
      throw new Error(
        `Active check-in session already exists for this employee (ID: ${openCheckIn.attendance_id}). Please Punch Out first.`
      );
    }

    const [empRows]: any = await dbPool.query(
      `SELECT employee_id, company_id, assigned_project_id FROM employees WHERE employee_id = ? LIMIT 1`,
      [employeeId]
    );
    const emp = empRows[0] || {};
    const companyId = emp.company_id || null;
    const settings = await this.attendanceRepo.getSettings(companyId);

    // Resolve project ID (explicit project_id -> task.project_id -> employee.assigned_project_id)
    let resolvedProjectId: number | null = data.project_id ? Number(data.project_id) : null;
    if (!resolvedProjectId && data.task_id) {
      const task = await this.taskRepo.findById(data.task_id);
      if (task) resolvedProjectId = task.project_id;
    }
    if (!resolvedProjectId && emp.assigned_project_id) {
      resolvedProjectId = Number(emp.assigned_project_id);
    }

    let inDistanceMeters: number | null = null;
    let projectRadiusMeters = 500;
    let inStatus: 'inside' | 'outside' = 'inside';
    let geofenceException = 0;

    const hasGps = data.latitude != null && data.longitude != null;
    const lat = hasGps ? Number(data.latitude) : null;
    const lng = hasGps ? Number(data.longitude) : null;

    if (resolvedProjectId) {
      const [projRows]: any = await dbPool.query(
        `SELECT project_id, project_name, latitude, longitude, radius_meters, geofence_mandatory, allow_outside_attendance
         FROM projects WHERE project_id = ? LIMIT 1`,
        [resolvedProjectId]
      );
      const project: any = projRows[0];
      if (project && project.latitude != null && project.longitude != null) {
        projectRadiusMeters = Number(project.radius_meters || 500);
        const isMandatory = Boolean(project.geofence_mandatory || settings.geofence_mandatory);
        const allowOutside =
          project.allow_outside_attendance !== undefined
            ? Boolean(project.allow_outside_attendance)
            : Boolean(settings.allow_outside_attendance);

        if (!hasGps && isMandatory) {
          throw new Error('GPS location is required for this project. Please enable location permission and try again.');
        }

        if (hasGps && lat != null && lng != null) {
          inDistanceMeters =
            Math.round(
              calculateDistanceMeters(lat, lng, Number(project.latitude), Number(project.longitude)) * 100
            ) / 100;

          if (inDistanceMeters > projectRadiusMeters) {
            inStatus = 'outside';
            geofenceException = 1;
            if (isMandatory && !allowOutside) {
              throw new Error(
                `You are ${inDistanceMeters}m away from "${project.project_name}" (allowed radius: ${projectRadiusMeters}m). Outside site punch-in is not permitted.`
              );
            }
          }
        }
      }
    }

    // Flag unreliable GPS accuracy if above threshold
    if (data.accuracy_meters != null && Number(data.accuracy_meters) > Number(settings.max_gps_accuracy_meters || 200)) {
      geofenceException = 1;
    }

    const now = new Date();
    const attendanceDate = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
    const checkInTime = this.formatLocalMysql(now);

    // Determine late arrival
    let grade: string = 'present';
    if (settings.work_start_time) {
      const [h, m] = String(settings.work_start_time).split(':').map(Number);
      const startCutoff = new Date(now);
      startCutoff.setHours(h || 9, (m || 0) + Number(settings.late_grace_minutes || 15), 0, 0);
      if (now > startCutoff) {
        grade = 'late';
      }
    }

    const attendanceId = await this.attendanceRepo.createCheckIn({
      employee_id: employeeId,
      company_id: companyId,
      project_id: resolvedProjectId,
      task_id: data.task_id || null,
      attendance_date: attendanceDate,
      check_in_time: checkInTime,
      in_latitude: lat,
      in_longitude: lng,
      in_accuracy_meters: data.accuracy_meters ?? null,
      in_address: data.address || (lat != null && lng != null ? `GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}` : 'GPS Unavailable'),
      in_distance_meters: inDistanceMeters,
      project_radius_meters: projectRadiusMeters,
      in_status: inStatus,
      device_info: data.device_info || null,
      geofence_exception: geofenceException,
      attendance_grade: grade,
      status: 'open',
    });

    return await this.attendanceRepo.findById(attendanceId);
  }

  async checkOut(
    employeeId: number,
    data: {
      attendance_id: number;
      latitude?: number;
      longitude?: number;
      accuracy_meters?: number;
      address?: string;
      break_minutes?: number;
    },
    userRole?: string
  ) {
    const record: any = await this.attendanceRepo.findById(data.attendance_id);
    if (!record) throw new Error('Attendance record not found');

    if (record.employee_id !== employeeId && userRole !== 'Admin' && userRole !== 'Super Admin' && userRole !== 'Manager') {
      throw new Error('Unauthorized to check out another employee record');
    }

    if (record.check_out_time || (record.status !== 'open' && record.status !== 'outside_area')) {
      throw new Error(`Attendance record is already checked out or closed (current status: '${record.status}')`);
    }

    const settings = await this.attendanceRepo.getSettings(record.company_id || record.emp_company_id);
    const resolvedProjectId = record.project_id || record.resolved_project_id;
    let outDistanceMeters: number | null = null;
    let outStatus: 'inside' | 'outside' = 'inside';

    const hasGps = data.latitude != null && data.longitude != null;
    const lat = hasGps ? Number(data.latitude) : null;
    const lng = hasGps ? Number(data.longitude) : null;

    if (resolvedProjectId && hasGps && lat != null && lng != null) {
      const [projRows]: any = await dbPool.query(
        `SELECT project_id, project_name, latitude, longitude, radius_meters FROM projects WHERE project_id = ? LIMIT 1`,
        [resolvedProjectId]
      );
      const project: any = projRows[0];
      if (project && project.latitude != null && project.longitude != null) {
        const maxRadius = Number(project.radius_meters || 500);
        outDistanceMeters =
          Math.round(
            calculateDistanceMeters(lat, lng, Number(project.latitude), Number(project.longitude)) * 100
          ) / 100;
        outStatus = outDistanceMeters <= maxRadius ? 'inside' : 'outside';
      }
    }

    const now = new Date();
    const checkOutTimeStr = this.formatLocalMysql(now);
    const checkInTime = new Date(record.check_in_time);
    const diffHours = Math.max(0, (now.getTime() - checkInTime.getTime()) / 3600000);
    const totalWorkingHours = Math.round(diffHours * 100) / 100;

    const breakMinutes =
      data.break_minutes !== undefined
        ? Number(data.break_minutes)
        : totalWorkingHours >= 5
          ? Number(settings.default_break_minutes || 0)
          : 0;
    const netWorkingHours = Math.round(Math.max(0, totalWorkingHours - breakMinutes / 60) * 100) / 100;

    let grade: string = record.attendance_grade || 'present';
    if (netWorkingHours >= Number(settings.full_day_hours || 8)) {
      grade = grade === 'late' ? 'late' : 'full_day';
    } else if (netWorkingHours >= Number(settings.half_day_hours || 4)) {
      grade = 'half_day';
    }

    await this.attendanceRepo.checkOut({
      attendance_id: data.attendance_id,
      check_out_time: checkOutTimeStr,
      out_latitude: lat,
      out_longitude: lng,
      out_accuracy_meters: data.accuracy_meters ?? null,
      out_address: data.address || (lat != null && lng != null ? `GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}` : 'GPS Unavailable'),
      out_distance_meters: outDistanceMeters,
      out_status: outStatus,
      total_working_hours: totalWorkingHours,
      break_minutes: breakMinutes,
      net_working_hours: netWorkingHours,
      attendance_grade: grade,
      status: 'completed',
    });

    return await this.attendanceRepo.findById(data.attendance_id);
  }

  async getAttendanceLogs(filters: any) {
    const now = new Date();
    const today = `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`;
    await this.attendanceRepo.markMissingCheckouts(today);
    return await this.attendanceRepo.findAll(filters);
  }

  async getDashboard(filters: any) {
    return await this.attendanceRepo.getDashboard(filters);
  }

  async getSettings(companyId?: number | null) {
    return await this.attendanceRepo.getSettings(companyId);
  }

  async updateSettings(companyId: number | null, data: any, userId?: number) {
    return await this.attendanceRepo.upsertSettings(companyId, data, userId);
  }

  async getCorrections(filters: any) {
    return await this.attendanceRepo.getCorrections(filters);
  }

  async createCorrection(data: any) {
    return await this.attendanceRepo.createCorrection(data);
  }

  async reviewCorrection(correctionId: number, action: 'approved' | 'rejected', notes: string | null, reviewerId: number, companyIdScope?: number) {
    return await this.attendanceRepo.reviewCorrection(correctionId, action, notes, reviewerId, companyIdScope);
  }

  async getActiveCheckIn(employeeId: number) {
    return await this.attendanceRepo.findOpenCheckInByEmployee(employeeId);
  }

  async updateAttendance(id: number, data: any) {
    const record = await this.attendanceRepo.findById(id);
    if (!record) throw new Error('Attendance record not found');

    const updatePayload = { ...data };
    if (data.check_in_time && data.check_out_time) {
      const inTime = new Date(data.check_in_time);
      const outTime = new Date(data.check_out_time);
      const diffHours = Math.max(0, (outTime.getTime() - inTime.getTime()) / 3600000);
      updatePayload.total_working_hours = Math.round(diffHours * 100) / 100;
      updatePayload.net_working_hours = Math.round(Math.max(0, updatePayload.total_working_hours - Number((record as any).break_minutes || 0) / 60) * 100) / 100;
      updatePayload.status = 'completed';
    }

    await this.attendanceRepo.update(id, updatePayload);
    return await this.attendanceRepo.findById(id);
  }

  async deleteAttendance(id: number) {
    const record = await this.attendanceRepo.findById(id);
    if (!record) throw new Error('Attendance record not found');
    return await this.attendanceRepo.softDelete(id);
  }
}
