import { roundDecimal } from './calculation.service';

export interface TaxComponentInput {
  component_id?: number;
  component_name: string;
  component_code?: string | null;
  percentage: number;
  is_compound?: boolean;
}

export interface TaxConfigInput {
  tax_id: number;
  tax_name: string;
  tax_code?: string | null;
  tax_type?: string | null;
  tax_percentage: number;
  is_inclusive?: boolean;
  is_exempt?: boolean;
  rounding_method?: 'round_half_up' | 'floor' | 'ceil';
  components?: TaxComponentInput[];
}

export interface CalculatedComponentBreakdown {
  component_name: string;
  component_code?: string | null;
  percentage: number;
  taxable_amount: number;
  tax_amount: number;
}

export interface TaxCalculationResult {
  is_exempt: boolean;
  is_inclusive: boolean;
  base_taxable_amount: number;
  total_tax_amount: number;
  gross_amount: number;
  components: CalculatedComponentBreakdown[];
}

export class TaxCalculationService {
  /**
   * Applies configurable rounding
   */
  static applyRounding(val: number, method: 'round_half_up' | 'floor' | 'ceil' = 'round_half_up', decimals: number = 2): number {
    const factor = Math.pow(10, decimals);
    if (method === 'floor') {
      return Math.floor(val * factor) / factor;
    }
    if (method === 'ceil') {
      return Math.ceil(val * factor) / factor;
    }
    return roundDecimal(val, decimals);
  }

  /**
   * Calculate taxes supporting inclusive/exclusive, compound components, exemptions, and custom rounding
   */
  static calculateTax(params: {
    amount: number;
    tax?: TaxConfigInput | null;
    isExempt?: boolean;
    decimals?: number;
  }): TaxCalculationResult {
    const decimals = params.decimals !== undefined ? params.decimals : 2;
    const isExempt = Boolean(params.isExempt || params.tax?.is_exempt);
    const tax = params.tax;

    if (!tax || isExempt || Number(tax.tax_percentage || 0) <= 0) {
      const amt = roundDecimal(params.amount || 0, decimals);
      return {
        is_exempt: isExempt,
        is_inclusive: Boolean(tax?.is_inclusive),
        base_taxable_amount: amt,
        total_tax_amount: 0,
        gross_amount: amt,
        components: [],
      };
    }

    const isInclusive = Boolean(tax.is_inclusive);
    const roundingMethod = tax.rounding_method || 'round_half_up';
    const totalTaxPct = Number(tax.tax_percentage || 0);

    // Normalize components
    let components: TaxComponentInput[] = [];
    const cgstPct = Number((tax as any).cgst_percentage || 0);
    const sgstPct = Number((tax as any).sgst_percentage || 0);
    const taxNameUpper = (tax.tax_name || '').toUpperCase();

    if (tax.components && tax.components.length > 0) {
      components = tax.components;
    } else if (cgstPct > 0 && sgstPct === 0) {
      // Explicit CGST only
      components = [
        { component_name: tax.tax_name || 'Central GST', component_code: 'CGST', percentage: cgstPct || totalTaxPct },
      ];
    } else if (sgstPct > 0 && cgstPct === 0) {
      // Explicit SGST only
      components = [
        { component_name: tax.tax_name || 'State GST', component_code: 'SGST', percentage: sgstPct || totalTaxPct },
      ];
    } else if (cgstPct > 0 && sgstPct > 0) {
      // Explicit dual split
      components = [
        { component_name: 'Central GST', component_code: 'CGST', percentage: cgstPct },
        { component_name: 'State GST', component_code: 'SGST', percentage: sgstPct },
      ];
    } else if (taxNameUpper.includes('CGST') && !taxNameUpper.includes('SGST')) {
      // Name explicitly indicates CGST only
      components = [
        { component_name: tax.tax_name || 'Central GST', component_code: 'CGST', percentage: totalTaxPct },
      ];
    } else if (taxNameUpper.includes('SGST') && !taxNameUpper.includes('CGST')) {
      // Name explicitly indicates SGST only
      components = [
        { component_name: tax.tax_name || 'State GST', component_code: 'SGST', percentage: totalTaxPct },
      ];
    } else if (tax.tax_type === 'IGST') {
      components = [
        { component_name: tax.tax_name || 'Integrated GST', component_code: 'IGST', percentage: totalTaxPct },
      ];
    } else if (tax.tax_type === 'CGST_SGST' || (tax as any).is_split) {
      const half = totalTaxPct / 2;
      components = [
        { component_name: 'Central GST', component_code: 'CGST', percentage: half },
        { component_name: 'State GST', component_code: 'SGST', percentage: half },
      ];
    } else {
      components = [
        { component_name: tax.tax_name || 'Tax', component_code: tax.tax_code || 'TAX', percentage: totalTaxPct },
      ];
    }

    let baseTaxableAmount = 0;
    let totalTaxAmount = 0;
    let grossAmount = 0;
    const breakdown: CalculatedComponentBreakdown[] = [];

    if (isInclusive) {
      // Amount is inclusive of tax: Taxable = Amount / (1 + Rate / 100)
      grossAmount = roundDecimal(params.amount || 0, decimals);
      baseTaxableAmount = this.applyRounding(grossAmount / (1 + totalTaxPct / 100), roundingMethod, decimals);
      totalTaxAmount = roundDecimal(grossAmount - baseTaxableAmount, decimals);

      // Distribute tax across components proportionally
      let runningTax = 0;
      components.forEach((comp, idx) => {
        let compTax = 0;
        if (idx === components.length - 1) {
          compTax = roundDecimal(totalTaxAmount - runningTax, decimals);
        } else {
          compTax = this.applyRounding((baseTaxableAmount * comp.percentage) / 100, roundingMethod, decimals);
          runningTax = roundDecimal(runningTax + compTax, decimals);
        }
        breakdown.push({
          component_name: comp.component_name,
          component_code: comp.component_code || null,
          percentage: comp.percentage,
          taxable_amount: baseTaxableAmount,
          tax_amount: compTax,
        });
      });
    } else {
      // Exclusive tax: Taxable = Amount, Gross = Taxable + Tax
      baseTaxableAmount = roundDecimal(params.amount || 0, decimals);
      let currentTaxable = baseTaxableAmount;

      for (const comp of components) {
        const targetTaxable = comp.is_compound ? currentTaxable : baseTaxableAmount;
        const compTax = this.applyRounding((targetTaxable * comp.percentage) / 100, roundingMethod, decimals);
        breakdown.push({
          component_name: comp.component_name,
          component_code: comp.component_code || null,
          percentage: comp.percentage,
          taxable_amount: targetTaxable,
          tax_amount: compTax,
        });
        totalTaxAmount = roundDecimal(totalTaxAmount + compTax, decimals);
        if (comp.is_compound) {
          currentTaxable = roundDecimal(currentTaxable + compTax, decimals);
        }
      }

      grossAmount = roundDecimal(baseTaxableAmount + totalTaxAmount, decimals);
    }

    return {
      is_exempt: false,
      is_inclusive: isInclusive,
      base_taxable_amount: baseTaxableAmount,
      total_tax_amount: totalTaxAmount,
      gross_amount: grossAmount,
      components: breakdown,
    };
  }
}

