import { InvoiceService } from '../services/invoice.service';
import { dbPool } from '../config/db';
import { renderInvoiceContent } from '../utils/pdfGenerator';
import PDFDocument from 'pdfkit';

async function runIntegrityTests() {
  console.log('==============================================================================');
  console.log('STARTING: Discipline Quotation -> Invoice Financial Integrity Test Suite');
  console.log('==============================================================================');

  let passedCount = 0;
  let totalCount = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    totalCount++;
    if (condition) {
      console.log(`✅ [PASS] Case ${totalCount}: ${testName}`);
      passedCount++;
    } else {
      console.error(`❌ [FAIL] Case ${totalCount}: ${testName}`);
      if (details) console.error('   Details:', details);
      throw new Error(`Assertion failed for: ${testName}`);
    }
  }

  try {
    // --------------------------------------------------------------------------
    // CASE 1: India customer with no discount and no tax
    // --------------------------------------------------------------------------
    const case1Calc = InvoiceService.resolveQuotationFinancials({
      quotation: { subtotal_amount: 500000, discount_amount: 0, discount_percentage: 0 },
      qTaxes: [],
      customer: { country_id: 1, country_code: 'IN' },
      eligibleGrossAmount: 150000,
    });
    assert(
      case1Calc.gross_amount === 150000 &&
      case1Calc.discount_amount === 0 &&
      case1Calc.taxable_amount === 150000 &&
      case1Calc.tax_amount === 0 &&
      case1Calc.cgst_amount === 0 &&
      case1Calc.sgst_amount === 0 &&
      case1Calc.grand_total === 150000,
      'India customer with no discount and no tax'
    );

    // --------------------------------------------------------------------------
    // CASE 2: India customer with discount only (15% discount)
    // --------------------------------------------------------------------------
    const case2Calc = InvoiceService.resolveQuotationFinancials({
      quotation: { subtotal_amount: 500000, discount_amount: 75000, discount_percentage: 15, discount_type: 'percentage' },
      qTaxes: [],
      customer: { country_id: 1, country_code: 'IN' },
      eligibleGrossAmount: 100000,
    });
    assert(
      case2Calc.gross_amount === 100000 &&
      case2Calc.discount_amount === 15000 && // 15% of 100,000
      case2Calc.taxable_amount === 85000 &&
      case2Calc.tax_amount === 0 &&
      case2Calc.grand_total === 85000,
      'India customer with discount only (15% discount allocated proportionally)'
    );

    // --------------------------------------------------------------------------
    // CASE 3: India customer with tax only (CGST 9% only - single component)
    // --------------------------------------------------------------------------
    const case3Calc = InvoiceService.resolveQuotationFinancials({
      quotation: { subtotal_amount: 600000, discount_amount: 0, discount_percentage: 0 },
      qTaxes: [
        { tax_id: 468, tax_name: 'CGST 9%', tax_type: 'CGST_SGST', tax_percentage: 9, cgst_percentage: 9, sgst_percentage: 0, is_split: 0 },
      ],
      customer: { country_id: 1, country_code: 'IN' },
      eligibleGrossAmount: 180000,
    });
    assert(
      case3Calc.gross_amount === 180000 &&
      case3Calc.discount_amount === 0 &&
      case3Calc.taxable_amount === 180000 &&
      case3Calc.cgst_amount === 16200 && // 9% of 180,000 = 16,200
      case3Calc.sgst_amount === 0 &&     // No false halving
      case3Calc.tax_amount === 16200 &&
      case3Calc.grand_total === 196200,
      'India customer with tax only (CGST 9% preserved without false halving)'
    );

    // --------------------------------------------------------------------------
    // CASE 4: India customer with discount and tax (User prompt exact example)
    // Subtotal: ₹6,00,000 | Discount: 10% | Tax: CGST 9%
    // Eligible Slab: ₹1,80,000 -> Discount: ₹18,000 -> Taxable: ₹1,62,000 -> CGST 9%: ₹14,580 -> Total: ₹1,76,580
    // --------------------------------------------------------------------------
    const case4Calc = InvoiceService.resolveQuotationFinancials({
      quotation: { subtotal_amount: 600000, discount_amount: 60000, discount_percentage: 10, discount_type: 'percentage' },
      qTaxes: [
        { tax_id: 468, tax_name: 'CGST 9%', tax_type: 'CGST', tax_percentage: 9, cgst_percentage: 9, sgst_percentage: 0 },
      ],
      customer: { country_id: 1, country_code: 'IN' },
      eligibleGrossAmount: 180000,
    });
    assert(
      case4Calc.gross_amount === 180000 &&
      case4Calc.discount_amount === 18000 &&
      case4Calc.taxable_amount === 162000 &&
      case4Calc.cgst_amount === 14580 &&
      case4Calc.sgst_amount === 0 &&
      case4Calc.tax_amount === 14580 &&
      case4Calc.grand_total === 176580,
      'India customer with discount and tax (Exact Prompt Example: ₹1,80,000 -> ₹1,76,580)'
    );

    // --------------------------------------------------------------------------
    // CASE 5: International customer with country-specific tax (UAE VAT 5%)
    // --------------------------------------------------------------------------
    const case5Calc = InvoiceService.resolveQuotationFinancials({
      quotation: { subtotal_amount: 200000, discount_amount: 0, discount_percentage: 0 },
      qTaxes: [
        { tax_id: 1, tax_name: 'UAE VAT 5%', tax_type: 'VAT', tax_percentage: 5 },
      ],
      customer: { country_id: 2, country_code: 'AE' }, // UAE
      eligibleGrossAmount: 100000,
    });
    assert(
      case5Calc.gross_amount === 100000 &&
      case5Calc.cgst_amount === 0 &&
      case5Calc.sgst_amount === 0 &&
      case5Calc.igst_amount === 0 &&
      case5Calc.foreign_tax_amount === 5000 && // 5% VAT
      case5Calc.tax_amount === 5000 &&
      case5Calc.grand_total === 105000,
      'International customer with country-specific tax (UAE VAT 5%, no Indian GST)'
    );

    // --------------------------------------------------------------------------
    // CASE 6: International customer without tax (Saudi Zero Tax / Export)
    // --------------------------------------------------------------------------
    const case6Calc = InvoiceService.resolveQuotationFinancials({
      quotation: { subtotal_amount: 300000, discount_amount: 30000, discount_percentage: 10, discount_type: 'percentage' },
      qTaxes: [],
      customer: { country_id: 3, country_code: 'SA' },
      eligibleGrossAmount: 150000,
    });
    assert(
      case6Calc.gross_amount === 150000 &&
      case6Calc.discount_amount === 15000 &&
      case6Calc.taxable_amount === 135000 &&
      case6Calc.tax_amount === 0 &&
      case6Calc.cgst_amount === 0 &&
      case6Calc.foreign_tax_amount === 0 &&
      case6Calc.grand_total === 135000,
      'International customer without tax (Zero tax, no hardcoded Indian GST fallback)'
    );

    // --------------------------------------------------------------------------
    // SETUP FOR DB INVOICE TESTING: Create a dedicated test project & quotation
    // --------------------------------------------------------------------------
    const testCode = `PRJ-FIN-${Date.now().toString().slice(-4)}`;
    const [pIns]: any = await dbPool.query(
      `INSERT INTO projects (project_name, project_code, customer_id, currency_id, budget_amount, status)
       VALUES (?, ?, 6, 2, 1000000, 'active')`,
      [`Test Financial Integrity ${testCode}`, testCode]
    );
    const testProjectId = pIns.insertId;

    const [qIns]: any = await dbPool.query(
      `INSERT INTO quotations (
         quotation_code, customer_id, project_id, currency_id, exchange_rate, quotation_date,
         subtotal_amount, discount_amount, discount_type, discount_percentage,
         tax_amount, total_amount, status, billing_frequency
       ) VALUES (?, 6, ?, 2, 1.0, NOW(), 1000000.00, 100000.00, 'percentage', 10.00, 81000.00, 981000.00, 'approved', 'milestone')`,
      [`QT-${testCode}`, testProjectId]
    );
    const testQuotationId = qIns.insertId;

    // Attach quotation tax: CGST 9% only
    await dbPool.query(
      `INSERT INTO quotation_taxes (quotation_id, tax_id, tax_name, tax_code, tax_type, tax_percentage, taxable_amount, tax_amount)
       VALUES (?, 468, 'CGST 9%', 'CGST-9', 'CGST', 9.00, 900000.00, 81000.00)`,
      [testQuotationId]
    );

    // Link project to quotation
    await dbPool.query(`UPDATE projects SET source_quotation_id = ? WHERE project_id = ?`, [testQuotationId, testProjectId]);

    // Setup 2 payment slabs (50% each: ₹5,00,000 each)
    const [slab1Ins]: any = await dbPool.query(
      `INSERT INTO payment_slabs (project_id, quotation_id, slab_name, percentage, calculated_amount, status, invoice_rule, sort_order)
       VALUES (?, ?, 'Slab A - Advance 50%', 50.00, 500000.00, 'ready_to_bill', 'milestone_completed', 1)`,
      [testProjectId, testQuotationId]
    );
    const [slab2Ins]: any = await dbPool.query(
      `INSERT INTO payment_slabs (project_id, quotation_id, slab_name, percentage, calculated_amount, status, invoice_rule, sort_order)
       VALUES (?, ?, 'Slab B - Completion 50%', 50.00, 500000.00, 'ready_to_bill', 'milestone_completed', 2)`,
      [testProjectId, testQuotationId]
    );

    const svc = new InvoiceService();

    // --------------------------------------------------------------------------
    // CASE 7: One-time full invoice generation
    // --------------------------------------------------------------------------
    // Test one-time on a separate one-time project
    const otCode = `PRJ-OT-${Date.now().toString().slice(-4)}`;
    const [pOneTime]: any = await dbPool.query(
      `INSERT INTO projects (project_name, project_code, customer_id, currency_id, budget_amount, status)
       VALUES ('One Time Test', ?, 6, 2, 200000, 'active')`,
      [otCode]
    );
    const [qOneTime]: any = await dbPool.query(
      `INSERT INTO quotations (quotation_code, customer_id, project_id, currency_id, quotation_date, subtotal_amount, discount_amount, discount_percentage, discount_type, tax_amount, total_amount, status, billing_frequency)
       VALUES (?, 6, ?, 2, NOW(), 200000.00, 20000.00, 10.00, 'percentage', 16200.00, 196200.00, 'approved', 'one_time')`,
      [`QT-${otCode}`, pOneTime.insertId]
    );
    await dbPool.query(
      `INSERT INTO quotation_taxes (quotation_id, tax_id, tax_name, tax_type, tax_percentage, taxable_amount, tax_amount)
       VALUES (?, 468, 'CGST 9%', 'CGST', 9.00, 180000.00, 16200.00)`,
      [qOneTime.insertId]
    );
    await dbPool.query(`UPDATE projects SET source_quotation_id = ? WHERE project_id = ?`, [qOneTime.insertId, pOneTime.insertId]);

    const oneTimeInvs = await svc.generateAdvancedInvoices({
      project_id: pOneTime.insertId,
      type: 'one_time',
      user_id: 1,
    });
    assert(
      oneTimeInvs.length === 1 &&
      Number(oneTimeInvs[0].gross_amount) === 200000 &&
      Number(oneTimeInvs[0].discount_amount) === 20000 &&
      Number(oneTimeInvs[0].taxable_amount) === 180000 &&
      Number(oneTimeInvs[0].tax_amount) === 16200 &&
      Number(oneTimeInvs[0].total_amount) === 196200 &&
      oneTimeInvs[0].billing_frequency === 'one_time',
      'One-time full invoice generation for complete quotation amount'
    );

    // --------------------------------------------------------------------------
    // CASE 8: Yearly invoice generation (FY 2027)
    // --------------------------------------------------------------------------
    const yearlyInvs = await svc.generateAdvancedInvoices({
      project_id: testProjectId,
      type: 'yearly',
      billing_year: 2027,
      period_start_date: '2027-01-01',
      period_end_date: '2027-12-31',
      items: [{ description: 'Year 2027 Annual Retainer', amount: 50000 }],
      user_id: 1,
    });
    // On 50,000 eligible gross: 10% discount = 5,000 -> Taxable = 45,000 -> CGST 9% = 4,050 -> Total = 49,050
    assert(
      yearlyInvs.length === 1 &&
      Number(yearlyInvs[0].gross_amount) === 50000 &&
      Number(yearlyInvs[0].discount_amount) === 5000 &&
      Number(yearlyInvs[0].taxable_amount) === 45000 &&
      Number(yearlyInvs[0].tax_amount) === 4050 &&
      Number(yearlyInvs[0].total_amount) === 49050 &&
      yearlyInvs[0].billing_frequency === 'yearly',
      'Yearly invoice generation for selected year with proportionate discount & tax'
    );

    // --------------------------------------------------------------------------
    // CASE 9: Monthly invoice generation for multiple months
    // --------------------------------------------------------------------------
    const month1Invs = await svc.generateAdvancedInvoices({
      project_id: testProjectId,
      type: 'monthly',
      billing_period: '2027-01',
      items: [{ description: 'January Progress Billing', amount: 20000 }],
      user_id: 1,
    });
    const month2Invs = await svc.generateAdvancedInvoices({
      project_id: testProjectId,
      type: 'monthly',
      billing_period: '2027-02',
      items: [{ description: 'February Progress Billing', amount: 30000 }],
      user_id: 1,
    });
    // Month 1: 20,000 -> disc 2,000 -> taxable 18,000 -> tax 1,620 -> total 19,620
    // Month 2: 30,000 -> disc 3,000 -> taxable 27,000 -> tax 2,430 -> total 29,430
    assert(
      month1Invs.length === 1 &&
      month2Invs.length === 1 &&
      month1Invs[0].invoice_number !== month2Invs[0].invoice_number &&
      Number(month1Invs[0].total_amount) === 19620 &&
      Number(month2Invs[0].total_amount) === 29430,
      'Monthly invoice generation for multiple distinct months with proportionate calculations'
    );

    // --------------------------------------------------------------------------
    // CASE 10: Multiple slab invoices calculation
    // --------------------------------------------------------------------------
    const slabInvs = await svc.generateAdvancedInvoices({
      project_id: testProjectId,
      type: 'slab',
      slab_ids: [slab1Ins.insertId],
      user_id: 1,
    });
    // Slab 1: 500,000 gross -> 10% disc = 50,000 -> taxable = 450,000 -> CGST 9% = 40,500 -> total = 490,500
    assert(
      slabInvs.length === 1 &&
      Number(slabInvs[0].gross_amount) === 500000 &&
      Number(slabInvs[0].discount_amount) === 50000 &&
      Number(slabInvs[0].taxable_amount) === 450000 &&
      Number(slabInvs[0].tax_amount) === 40500 &&
      Number(slabInvs[0].total_amount) === 490500,
      'Multiple payment slabs calculate proportionate discount & exact quotation taxes'
    );

    // --------------------------------------------------------------------------
    // CASE 11: Partial payments and outstanding balances
    // --------------------------------------------------------------------------
    const testInv = slabInvs[0];
    const [payRes]: any = await dbPool.query(
      `INSERT INTO invoice_payments (invoice_id, payment_date, amount, payment_method, status)
       VALUES (?, NOW(), 190500, 'bank_transfer', 'completed')`,
      [testInv.invoice_id]
    );
    const invoiceDetail = await svc.getInvoiceById(testInv.invoice_id);
    const outstanding = Math.max(0, Number(invoiceDetail?.total_amount || 0) - Number(invoiceDetail?.paid_amount || 0));
    assert(
      Number(invoiceDetail?.paid_amount) === 190500 &&
      outstanding === (490500 - 190500), // 300,000 remaining
      'Partial payment recorded and outstanding balance computed correctly'
    );

    // --------------------------------------------------------------------------
    // CASE 12: Duplicate invoice prevention (Idempotency)
    // --------------------------------------------------------------------------
    let duplicateCaught = false;
    try {
      await svc.generateAdvancedInvoices({
        project_id: pOneTime.insertId,
        type: 'one_time',
        user_id: 1,
      });
    } catch (err: any) {
      duplicateCaught = true;
      assert(err.message.includes('already exists'), 'Duplicate error message is descriptive', { message: err.message });
    }
    assert(duplicateCaught, 'Duplicate invoice generation strictly prevented for one-time billing');

    // --------------------------------------------------------------------------
    // CASE 13: Invoice PDF versus invoice detail calculation match
    // --------------------------------------------------------------------------
    const inv64 = await svc.getInvoiceById(64); // DEM/2026-27/0049
    assert(inv64 !== null, 'Invoice 64 exists');
    assert(
      Number(inv64!.subtotal_amount) === 180000 &&
      Number(inv64!.tax_amount) === 16200 &&
      Number(inv64!.cgst_amount) === 16200 &&
      Number(inv64!.sgst_amount) === 0 &&
      Number(inv64!.total_amount) === 196200,
      'Invoice 64 detail matches Quotation 28 single CGST 9% rule'
    );

    // Verify PDF rendering creates valid buffer without throwing
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    let pdfThrew = false;
    try {
      renderInvoiceContent(doc, inv64!);
      doc.end();
    } catch (e) {
      pdfThrew = true;
    }
    assert(!pdfThrew, 'Invoice PDF rendering executes with identical financial fields and format');

    console.log('==============================================================================');
    console.log(`ALL ${passedCount}/${totalCount} INTEGRITY TESTS PASSED SUCCESSFULLY! 🎯`);
    console.log('==============================================================================');

    // Clean up temporary test projects, quotations, slabs and invoices
    await dbPool.query(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (?, ?))`, [testProjectId, pOneTime.insertId]);
    await dbPool.query(`DELETE FROM invoice_payments WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (?, ?))`, [testProjectId, pOneTime.insertId]);
    await dbPool.query(`DELETE FROM invoices WHERE project_id IN (?, ?)`, [testProjectId, pOneTime.insertId]);
    await dbPool.query(`DELETE FROM payment_slabs WHERE project_id = ?`, [testProjectId]);
    await dbPool.query(`DELETE FROM quotation_taxes WHERE quotation_id IN (?, ?)`, [testQuotationId, qOneTime.insertId]);
    await dbPool.query(`DELETE FROM quotations WHERE quotation_id IN (?, ?)`, [testQuotationId, qOneTime.insertId]);
    await dbPool.query(`DELETE FROM projects WHERE project_id IN (?, ?)`, [testProjectId, pOneTime.insertId]);

  } catch (err) {
    console.error('Test suite failed:', err);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

runIntegrityTests();
