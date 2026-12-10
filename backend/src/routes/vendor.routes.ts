import { Router } from 'express';
import { VendorController } from '../controllers/vendor.controller';
import { WorkspaceBillingController } from '../controllers/workspaceBilling.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new VendorController();

router.use(authenticateJwt);

router.get('/', requirePermission('vendors', 'view'), ctrl.getAll);
router.get('/:id/ledger', requirePermission('vendors', 'view'), ctrl.getLedger);
router.get('/:id', requirePermission('vendors', 'view'), ctrl.getById);
router.post('/', requirePermission('vendors', 'create'), ctrl.create);
router.put('/:id', requirePermission('vendors', 'update'), ctrl.update);
router.delete('/:id', requirePermission('vendors', 'delete'), ctrl.delete);
router.post('/:id/ensure-customer', requirePermission('vendors', 'view'), WorkspaceBillingController.ensureVendorAsCustomer);

export default router;
