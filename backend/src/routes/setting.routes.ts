import { Router } from 'express';
import { SettingController } from '../controllers/setting.controller';
import { authenticateJwt } from '../middleware/auth';
import { requireAdmin, requireSuperAdmin } from '../middleware/workCategory.middleware';

const router = Router();
const ctrl = new SettingController();

router.use(authenticateJwt);

// Any authenticated user can read active work categories to configure their UI
router.get('/work-category', ctrl.getWorkCategory);

// ONLY Superadmin can check impact and update global work category settings
router.get('/work-category/impact', requireSuperAdmin(), ctrl.getWorkCategoryImpact);
router.put('/work-category', requireSuperAdmin(), ctrl.updateWorkCategory);

// Company Profile settings (Super Admin Only)
router.get('/company', requireSuperAdmin(), ctrl.getCompanyProfile);
router.put('/company', requireSuperAdmin(), ctrl.updateCompanyProfile);

// Email / SMTP settings (Super Admin Only)
router.get('/email', requireSuperAdmin(), ctrl.getEmailSettings);
router.put('/email', requireSuperAdmin(), ctrl.updateEmailSettings);
router.post('/email/test-connection', requireSuperAdmin(), ctrl.testSmtpConnection);
router.post('/email/send-test', requireSuperAdmin(), ctrl.sendTestEmail);

// System / Cron configurations (Super Admin Only)
router.get('/system-config', requireSuperAdmin(), ctrl.getSystemConfig);
router.put('/system-config', requireSuperAdmin(), ctrl.updateSystemConfig);

export default router;
