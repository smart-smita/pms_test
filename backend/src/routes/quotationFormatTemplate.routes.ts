import { Router } from 'express';
import { QuotationFormatTemplateController } from '../controllers/quotationFormatTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireWorkCategory } from '../middleware/workCategory.middleware';

const router = Router();
const ctrl = new QuotationFormatTemplateController();

router.use(authenticateJwt);
router.use(requireWorkCategory('discipline', { blockAll: true }));

router.get('/', requirePermission('quotations', 'view'), ctrl.getAll);
router.get('/customer/:customerId', requirePermission('quotations', 'view'), ctrl.getByCustomer);
router.get('/:id', requirePermission('quotations', 'view'), ctrl.getById);
router.post('/', requirePermission('quotations', 'create'), ctrl.create);
router.put('/:id', requirePermission('quotations', 'update'), ctrl.update);
router.post('/:id/duplicate', requirePermission('quotations', 'create'), ctrl.duplicate);
router.delete('/:id', requirePermission('quotations', 'delete'), ctrl.delete);
router.post('/assign-customer', requirePermission('quotations', 'update'), ctrl.assignCustomer);

export default router;
