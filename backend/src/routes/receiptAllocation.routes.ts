import { Router } from 'express';
import { ReceiptAllocationController } from '../controllers/receiptAllocation.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new ReceiptAllocationController();

router.use(authenticateJwt);

router.get('/', requirePermission('invoices', 'view'), ctrl.listReceipts);
router.get('/history/transactions', requirePermission('invoices', 'view'), ctrl.getTransactionHistory);
router.get('/:id', requirePermission('invoices', 'view'), ctrl.getReceiptById);
router.post('/', requirePermission('invoices', 'create'), ctrl.createReceipt);
router.post('/:id/cancel', requirePermission('invoices', 'update'), ctrl.cancelReceipt);

export default router;

