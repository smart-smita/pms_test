import { Router } from 'express';
import { SiteSurveyTemplateController } from '../controllers/siteSurveyTemplate.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
router.use(authenticateJwt);

router.get('/', SiteSurveyTemplateController.getAll);
router.get('/:id', SiteSurveyTemplateController.getById);
router.post('/', requirePermission('site_surveys', 'create'), SiteSurveyTemplateController.create);
router.put('/:id', requirePermission('site_surveys', 'update'), SiteSurveyTemplateController.update);
router.delete('/:id', requirePermission('site_surveys', 'delete'), SiteSurveyTemplateController.delete);

export default router;

