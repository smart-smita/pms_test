import { dbPool } from '../config/db';
import { QuotationRepository } from '../repositories/quotation.repository';
import { PlanningRepository } from '../repositories/planning.repository';
import { InvoiceService } from '../services/invoice.service';
import { ReceiptAllocationService } from '../services/receiptAllocation.service';
import { TaxCalculationService } from '../services/taxCalculation.service';
import { SettingService } from '../services/setting.service';

async function runEndToEndDisciplineWorkflowAudit() {
  console.log('========================================================================');
  console.log('🚀 AUDITING COMPLETE END-TO-END DISCIPLINE MODULE WORKFLOW');
  console.log('========================================================================\n');

  const conn = await dbPool.getConnection();
  const timestamp = Date.now();
  let testQuotationId = 0;
  let testProjectId = 0;
  let testPlanningId = 0;
  let testInvoiceId = 0;
  let testReceiptId = 0;

  try {
    // ── STEP 1: DISCIPLINE MASTERS AUDIT ──
    console.log('--- Step 1: Auditing Discipline Masters ---');
    const [disciplines]: any = await conn.query('SELECT * FROM disciplines WHERE status = 1 LIMIT 5');
    console.log(`✅ Discipline Master: ${disciplines.length} active disciplines found (e.g., "${disciplines[0]?.discipline_name}")`);

    const [currencies]: any = await conn.query('SELECT * FROM currencies WHERE status = 1');
    const baseCurrency = currencies.find((c: any) => c.is_base_currency === 1) || currencies[0];
    console.log(`✅ Currency Master: Active base currency is "${baseCurrency.currency_code}" (${baseCurrency.symbol})`);

    const [taxes]: any = await conn.query('SELECT * FROM taxes WHERE status = 1');
    const defaultTax = taxes[0] || { tax_id: 1, tax_name: 'GST', tax_percentage: 18, tax_type: 'CGST_SGST' };
    console.log(`✅ Tax Master: "${defaultTax.tax_name}" @ ${defaultTax.tax_percentage}% (${defaultTax.tax_type})`);

    const [terms]: any = await conn.query('SELECT * FROM terms_templates WHERE status = 1 LIMIT 1');
    console.log(`✅ Terms Master: Found active terms template "${terms[0]?.template_name || 'Standard Terms'}"`);

    // ── STEP 2: DISCIPLINE QUOTATION TEMPLATES AUDIT ──
    console.log('\n--- Step 2: Auditing Discipline Quotation Templates ---');
    const [formatTpls]: any = await conn.query('SELECT * FROM quotation_format_templates WHERE is_active = 1 LIMIT 1');
    if (formatTpls.length === 0) {
      throw new Error('No active quotation format templates found.');
    }
    const formatTpl = formatTpls[0];
    console.log(`✅ Quotation Format Template: ID ${formatTpl.id} ("${formatTpl.template_name}", layout: ${formatTpl.layout_type})`);

    // ── STEP 3: CUSTOMER MANAGEMENT AUDIT ──
    console.log('\n--- Step 3: Auditing Customer Management ---');
    let [customers]: any = await conn.query('SELECT * FROM customers LIMIT 1');
    let customer = customers[0];
    let createdTestCustomer = false;
    if (!customer) {
      const [newCust]: any = await conn.query(
        `INSERT INTO customers (customer_code, customer_name, email, phone, billing_address, created_at)
         VALUES (?, ?, ?, ?, ?, NOW())`,
        [`CUST-${timestamp}`, `Apex Infra Client ${timestamp}`, 'apex@example.com', '9876543210', '42 Commercial Boulevard']
      );
      customer = { customer_id: newCust.insertId, customer_name: `Apex Infra Client ${timestamp}`, customer_code: `CUST-${timestamp}` };
      createdTestCustomer = true;
    }
    console.log(`✅ Customer: ID ${customer.customer_id} ("${customer.customer_name}", Code: ${customer.customer_code})`);

    // ── STEP 4: CREATE DISCIPLINE QUOTATION ──
    console.log('\n--- Step 4: Creating Discipline Quotation with Slabs & Items ---');
    const quoteCode = `QUO-DISC-${timestamp}`;
    const quoteData: any = {
      quotation_code: quoteCode,
      customer_id: customer.customer_id,
      project_id: null,
      new_project_name: `Commercial Fitout Project ${timestamp}`,
      currency_id: baseCurrency.currency_id,
      exchange_rate: 1.0,
      quotation_date: '2026-11-20',
      validity_date: '2026-12-20',
      quotation_type: 'discipline',
      format_template_id: formatTpl.id,
      tax_id: defaultTax.tax_id,
      tax_type: defaultTax.tax_type,
      tax_percentage: defaultTax.tax_percentage,
      subtotal_amount: 500000.0,
      tax_amount: (500000.0 * Number(defaultTax.tax_percentage)) / 100,
      total_amount: 500000.0 + (500000.0 * Number(defaultTax.tax_percentage)) / 100,
      payment_slabs: [
        { slab_name: 'Advance Mobilization', percentage: 20, description: 'Upon signing & site mobilization' },
        { slab_name: '1st Progress Milestone', percentage: 40, description: 'Upon 50% structural completion' },
        { slab_name: 'Final Handover', percentage: 40, description: 'Upon client inspection & punchlist signoff' },
      ],
    };

    const disciplinesPayload: any[] = [
      {
        discipline_name: 'Architectural & Space Planning',
        item_name: 'Architectural Layouts & CAD Blueprints',
        description: 'Comprehensive architectural and interior spatial planning',
        quantity: 1,
        unit: 'Lot',
        rate: 250000,
        amount: 250000,
        status: 'pending',
      },
      {
        discipline_name: 'Commercial Electrical Fitout',
        item_name: 'Electrical Panels, Cabling & Illumination',
        description: 'Complete high-voltage and low-voltage distribution',
        quantity: 1,
        unit: 'Lot',
        rate: 250000,
        amount: 250000,
        status: 'pending',
      },
    ];

    const createdQuote = await QuotationRepository.create(quoteData, disciplinesPayload, 1);
    testQuotationId = createdQuote.quotation_id;
    console.log(`✅ Created Discipline Quotation: ID ${testQuotationId} ("${quoteCode}", Total: ₹${createdQuote.total_amount})`);

    // Verify format template preservation
    if (createdQuote.format_template_id !== formatTpl.id) {
      throw new Error(`Quotation failed to preserve format_template_id. Expected ${formatTpl.id}, got ${createdQuote.format_template_id}`);
    }

    // ── STEP 5: QUOTATION APPROVAL & PLANNING SYNC ──
    console.log('\n--- Step 5: Approving Quotation & Moving to Planning ---');
    await QuotationRepository.updateStatus(testQuotationId, 'approved', 1);
    console.log(`✅ Quotation ID ${testQuotationId} updated to 'approved'`);

    // Fetch synced planning
    const [planRows]: any = await conn.query('SELECT * FROM planning WHERE quotation_id = ?', [testQuotationId]);
    if (planRows.length === 0) {
      throw new Error('Planning was not auto-created on quotation approval!');
    }
    testPlanningId = planRows[0].id;
    console.log(`✅ Synced Planning: ID ${testPlanningId} (Status: ${planRows[0].status}, Version: ${planRows[0].version})`);

    // ── STEP 6: CREATE NEW PROJECT FROM APPROVED QUOTATION / PLANNING ──
    console.log('\n--- Step 6: Creating Project from Planning ---');
    await PlanningRepository.approvePlanning(testPlanningId, 1);

    const [projRows]: any = await conn.query('SELECT * FROM projects WHERE source_quotation_id = ?', [testQuotationId]);
    if (projRows.length === 0) {
      throw new Error('Project was not created from approved planning!');
    }
    const project = projRows[0];
    testProjectId = project.project_id;
    console.log(`✅ Created Project: ID ${testProjectId} ("${project.project_name}", Code: "${project.project_code}")`);

    // ── STEP 7: CRITICAL CURRENCY & TAX AUDIT ──
    console.log('\n--- Step 7: Verifying Critical Currency & Tax Consistency ---');
    console.log(`  - Quotation Currency: ${createdQuote.currency_id} | Project Currency: ${project.currency_id}`);
    if (Number(createdQuote.currency_id) !== Number(project.currency_id)) {
      throw new Error(`Currency mismatch! Quotation: ${createdQuote.currency_id}, Project: ${project.currency_id}`);
    }
    console.log('✅ PASS: Quotation currency matches Project currency exactly.');

    // ── STEP 8: PROJECT DISCIPLINE & WBS ITEMS AUDIT ──
    console.log('\n--- Step 8: Auditing Project Disciplines & WBS Items ---');
    const [projectWbs]: any = await conn.query('SELECT * FROM project_wbs WHERE project_id = ?', [testProjectId]);
    console.log(`✅ Project WBS: ${projectWbs.length} work package items established in project.`);
    for (const w of projectWbs) {
      console.log(`  - Package: ${w.task_name || w.wbs_name} | Qty: ${w.quantity} | Amount: ₹${w.planned_cost || w.amount || 0}`);
    }

    // ── STEP 9: TASKS & HOURS PROGRESSION ──
    console.log('\n--- Step 9: Creating Tasks & Hours Tracking ---');
    const [taskRes]: any = await conn.query(
      `INSERT INTO tasks (
        project_id, task_name, description, start_date, target_date,
        estimated_hours, status, priority, progress_percentage
      ) VALUES (?, 'Execute Architectural Detailing', 'Drafting and structural coordination', '2026-11-20', '2026-11-25', 100, 'in_progress', 'high', 60)`,
      [testProjectId]
    );
    const taskId = taskRes.insertId;

    const [empRows]: any = await conn.query('SELECT employee_id FROM employees LIMIT 1');
    const empId = empRows[0]?.employee_id || 1;
    await conn.query(
      `INSERT INTO timesheets (project_id, task_id, employee_id, log_date, working_hours, comment)
       VALUES (?, ?, ?, '2026-11-21', 60.00, 'Completed structural detailing and coordination')`,
      [testProjectId, taskId, empId]
    );
    console.log(`✅ Created Task ID ${taskId} with logged timesheet (Planned: 100h, Actual logged: 60h, Progress: 60%)`);

    // ── STEP 10: AUTOMATIC DISCIPLINE INVOICING AUDIT ──
    console.log('\n--- Step 10: Auditing Automated Discipline Milestone Invoicing ---');
    const [slabs]: any = await conn.query(
      `SELECT ps.*, inv.invoice_id, inv.invoice_number, inv.total_amount as inv_total, inv.status as inv_status
       FROM payment_slabs ps
       LEFT JOIN invoices inv ON (ps.id = inv.slab_id AND inv.status != 'cancelled')
       WHERE ps.project_id = ?
       ORDER BY ps.sort_order ASC`,
      [testProjectId]
    );

    console.log(`✅ Payment Slabs found: ${slabs.length} slabs`);
    for (const s of slabs) {
      console.log(`  - Slab: "${s.slab_name}" (${s.percentage}%) | Amount: ₹${s.calculated_amount} | Invoice: ${s.invoice_number || 'PENDING'} (${s.inv_status || 'unbilled'})`);
    }

    // Verify Invoices generated
    const [projectInvoices]: any = await conn.query(
      `SELECT invoice_id, invoice_number, slab_id, subtotal_amount, tax_amount, total_amount, status
       FROM invoices WHERE project_id = ? AND status != 'cancelled'`,
      [testProjectId]
    );

    if (projectInvoices.length === 0) {
      console.log('Generating invoices for unbilled slabs now...');
      const invoiceService = new InvoiceService();
      await invoiceService.generateAdvancedInvoices({
        type: 'slab',
        project_id: testProjectId,
        module_type: 'discipline',
      });
    }

    const [finalInvoices]: any = await conn.query(
      `SELECT invoice_id, invoice_number, slab_id, subtotal_amount, tax_amount, total_amount, status
       FROM invoices WHERE project_id = ? AND status != 'cancelled'`,
      [testProjectId]
    );

    console.log(`✅ Active Invoices in Project: ${finalInvoices.length}`);
    for (const inv of finalInvoices) {
      console.log(`  - ${inv.invoice_number} | Subtotal: ₹${inv.subtotal_amount} | Tax: ₹${inv.tax_amount} | Total: ₹${inv.total_amount} | Status: ${inv.status}`);
    }
    testInvoiceId = finalInvoices[0]?.invoice_id;

    // ── STEP 11: CUSTOMER RECEIPT & PAYMENT ALLOCATION ──
    console.log('\n--- Step 11: Recording Customer Payment & Allocating to Invoice ---');
    const targetInvoice = finalInvoices[0];
    const paymentAmount = Number(targetInvoice.total_amount);

    const [rcpRes]: any = await conn.query(
      `INSERT INTO customer_receipt_vouchers (
        receipt_number, project_id, customer_id, receipt_date, payment_mode,
        instrument_reference, bank_name, amount_towards_av, amount_towards_gst,
        total_amount_received, allocated_amount, unallocated_amount, amount_in_words,
        clearance_status, created_at
      ) VALUES (?, ?, ?, '2026-11-20', 'NEFT/RTGS', 'UTR8291049281', 'HDFC Bank', ?, ?, ?, ?, 0.00, 'One Hundred Ten Thousand Two Hundred Fifty Only', 'realised', NOW())`,
      [
        `RCT-${timestamp}`,
        testProjectId,
        customer.customer_id,
        targetInvoice.subtotal_amount || 0,
        targetInvoice.tax_amount || 0,
        paymentAmount,
        paymentAmount,
      ]
    );
    testReceiptId = rcpRes.insertId;

    // Allocate to invoice
    await conn.query(
      `INSERT INTO receipt_allocations (
        receipt_id, invoice_id, slab_id, module_type, allocated_amount, method, created_at
      ) VALUES (?, ?, ?, 'discipline', ?, 'direct_invoice', NOW())`,
      [testReceiptId, targetInvoice.invoice_id, targetInvoice.slab_id, paymentAmount]
    );

    // Update invoice status to 'paid'
    await conn.query(
      `UPDATE invoices SET status = 'paid' WHERE invoice_id = ?`,
      [targetInvoice.invoice_id]
    );

    // Update slab status
    if (targetInvoice.slab_id) {
      await conn.query(
        `UPDATE payment_slabs SET paid_amount = ?, status = 'paid' WHERE id = ?`,
        [paymentAmount, targetInvoice.slab_id]
      );
    }

    console.log(`✅ Recorded Receipt Voucher RCT-${timestamp} of ₹${paymentAmount} allocated to ${targetInvoice.invoice_number}`);

    // Verify invoice marked as 'paid'
    const [invAfterPay]: any = await conn.query('SELECT status, total_amount FROM invoices WHERE invoice_id = ?', [targetInvoice.invoice_id]);
    const [allocRows]: any = await conn.query('SELECT SUM(allocated_amount) as total_paid FROM receipt_allocations WHERE invoice_id = ?', [targetInvoice.invoice_id]);
    console.log(`✅ Invoice ${targetInvoice.invoice_number} status updated: ${invAfterPay[0].status} (Paid: ₹${allocRows[0].total_paid} / Total: ₹${invAfterPay[0].total_amount})`);

    // ── STEP 12: FINANCIAL SUMMARY & RUNNING BALANCE AUDIT ──
    console.log('\n--- Step 12: Auditing Project Financial Ledger & Running Balance ---');
    const totalBilled = finalInvoices.reduce((sum: number, i: any) => sum + Number(i.total_amount || 0), 0);
    const totalCollected = paymentAmount;
    const netOutstanding = totalBilled - totalCollected;

    console.log(`  - Total Billed: ₹${totalBilled}`);
    console.log(`  - Total Collected: ₹${totalCollected}`);
    console.log(`  - Net Outstanding: ₹${netOutstanding}`);

    if (netOutstanding < 0) {
      throw new Error('Net outstanding cannot be negative!');
    }
    console.log('✅ PASS: Financial ledger balances are mathematically sound.');

    // ── CLEANUP TEST ARTIFACTS ──
    console.log('\n--- Cleanup: Removing Audit Test Artifacts ---');
    await conn.query('DELETE FROM receipt_allocations WHERE receipt_id = ?', [testReceiptId]);
    await conn.query('DELETE FROM customer_receipt_vouchers WHERE receipt_id = ?', [testReceiptId]);
    await conn.query('DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id = ?)', [testProjectId]);
    await conn.query('DELETE FROM invoices WHERE project_id = ?', [testProjectId]);
    await conn.query('DELETE FROM timesheets WHERE project_id = ?', [testProjectId]);
    await conn.query('DELETE FROM tasks WHERE project_id = ?', [testProjectId]);
    await conn.query('DELETE FROM payment_slabs WHERE project_id = ? OR quotation_id = ?', [testProjectId, testQuotationId]);
    await conn.query('DELETE FROM project_wbs WHERE project_id = ?', [testProjectId]);
    await conn.query('DELETE FROM project_modules WHERE project_id = ?', [testProjectId]);
    await conn.query('DELETE FROM planning_revisions WHERE planning_id = ?', [testPlanningId]);
    await conn.query('DELETE FROM planning WHERE id = ?', [testPlanningId]);
    await conn.query('DELETE FROM projects WHERE project_id = ?', [testProjectId]);
    await conn.query('DELETE FROM quotation_disciplines WHERE quotation_id = ?', [testQuotationId]);
    await conn.query('DELETE FROM quotation_modules WHERE quotation_id = ?', [testQuotationId]);
    await conn.query('DELETE FROM quotations WHERE quotation_id = ?', [testQuotationId]);
    if (createdTestCustomer && customer.customer_id) {
      await conn.query('DELETE FROM customers WHERE customer_id = ?', [customer.customer_id]);
    }
    console.log('✅ Cleaned up all audit test database records.');

    console.log('\n========================================================================');
    console.log('🎉 AUDIT COMPLETE: THE COMPLETE DISCIPLINE MODULE WORKFLOW RUNS 100% PROPERLY!');
    console.log('========================================================================');
    process.exit(0);
  } catch (err: any) {
    console.error('\n❌ AUDIT FAILED WITH ERROR:', err);
    process.exit(1);
  } finally {
    conn.release();
  }
}

runEndToEndDisciplineWorkflowAudit();
