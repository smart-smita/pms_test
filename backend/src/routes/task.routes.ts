import { Router } from 'express';
import { TaskController } from '../controllers/task.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess, requireTaskAccess } from '../middleware/projectAccess.middleware';

const router = Router();
const controller = new TaskController();

router.use(authenticateJwt);

router.get('/', requirePermission('tasks', 'view'), controller.getAll);
router.get('/:id', requirePermission('tasks', 'view'), requireTaskAccess('id'), controller.getById);
router.get('/:id/allocations', requirePermission('tasks', 'view'), requireTaskAccess('id'), controller.getAllocations);
router.get('/:id/dependencies', requirePermission('tasks', 'view'), requireTaskAccess('id'), controller.getDependencies);
router.get('/:id/activity-logs', requirePermission('task_activity_logs', 'view'), requireTaskAccess('id'), controller.getActivityLogs);
router.post('/:id/activity-logs', requirePermission('tasks', 'update'), requireTaskAccess('id'), controller.addActivityLog);
router.post('/:id/approve', requirePermission('tasks', 'update'), requireTaskAccess('id'), controller.approveTask);
router.post('/', requirePermission('tasks', 'create'), requireProjectAccess('project_id'), controller.create);
router.put('/:id', requirePermission('tasks', 'update'), requireTaskAccess('id'), controller.update);
router.patch('/:id/status', requirePermission('tasks', 'update'), requireTaskAccess('id'), controller.updateStatus);
router.post('/:id/submit-progress', requirePermission('tasks', 'update'), requireTaskAccess('id'), controller.submitProgress);
router.post('/:id/approve-progress', requirePermission('tasks', 'update'), requireTaskAccess('id'), controller.approveProgress);
router.post('/:id/assign', requirePermission('tasks', 'assign'), requireTaskAccess('id'), controller.assignWorkers);
router.delete('/:id', requirePermission('tasks', 'delete'), requireTaskAccess('id'), controller.delete);

export default router;
