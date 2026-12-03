import { Request, Response } from 'express';
import { ProjectService } from '../services/project.service';
import { createProjectSchema, updateProjectSchema, updateProjectStatusSchema } from '../validators/project.validator';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { isAccountsRole, isAdminOrSuper, isCustomerPortalUser, isSuperAdmin, resolveUserCompanyId } from '../middleware/projectAccess.middleware';

export class ProjectController {
  private projectService = new ProjectService();

  private resolveScope(user: any) {
    let managerId: number | undefined = undefined;
    let employeeId: number | undefined = undefined;
    let customerPortalId: number | undefined = undefined;
    const userId = user?.employee_id || user?.userId || user?.id;
    const roleName = user?.role_name || '';
    const roleId = user?.role_id;

    if (isAdminOrSuper(user) || isAccountsRole(user)) {
      return { managerId, employeeId, customerPortalId };
    }
    if (isCustomerPortalUser(user)) {
      customerPortalId = Number(user?.customer_id || 0);
      return { managerId, employeeId, customerPortalId };
    }
    const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
    if (isMgr) managerId = userId;
    else employeeId = userId;
    return { managerId, employeeId, customerPortalId };
  }

  getAll = async (req: Request, res: Response) => {
    try {
      const { status, search } = req.query;
      const user = (req as any).user;
      const { managerId, employeeId, customerPortalId } = this.resolveScope(user);
      const companyId = isSuperAdmin(user)
        ? (req.query.company_id ? Number(req.query.company_id) : null)
        : await resolveUserCompanyId(user);

      const moduleType = (req.query.module_type || (req as any).moduleFilter) as string | undefined;
      const projects = await this.projectService.getProjects(status as string, search as string, managerId, employeeId, moduleType, customerPortalId, companyId);
      return sendSuccess(res, 'Projects retrieved successfully', projects);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch projects', [], 500);
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      const { managerId, employeeId, customerPortalId } = this.resolveScope(user);

      const moduleType = (req.query.module_type || (req as any).moduleFilter) as string | undefined;
      const project = await this.projectService.getProjectById(id, managerId, employeeId, moduleType, customerPortalId);
      return sendSuccess(res, 'Project retrieved successfully', project);
    } catch (error: any) {
      const statusCode = error.statusCode || (error.message?.includes('forbidden') ? 403 : 404);
      return sendError(res, error.message || 'Project not found', [], statusCode);
    }
  };

  create = async (req: Request, res: Response) => {
    const parseResult = createProjectSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const user = (req as any).user;
      const companyId = isSuperAdmin(user)
        ? ((parseResult.data as any).company_id || null)
        : await resolveUserCompanyId(user);
      const project = await this.projectService.createProject({ ...parseResult.data, company_id: companyId });
      return sendSuccess(res, 'Project created successfully', project, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to create project', [], 400);
    }
  };

  update = async (req: Request, res: Response) => {
    const parseResult = updateProjectSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const id = parseInt(req.params.id, 10);
      const updated = await this.projectService.updateProject(id, parseResult.data);
      return sendSuccess(res, 'Project updated successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update project', [], 400);
    }
  };

  updateStatus = async (req: Request, res: Response) => {
    const parseResult = updateProjectStatusSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const id = parseInt(req.params.id, 10);
      const updated = await this.projectService.updateProject(id, { status: parseResult.data.status });
      return sendSuccess(res, 'Project status updated successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update project status', [], 400);
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const deletedBy = (req as any).user.id;
      const success = await this.projectService.deleteProject(id, deletedBy);
      if (success) {
        res.json({ success: true, message: 'Project deleted successfully' });
      } else {
        res.status(404).json({ success: false, message: 'Project not found' });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
  };

  get360Details = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      const { managerId, employeeId, customerPortalId } = this.resolveScope(user);

      const moduleType = (req.query.module_type || (req as any).moduleFilter) as string | undefined;
      const details = await this.projectService.getProject360Details(id, managerId, employeeId, moduleType, customerPortalId);
      return sendSuccess(res, 'Project 360 details retrieved successfully', details);
    } catch (error: any) {
      const statusCode = error.statusCode || (error.message?.includes('forbidden') ? 403 : 404);
      return sendError(res, error.message || 'Project 360 details not found', [], statusCode);
    }
  };
}
