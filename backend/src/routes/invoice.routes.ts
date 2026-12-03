import { Router } from 'express';
import { InvoiceController } from '../controllers/invoice.controller';
import { MasterController } from '../controllers/master.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();
const ctrl = new InvoiceController();
const masterCtrl = new MasterController();

router.use(authenticateJwt);

// Currencies & Taxes (Placed BEFORE /:id to prevent route shadowing)
router.get('/currencies', masterCtrl.getCurrencies);
router.post('/currencies', requirePermission('currencies', 'manage'), masterCtrl.createCurrency);
router.get('/taxes', masterCtrl.getTaxes);
router.post('/taxes', requirePermission('taxes', 'manage'), masterCtrl.createTax);

// Billing Schedules
router.get('/schedules', requirePermission('invoices', 'view'), ctrl.getSchedules);
router.post('/schedules/generate/:projectId', requirePermission('invoices', 'create'), ctrl.generateSchedules);
router.post('/schedules', requirePermission('invoices', 'create'), ctrl.generateSchedules);

// Completed Work
router.get('/completed-work', requirePermission('invoices', 'view'), ctrl.getCompletedWork);
router.post('/completed-work', requirePermission('invoices', 'create'), ctrl.submitCompletedWork);
router.patch('/completed-work/:id/status', requirePermission('invoices', 'approve'), ctrl.updateCompletedWorkStatus);

// Invoices
router.get('/', requirePermission('invoices', 'view'), ctrl.getInvoices);
router.post('/generate', requirePermission('invoices', 'create'), ctrl.generateAdvancedInvoices);
router.post('/', requirePermission('invoices', 'create'), ctrl.generateInvoice);
router.post('/:id/regenerate', requirePermission('invoices', 'update'), ctrl.regenerateDraftInvoice);
router.post('/:id/credit-note', requirePermission('invoices', 'create'), ctrl.createCreditNote);
router.post('/:id/revise', requirePermission('invoices', 'create'), ctrl.createRevision);
router.get('/:id/sources', requirePermission('invoices', 'view'), ctrl.getInvoiceSources);
router.patch('/:id/approve', requirePermission('invoices', 'approve'), ctrl.approveInvoice);
router.patch('/:id/status', requirePermission('invoices', 'approve'), ctrl.approveInvoice);
router.patch('/:id/cancel', requirePermission('invoices', 'update'), ctrl.cancelInvoice);
router.post('/:id/cancel', requirePermission('invoices', 'update'), ctrl.cancelInvoice);
router.get('/:id/payments', requirePermission('invoices', 'view'), ctrl.getPayments);
router.post('/:id/payments', requirePermission('invoices', 'update'), ctrl.addPayment);

// Customer Receipt Vouchers (Towards-AV, GST split, Cheque/UTR, Bank, Words)
import { CustomerBillingController } from '../controllers/customerBilling.controller';
const customerBillingCtrl = new CustomerBillingController();
router.get('/receipt-vouchers/:id/pdf', requirePermission('invoices', 'view'), customerBillingCtrl.downloadReceiptPdf);
router.get('/:invoiceId/receipt-vouchers', requirePermission('invoices', 'view'), customerBillingCtrl.getReceiptsByInvoice);
router.post('/:invoiceId/receipt-vouchers', requirePermission('invoices', 'update'), customerBillingCtrl.createReceiptVoucher);
router.get('/receipt-vouchers/:id', requirePermission('invoices', 'view'), customerBillingCtrl.getReceiptById);
router.post('/batch-multi-customer', requirePermission('invoices', 'create'), customerBillingCtrl.generateBatchCompletedWorkInvoices);
router.get('/projects/:projectId/statement-pdf', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), customerBillingCtrl.downloadProjectStatementPdf);
router.post('/tds-credits', requirePermission('invoices', 'update'), customerBillingCtrl.addTdsCredit);

