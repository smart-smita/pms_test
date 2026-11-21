import { Router } from 'express';
import { ConfigController } from '../controllers/config.controller';
import { authenticateJwt } from '../middleware/auth';

const router = Router();
const ctrl = new ConfigController();

router.use(authenticateJwt);

// Config Bootstrap Endpoint
router.get('/bootstrap', ctrl.getBootstrapConfig);

export default router;

