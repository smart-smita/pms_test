import { Router } from 'express';
import { DashboardController } from '../controllers/dashboard.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const controller = new DashboardController();

router.use(authenticateJwt);

router.get('/metrics', requirePermission('dashboard.view'), controller.getMetrics);

export default router;
