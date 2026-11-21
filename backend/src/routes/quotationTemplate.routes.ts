import { Router } from 'express';
import { QuotationTemplateController } from '../controllers/quotationTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new QuotationTemplateController();

router.use(authenticateJwt);

router.get('/', ctrl.getAll);
router.get('/:id', ctrl.getById);
router.post('/', requirePermission('quotation_templates', 'create'), ctrl.create);
router.put('/:id', requirePermission('quotation_templates', 'update'), ctrl.update);
router.delete('/:id', requirePermission('quotation_templates', 'delete'), ctrl.delete);

export default router;

