import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { loginRateLimiter } from '../middleware/rateLimiter';
import { authenticateJwt, authorizeRoles } from '../middleware/auth';

const router = Router();
const controller = new AuthController();

router.post('/login', loginRateLimiter, controller.login);
router.post('/forgot-password', controller.forgotPassword);
router.post('/reset-password', controller.resetPassword);
router.post('/logout', authenticateJwt, controller.logout);
router.put('/profile', authenticateJwt, controller.updateProfile);
router.put('/password', authenticateJwt, controller.updatePassword);
router.post('/support', authenticateJwt, controller.submitSupportTicket);

// Social Login & Organization Branding Routes
router.get('/branding', controller.getDefaultBranding);
router.get('/organization/:slug', controller.getOrganizationBranding);
router.get('/social/providers', controller.getPublicSocialProviders);
router.get('/social/settings', authenticateJwt, authorizeRoles(['Super Admin', 'Admin', 'Client Admin']), controller.getSocialSettings);
router.put('/social/settings/:provider', authenticateJwt, authorizeRoles(['Super Admin', 'Admin', 'Client Admin']), controller.updateSocialSettings);
router.post('/social/settings/:provider/test', authenticateJwt, authorizeRoles(['Super Admin', 'Admin', 'Client Admin']), controller.testSocialSettings);
router.get('/social/:provider/start', controller.startSocialLogin);
router.get('/social/:provider/callback', controller.socialLoginCallback);

export default router;
