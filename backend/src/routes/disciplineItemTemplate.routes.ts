import { Router } from 'express';
import { DisciplineItemTemplateController } from '../controllers/disciplineItemTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireWorkCategory } from '../middleware/workCategory.middleware';

const router = Router();
const ctrl = new DisciplineItemTemplateController();

router.use(authenticateJwt);
router.use(requireWorkCategory('discipline'));

router.get('/', requirePermission('quotations', 'view'), ctrl.getAll);
router.get('/:id', requirePermission('quotations', 'view'), ctrl.getById);
router.post('/', requirePermission('quotations', 'create'), ctrl.create);
router.put('/:id', requirePermission('quotations', 'update'), ctrl.update);
router.delete('/:id', requirePermission('quotations', 'delete'), ctrl.delete);

export default router;
