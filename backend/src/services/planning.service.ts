import { Response } from 'express';
import { PlanningRepository } from '../repositories/planning.repository';
import { QuotationRepository } from '../repositories/quotation.repository';
import { ScheduleService } from './schedule.service';
import { generateQuotationPDF } from '../utils/pdfGenerator';
import { dbPool } from '../config/db';

export class PlanningService {
  static async getAll(filters: { status?: string; customer_id?: number; quotation_id?: number; company_id?: number } = {}) {
    return PlanningRepository.getAll(filters);
  }

  static async getById(id: number) {
    return PlanningRepository.getById(id);
  }

  static async createFromQuotation(quotationId: number, userId?: number, ipAddress?: string) {
    return PlanningRepository.createFromQuotation(quotationId, userId, ipAddress);
  }

  static async saveDraft(id: number, data: any, userId?: number, ipAddress?: string) {
    return PlanningRepository.saveDraft(id, data, userId, ipAddress);
  }

  static async validatePlanning(id: number) {
    return PlanningRepository.validatePlanning(id);
  }

  static async submitPlanning(id: number, userId?: number, ipAddress?: string) {
    return PlanningRepository.submitPlanning(id, userId, ipAddress);
  }

  static async approvePlanning(id: number, userId?: number, ipAddress?: string) {
    return PlanningRepository.approvePlanning(id, userId, ipAddress);
  }

  static async rejectPlanning(id: number, reason: string, userId?: number, ipAddress?: string) {
    return PlanningRepository.rejectPlanning(id, reason, userId, ipAddress);
  }

  static async calculateSchedule(id: number) {
    await ScheduleService.calculatePlanningSchedule(id);
    return PlanningRepository.getById(id);
  }

  static async applyQuotationChanges(id: number, userId?: number, ipAddress?: string) {
    return PlanningRepository.applyQuotationChanges(id, userId, ipAddress);
  }

  static async generatePdf(id: number, res: Response, templateId?: number) {
    const planning: any = await PlanningRepository.getById(id);
    if (!planning) throw new Error(`Planning with ID ${id} not found`);

    const quotation: any = planning.quotation_id
      ? await QuotationRepository.getById(planning.quotation_id)
      : null;

    const merged: any = quotation
      ? { ...quotation }
      : {
          quotation_id: planning.quotation_id || planning.id,
          quotation_code: planning.quotation_code || `PLN-${planning.id}`,
          quotation_date: planning.created_at || new Date().toISOString(),
          quotation_type: planning.quotation_type || 'discipline',
          customer_id: planning.customer_id,
          customer_name: planning.customer_name,
          customer_code: planning.customer_code,
          project_name: planning.project_name || planning.new_project_name,
          currency_code: planning.currency_code || 'AED',
          currency_symbol: planning.currency_symbol || 'AED',
          status: planning.status || 'draft',
        };

    // Overlay updated planning details
    if (planning.start_date) merged.start_date = planning.start_date;
    if (planning.end_date) merged.end_date = planning.end_date;
    if (planning.terms_conditions) merged.terms_conditions = planning.terms_conditions;
    if (planning.project_name || planning.new_project_name) {
      merged.project_name = planning.project_name || planning.new_project_name;
    }

    const tasksByWbs = new Map<number, any[]>();
    for (const t of planning.tasks || []) {
      const wid = Number(t.planning_wbs_id);
      if (!tasksByWbs.has(wid)) tasksByWbs.set(wid, []);
      tasksByWbs.get(wid)!.push({
        ...t,
        target_date: t.end_date,
        estimated_hours: t.planned_hours,
      });
    }

    if (Array.isArray(planning.wbs) && planning.wbs.length > 0) {
      merged.disciplines = planning.wbs.map((w: any) => ({
        id: w.quotation_discipline_id || w.id,
        discipline_name: w.wbs_name,
        wbs_code: w.wbs_code,
        wbs_type: w.wbs_type || 'discipline',
        description: w.description || '',
        unit: w.unit || 'Nos',
        quantity: Number(w.planned_quantity || 1),
        rate: Number(w.rate || 0),
        amount: Number(w.budget_amount || 0),
        start_date: w.start_date,
        end_date: w.end_date,
        labour_hours: Number(w.planned_hours || 0),
        labour_cost: Number(w.planned_labour_cost || 0),
        material_cost: Number(w.planned_material_cost || 0),
        tasks: tasksByWbs.get(Number(w.id)) || [],
      }));

      const newSubtotal = merged.disciplines.reduce((sum: number, d: any) => sum + Number(d.amount || 0), 0);
      if (newSubtotal > 0) {
        merged.subtotal_amount = newSubtotal;
        const discount = Number(merged.discount_amount || 0);
        const tax = Number(merged.tax_amount || 0);
        merged.total_amount = Math.max(0, newSubtotal - discount + tax);
      }
    }

    if (Array.isArray(planning.payment_slabs) && planning.payment_slabs.length > 0) {
      merged.payment_slabs = planning.payment_slabs;
    }
    if (Array.isArray(planning.terms_snapshots) && planning.terms_snapshots.length > 0) {
      merged.terms_snapshots = planning.terms_snapshots;
    }

    if (templateId) {
      const [tplRows]: any = await dbPool.query(`SELECT * FROM quotation_format_templates WHERE id = ?`, [templateId]);
      if (tplRows.length > 0) {
        merged.format_template_id = tplRows[0].id;
        merged.format_template_name = tplRows[0].template_name;
        merged.template_snapshot = tplRows[0];
      }
    }

    return generateQuotationPDF(merged, res);
  }
}
