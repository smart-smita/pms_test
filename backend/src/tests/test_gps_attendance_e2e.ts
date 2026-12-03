import assert from 'assert';
import { dbPool } from '../config/db';
import { AttendanceService } from '../services/attendance.service';

async function run() {
  console.log('--- E2E: GPS Punch In / Punch Out, Geofencing & Corrections ---');
  const svc = new AttendanceService();

  const [empRows]: any = await dbPool.query(`SELECT employee_id, company_id FROM employees WHERE status = 'active' LIMIT 1`);
  const [projRows]: any = await dbPool.query(`SELECT project_id, latitude, longitude, radius_meters, geofence_mandatory, allow_outside_attendance FROM projects WHERE is_deleted = 0 LIMIT 1`);
  assert(empRows.length > 0 && projRows.length > 0, 'Need at least 1 active employee and 1 project');

  const empId = empRows[0].employee_id;
  const proj = projRows[0];
  const createdAttIds: number[] = [];
  const createdCorrIds: number[] = [];

  // Ensure no pre-existing open check-in for test employee
  const existingOpen = await svc.getActiveCheckIn(empId);
  if (existingOpen) {
    await dbPool.query(`UPDATE attendance_logs SET status = 'completed', check_out_time = NOW() WHERE attendance_id = ?`, [existingOpen.attendance_id]);
  }

  // Save original project geofence fields to restore later
  const origLat = proj.latitude;
  const origLng = proj.longitude;
  const origRad = proj.radius_meters;
  const origMand = proj.geofence_mandatory;
  const origAllowOut = proj.allow_outside_attendance;

  try {
    // Configure test project coordinates & strict geofence
    await dbPool.query(
      `UPDATE projects SET latitude = 25.204800, longitude = 55.270800, radius_meters = 200, geofence_mandatory = 1, allow_outside_attendance = 0 WHERE project_id = ?`,
      [proj.project_id]
    );

    // 1. Outside geofence when allow_outside_attendance = 0 -> must block
    let blockedOutside = false;
    try {
      await svc.checkIn(empId, {
        project_id: proj.project_id,
        latitude: 25.2500,
        longitude: 55.3000,
        accuracy_meters: 15,
      });
    } catch (e: any) {
      blockedOutside = String(e.message).includes('Outside site punch-in is not permitted');
    }
    assert(blockedOutside, 'Outside geofence punch-in must be blocked when allow_outside_attendance = 0');
    console.log('✅ Strict geofence outside block verified.');

    // 2. Inside geofence Punch In
    const att1: any = await svc.checkIn(empId, {
      project_id: proj.project_id,
      latitude: 25.20485,
      longitude: 55.27085,
      accuracy_meters: 12,
      device_info: 'E2E Mobile Chrome',
    });
    createdAttIds.push(att1.attendance_id);
    assert.strictEqual(att1.in_status, 'inside', 'Inside geofence must mark in_status=inside');
    assert.strictEqual(Number(att1.in_accuracy_meters), 12);

    // 3. Duplicate Punch In must fail
    let dupBlocked = false;
    try {
      await svc.checkIn(empId, { project_id: proj.project_id, latitude: 25.20485, longitude: 55.27085 });
    } catch {
      dupBlocked = true;
    }
    assert(dupBlocked, 'Duplicate Punch In must be blocked');
    console.log('✅ Inside geofence Punch In & duplicate prevention verified.');

    // 4. Punch Out
    const out1: any = await svc.checkOut(empId, {
      attendance_id: att1.attendance_id,
      latitude: 25.20486,
      longitude: 55.27086,
      accuracy_meters: 10,
    });
    assert.strictEqual(out1.status, 'completed');
    assert(out1.check_out_time, 'check_out_time must be set');

    // 5. Duplicate Punch Out must fail
    let dupOutBlocked = false;
    try {
      await svc.checkOut(empId, { attendance_id: att1.attendance_id });
    } catch {
      dupOutBlocked = true;
    }
    assert(dupOutBlocked, 'Punch Out without active Punch In must be blocked');
    console.log('✅ GPS Punch Out & duplicate Punch Out prevention verified.');

    // 6. Missed Punch Correction & Approval
    const corr = await svc.createCorrection({
      attendance_id: att1.attendance_id,
      employee_id: empId,
      project_id: proj.project_id,
      correction_type: 'time_adjustment',
      requested_date: new Date().toISOString().slice(0, 10),
      requested_check_in: `${new Date().toISOString().slice(0, 10)} 09:00:00`,
      requested_check_out: `${new Date().toISOString().slice(0, 10)} 18:00:00`,
      reason: 'E2E network delay test',
    });
    createdCorrIds.push(corr.correction_id);
    const reviewed = await svc.reviewCorrection(corr.correction_id, 'approved', 'Verified by E2E', empId);
    assert.strictEqual(reviewed.status, 'approved');
    const updatedAtt: any = await dbPool.query(`SELECT total_working_hours FROM attendance_logs WHERE attendance_id = ?`, [att1.attendance_id]);
    assert.strictEqual(Number(updatedAtt[0][0].total_working_hours), 9);
    console.log('✅ Missed punch correction & approval verified (9 hrs recalculated).');

    // 7. Dashboard KPIs
    const dash = await svc.getDashboard({});
    assert(dash && typeof dash.present_today === 'number', 'Dashboard KPIs must be returned');
    console.log('✅ Attendance Dashboard KPIs verified.');
  } finally {
    await dbPool.query(
      `UPDATE projects SET latitude = ?, longitude = ?, radius_meters = ?, geofence_mandatory = ?, allow_outside_attendance = ? WHERE project_id = ?`,
      [origLat, origLng, origRad, origMand, origAllowOut, proj.project_id]
    );
    if (createdCorrIds.length > 0) {
      await dbPool.query(`DELETE FROM attendance_corrections WHERE correction_id IN (${createdCorrIds.map(() => '?').join(',')})`, createdCorrIds);
    }
    if (createdAttIds.length > 0) {
      await dbPool.query(`DELETE FROM attendance_logs WHERE attendance_id IN (${createdAttIds.map(() => '?').join(',')})`, createdAttIds);
    }
    await dbPool.end();
  }

  console.log('✅ GPS ATTENDANCE E2E TEST PASSED');
}

run().catch((err) => {
  console.error('❌ E2E TEST FAILED:', err);
  process.exit(1);
});