router.get('/project-costs/:projectId', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), ctrl.getProjectCosts);
router.get('/projects/:projectId/slabs', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), async (req, res) => {
  try {
    const { dbPool } = await import('../config/db');
    const { isCustomerPortalUser } = await import('../middleware/projectAccess.middleware');
    const projectId = parseInt(req.params.projectId, 10);
    const projectCustomerId = req.query.project_customer_id ? parseInt(String(req.query.project_customer_id), 10) : undefined;
    const allocationId = req.query.allocation_id ? parseInt(String(req.query.allocation_id), 10) : undefined;
    const user = (req as any).user;

    const conditions = [
      'ps.is_deleted = 0',
      `(ps.project_id = ? OR ps.quotation_id IN (
          SELECT source_quotation_id FROM projects WHERE project_id = ? AND source_quotation_id IS NOT NULL
          UNION
          SELECT quotation_id FROM quotations WHERE project_id = ?
       ))`,
    ];
    const params: any[] = [projectId, projectId, projectId];

    if (isCustomerPortalUser(user)) {
      conditions.push('(ps.customer_id = ? OR ps.quotation_id IN (SELECT quotation_id FROM quotations WHERE customer_id = ?) OR ps.project_customer_id IN (SELECT id FROM project_customers WHERE customer_id = ? AND is_deleted = 0))');
      const cid = Number(user?.customer_id || 0);
      params.push(cid, cid, cid);
    }
    if (projectCustomerId) {
      conditions.push('ps.project_customer_id = ?');
      params.push(projectCustomerId);
    }
    if (allocationId) {
      conditions.push('ps.allocation_id = ?');
      params.push(allocationId);
    }

    const [rows]: any = await dbPool.query(
      `SELECT ps.*, 
              pa.allocation_code,
              pa.allocation_name,
              c.customer_name,
              inv.invoice_id, 
              inv.invoice_number, 
              inv.invoice_date,
              inv.status AS invoice_status,
              inv.total_amount AS invoice_total
       FROM payment_slabs ps
       LEFT JOIN project_allocations pa ON ps.allocation_id = pa.id
       LEFT JOIN customers c ON ps.customer_id = c.customer_id
       LEFT JOIN invoices inv ON (ps.id = inv.slab_id AND inv.status != 'cancelled')
       WHERE ${conditions.join(' AND ')}
       ORDER BY ps.project_customer_id ASC, ps.sort_order ASC, ps.id ASC`,
      params
    );
    res.json({ success: true, data: rows });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});
router.get('/project-billing/:projectId', requirePermission('invoices', 'view'), requireProjectAccess('projectId'), async (req, res) => {
  try {
    const { ModuleBillingService } = await import('../services/moduleBilling.service');
    const { isCustomerPortalUser } = await import('../middleware/projectAccess.middleware');
    if (isCustomerPortalUser((req as any).user)) {
      return res.status(403).json({ success: false, message: 'Forbidden: Portal users must view their own statement.' });
    }
    const projectId = parseInt(req.params.projectId, 10);
    const projectCustomerId = req.query.project_customer_id ? parseInt(String(req.query.project_customer_id), 10) : undefined;
    const data = await ModuleBillingService.getBillingSummary(projectId, projectCustomerId);
    res.json({ success: true, data });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});
router.get('/:id/demand-note-pdf', requirePermission('invoices', 'view'), ctrl.downloadDemandNotePDF);
router.get('/:id/pdf', requirePermission('invoices', 'view'), ctrl.downloadInvoicePDF);
router.post('/:id/send-email', requirePermission('invoices', 'view'), ctrl.sendEmail);
router.get('/:id', requirePermission('invoices', 'view'), ctrl.getInvoiceDetail);

import { WorkspaceBillingController } from '../controllers/workspaceBilling.controller';
router.post('/extra', requirePermission('invoices', 'create'), WorkspaceBillingController.createExtraInvoice);

export default router;
