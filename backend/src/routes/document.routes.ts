import { Router } from 'express';
import { DocumentController } from '../controllers/document.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();

router.use(authenticateJwt);

router.get('/', requirePermission('documents', 'view'), DocumentController.getDocumentsByEntity);
router.get('/expiring', requirePermission('documents', 'view'), DocumentController.getExpiringDocuments);
router.get('/expiry-management', requirePermission('documents', 'view'), DocumentController.getExpiryManagementList);
router.get('/expiry-summary', requirePermission('documents', 'view'), DocumentController.getExpiryDashboardCounts);
router.get('/notification-history', requirePermission('documents', 'view'), DocumentController.getNotificationHistory);
router.post('/trigger-expiry-job', requirePermission('documents', 'upload'), DocumentController.triggerExpiryJob);
router.post('/:id/renew', requirePermission('documents', 'upload'), DocumentController.renewDocument);
router.get('/:id', requirePermission('documents', 'view'), DocumentController.getDocumentById);
router.post('/', requirePermission('documents', 'upload'), DocumentController.uploadDocument);
router.delete('/:id', requirePermission('documents', 'delete'), DocumentController.deleteDocument);

export default router;
