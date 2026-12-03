import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { TerminologyService } from '../services/terminology.service';

export class TerminologyController {
  static async getResolved(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = await TerminologyService.getAllResolved();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async updateTerminology(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const key = decodeURIComponent(req.params.key);
      const updated = await TerminologyService.updateTerminology(key, req.body, {
        employee_id: req.user?.employee_id,
        name: (req.user as any)?.name || req.user?.email,
      });
      if (!updated) return res.status(404).json({ success: false, message: 'Terminology key not found' });
      res.json({ success: true, message: 'Terminology updated across application', data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async resetTerminology(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const key = decodeURIComponent(req.params.key);
      const reset = await TerminologyService.resetTerminology(key, {
        employee_id: req.user?.employee_id,
        name: (req.user as any)?.name || req.user?.email,
      });
      if (!reset) return res.status(404).json({ success: false, message: 'Terminology key not found' });
      res.json({ success: true, message: 'Terminology reset to default', data: reset });
    } catch (err) {
      next(err);
    }
  }

  static async resetAll(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      await TerminologyService.resetAll({
        employee_id: req.user?.employee_id,
        name: (req.user as any)?.name || req.user?.email,
      });
      res.json({ success: true, message: 'All terminology & phrases reset to system defaults' });
    } catch (err) {
      next(err);
    }
  }

  static async updatePhrase(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const key = decodeURIComponent(req.params.key);
      const updated = await TerminologyService.updatePhrase(key, req.body, {
        employee_id: req.user?.employee_id,
        name: (req.user as any)?.name || req.user?.email,
      });
      if (!updated) return res.status(404).json({ success: false, message: 'Phrase key not found' });
      res.json({ success: true, message: 'Phrase updated', data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async resetPhrase(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const key = decodeURIComponent(req.params.key);
      const reset = await TerminologyService.resetPhrase(key, {
        employee_id: req.user?.employee_id,
        name: (req.user as any)?.name || req.user?.email,
      });
      if (!reset) return res.status(404).json({ success: false, message: 'Phrase key not found' });
      res.json({ success: true, message: 'Phrase reset to default', data: reset });
    } catch (err) {
      next(err);
    }
  }

  static async getHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const limit = req.query.limit ? Number(req.query.limit) : 100;
      const rows = await TerminologyService.getHistory(limit);
      res.json({ success: true, data: rows });
    } catch (err) {
      next(err);
    }
  }

  static async exportConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const resolved = await TerminologyService.getAllResolved();
      res.json({
        success: true,
        data: {
          exported_at: new Date().toISOString(),
          terms: resolved.terms.map((t) => ({
            terminology_key: t.terminology_key,
            module: t.module,
            default_label: t.default_label,
            custom_label: t.custom_label,
            singular_label: t.singular_label,
            plural_label: t.plural_label,
          })),
          phrases: resolved.phrases.map((p) => ({
            phrase_key: p.phrase_key,
            module: p.module,
            default_phrase: p.default_phrase,
            custom_phrase: p.custom_phrase,
          })),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async importConfig(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.body || (!Array.isArray(req.body.terms) && !Array.isArray(req.body.phrases))) {
        return res.status(400).json({ success: false, message: 'Invalid terminology configuration JSON' });
      }
      const result = await TerminologyService.importConfig(req.body, {
        employee_id: req.user?.employee_id,
        name: (req.user as any)?.name || req.user?.email,
      });
      res.json({ success: true, message: `Imported ${result.updatedTerms} terms and ${result.updatedPhrases} phrases`, data: result });
    } catch (err) {
      next(err);
    }
  }
}

