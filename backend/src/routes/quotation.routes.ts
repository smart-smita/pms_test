import { Router } from 'express';
import { QuotationController } from '../controllers/quotation.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission, requireAnyPermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();

router.use(authenticateJwt);

router.get('/', requirePermission('quotations', 'view'), QuotationController.getAll);
router.get('/project-costing-source/:projectId', requirePermission('quotations', 'view'), requireProjectAccess('projectId'), QuotationController.getProjectCostingSource);
router.get('/:id', requirePermission('quotations', 'view'), QuotationController.getById);
router.get('/:id/pdf', requirePermission('quotations', 'view'), QuotationController.downloadPdf);
router.post('/', requirePermission('quotations', 'create'), QuotationController.create);
router.put('/:id', requirePermission('quotations', 'update'), QuotationController.update);
router.patch('/:id/status', requirePermission('quotations', 'approve'), QuotationController.updateStatus);
router.put('/:id/status', requirePermission('quotations', 'approve'), QuotationController.updateStatus);
router.delete('/:id', requirePermission('quotations', 'delete'), QuotationController.delete);

// Quotation → Project gate: POST /quotations/:id/create-project
// Creates a project from an approved quotation. Requires projects:create permission.
router.post('/:id/create-project', requirePermission('projects', 'create'), QuotationController.createProjectFromQuotation);
router.post('/:id/send-email', requirePermission('quotations', 'view'), QuotationController.sendEmail);

// Statutory Construction Cost Sheet (Basic Value, Dev Charges, AV, Stamp Duty, Reg, GST)
import { QuotationCostSheetController } from '../controllers/quotationCostSheet.controller';
const costSheetCtrl = new QuotationCostSheetController();
router.get('/:quotationId/cost-sheet', requirePermission('quotations', 'view'), costSheetCtrl.getCostSheet);
router.post('/:quotationId/cost-sheet', requirePermission('quotations', 'update'), costSheetCtrl.saveCostSheet);

import { WorkspaceBillingController } from '../controllers/workspaceBilling.controller';
import { QuotationVendorBillingController } from '../controllers/quotationVendorBilling.controller';

// Quotation-Wise Vendor Slab Invoices & Payment Receipts (Tab 1 Vendor Execution Side)
router.get('/vendor-invoices/:vendorInvoiceId/pdf', requireAnyPermission(['vendor_invoice.view', 'quotations_view']), QuotationVendorBillingController.downloadInvoicePdf);
router.post('/vendor-invoices/:vendorInvoiceId/payments', requireAnyPermission(['vendor_payment.record', 'vendor_receipt.generate', 'quotations_update']), QuotationVendorBillingController.recordPayment);
router.get('/vendor-payments/:paymentId/receipt-pdf', requireAnyPermission(['vendor_receipt.view', 'quotations_view']), QuotationVendorBillingController.downloadReceiptPdf);
router.get('/:id/vendor-slabs', requireAnyPermission(['vendor_invoice.view', 'quotations_view']), QuotationVendorBillingController.getVendorBilling);
router.post('/:id/slabs/:slabId/vendor-invoice', requireAnyPermission(['vendor_invoice.create', 'quotations_update']), QuotationVendorBillingController.generateSlabInvoice);

router.get('/:id/workspace-financials', requirePermission('quotations', 'view'), WorkspaceBillingController.getQuotationWorkspaceFinancials);
router.get('/:id/execution-dashboard', requirePermission('quotations', 'view'), WorkspaceBillingController.getQuotationExecutionDashboard);
router.get('/:id/disciplines/progress', requirePermission('quotations', 'view'), WorkspaceBillingController.getQuotationDisciplinesProgress);
router.post('/:id/disciplines', requirePermission('quotations', 'update'), WorkspaceBillingController.addQuotationDiscipline);
router.put('/:id/disciplines/:qdId', requirePermission('quotations', 'update'), WorkspaceBillingController.updateQuotationDiscipline);
router.delete('/:id/disciplines/:qdId', requirePermission('quotations', 'update'), WorkspaceBillingController.deleteQuotationDiscipline);
router.post('/:id/disciplines/:qdId/tasks', requirePermission('tasks', 'create'), WorkspaceBillingController.addTaskToQuotationDiscipline);
router.get('/:id/slabs/status', requirePermission('quotations', 'view'), WorkspaceBillingController.getQuotationSlabsStatus);
router.put('/:id/slabs', requirePermission('quotations', 'update'), WorkspaceBillingController.saveQuotationSlabs);
router.post('/:id/slabs/:slabId/vendor-pay', requirePermission('quotations', 'update'), WorkspaceBillingController.recordVendorSlabPayment);
router.post('/:id/extra', requirePermission('quotations', 'create'), WorkspaceBillingController.createExtraQuotation);

export default router;
