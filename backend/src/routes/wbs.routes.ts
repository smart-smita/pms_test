import { Router } from 'express';
import { WbsController } from '../controllers/wbs.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();
const wbsController = new WbsController();

router.use(authenticateJwt);

router.get('/', requirePermission('disciplines', 'view'), wbsController.getMasterList);
router.get('/project-type-wise', requirePermission('disciplines', 'view'), wbsController.getProjectTypeWiseWbs);
router.get('/project-wbs/:projectId', requirePermission('projects', 'view'), requireProjectAccess('projectId'), wbsController.getProjectWbs);
router.get('/project-disciplines/:projectId', requirePermission('projects', 'view'), requireProjectAccess('projectId'), wbsController.getProjectWbs);
router.get('/project/:projectId', requirePermission('projects', 'view'), requireProjectAccess('projectId'), wbsController.getProjectWbs);
router.post('/project-wbs', requirePermission('projects', 'create'), requireProjectAccess('project_id'), wbsController.addProjectWbs);
router.post('/project-disciplines', requirePermission('projects', 'create'), requireProjectAccess('project_id'), wbsController.addProjectWbs);
router.get('/project-wbs/:id/dependencies', requirePermission('projects', 'view'), wbsController.getDependencies);
router.get('/project-disciplines/:id/dependencies', requirePermission('projects', 'view'), wbsController.getDependencies);
router.put('/project-wbs/:id', requirePermission('projects', 'update'), wbsController.updateProjectWbs);
router.put('/project-disciplines/:id', requirePermission('projects', 'update'), wbsController.updateProjectWbs);
router.delete('/project-wbs/:id', requirePermission('projects', 'delete'), wbsController.deleteProjectWbs);
router.delete('/project-disciplines/:id', requirePermission('projects', 'delete'), wbsController.deleteProjectWbs);
router.post('/cascade-schedule', requirePermission('projects', 'update'), wbsController.cascadeSchedule);

export default router;
