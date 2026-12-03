import { Router } from 'express';
import { ProjectController } from '../controllers/project.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';
import { WbsController } from '../controllers/wbs.controller';

const router = Router();
const controller = new ProjectController();

router.use(authenticateJwt);

router.get('/', requirePermission('projects', 'view'), controller.getAll);
router.get('/:id', requirePermission('projects', 'view'), requireProjectAccess('id'), controller.getById);
router.get('/:id/360', requirePermission('projects', 'view'), requireProjectAccess('id'), controller.get360Details);
router.post('/', requirePermission('projects', 'create'), controller.create);
router.put('/:id', requirePermission('projects', 'update'), requireProjectAccess('id'), controller.update);
router.patch('/:id/status', requirePermission('projects', 'update'), requireProjectAccess('id'), controller.updateStatus);
router.delete('/:id', requirePermission('projects', 'delete'), requireProjectAccess('id'), controller.delete);

const wbsController = new WbsController();
router.get('/:projectId/wbs', requirePermission('projects', 'view'), requireProjectAccess('projectId'), wbsController.getProjectWbs);
router.post('/wbs', requirePermission('projects', 'create'), wbsController.addProjectWbs);
router.post('/:projectId/wbs', requirePermission('projects', 'create'), requireProjectAccess('projectId'), wbsController.addProjectWbs);
router.post('/:projectId/wbs/cascade-schedule', requirePermission('projects', 'update'), requireProjectAccess('projectId'), wbsController.cascadeSchedule);

// Multi-Entity Customers, Allocations, Consolidated Financials & Exports
import { MultiCustomerController } from '../controllers/multiCustomer.controller';
import { CustomerBillingController } from '../controllers/customerBilling.controller';
import { ProjectAllocationController } from '../controllers/projectAllocation.controller';

const multiCustCtrl = new MultiCustomerController();
const billingCtrl = new CustomerBillingController();
const allocCtrl = new ProjectAllocationController();

// New Unified Multi-Customer Allocation Inventory & Commercial Endpoints
router.get('/:projectId/allocations', requirePermission('project_allocations', 'view'), requireProjectAccess('projectId'), allocCtrl.getProjectAllocations);
router.post('/:projectId/allocations', requirePermission('project_allocations', 'create'), requireProjectAccess('projectId'), allocCtrl.createAllocation);
router.put('/:projectId/allocations/:allocationId', requirePermission('project_allocations', 'update'), requireProjectAccess('projectId'), allocCtrl.updateAllocation);
router.delete('/:projectId/allocations/:allocationId', requirePermission('project_allocations', 'delete'), requireProjectAccess('projectId'), allocCtrl.deleteAllocation);

router.post('/:projectId/customers/allocate', requirePermission('project_customers', 'create'), requireProjectAccess('projectId'), allocCtrl.assignCustomer);
router.put('/:projectId/customers/:projectCustomerId/agreement', requirePermission('project_customers', 'update'), requireProjectAccess('projectId'), allocCtrl.updateCustomerAgreement);
router.post('/:projectId/customers/:projectCustomerId/transfer', requirePermission('project_customers', 'transfer'), requireProjectAccess('projectId'), allocCtrl.transferCustomerAllocation);
router.post('/:projectId/customers/:projectCustomerId/cancel', requirePermission('project_customers', 'cancel'), requireProjectAccess('projectId'), allocCtrl.cancelCustomerAllocation);

router.get('/:projectId/customers/:projectCustomerId/workspace', requirePermission('project_customers', 'view'), requireProjectAccess('projectId'), allocCtrl.getCustomerWorkspace);
router.get('/:projectId/customers/:projectCustomerId/slabs', requirePermission('project_customers', 'view'), requireProjectAccess('projectId'), allocCtrl.getCustomerSlabs);
router.post('/:projectId/customers/:projectCustomerId/slabs', requirePermission('invoices', 'create'), requireProjectAccess('projectId'), allocCtrl.saveCustomerSlabs);
router.get('/:projectId/customers/:projectCustomerId/ledger', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), allocCtrl.getCustomerLedger);
router.get('/:projectId/customers/:projectCustomerId/ledger/pdf', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), allocCtrl.downloadCustomerLedgerPdf);
router.get('/:projectId/customers/:projectCustomerId/ledger/excel', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), allocCtrl.downloadCustomerLedgerExcel);

