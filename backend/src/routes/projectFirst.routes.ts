import { Router } from 'express';
import { ProjectFirstController } from '../controllers/projectFirst.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();
router.use(authenticateJwt);

// Consolidated Overview & P&L
router.get('/projects/:projectId/overview', requirePermission('projects', 'view'), requireProjectAccess('projectId'), ProjectFirstController.getProjectOverview);
router.get('/projects/:projectId/progress', requirePermission('projects', 'view'), requireProjectAccess('projectId'), ProjectFirstController.getProjectProgress);
router.get('/projects/:projectId/activity-logs', requirePermission('task_activity_logs', 'view'), requireProjectAccess('projectId'), ProjectFirstController.getProjectActivityLogs);

// Project Disciplines & Work Ownership Allocations
router.get('/projects/:projectId/disciplines', requirePermission('discipline_management', 'view'), requireProjectAccess('projectId'), ProjectFirstController.getDisciplines);
router.post('/projects/:projectId/disciplines', requirePermission('discipline_management', 'create'), requireProjectAccess('projectId'), ProjectFirstController.createDiscipline);
router.put('/projects/:projectId/disciplines/:id', requirePermission('discipline_management', 'update'), requireProjectAccess('projectId'), ProjectFirstController.updateDiscipline);
router.post('/projects/:projectId/allocations', requirePermission('discipline_management', 'create'), requireProjectAccess('projectId'), ProjectFirstController.createAllocation);
router.delete('/projects/:projectId/allocations/:allocationId', requirePermission('discipline_management', 'delete'), requireProjectAccess('projectId'), ProjectFirstController.deleteAllocation);
router.get('/projects/:projectId/budget-revisions', requirePermission('discipline_management', 'view'), requireProjectAccess('projectId'), ProjectFirstController.getBudgetRevisions);
router.post('/projects/:projectId/budget-revisions', requirePermission('discipline_management', 'create'), requireProjectAccess('projectId'), ProjectFirstController.requestBudgetRevision);
router.post('/budget-revisions/:revisionId/approve', requirePermission('discipline_management', 'approve'), ProjectFirstController.approveBudgetRevision);
router.get('/projects/:projectId/disciplines/:wbsId/budget-summary', requirePermission('discipline_management', 'view'), requireProjectAccess('projectId'), ProjectFirstController.getDisciplineBudgetSummary);

// Vendor Quotations
router.get('/vendor-quotations', requirePermission('vendor_quotations', 'view'), ProjectFirstController.listVendorQuotations);
router.get('/vendor-quotations/:id/pdf', requirePermission('vendor_quotations', 'view'), ProjectFirstController.downloadVendorQuotationPdf);
router.get('/vendor-quotations/:id', requirePermission('vendor_quotations', 'view'), ProjectFirstController.getVendorQuotationById);
router.post('/vendor-quotations', requirePermission('vendor_quotations', 'create'), ProjectFirstController.createVendorQuotation);
router.patch('/vendor-quotations/:id/status', requirePermission('vendor_quotations', 'approve'), ProjectFirstController.updateVendorQuotationStatus);
router.post('/vendor-quotations/:id/revise', requirePermission('vendor_quotations', 'update'), ProjectFirstController.reviseVendorQuotation);

// Discipline Planning & Vendor Payment Slabs
router.get('/projects/:projectId/plans', requirePermission('vendor_planning', 'view'), requireProjectAccess('projectId'), ProjectFirstController.listPlans);
router.post('/plans', requirePermission('vendor_planning', 'create'), ProjectFirstController.createPlan);
router.post('/vendor-quotations/:vendorQuotationId/slabs', requirePermission('vendor_planning', 'create'), ProjectFirstController.saveSlabs);
router.post('/vendor-slabs/:slabId/achieve', requirePermission('vendor_planning', 'update'), ProjectFirstController.achieveMilestone);
router.post('/vendor-slabs/:slabId/approve', requirePermission('vendor_payments', 'approve'), ProjectFirstController.approveSlabPayment);

// Vendor Invoices & Vendor Payments
router.get('/vendor-invoices', requirePermission('vendor_invoices', 'view'), ProjectFirstController.listVendorInvoices);
router.get('/vendor-invoices/:id/pdf', requirePermission('vendor_invoices', 'view'), ProjectFirstController.downloadVendorInvoicePdf);
router.post('/vendor-invoices', requirePermission('vendor_invoices', 'create'), ProjectFirstController.createVendorInvoice);
router.post('/vendor-invoices/:id/verify', requirePermission('vendor_invoices', 'verify'), ProjectFirstController.verifyVendorInvoice);
router.post('/vendor-invoices/:id/approve', requirePermission('vendor_invoices', 'approve'), ProjectFirstController.approveVendorInvoice);
router.get('/projects/:projectId/vendor-payments', requirePermission('vendor_payments', 'view'), requireProjectAccess('projectId'), ProjectFirstController.listVendorPayments);
router.get('/vendor-payments/:id/pdf', requirePermission('vendor_payments', 'view'), ProjectFirstController.downloadVendorPaymentPdf);
router.post('/vendor-invoices/:invoiceId/payments', requirePermission('vendor_payments', 'create'), ProjectFirstController.recordVendorPayment);

// Vendor Templates
router.get('/templates/vendor', requirePermission('vendor_templates', 'view'), ProjectFirstController.getVendorTemplates);

export default router;
