import { Router } from 'express';
import { HrController } from '../controllers/hr.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
router.use(authenticateJwt);

router.get('/dashboard', requirePermission('hr.dashboard.view'), HrController.getDashboard);

// HR Settings
router.get('/settings', requirePermission('hr.view'), HrController.getSettings);
router.put('/settings', requirePermission('hr.settings.manage'), HrController.updateSettings);

// Shifts
router.get('/shifts', requirePermission('hr.shift.view'), HrController.listShifts);
router.post('/shifts', requirePermission('hr.shift.manage'), HrController.createShift);
router.put('/shifts/:id', requirePermission('hr.shift.manage'), HrController.updateShift);
router.post('/shifts/:id/assign', requirePermission('hr.shift.manage'), HrController.assignShift);

// Employee Lifecycle & History
router.post('/employees/:id/lifecycle', requirePermission('employees', 'update'), HrController.employeeLifecycleAction);
router.get('/employees/:id/history', requirePermission('hr.view'), HrController.getEmployeeHistory);

// Leave Management
router.get('/leave-types', requirePermission('hr.leave.view'), HrController.listLeaveTypes);
router.post('/leave-types', requirePermission('hr.settings.manage'), HrController.createLeaveType);
router.get('/leave-balances', requirePermission('hr.leave.view'), HrController.getLeaveBalances);
router.get('/leaves', requirePermission('hr.leave.view'), HrController.listLeaveRequests);
router.post('/leaves', requirePermission('hr.leave.apply'), HrController.applyLeave);
router.post('/leaves/:id/review', requirePermission('hr.leave.approve'), HrController.reviewLeave);

// Salary Components, Structures & Assignments
router.get('/salary-components', requirePermission('hr.salary.view'), HrController.listSalaryComponents);
router.post('/salary-components', requirePermission('hr.salary.manage'), HrController.createSalaryComponent);
router.get('/salary-structures', requirePermission('hr.salary.view'), HrController.listSalaryStructures);
router.post('/salary-structures', requirePermission('hr.salary.manage'), HrController.createSalaryStructure);
router.get('/salary-assignments', requirePermission('hr.salary.view'), HrController.listEmployeeSalaryAssignments);
router.post('/salary-assignments', requirePermission('hr.salary.manage'), HrController.assignEmployeeSalary);

// Salary Advances
router.get('/advances', requirePermission('hr.advance.view'), HrController.listAdvances);
router.post('/advances', requirePermission('hr.advance.request'), HrController.requestAdvance);
router.post('/advances/:id/review', requirePermission('hr.advance.approve'), HrController.reviewAdvance);

// Payroll
router.get('/payroll', requirePermission('hr.payroll.view'), HrController.listPayrollRuns);
router.get('/payroll/:id', requirePermission('hr.payroll.view'), HrController.getPayrollRunDetails);
router.post('/payroll/calculate', requirePermission('hr.payroll.process'), HrController.calculatePayrollRun);
router.post('/payroll/:id/approve', requirePermission('hr.payroll.approve'), HrController.approvePayrollRun);
router.post('/payroll/:id/pay', requirePermission('hr.payroll.pay'), HrController.recordPayrollPayment);

// Payslips
router.get('/payslips', requirePermission('hr.payslip.view'), HrController.listPayslips);
router.get('/payslips/:id/pdf', requirePermission('hr.payslip.download'), HrController.downloadPayslipPdf);

// HR Reports
router.get('/reports', requirePermission('hr.reports.view'), HrController.getHrReport);

export default router;

