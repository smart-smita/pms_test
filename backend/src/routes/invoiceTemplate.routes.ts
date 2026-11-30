import { Router } from 'express';
import { InvoiceTemplateController } from '../controllers/invoiceTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const controller = new InvoiceTemplateController();

router.use(authenticateJwt);

// Live preview for invoice, demand note, and receipt voucher
router.get('/preview/:invoiceId', controller.getLivePreview);
router.get('/preview-demand/:demandId', controller.getDemandLivePreview);
router.get('/preview-receipt/:receiptId', controller.getReceiptLivePreview);

// Numbering rules
router.get('/numbering/rules', controller.getNumberingRules);
router.post('/numbering/rules', requirePermission('invoices', 'update'), controller.saveNumberingRule);

// Template resolution & listing
router.get('/meta/countries', controller.getMetaCountries);
router.get('/resolve', controller.resolve);
router.get('/', controller.getAll);
router.get('/:id', controller.getById);

// Template modification
router.post('/', requirePermission('invoices', 'create'), controller.create);
router.put('/:id', requirePermission('invoices', 'update'), controller.update);
router.delete('/:id', requirePermission('invoices', 'delete'), controller.delete);

export default router;
