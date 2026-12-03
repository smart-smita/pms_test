import { Router } from 'express';
import { RolePermissionController } from '../controllers/rolePermission.controller';
import { authenticateJwt } from '../middleware/auth';
import { requirePermission } from '../middleware/permission.middleware';

const router = Router();
const ctrl = new RolePermissionController();

router.use(authenticateJwt);

router.get('/', requirePermission('role.manage'), (req, res, next) => ctrl.listRoles(req, res, next));
router.get('/permissions', requirePermission('permission.manage'), (req, res, next) =>
  ctrl.listPermissions(req, res, next)
);
router.get('/:id/permissions', requirePermission('permission.manage'), (req, res, next) =>
  ctrl.getRolePermissions(req, res, next)
);
router.post('/', requirePermission('role.manage'), (req, res, next) => ctrl.createRole(req, res, next));
router.put('/:id/permissions', requirePermission('permission.manage'), (req, res, next) =>
  ctrl.updateRolePermissions(req, res, next)
);

export default router;

