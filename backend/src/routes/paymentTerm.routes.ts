import { Router } from 'express';
import { PaymentTermController } from '../controllers/paymentTerm.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new PaymentTermController();

router.use(authenticateJwt);

router.get('/', ctrl.getTerms);
router.post('/validate-slabs', ctrl.validateSlabs);
router.get('/quotation/:quotationId', ctrl.getQuotationSlabs);
router.post('/quotation/:quotationId', requirePermission('quotations', 'update'), ctrl.saveQuotationSlabs);
router.get('/project/:projectId', ctrl.getProjectSlabs);

export default router;

