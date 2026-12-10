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
      const task = await this.taskService.createTask({
        ...parseResult.data,
        created_by: req.user?.employee_id || (req.user as any)?.id,
      });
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

  getActivityLogs = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const { TaskActivityService } = await import('../services/taskActivity.service');
      const logs = await TaskActivityService.getByTask(id);
      return sendSuccess(res, 'Task activity logs retrieved', logs);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch task activity logs', [], 500);
    }
  };

  addActivityLog = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const task = await this.taskService.getTaskById(id);
      const { TaskActivityService } = await import('../services/taskActivity.service');
      const logId = await TaskActivityService.log({
        task_id: id,
        project_id: task.project_id,
        action_type: req.body.action_type || 'updated',
        user_id: req.user?.employee_id || null,
        old_value: req.body.old_value,
        new_value: req.body.new_value,
        description: req.body.description,
        attachments_json: req.body.attachments_json,
      });
      return sendSuccess(res, 'Task activity logged', { id: logId }, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to log task activity', [], 400);
    }
  };

  submitProgress = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const task = await this.taskService.getTaskById(id);
      const userId = req.user?.employee_id || (req.user as any)?.id || null;
      const pct = Math.min(Math.max(Number(req.body.progress_percentage ?? task.progress_percentage ?? 0), 0), 100);
      const actualHours = req.body.actual_hours !== undefined ? Number(req.body.actual_hours) : undefined;
      const remarks = req.body.remarks || req.body.notes || null;

      const { dbPool } = await import('../config/db');
      await dbPool.query(
        `UPDATE tasks SET
           submitted_progress_percentage = ?,
           progress_approval_status = 'submitted',
           progress_submitted_by = ?,
           progress_submitted_at = NOW(),
           updated_at = NOW()
         WHERE task_id = ?`,
        [pct, userId, id]
      );

      const { TaskActivityService } = await import('../services/taskActivity.service');
      await TaskActivityService.log({
        task_id: id,
        project_id: task.project_id,
        action_type: 'progress_submitted',
        user_id: userId,
        old_value: `${task.progress_percentage || 0}% (${(task as any).progress_approval_status || 'draft'})`,
        new_value: `${pct}% (submitted for approval)`,
        description: remarks || `Submitted ${pct}% progress for manager approval`,
      });

      return sendSuccess(res, 'Task progress submitted for approval', { task_id: id, submitted_progress_percentage: pct, progress_approval_status: 'submitted' });
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to submit task progress', [], 400);
    }
  };

  approveProgress = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const task = await this.taskService.getTaskById(id);
      const userId = req.user?.employee_id || (req.user as any)?.id || null;
      const action = req.body.action === 'reject' ? 'reject' : 'approve';
      const rejectionReason = req.body.rejection_reason || req.body.remarks || null;

      const { dbPool } = await import('../config/db');
      if (action === 'approve') {
        const approvedPct = Number((task as any).submitted_progress_percentage ?? task.progress_percentage ?? 0);
        const newStatus = approvedPct >= 100 ? 'completed' : (approvedPct > 0 ? 'in-progress' : task.status);
        await dbPool.query(
          `UPDATE tasks SET
             progress_percentage = ?,
             approved_progress_percentage = ?,
             progress_approval_status = 'approved',
             progress_approved_by = ?,
             progress_approved_at = NOW(),
             progress_rejection_reason = NULL,
             status = ?,
             updated_at = NOW()
           WHERE task_id = ?`,
          [approvedPct, approvedPct, userId, newStatus, id]
        );
        const { TaskActivityService } = await import('../services/taskActivity.service');
        await TaskActivityService.log({
          task_id: id,
          project_id: task.project_id,
          action_type: 'progress_approved',
          user_id: userId,
          old_value: `${(task as any).approved_progress_percentage || 0}%`,
          new_value: `${approvedPct}% (approved)`,
          description: rejectionReason || `Approved task progress at ${approvedPct}%`,
        });
        return sendSuccess(res, 'Task progress approved', { task_id: id, approved_progress_percentage: approvedPct, progress_approval_status: 'approved' });
      } else {
        await dbPool.query(
          `UPDATE tasks SET
             progress_approval_status = 'rejected',
             progress_approved_by = ?,
             progress_approved_at = NOW(),
             progress_rejection_reason = ?,
             updated_at = NOW()
           WHERE task_id = ?`,
          [userId, rejectionReason, id]
        );
        const { TaskActivityService } = await import('../services/taskActivity.service');
        await TaskActivityService.log({
          task_id: id,
          project_id: task.project_id,
          action_type: 'progress_rejected',
          user_id: userId,
          old_value: `${(task as any).submitted_progress_percentage || 0}% (submitted)`,
          new_value: `rejected`,
          description: rejectionReason || 'Submitted task progress rejected',
        });
        return sendSuccess(res, 'Task progress rejected', { task_id: id, progress_approval_status: 'rejected' });
      }
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to review task progress', [], 400);
    }
  };

  approveTask = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const task = await this.taskService.getTaskById(id);
      const userId = req.user?.employee_id || (req.user as any)?.id;
      const { dbPool } = await import('../config/db');
      await dbPool.query(`UPDATE tasks SET approved_by = ?, approved_at = NOW() WHERE task_id = ?`, [userId || null, id]);
      const { TaskActivityService } = await import('../services/taskActivity.service');
      await TaskActivityService.log({
        task_id: id,
        project_id: task.project_id,
        action_type: 'manager_approved',
        user_id: userId,
        new_value: { approved_by: userId },
        description: req.body?.remarks || 'Task approved by manager',
      });
      return sendSuccess(res, 'Task approved', { task_id: id, approved_by: userId });
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to approve task', [], 400);
    }
  };
}
