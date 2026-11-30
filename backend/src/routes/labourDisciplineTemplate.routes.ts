import { Router } from 'express';
import { LabourDisciplineTemplateController } from '../controllers/labourDisciplineTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new LabourDisciplineTemplateController();

router.use(authenticateJwt);

router.get('/', ctrl.getAll);
router.get('/:id', ctrl.getById);
router.post('/', requirePermission('quotations', 'create'), ctrl.create);
router.put('/:id', requirePermission('quotations', 'update'), ctrl.update);
router.delete('/:id', requirePermission('quotations', 'delete'), ctrl.delete);
router.post('/:id/duplicate', requirePermission('quotations', 'create'), ctrl.duplicate);

export default router;

