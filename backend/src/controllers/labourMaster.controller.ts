import { Request, Response, NextFunction } from 'express';
import { LabourMasterRepository } from '../repositories/labourMaster.repository';
import { labourCategorySchema, labourSkillSchema, labourRateSchema } from '../validators/labourMaster.validator';

export class LabourMasterController {
  // Categories
  static async getCategories(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await LabourMasterRepository.getCategories(req.query.active === 'true');
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async createCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = labourCategorySchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      const data = await LabourMasterRepository.createCategory(parsed.data);
      return res.status(201).json({ success: true, message: 'Labour category created', data });
    } catch (err) {
      next(err);
    }
  }

  static async updateCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const parsed = labourCategorySchema.partial().safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      const data = await LabourMasterRepository.updateCategory(id, parsed.data);
      return res.json({ success: true, message: 'Labour category updated', data });
    } catch (err) {
      next(err);
    }
  }

  static async deleteCategory(req: Request, res: Response, next: NextFunction) {
    try {
      await LabourMasterRepository.deleteCategory(Number(req.params.id));
      return res.json({ success: true, message: 'Labour category deleted' });
    } catch (err) {
      next(err);
    }
  }

  // Skills
  static async getSkills(req: Request, res: Response, next: NextFunction) {
    try {
      const catId = req.query.category_id ? Number(req.query.category_id) : undefined;
      const data = await LabourMasterRepository.getSkills(catId, req.query.active === 'true');
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async createSkill(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = labourSkillSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      const data = await LabourMasterRepository.createSkill(parsed.data);
      return res.status(201).json({ success: true, message: 'Labour skill created', data });
    } catch (err) {
      next(err);
    }
  }

  static async updateSkill(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const parsed = labourSkillSchema.partial().safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      const data = await LabourMasterRepository.updateSkill(id, parsed.data);
      return res.json({ success: true, message: 'Labour skill updated', data });
    } catch (err) {
      next(err);
    }
  }

  static async deleteSkill(req: Request, res: Response, next: NextFunction) {
    try {
      await LabourMasterRepository.deleteSkill(Number(req.params.id));
      return res.json({ success: true, message: 'Labour skill deleted' });
    } catch (err) {
      next(err);
    }
  }

  // Rates
  static async getRates(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await LabourMasterRepository.getRates({
        country_id: req.query.country_id ? Number(req.query.country_id) : undefined,
        currency_id: req.query.currency_id ? Number(req.query.currency_id) : undefined,
        category_id: req.query.category_id ? Number(req.query.category_id) : undefined,
        skill_id: req.query.skill_id ? Number(req.query.skill_id) : undefined,
        activeOnly: req.query.active === 'true',
      });
      return res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async createRate(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = labourRateSchema.safeParse({
        ...req.body,
        standard_rate: req.body?.standard_rate !== undefined ? Number(req.body.standard_rate) : undefined,
        overtime_rate: req.body?.overtime_rate !== undefined ? Number(req.body.overtime_rate) : undefined,
      });
      if (!parsed.success) return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      const data = await LabourMasterRepository.createRate(parsed.data);
      return res.status(201).json({ success: true, message: 'Labour rate created', data });
    } catch (err) {
      next(err);
    }
  }

  static async updateRate(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const parsed = labourRateSchema.partial().safeParse({
        ...req.body,
        standard_rate: req.body?.standard_rate !== undefined ? Number(req.body.standard_rate) : undefined,
        overtime_rate: req.body?.overtime_rate !== undefined ? Number(req.body.overtime_rate) : undefined,
      });
      if (!parsed.success) return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      const data = await LabourMasterRepository.updateRate(id, parsed.data);
      return res.json({ success: true, message: 'Labour rate updated', data });
    } catch (err) {
      next(err);
    }
  }

  static async deleteRate(req: Request, res: Response, next: NextFunction) {
    try {
      await LabourMasterRepository.deleteRate(Number(req.params.id));
      return res.json({ success: true, message: 'Labour rate deleted' });
    } catch (err) {
      next(err);
    }
  }
}

