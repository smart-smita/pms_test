import { z } from 'zod';

export const generateVendorSlabInvoiceSchema = z.object({
  invoice_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid invoice date (YYYY-MM-DD)').optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid due date (YYYY-MM-DD)').nullable().optional(),
  tax_percentage: z.number().min(0).max(100).nullable().optional(),
  invoice_template_id: z.number().int().positive().nullable().optional(),
  survey_template_id: z.number().int().positive().nullable().optional(),
  notes: z.string().max(1000).nullable().optional(),
});

export const recordVendorPaymentSchema = z.object({
  amount: z.number().positive('Payment amount must be greater than 0'),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid payment date (YYYY-MM-DD)').optional(),
  payment_mode: z.string().min(1).max(50).optional(),
  reference_number: z.string().max(100).nullable().optional(),
  remarks: z.string().max(1000).nullable().optional(),
  attachment_url: z.string().max(500).nullable().optional(),
});

