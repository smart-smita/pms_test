import { Router } from 'express';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';
import { TerminologyController } from '../controllers/terminology.controller';

const router = Router();

router.use(authenticateJwt);

// All authenticated users can read resolved terminology
router.get('/resolved', TerminologyController.getResolved);

// Management & audit endpoints
router.get('/history', requirePermission('terminology', 'view'), TerminologyController.getHistory);
router.get('/export', requirePermission('terminology', 'view'), TerminologyController.exportConfig);
router.post('/import', requirePermission('terminology', 'manage'), TerminologyController.importConfig);
router.post('/reset-all', requirePermission('terminology', 'reset'), TerminologyController.resetAll);

router.put('/phrases/:key', requirePermission('terminology', 'manage'), TerminologyController.updatePhrase);
router.post('/phrases/:key/reset', requirePermission('terminology', 'reset'), TerminologyController.resetPhrase);

router.put('/:key', requirePermission('terminology', 'manage'), TerminologyController.updateTerminology);
router.post('/:key/reset', requirePermission('terminology', 'reset'), TerminologyController.resetTerminology);

export default router;

