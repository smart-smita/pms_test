import { z } from 'zod';

export const checkInSchema = z.object({
  project_id: z.number().int().positive().optional(),
  task_id: z.number().int().positive().optional(),
  employee_id: z.number().int().positive().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracy_meters: z.number().min(0).max(100000).optional(),
  address: z.string().max(500).optional(),
  device_info: z.string().max(255).optional(),
});

export const checkOutSchema = z.object({
  attendance_id: z.number().int().positive('Attendance ID is required'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  accuracy_meters: z.number().min(0).max(100000).optional(),
  address: z.string().max(500).optional(),
  break_minutes: z.number().int().min(0).max(480).optional(),
});

export const attendanceSettingsSchema = z.object({
  company_id: z.number().int().positive().nullable().optional(),
  work_start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  work_end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  late_grace_minutes: z.number().int().min(0).max(180).optional(),
  early_leave_grace_minutes: z.number().int().min(0).max(180).optional(),
  half_day_hours: z.number().min(0.5).max(12).optional(),
  full_day_hours: z.number().min(1).max(24).optional(),
  default_break_minutes: z.number().int().min(0).max(240).optional(),
  max_gps_accuracy_meters: z.number().int().min(10).max(10000).optional(),
  geofence_mandatory: z.boolean().optional(),
  allow_outside_attendance: z.boolean().optional(),
});

export const correctionRequestSchema = z.object({
  attendance_id: z.number().int().positive().nullable().optional(),
  employee_id: z.number().int().positive().optional(),
  project_id: z.number().int().positive().nullable().optional(),
  correction_type: z.enum(['missed_punch_in', 'missed_punch_out', 'time_adjustment']),
  requested_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  requested_check_in: z.string().nullable().optional(),
  requested_check_out: z.string().nullable().optional(),
  reason: z.string().min(3, 'Reason is required').max(1000),
});

export const reviewCorrectionSchema = z.object({
  action: z.enum(['approved', 'rejected']),
  review_notes: z.string().max(1000).nullable().optional(),
});
