import { Router } from 'express';
import { AttendanceController } from '../controllers/attendance.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';

const router = Router();
const controller = new AttendanceController();

router.use(authenticateJwt);

router.post('/check-in', requireAnyPermission(['attendance.punch', 'attendance_create']), controller.checkIn);
router.post('/check-out', requireAnyPermission(['attendance.punch', 'attendance_create']), controller.checkOut);
router.get('/active', requireAnyPermission(['attendance_view', 'attendance.view_own', 'attendance.view_team', 'attendance.view_company']), controller.getActiveCheckIn);
router.get('/logs', requireAnyPermission(['attendance_view', 'attendance.view_own', 'attendance.view_team', 'attendance.view_company']), controller.getLogs);
router.get('/dashboard', requireAnyPermission(['attendance_view', 'attendance.view_own', 'attendance.view_team', 'attendance.view_company']), controller.getDashboard);
router.get('/settings', requireAnyPermission(['attendance_view', 'attendance.settings.manage']), controller.getSettings);
router.put('/settings', requireAnyPermission(['attendance.settings.manage', 'company_settings.manage']), controller.updateSettings);
router.get('/corrections', requireAnyPermission(['attendance_view', 'attendance.view_own', 'attendance.view_team', 'attendance.view_company']), controller.getCorrections);
router.post('/corrections', requireAnyPermission(['attendance.correct', 'attendance_create']), controller.createCorrection);
router.post('/corrections/:id/review', requireAnyPermission(['attendance.approve', 'attendance_update']), controller.reviewCorrection);
router.put('/:id', requirePermission('attendance', 'update'), controller.update);
router.delete('/:id', requirePermission('attendance', 'update'), controller.delete);

export default router;
