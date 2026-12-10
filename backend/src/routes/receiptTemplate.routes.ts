import { Router } from 'express';
import { ReceiptTemplateController } from '../controllers/receiptTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
router.use(authenticateJwt);

router.get('/', ReceiptTemplateController.list);
router.post('/', requirePermission('settings', 'update'), ReceiptTemplateController.create);
router.put('/:id', requirePermission('settings', 'update'), ReceiptTemplateController.update);
router.post('/:id/duplicate', requirePermission('settings', 'update'), ReceiptTemplateController.duplicate);
router.delete('/:id', requirePermission('settings', 'update'), ReceiptTemplateController.archive);

export default router;

