import { Request, Response } from 'express';
import { WbsService } from '../services/wbs.service';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { AuthenticatedRequest } from '../types';

export class WbsController {
  private wbsService = new WbsService();

  getMasterList = async (req: Request, res: Response) => {
    try {
      const list = await this.wbsService.getMasterWbsList();
      return sendSuccess(res, 'WBS Master List retrieved successfully', list);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch WBS master list', [], 500);
    }
  };

  getProjectTypeWiseWbs = async (req: Request, res: Response) => {
    try {
      const projectTypeId = req.query.project_type_id ? Number(req.query.project_type_id) : undefined;
      const data = await this.wbsService.getProjectTypeWiseWbsList(projectTypeId);
      return sendSuccess(res, 'Project Type wise WBS list retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch project type wise WBS list', [], 500);
    }
  };

  getProjectWbs = async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const wbsType = req.query.wbs_type as string | undefined;
      const allocations = await this.wbsService.getProjectWbsAllocations(projectId, wbsType);
      return sendSuccess(res, 'Project WBS allocations retrieved', allocations);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch project WBS', [], 500);
    }
  };

  addProjectWbs = async (req: Request, res: Response) => {
    try {
      const rawProjectId = req.body.project_id || req.params.projectId;
      const {
        wbs_id, wbs_code, wbs_name, wbs_type, unit, planned_quantity, rate,
        start_date, end_date, total_hours, actual_start_date, actual_end_date, actual_hours,
        budget_amount, planned_labour_cost, planned_material_cost, note
      } = req.body;
      if (!rawProjectId || (!wbs_id && !wbs_name)) {
        return sendError(res, 'project_id and wbs_id or wbs_name are required', [], 400);
      }
      const newAllocation = await this.wbsService.addProjectWbsAllocation({
        project_id: Number(rawProjectId),
        wbs_id: wbs_id ? Number(wbs_id) : undefined,
        wbs_code,
        wbs_name,
        wbs_type,
        unit,
        planned_quantity: planned_quantity ? Number(planned_quantity) : undefined,
        rate: rate ? Number(rate) : undefined,
        start_date,
        end_date,
        total_hours: total_hours ? Number(total_hours) : 0,
        actual_start_date,
        actual_end_date,
        actual_hours: actual_hours ? Number(actual_hours) : 0,
        budget_amount: budget_amount ? Number(budget_amount) : undefined,
        planned_labour_cost: planned_labour_cost ? Number(planned_labour_cost) : undefined,
        planned_material_cost: planned_material_cost ? Number(planned_material_cost) : undefined,
        note,
      });
      return sendSuccess(res, 'Project WBS discipline allocated successfully', newAllocation, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to allocate project WBS', [], 400);
    }
  };

  updateProjectWbs = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      await this.wbsService.updateProjectWbsAllocation(id, req.body);
      return sendSuccess(res, 'Project WBS allocation updated successfully');
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update project WBS', [], 400);
    }
  };

  getDependencies = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const deps = await this.wbsService.checkWbsDependencies(id);
      return sendSuccess(res, 'Dependencies retrieved', deps);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to check dependencies', [], 500);
    }
  };

  deleteProjectWbs = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      const force = req.query.force === 'true';
      await this.wbsService.deleteProjectWbsAllocation(id, user?.id || 1, force);
      return sendSuccess(res, 'Project WBS discipline removed successfully');
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to remove project WBS discipline', [], 400);
    }
  };

  cascadeSchedule = async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId || req.body.project_id, 10);
      if (!projectId) {
        return sendError(res, 'Valid project_id is required', [], 400);
      }
      const { sourceWbsId, delayDays } = req.body;
      const result = await this.wbsService.cascadeSchedule(projectId, {
        sourceWbsId: sourceWbsId ? Number(sourceWbsId) : undefined,
        delayDays: delayDays ? Number(delayDays) : undefined,
      });
      return sendSuccess(res, `Sequential schedule aligned successfully (${result.affectedCount} WBS item(s) adjusted)`, result);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to cascade WBS schedule', [], 400);
    }
  };
}
