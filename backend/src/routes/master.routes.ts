import { Router } from 'express';
import { MasterController } from '../controllers/master.controller';
import { VendorController } from '../controllers/vendor.controller';
import { LabourMasterController } from '../controllers/labourMaster.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new MasterController();
const vendorCtrl = new VendorController();

// All master routes require JWT authentication
router.use(authenticateJwt);

// Read endpoints (Protected by masters view permission)
router.get('/countries', requirePermission('masters', 'view'), ctrl.getCountries);
router.get('/states', requirePermission('masters', 'view'), ctrl.getStates);
router.get('/nationalities', requirePermission('masters', 'view'), ctrl.getNationalities);
router.get('/communities', requirePermission('masters', 'view'), ctrl.getCommunities);
router.get('/project-types', requirePermission('masters', 'view'), ctrl.getProjectTypes);
router.get('/document-types', requirePermission('masters', 'view'), ctrl.getDocumentTypes);
router.get('/disciplines', requirePermission('masters', 'view'), ctrl.getDisciplines);
router.get('/currencies', requirePermission('masters', 'view'), ctrl.getCurrencies);
router.get('/taxes', requirePermission('masters', 'view'), ctrl.getTaxes);

// Write / Manage endpoints (Requires masters manage permission)
router.post('/communities', requirePermission('masters', 'manage'), ctrl.createCommunity);
router.put('/communities/:id', requirePermission('masters', 'manage'), ctrl.updateCommunity);

router.post('/project-types', requirePermission('masters', 'manage'), ctrl.createProjectType);
router.put('/project-types/:id', requirePermission('masters', 'manage'), ctrl.updateProjectType);

router.post('/document-types', requirePermission('masters', 'manage'), ctrl.createDocumentType);
router.put('/document-types/:id', requirePermission('masters', 'manage'), ctrl.updateDocumentType);

router.post('/disciplines', requirePermission('masters', 'manage'), ctrl.createDiscipline);
router.put('/disciplines/:id', requirePermission('masters', 'manage'), ctrl.updateDiscipline);

router.post('/currencies', requirePermission('masters', 'manage'), ctrl.createCurrency);
router.put('/currencies/:id', requirePermission('masters', 'manage'), ctrl.updateCurrency);

router.post('/taxes', requirePermission('masters', 'manage'), ctrl.createTax);
router.put('/taxes/:id', requirePermission('masters', 'manage'), ctrl.updateTax);

// Calendars
router.get('/calendars', ctrl.getCalendars);
router.post('/calendars', requirePermission('masters', 'manage'), ctrl.createCalendar);
router.put('/calendars/:id', requirePermission('masters', 'manage'), ctrl.updateCalendar);

// Holidays
router.get('/holidays', ctrl.getHolidays);
router.post('/holidays', requirePermission('masters', 'manage'), ctrl.createHoliday);
router.delete('/holidays/:id', requirePermission('masters', 'manage'), ctrl.deleteHoliday);

// Number Series
router.get('/number-series', requirePermission('number_series', 'view'), ctrl.getNumberSeries);
router.put('/number-series/:id', requirePermission('number_series', 'manage'), ctrl.updateNumberSeries);
router.get('/number-series/next/:seriesCode', requirePermission('number_series', 'view'), ctrl.getNextNumber);

// Measurement Units
router.get('/units', ctrl.getUnits);
router.post('/units', requirePermission('units', 'manage'), ctrl.createUnit);
router.put('/units/:id', requirePermission('units', 'manage'), ctrl.updateUnit);

// Contractors & Vendors
router.get('/contractors', requirePermission('contractors', 'view'), ctrl.getContractors);
router.post('/contractors', requirePermission('contractors', 'create'), ctrl.createContractor);
router.get('/vendors', requirePermission('vendors', 'view'), (req, res) => vendorCtrl.getAll(req, res));

// Payment Modes, Time Zones & Exchange Rates
router.get('/payment-modes', ctrl.getPaymentModes);
router.get('/time-zones', ctrl.getTimeZones);
router.get('/exchange-rates', ctrl.getExchangeRates);
router.post('/exchange-rates', requirePermission('currencies', 'manage'), ctrl.createExchangeRate);

// Allocation Categories Master
router.get('/allocation-categories', ctrl.getAllocationCategories);
router.post('/allocation-categories', requirePermission('masters', 'manage'), ctrl.createAllocationCategory);
router.put('/allocation-categories/:id', requirePermission('masters', 'manage'), ctrl.updateAllocationCategory);
router.delete('/allocation-categories/:id', requirePermission('masters', 'manage'), ctrl.deleteAllocationCategory);

// Labour Category, Skill & Rate Masters
router.get('/labour-categories', requirePermission('masters', 'view'), LabourMasterController.getCategories);
router.post('/labour-categories', requirePermission('masters', 'manage'), LabourMasterController.createCategory);
router.put('/labour-categories/:id', requirePermission('masters', 'manage'), LabourMasterController.updateCategory);
router.delete('/labour-categories/:id', requirePermission('masters', 'manage'), LabourMasterController.deleteCategory);

router.get('/labour-skills', requirePermission('masters', 'view'), LabourMasterController.getSkills);
router.post('/labour-skills', requirePermission('masters', 'manage'), LabourMasterController.createSkill);
router.put('/labour-skills/:id', requirePermission('masters', 'manage'), LabourMasterController.updateSkill);
router.delete('/labour-skills/:id', requirePermission('masters', 'manage'), LabourMasterController.deleteSkill);

router.get('/labour-rates', requirePermission('masters', 'view'), LabourMasterController.getRates);
router.post('/labour-rates', requirePermission('masters', 'manage'), LabourMasterController.createRate);
router.put('/labour-rates/:id', requirePermission('masters', 'manage'), LabourMasterController.updateRate);
router.delete('/labour-rates/:id', requirePermission('masters', 'manage'), LabourMasterController.deleteRate);

export default router;
