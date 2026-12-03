import { Router } from 'express';
import { PaymentTermController } from '../controllers/paymentTerm.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();
const ctrl = new PaymentTermController();

router.use(authenticateJwt);

router.get('/', requirePermission('payment_terms', 'view'), ctrl.getTerms);
router.post('/validate-slabs', requirePermission('payment_terms', 'view'), ctrl.validateSlabs);
router.get('/quotation/:quotationId', requirePermission('payment_terms', 'view'), ctrl.getQuotationSlabs);
router.post('/quotation/:quotationId', requirePermission('quotations', 'update'), ctrl.saveQuotationSlabs);
router.get('/project/:projectId', requirePermission('payment_terms', 'view'), requireProjectAccess('projectId'), ctrl.getProjectSlabs);

export default router;
