import { z } from 'zod';

export const labourCategorySchema = z.object({
  category_code: z.string().max(50).nullable().optional(),
  category_name: z.string().min(1, 'Category name is required').max(120),
  description: z.string().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

export const labourSkillSchema = z.object({
  skill_code: z.string().max(50).nullable().optional(),
  skill_name: z.string().min(1, 'Skill name is required').max(120),
  category_id: z.number().int().positive().nullable().optional(),
  description: z.string().max(500).nullable().optional(),
  is_active: z.boolean().optional(),
});

export const labourRateSchema = z.object({
  country_id: z.number().int().positive().nullable().optional(),
  currency_id: z.number().int().positive().nullable().optional(),
  category_id: z.number().int().positive().nullable().optional(),
  skill_id: z.number().int().positive().nullable().optional(),
  unit_id: z.number().int().positive().nullable().optional(),
  unit_name: z.string().max(40).nullable().optional(),
  standard_rate: z.number().min(0, 'Standard rate cannot be negative'),
  overtime_rate: z.number().min(0).optional(),
  effective_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  tax_applicable: z.boolean().optional(),
  tax_id: z.number().int().positive().nullable().optional(),
  is_active: z.boolean().optional(),
});

