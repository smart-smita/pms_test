import { Router } from 'express';
import { ReportController } from '../controllers/report.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { requireProjectAccess } from '../middleware/projectAccess.middleware';

const router = Router();
const controller = new ReportController();

router.use(authenticateJwt);
router.use(requirePermission('reports', 'view'));

// Employee Reports
router.get('/employee-details', controller.getEmployeeDetailsReport);
router.get('/discipline-details', controller.getDisciplineDetailsReport);
router.get('/employee-attendance-1', controller.getEmployeeAttendanceReport1);
router.get('/employee-attendance-2', controller.getEmployeeAttendanceReport2);
router.get('/employee-attendance-daywise-2', controller.getEmployeeAttendanceDayWiseReport2);
router.get('/employee-attendance-summary-matrix', controller.getEmployeeAttendanceSummaryMatrix);
router.get('/employee-attendance-3', controller.getEmployeeAttendanceReport3);
router.get('/employee-attendance-cost', controller.getEmployeeAttendanceCostReport);

// Labour Reports
router.get('/labour-details', controller.getLabourDetailsReport);
router.get('/labour-attendance-1', controller.getLabourAttendanceReport1);
router.get('/labour-attendance-2', controller.getLabourAttendanceReport2);
router.get('/labour-attendance-3', controller.getLabourAttendanceReport3);
router.get('/labour-cost-payment', controller.getLabourCostPaymentReport);

// Project Work & Financial Reports
router.get('/project-work', controller.getProjectWorkReport);
router.get('/project-budget', controller.getProjectBudgetReport);
router.get('/project-summary', controller.getProjectSummaryReport);
router.get('/project-profit-loss', controller.getProjectProfitLossReport);
router.get('/project-profit-loss/pdf', controller.downloadProjectProfitLossPdf);
router.get('/discipline-profit-loss', controller.getDisciplineProfitLossReport);
router.get('/discipline-profit-loss/:projectId', requireProjectAccess('projectId'), controller.getDisciplineProfitLossReport);
router.get('/planned-vs-actual', controller.getPlannedVsActualReport);

// Unified Financial, Operational & Progress Reports
router.get('/financial-summary', controller.getFinancialSummary);
router.get('/portfolio-summary', controller.getPortfolioSummary);
router.get('/wbs-budget-actual/:projectId', requireProjectAccess('projectId'), controller.getWbsBudgetVsActual);
router.get('/collections-vs-spending', controller.getCollectionsVsSpending);
router.get('/customer-financials', controller.getCustomerWiseFinancials);
router.get('/invoice-aging', controller.getInvoiceRegisterAndAging);
router.get('/equipment-utilization', controller.getEquipmentUtilization);
router.get('/po-grn-reconciliation', controller.getPoGrnReconciliation);
router.get('/material-stock-valuation', controller.getMaterialStockValuation);
router.get('/quotation-analysis', controller.getQuotationAnalysis);
router.get('/tax-breakdown', controller.getTaxBreakdown);
router.get('/module-billing', controller.getModuleBilling);
router.get('/labour-contractor-summary', controller.getLabourContractorSummary);
router.get('/labour-contractor-pnl', controller.getLabourContractorPnl);

export default router;

