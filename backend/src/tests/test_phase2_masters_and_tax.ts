import assert from 'assert';
import { TaxCalculationService } from '../services/taxCalculation.service';
import { numberToWords, numberToIndianWords } from '../utils/numberToWords';
import { NumberSeriesService } from '../services/numberSeries.service';
import { dbPool } from '../config/db';

async function runPhase2Tests() {
  console.log('=== Running Phase 2: Global Masters, Tax Engine & Numbering Tests ===\n');

  // 1. TaxCalculationService Tests
  console.log('--- 1. Testing TaxCalculationService ---');

  // 1.1 Exclusive Tax with CGST/SGST split
  const exclResult = TaxCalculationService.calculateTax({
    amount: 1000,
    tax: {
      tax_id: 1,
      tax_name: 'GST 18%',
      tax_percentage: 18,
      tax_type: 'CGST_SGST',
      is_inclusive: false,
    },
  });
  console.log('Exclusive 18% GST on 1000:', exclResult);
  assert.strictEqual(exclResult.base_taxable_amount, 1000);
  assert.strictEqual(exclResult.total_tax_amount, 180);
  assert.strictEqual(exclResult.gross_amount, 1180);
  assert.strictEqual(exclResult.components.length, 2);
  assert.strictEqual(exclResult.components[0].tax_amount, 90);
  assert.strictEqual(exclResult.components[1].tax_amount, 90);
  console.log('✅ Exclusive split tax test passed.');

  // 1.2 Inclusive Tax
  const inclResult = TaxCalculationService.calculateTax({
    amount: 1180,
    tax: {
      tax_id: 1,
      tax_name: 'GST 18% Inclusive',
      tax_percentage: 18,
      is_inclusive: true,
      components: [
        { component_name: 'Central GST', percentage: 9 },
        { component_name: 'State GST', percentage: 9 },
      ],
    },
  });
  console.log('Inclusive 18% GST on 1180:', inclResult);
  assert.strictEqual(inclResult.gross_amount, 1180);
  assert.strictEqual(inclResult.base_taxable_amount, 1000);
  assert.strictEqual(inclResult.total_tax_amount, 180);
  console.log('✅ Inclusive tax test passed.');

  // 1.3 Tax Exemption
  const exemptResult = TaxCalculationService.calculateTax({
    amount: 5000,
    tax: {
      tax_id: 1,
      tax_name: 'VAT 15%',
      tax_percentage: 15,
    },
    isExempt: true,
  });
  assert.strictEqual(exemptResult.is_exempt, true);
  assert.strictEqual(exemptResult.total_tax_amount, 0);
  assert.strictEqual(exemptResult.gross_amount, 5000);
  console.log('✅ Tax exemption test passed.');

  // 1.4 Configurable Rounding Methods
  const roundHalfUp = TaxCalculationService.applyRounding(10.555, 'round_half_up', 2);
  const roundFloor = TaxCalculationService.applyRounding(10.555, 'floor', 2);
  const roundCeil = TaxCalculationService.applyRounding(10.551, 'ceil', 2);
  assert.strictEqual(roundHalfUp, 10.56);
  assert.strictEqual(roundFloor, 10.55);
  assert.strictEqual(roundCeil, 10.56);
  console.log('✅ Configurable rounding test passed.');

  // 2. Number to Words Tests (Locale & Currency Aware)
  console.log('\n--- 2. Testing Locale/Currency-Aware Number to Words ---');

  // 2.1 Indian Lakhs & Crores
  const inrWords = numberToIndianWords(1250000.50);
  console.log('1250000.50 INR:', inrWords);
  assert(inrWords.includes('Twelve Lakh Fifty Thousand'), 'Should contain Twelve Lakh Fifty Thousand');
  assert(inrWords.includes('Fifty Paise'), 'Should contain Fifty Paise');
  console.log('✅ Indian words format passed.');

  // 2.2 International Millions & Billions in USD
  const usdWords = numberToWords(1250000.75, 'USD');
  console.log('1250000.75 USD:', usdWords);
  assert(usdWords.includes('One Million Two Hundred and Fifty Thousand'), 'Should contain One Million Two Hundred and Fifty Thousand');
  assert(usdWords.includes('Seventy Five Cents'), 'Should contain Seventy Five Cents');
  console.log('✅ International USD words format passed.');

  // 2.3 AED Dirhams & Fils
  const aedWords = numberToWords(4500.25, 'AED');
  console.log('4500.25 AED:', aedWords);
  assert(aedWords.includes('Four Thousand Five Hundred'), 'Should contain Four Thousand Five Hundred');
  assert(aedWords.includes('Dirhams'), 'Should mention Dirhams');
  assert(aedWords.includes('Twenty Five Fils'), 'Should mention Fils');
  console.log('✅ AED words format passed.');

  // 3. NumberSeriesService Configuration Tests
  console.log('\n--- 3. Testing NumberSeriesService ---');

  // Insert a test series with calendar year and none year
  await dbPool.query(
    `INSERT INTO number_series (series_code, prefix, next_number, padding, fiscal_year_enabled, year_type, delimiter_char, description)
     VALUES ('TEST_CAL', 'TESTCAL', 1, 3, 0, 'calendar', '/', 'Test Calendar Series')
     ON DUPLICATE KEY UPDATE year_type = 'calendar'`
  );

  const calNum = await NumberSeriesService.getNextNumber('TEST_CAL');
  console.log('Generated Calendar Number:', calNum);
  const currentYear = new Date().getFullYear().toString();
  assert(calNum.includes(`TESTCAL/${currentYear}/001`), `Should format with calendar year, got ${calNum}`);

  await dbPool.query(
    `INSERT INTO number_series (series_code, prefix, next_number, padding, fiscal_year_enabled, year_type, delimiter_char, description)
     VALUES ('TEST_NONE', 'TESTNONE', 1, 4, 0, 'none', '-', 'Test None Series')
     ON DUPLICATE KEY UPDATE year_type = 'none'`
  );

  const noneNum = await NumberSeriesService.getNextNumber('TEST_NONE');
  console.log('Generated None Year Number:', noneNum);
  assert.strictEqual(noneNum, 'TESTNONE-0001', `Should format without year: ${noneNum}`);

  console.log('✅ NumberSeriesService configurable scopes & year types passed.');

  // 4. Global Masters in Database
  console.log('\n--- 4. Checking Global Masters in Database ---');
  const [pmRows]: any = await dbPool.query(`SELECT COUNT(*) as count FROM payment_modes`);
  assert(pmRows[0].count >= 8, 'Payment modes master should contain at least 8 modes');
  console.log(`Payment modes count: ${pmRows[0].count}`);

  const [tzRows]: any = await dbPool.query(`SELECT COUNT(*) as count FROM time_zones`);
  assert(tzRows[0].count >= 10, 'Time zones master should contain at least 10 zones');
  console.log(`Time zones count: ${tzRows[0].count}`);

  const [unitRows]: any = await dbPool.query(`SELECT COUNT(*) as count FROM measurement_units WHERE system_type = 'imperial'`);
  assert(unitRows[0].count >= 5, 'Should have imperial units seeded');
  console.log(`Imperial units count: ${unitRows[0].count}`);

  console.log('\n🎉 ALL PHASE 2 TESTS PASSED SUCCESSFULLY!');
}

runPhase2Tests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Phase 2 test failed:', err);
    process.exit(1);
  });

