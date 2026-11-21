import { QuotationFormatTemplateController } from '../controllers/quotationFormatTemplate.controller';
import { QuotationRepository } from '../repositories/quotation.repository';
import { SettingService } from '../services/setting.service';
import { dbPool } from '../config/db';

async function runIsolationTests() {
  console.log('================================================================');
  console.log('🧪 VERIFYING MODULE-WISE QUOTATION FORMAT TEMPLATE ISOLATION');
  console.log('================================================================\n');

  const controller = new QuotationFormatTemplateController();

  // Test 1: Module Context Header / Query Parameter Rejection in Controller
  console.log('--- Test 1: Controller Context Validation ---');
  let rejectedCount = 0;

  const mockRes = (testName: string) => {
    return {
      status: (code: number) => ({
        json: (payload: any) => {
          if (code === 403) {
            console.log(`✅ PASS: [${testName}] correctly rejected with HTTP 403 Forbidden: ${payload.message}`);
            rejectedCount++;
          } else {
            console.log(`❌ FAIL: [${testName}] returned unexpected HTTP status: ${code}`);
          }
        }
      }),
      json: (payload: any) => {
        console.log(`❌ FAIL: [${testName}] returned HTTP 200 when 403 was expected!`);
      }
    } as any;
  };

  // 1a. Labour context header
  await controller.getAll({ headers: { 'x-module-context': 'labour' }, query: {} } as any, mockRes('Labour Header'));

  // 1b. Materials context header
  await controller.getAll({ headers: { 'x-module-context': 'materials' }, query: {} } as any, mockRes('Materials Header'));

  // 1c. Labour query param
  await controller.getAll({ headers: {}, query: { module_context: 'labour' } } as any, mockRes('Labour Query Param'));

  // 1d. Materials query param
  await controller.getAll({ headers: {}, query: { module_context: 'materials' } } as any, mockRes('Materials Query Param'));

  if (rejectedCount !== 4) {
    throw new Error(`Expected 4 rejections, got ${rejectedCount}`);
  }

  // Test 2: Quotation Repository format_template_id scrubbing for Labour/Materials
  console.log('\n--- Test 2: Quotation Repository format_template_id Scrubbing ---');
  await dbPool.query("DELETE FROM quotations WHERE quotation_code LIKE 'TEST-%'");
  // Clean up any test quotations
  const [projRows]: any = await dbPool.query('SELECT project_id FROM projects LIMIT 1');
  const [custRows]: any = await dbPool.query('SELECT customer_id FROM customers LIMIT 1');
  const [tplRows]: any = await dbPool.query('SELECT id FROM quotation_format_templates LIMIT 1');

  if (projRows.length > 0 && custRows.length > 0 && tplRows.length > 0) {
    const testProjectId = projRows[0].project_id;
    const testCustomerId = custRows[0].customer_id;
    const testTemplateId = tplRows[0].id;

    const timestamp = Date.now();
    // Create a Labour quotation with format_template_id passed
    const savedLabourQuote = await QuotationRepository.create({
      quotation_code: `TEST-LAB-${timestamp}`,
      customer_id: testCustomerId,
      project_id: testProjectId,
      quotation_date: '2026-11-20',
      quotation_type: 'labour',
      format_template_id: testTemplateId,
      subtotal_amount: 10000,
      total_amount: 10000,
    } as any, []);

    if (savedLabourQuote.format_template_id === null) {
      console.log('✅ PASS: Labour quotation format_template_id was scrubbed to null.');
    } else {
      throw new Error(`❌ FAIL: Labour quotation retained format_template_id: ${savedLabourQuote.format_template_id}`);
    }

    // Create a Materials quotation with format_template_id passed
    const savedMatQuote = await QuotationRepository.create({
      quotation_code: `TEST-MAT-${timestamp}`,
      customer_id: testCustomerId,
      project_id: testProjectId,
      quotation_date: '2026-11-20',
      quotation_type: 'materials',
      format_template_id: testTemplateId,
      subtotal_amount: 15000,
      total_amount: 15000,
    } as any, []);

    if (savedMatQuote.format_template_id === null) {
      console.log('✅ PASS: Materials quotation format_template_id was scrubbed to null.');
    } else {
      throw new Error(`❌ FAIL: Materials quotation retained format_template_id: ${savedMatQuote.format_template_id}`);
    }

    // Create a Discipline quotation with format_template_id passed
    const savedDiscQuote = await QuotationRepository.create({
      quotation_code: `TEST-DISC-${timestamp}`,
      customer_id: testCustomerId,
      project_id: testProjectId,
      quotation_date: '2026-11-20',
      quotation_type: 'discipline',
      format_template_id: testTemplateId,
      subtotal_amount: 50000,
      total_amount: 50000,
    } as any, []);

    if (savedDiscQuote.format_template_id === testTemplateId) {
      console.log(`✅ PASS: Discipline quotation preserved format_template_id: ${testTemplateId}.`);
    } else {
      throw new Error(`❌ FAIL: Discipline quotation format_template_id mismatch: expected ${testTemplateId}, got ${savedDiscQuote.format_template_id}`);
    }

    // Clean up created test quotations
    await dbPool.query('DELETE FROM quotations WHERE quotation_id IN (?, ?, ?)', [
      savedLabourQuote.quotation_id,
      savedMatQuote.quotation_id,
      savedDiscQuote.quotation_id
    ]);
  }

  console.log('\n================================================================');
  console.log('🎉 ALL QUOTATION TEMPLATE ISOLATION TESTS PASSED SUCCESSFULLY!');
  console.log('================================================================');

  process.exit(0);
}

runIsolationTests().catch((err) => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
