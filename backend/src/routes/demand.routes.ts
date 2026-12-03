import { Router } from 'express';
import { DemandController } from '../controllers/demand.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();

router.use(authenticateJwt);

router.get('/', requirePermission('demands', 'view'), DemandController.getAll);
router.get('/eligible-tasks/:projectId', requirePermission('demands', 'view'), requireProjectAccess('projectId'), DemandController.getEligibleTasks);
router.get('/summary/:projectId', requirePermission('demands', 'view'), requireProjectAccess('projectId'), DemandController.getSummary);
router.get('/:id', requirePermission('demands', 'view'), DemandController.getById);
router.get('/:id/pdf', requirePermission('demands', 'view'), DemandController.downloadDemandPDF);
router.get('/:id/survey-pdf', requirePermission('demands', 'view'), DemandController.downloadSurveyPDF);

router.post('/receipt', requirePermission('demands', 'create'), requireProjectAccess('project_id'), DemandController.createReceiptDemand);
router.post('/survey-completion', requirePermission('demands', 'create'), requireProjectAccess('project_id'), DemandController.createSurveyCompletionDemand);
router.post('/:id/approve', requirePermission('demands', 'approve'), DemandController.approve);
router.post('/:id/cancel', requirePermission('demands', 'cancel'), DemandController.cancel);
router.post('/:id/generate-invoice', requirePermission('demands', 'create'), DemandController.generateInvoice);
router.post('/:id/record-payment', requirePermission('demands', 'update'), DemandController.recordPayment);
router.post('/:id/send-email', requirePermission('demands', 'view'), DemandController.sendEmail);

import { WorkspaceBillingController } from '../controllers/workspaceBilling.controller';
router.post('/from-slab', requirePermission('demands', 'create'), requireProjectAccess('project_id'), WorkspaceBillingController.createDemandFromSlab);
router.post('/generate-eligible', requirePermission('demands', 'create'), requireProjectAccess('project_id'), WorkspaceBillingController.generateAllEligibleDemands);
router.post('/:id/invoice', requirePermission('invoices', 'create'), WorkspaceBillingController.createInvoiceFromDemand);

export default router;
