import { Router } from 'express';
import { EquipmentController } from '../controllers/equipment.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();
const ctrl = new EquipmentController();

router.use(authenticateJwt);

router.get('/', requirePermission('equipment', 'view'), ctrl.getAll);
router.get('/:id', requirePermission('equipment', 'view'), ctrl.getById);
router.post('/', requirePermission('stock', 'adjust'), ctrl.create);
router.put('/:id', requirePermission('stock', 'adjust'), ctrl.update);
router.post('/usage-log', requirePermission('timesheets', 'create'), ctrl.logUsage);
router.get('/project/:projectId/usage-logs', requirePermission('equipment', 'view'), requireProjectAccess('projectId'), ctrl.getUsageLogsByProject);

export default router;
