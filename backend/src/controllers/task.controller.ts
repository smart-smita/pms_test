import { Request, Response } from 'express';
import { TaskService } from '../services/task.service';
import { AuditService } from '../services/audit.service';
import { createTaskSchema, updateTaskSchema, assignWorkersSchema, updateTaskStatusSchema } from '../validators/task.validator';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { AuthenticatedRequest } from '../types';

export class TaskController {
  private taskService = new TaskService();

  getAll = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { project_id, employee_id, status, assigned_to_me } = req.query;
      const projectId = project_id ? parseInt(project_id as string, 10) : undefined;
      let empId = employee_id ? parseInt(employee_id as string, 10) : undefined;
      let managerId = undefined;

      if (req.user) {
        const roleName = String(req.user.role_name || '');
        const roleId = req.user.role_id;
        const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
        const isEmp = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;

        if (isMgr) {
          managerId = req.user.employee_id;
        }
        if (isEmp || assigned_to_me === 'true') {
          empId = req.user.employee_id || (req.user as any).id || (req.user as any).userId; // Scopes tasks to the currently logged in employee
        }
      }

      const tasks = await this.taskService.getTasks(projectId, empId, status as string, managerId);
      return sendSuccess(res, 'Tasks retrieved successfully', tasks);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch tasks', [], 500);
    }
  };

  getById = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      let empId = undefined;
      let managerId = undefined;

      if (req.user) {
        const roleName = String(req.user.role_name || '');
        const roleId = req.user.role_id;
        const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
        const isEmp = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;

        if (isMgr) {
          managerId = req.user.employee_id;
        }
        if (isEmp) {
          empId = req.user.employee_id;
        }
      }

      // Check access via findAll
      const allAllowed = await this.taskService.getTasks(undefined, empId, undefined, managerId);
      const isAllowed = allAllowed.find(t => t.task_id === id);

      if (!isAllowed) {
        return sendError(res, 'Task not found or access denied', [], 403);
      }

      const task = await this.taskService.getTaskById(id);
      return sendSuccess(res, 'Task retrieved successfully', task);
    } catch (error: any) {
      return sendError(res, error.message || 'Task not found', [], 404);
    }
  };

  getDependencies = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const dependencies = await this.taskService.getDependencies(id);
      return sendSuccess(res, 'Dependencies retrieved successfully', dependencies);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch dependencies', [], 500);
    }
  };

  getAllocations = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const allocations = await this.taskService.getTaskAllocations(id);
      return sendSuccess(res, 'Task allocations retrieved successfully', allocations);
    } catch (error: any) {
      return sendError(res, error.message || 'Task allocations not found', [], 404);
    }
  };

  create = async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = createTaskSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const task = await this.taskService.createTask(parseResult.data);
      await AuditService.log({
        user_id: req.user?.employee_id || (req.user as any)?.id,
        module: 'tasks',
        action: 'CREATE_TASK',
        description: `Created task "${task?.task_name}" in project #${task?.project_id}`,
        record_id: task?.task_id,
        ip_address: req.ip
      });
      return sendSuccess(res, 'Task created successfully', task, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to create task', [], 400);
    }
  };

  update = async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = updateTaskSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const id = parseInt(req.params.id, 10);
      if (req.user) {
        const roleName = String(req.user.role_name || '');
        const roleId = req.user.role_id;
        const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
        const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
        const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
        const isEmp = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;

        if (isEmp) {
          const allAllowed = await this.taskService.getTasks(undefined, req.user.employee_id, undefined, undefined);
          if (!allAllowed.some(t => t.task_id === id)) {
            return sendError(res, 'Forbidden: You are not assigned to this task', [], 403);
          }
        } else if (isMgr) {
          const allAllowed = await this.taskService.getTasks(undefined, undefined, undefined, req.user.employee_id);
          if (!allAllowed.some(t => t.task_id === id)) {
            return sendError(res, 'Forbidden: You do not manage the project for this task', [], 403);
          }
        }
      }

      const updated = await this.taskService.updateTask(id, parseResult.data);
      await AuditService.log({
        user_id: req.user?.employee_id || (req.user as any)?.id,
        module: 'tasks',
        action: 'UPDATE_TASK',
        description: `Updated task #${id}`,
        record_id: id,
        ip_address: req.ip
      });
      return sendSuccess(res, 'Task updated successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update task', [], 400);
    }
  };

  assignWorkers = async (req: AuthenticatedRequest, res: Response) => {
    if (req.user) {
      const roleName = String(req.user.role_name || '');
      const roleId = req.user.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
      if (!isAdm && !isMgr) {
        return sendError(res, 'Forbidden: Employees cannot assign workers to tasks', [], 403);
      }
    }

    const parseResult = assignWorkersSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const id = parseInt(req.params.id, 10);
      const updated = await this.taskService.assignWorkersToTask(id, parseResult.data.employee_ids);
      await AuditService.log({
        user_id: req.user?.employee_id || (req.user as any)?.id,
        module: 'tasks',
        action: 'ASSIGN_WORKERS',
        description: `Assigned workers to task #${id}`,
        record_id: id,
        ip_address: req.ip
      });
      return sendSuccess(res, 'Workers assigned successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to assign workers', [], 400);
    }
  };

  updateStatus = async (req: AuthenticatedRequest, res: Response) => {
    const parseResult = updateTaskStatusSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const id = parseInt(req.params.id, 10);
      if (req.user) {
        const roleName = String(req.user.role_name || '');
        const roleId = req.user.role_id;
        const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
        const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
        const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
        const isEmp = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;

        if (isEmp) {
          const allAllowed = await this.taskService.getTasks(undefined, req.user.employee_id, undefined, undefined);
          if (!allAllowed.some(t => t.task_id === id)) {
            return sendError(res, 'Forbidden: You are not assigned to this task', [], 403);
          }
        } else if (isMgr) {
          const allAllowed = await this.taskService.getTasks(undefined, undefined, undefined, req.user.employee_id);
          if (!allAllowed.some(t => t.task_id === id)) {
            return sendError(res, 'Forbidden: You do not manage the project for this task', [], 403);
          }
        }
      }

      const updated = await this.taskService.updateTaskStatus(id, parseResult.data.status);
      await AuditService.log({
        user_id: req.user?.employee_id || (req.user as any)?.id,
        module: 'tasks',
        action: 'UPDATE_TASK_STATUS',
        description: `Updated status of task #${id} to ${parseResult.data.status}`,
        record_id: id,
        ip_address: req.ip
      });
      return sendSuccess(res, 'Task status updated successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update task status', [], 400);
    }
  };

  delete = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (req.user) {
        const roleName = String(req.user.role_name || '');
        const roleId = req.user.role_id;
        const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
        const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
        if (!isAdm) {
          return sendError(res, 'Forbidden: Only administrators can delete tasks', [], 403);
        }
      }

      const id = parseInt(req.params.id, 10);
      const deletedBy = req.user?.employee_id || (req as any).user.userId || (req as any).user.id;
      const success = await this.taskService.deleteTask(id, deletedBy);
      if (success) {
        await AuditService.log({
          user_id: deletedBy,
          module: 'tasks',
          action: 'DELETE_TASK',
          description: `Deleted task #${id}`,
          record_id: id,
          ip_address: req.ip
        });
        res.json({ success: true, message: 'Task deleted successfully' });
      } else {
        res.status(404).json({ success: false, message: 'Task not found' });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
  };
}
