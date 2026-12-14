import { Router } from 'express';
import { authenticateJwt, authorizeRoles } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { CompanyProfileController } from '../controllers/companyProfile.controller';

const router = Router();

router.use(authenticateJwt);

// Available to all authenticated users (banking fields gated inside controller)
router.get('/resolved', CompanyProfileController.getResolved);
router.get('/locations', CompanyProfileController.getLocations);

// Full management endpoints
router.get('/', requirePermission('company_profile', 'view'), CompanyProfileController.getFull);
router.put('/', requirePermission('company_profile', 'manage'), CompanyProfileController.upsertProfile);

router.post('/locations', requirePermission('company_profile', 'manage_branches'), CompanyProfileController.createLocation);
router.put('/locations/:id', requirePermission('company_profile', 'manage_branches'), CompanyProfileController.updateLocation);

router.get('/bank-accounts', requirePermission('company_profile', 'view_banking'), CompanyProfileController.getBankAccounts);
router.post('/bank-accounts', requirePermission('company_profile', 'manage_banking'), CompanyProfileController.createBankAccount);
router.put('/bank-accounts/:id', requirePermission('company_profile', 'manage_banking'), CompanyProfileController.updateBankAccount);

// Superadmin Platform-Level Organization Management
router.get('/organizations', authorizeRoles(['Super Admin']), CompanyProfileController.listOrganizations);
router.post('/organizations', authorizeRoles(['Super Admin']), CompanyProfileController.createOrganization);
router.patch('/organizations/:id/status', authorizeRoles(['Super Admin']), CompanyProfileController.toggleOrganizationStatus);

export default router;

