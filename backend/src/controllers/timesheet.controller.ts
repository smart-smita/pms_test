import { Request, Response } from 'express';
import { TimesheetService } from '../services/timesheet.service';
import { sendSuccess, sendError } from '../utils/apiResponse';

export class TimesheetController {
  private timesheetService = new TimesheetService();

  getAll = async (req: Request, res: Response) => {
    try {
      const { project_id, wbs_id, task_id, employee_id, start_date, end_date } = req.query;
      const user = (req as any).user;
      let empId = employee_id ? parseInt(employee_id as string, 10) : undefined;
      let managerId = undefined;

      if (user) {
        if (user.role_name === 'Employee') {
          empId = user.employee_id || user.id;
        } else if (user.role_name === 'Manager') {
          managerId = user.employee_id || user.id;
        }
      }

      const list = await this.timesheetService.getTimesheets(
        project_id ? parseInt(project_id as string, 10) : undefined,
        wbs_id ? parseInt(wbs_id as string, 10) : undefined,
        task_id ? parseInt(task_id as string, 10) : undefined,
        empId,
        start_date as string,
        end_date as string,
        managerId
      );
      return sendSuccess(res, 'Timesheets retrieved successfully', list);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve timesheets', [], 500);
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const ts = await this.timesheetService.getTimesheetById(id);
      return sendSuccess(res, 'Timesheet entry retrieved successfully', ts);
    } catch (error: any) {
      return sendError(res, error.message || 'Timesheet entry not found', [], 404);
    }
  };

  getTaskHistory = async (req: Request, res: Response) => {
    try {
      const taskId = parseInt(req.params.taskId, 10);
      const user = (req as any).user;
      const history = await this.timesheetService.getTaskLogHistory(taskId, user);
      return sendSuccess(res, 'Task log history retrieved successfully', history);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve task log history', [], 400);
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const payload = { ...req.body };

      // Multi-employee batch logging support (same task, same time -> hours & cost apply ONCE across the group)
      if (Array.isArray(payload.employee_ids) && payload.employee_ids.length > 0) {
        const empIds = Array.from(new Set(payload.employee_ids.map(Number).filter((n: number) => n > 0)));
        const count = empIds.length;
        const totalHours = Number(payload.working_hours || 0);
        const hasExplicitCost = payload.cost !== undefined && payload.cost !== null && payload.cost !== '' && !isNaN(Number(payload.cost));
        const totalCost = hasExplicitCost ? Number(payload.cost) : null;

        const baseHours = count > 1 ? Math.floor((totalHours / count) * 100) / 100 : totalHours;
        const remHours = count > 1 ? Math.round((totalHours - baseHours * count) * 100) / 100 : 0;

        const baseCost = totalCost !== null ? (count > 1 ? Math.floor((totalCost / count) * 100) / 100 : totalCost) : null;
        const remCost = totalCost !== null && count > 1 ? Math.round((totalCost - (baseCost as number) * count) * 100) / 100 : 0;

        const results = [];
        for (let idx = 0; idx < empIds.length; idx++) {
          const empId = empIds[idx];
          const empHours = idx === 0 ? Math.round((baseHours + remHours) * 100) / 100 : baseHours;
          const empCost = baseCost !== null
            ? (idx === 0 ? Math.round((baseCost + remCost) * 100) / 100 : baseCost)
            : undefined;
          const itemPayload = {
            ...payload,
            employee_id: empId,
            working_hours: empHours,
            cost: empCost,
          };
          delete itemPayload.employee_ids;
          const newTs = await this.timesheetService.createTimesheet(itemPayload);
          results.push(newTs);
        }
        return sendSuccess(res, `Timesheets logged successfully for ${results.length} employee(s)`, results, 201);
      }

      if (!payload.employee_id && user) {
        payload.employee_id = user.employee_id || user.id;
      }

      const newTs = await this.timesheetService.createTimesheet(payload);
      return sendSuccess(res, 'Timesheet logged successfully', newTs, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to log timesheet', [], 400);
    }
  };

  unifiedLog = async (req: Request, res: Response) => {
    try {
      const result = await this.timesheetService.createUnifiedLog(req.body);
      return sendSuccess(res, 'Unified log created successfully', result, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to log unified work', [], 400);
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const updated = await this.timesheetService.updateTimesheet(id, req.body);
      return sendSuccess(res, 'Timesheet updated successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update timesheet', [], 400);
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      await this.timesheetService.deleteTimesheet(id);
      return sendSuccess(res, 'Timesheet deleted successfully');
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to delete timesheet', [], 400);
    }
  };
}
