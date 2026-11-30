import { Router } from 'express';
import { CustomerPortalController } from '../controllers/customerPortal.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new CustomerPortalController();

router.use(authenticateJwt);
router.use(requirePermission('customer_portal', 'view'));

router.get('/my-allocations', ctrl.getMyAllocations);
router.get('/allocations/:projectCustomerId', ctrl.getAllocationWorkspace);
router.get('/allocations/:projectCustomerId/ledger/pdf', ctrl.downloadLedgerPdf);
router.get('/allocations/:projectCustomerId/ledger/excel', ctrl.downloadLedgerExcel);
router.get('/projects/:projectId', ctrl.getSingleProjectSummary);

router.get('/quotations/:id/pdf', ctrl.downloadQuotationPdf);
router.get('/demands/:id/pdf', ctrl.downloadDemandPdf);
router.get('/invoices/:id/pdf', ctrl.downloadInvoicePdf);
router.get('/receipts/:id/pdf', ctrl.downloadReceiptPdf);

export default router;