router.get('/:projectId/consolidated-financials', requirePermission('projects', 'view'), requireProjectAccess('projectId'), allocCtrl.getConsolidatedProjectFinancials);
router.get('/:projectId/consolidated-financials/excel', requirePermission('reports', 'export'), requireProjectAccess('projectId'), allocCtrl.downloadConsolidatedExcel);

// Legacy Multi-Customer Routes (preserved for backward compatibility, secured)
router.get('/:projectId/customers', requirePermission('projects', 'view'), requireProjectAccess('projectId'), multiCustCtrl.getProjectCustomers);
router.post('/:projectId/customers', requirePermission('projects', 'update'), requireProjectAccess('projectId'), multiCustCtrl.addCustomerToProject);
router.put('/customers/:id', requirePermission('projects', 'update'), multiCustCtrl.updateCustomerAllocation);
router.post('/customers/:id/co-applicants', requirePermission('projects', 'update'), multiCustCtrl.addCoApplicant);
router.delete('/customers/co-applicants/:coApplicantId', requirePermission('projects', 'update'), multiCustCtrl.deleteCoApplicant);
router.get('/:projectId/shared-wbs-cost', requirePermission('projects', 'view'), requireProjectAccess('projectId'), multiCustCtrl.calculateSharedWbsCost);
router.post('/customer-allotments/:id/transfer', requirePermission('projects', 'update'), multiCustCtrl.transferCustomerAllotment);
router.delete('/customer-allotments/:id', requirePermission('projects', 'update'), multiCustCtrl.removeCustomerAllotment);

// Customer Milestone Schedules (Legacy fallback)
router.get('/:projectId/customer-schedules', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), billingCtrl.getSchedulesByProject);
router.get('/customer-allotments/:projectCustomerId/schedules', requirePermission('invoices', 'view'), billingCtrl.getSchedulesByProjectCustomer);
router.post('/customer-allotments/:projectCustomerId/generate-milestones', requirePermission('invoices', 'create'), billingCtrl.generateDefaultMilestones);

import { WorkspaceBillingController } from '../controllers/workspaceBilling.controller';
router.get('/:id/quotations/summary', requirePermission('projects', 'view'), requireProjectAccess('id'), WorkspaceBillingController.getProjectQuotationsSummary);
router.get('/:id/slabs/status', requirePermission('projects', 'view'), requireProjectAccess('id'), WorkspaceBillingController.getProjectSlabsStatus);
router.get('/:id/customer-slabs', requirePermission('projects', 'view'), requireProjectAccess('id'), WorkspaceBillingController.getProjectCustomerSlabsStatus);
router.put('/:id/customer-slabs', requirePermission('projects', 'update'), requireProjectAccess('id'), WorkspaceBillingController.saveProjectCustomerSlabs);
router.post('/:id/customer-slabs/demand', requirePermission('invoices', 'create'), requireProjectAccess('id'), WorkspaceBillingController.createDemandFromCustomerSlab);
router.get('/:id/customer-slabs/customers', requirePermission('projects', 'view'), requireProjectAccess('id'), WorkspaceBillingController.getProjectCustomersWithCatchup);
router.post('/:id/customer-slabs/customers', requirePermission('projects', 'update'), requireProjectAccess('id'), WorkspaceBillingController.addProjectCustomerWithCatchup);
router.post('/:id/customer-extra-payment', requirePermission('invoices', 'create'), requireProjectAccess('id'), WorkspaceBillingController.createCustomerExtraPayment);
router.post('/:id/invoices/:invoiceId/pending-demand', requirePermission('invoices', 'create'), requireProjectAccess('id'), WorkspaceBillingController.createPendingBalanceDemand);
router.get('/:id/overview-summary', requirePermission('projects', 'view'), requireProjectAccess('id'), WorkspaceBillingController.getProjectOverviewSummary);

export default router;
