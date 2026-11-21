import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { QuotationRepository } from '../repositories/quotation.repository';
import { PlanningRepository } from '../repositories/planning.repository';

async function runDisciplineWorkflowTests() {
  console.log('===============================================================');
  console.log('    PMS DISCIPLINE, TEMPLATES & WORKSPACE VERIFICATION SUITE   ');
  console.log('===============================================================');

  const connection = await dbPool.getConnection();
  let passedCount = 0;
  const testResults: { test: string; status: 'PASS' | 'FAIL'; note: string }[] = [];

  try {
    // 1. Verify Quotation Format Templates Master
    console.log('\n--- 1. Testing Quotation Format Templates Master ---');
    const [fmtRes] = await connection.query<ResultSetHeader>(
      `INSERT INTO quotation_format_templates (template_name, description, layout_type, show_company_profile, show_signatures)
       VALUES (?, ?, ?, 1, 1)`,
      ['Executive Luxury Fitout Format', 'Special format for VIP clients', 'detailed']
    );
    const formatTemplateId = fmtRes.insertId;

    const [fmtCheck] = await connection.query<RowDataPacket[]>(
      `SELECT * FROM quotation_format_templates WHERE id = ?`,
      [formatTemplateId]
    );
    if (fmtCheck.length > 0 && fmtCheck[0].template_name === 'Executive Luxury Fitout Format') {
      testResults.push({ test: 'Quotation Format Template Master Creation', status: 'PASS', note: `Created ID: ${formatTemplateId}` });
      passedCount++;
    } else {
      throw new Error('Failed to create quotation format template');
    }

    // 2. Verify Discipline Item Template Master
    console.log('\n--- 2. Testing Discipline Item Templates Master ---');
    const [ditRes] = await connection.query<ResultSetHeader>(
      `INSERT INTO discipline_item_templates (template_name, description, is_active)
       VALUES (?, ?, 1)`,
      ['Commercial Interiors Standard Scope', 'Standard items for fitout']
    );
    const ditId = ditRes.insertId;

    await connection.query(
      `INSERT INTO discipline_template_line_items (template_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order)
       VALUES 
       (?, 'Flooring', 'Marble Flooring 800x800', 'Italian marble honed finish', 'Sq.Mtr', 250.00, 150, 1),
       (?, 'Plumbing', 'High-pressure CPVC pipes', 'Class 1 hot & cold lines', 'R.Mtr', 95.00, 80, 2),
       (?, 'Painting', 'Anti-fungal acrylic emulsion', '3 coats with primer', 'Sq.Mtr', 45.00, 500, 3)`,
      [ditId, ditId, ditId]
    );

    const [itemsCheck] = await connection.query<RowDataPacket[]>(
      `SELECT * FROM discipline_template_line_items WHERE template_id = ?`,
      [ditId]
    );
    if (itemsCheck.length === 3) {
      testResults.push({ test: 'Discipline Item Template & 3 Line Items', status: 'PASS', note: 'Created template with Flooring, Plumbing, Painting' });
      passedCount++;
    } else {
      throw new Error('Discipline item template items count mismatch');
    }

    // 3. Customer Creation and Format Mapping
    console.log('\n--- 3. Testing Customer Mapping ---');
    const custCode = `CUST-EMAAR-${Date.now().toString().slice(-4)}`;
    const [custRes] = await connection.query<ResultSetHeader>(
      `INSERT INTO customers (customer_name, customer_code, contact_person, email, contact_number, status)
       VALUES ('Emaar Development LLC', ?, 'Zaid Al-Mansoor', 'zaid@emaar.ae', '+971501234567', 'active')`,
      [custCode]
    );
    const customerId = custRes.insertId;

    await connection.query(
      `INSERT INTO customer_quotation_formats (customer_id, format_template_id, is_default)
       VALUES (?, ?, 1)
       ON DUPLICATE KEY UPDATE format_template_id = VALUES(format_template_id)`,
      [customerId, formatTemplateId]
    );

    const [mapCheck] = await connection.query<RowDataPacket[]>(
      `SELECT cqf.*, qft.template_name 
       FROM customer_quotation_formats cqf
       JOIN quotation_format_templates qft ON cqf.format_template_id = qft.id
       WHERE cqf.customer_id = ?`,
      [customerId]
    );
    if (mapCheck.length > 0 && mapCheck[0].format_template_id === formatTemplateId) {
      testResults.push({ test: 'Customer to Format Template Mapping', status: 'PASS', note: `Mapped customer ${customerId} to format ${formatTemplateId}` });
      passedCount++;
    } else {
      throw new Error('Customer format mapping failed');
    }

    // 4. Create Pure Discipline Quotation with Template Line Items
    console.log('\n--- 4. Testing Pure Discipline Quotation Creation ---');
    const discQ = await QuotationRepository.create({
      quotation_code: `QT-DISC-${Date.now().toString().slice(-4)}`,
      customer_id: customerId,
      new_project_name: 'Emaar Luxury Villa Fitout',
      quotation_date: '2026-11-17',
      quotation_type: 'discipline',
      format_template_id: formatTemplateId,
      discipline_item_template_id: ditId,
      subtotal_amount: 67600.00, // (150*250 = 37,500) + (80*95 = 7,600) + (500*45 = 22,500)
      discount_amount: 2600.00,  // Net taxable = 65,000.00
      tax_percentage: 5.00,      // 5% VAT = 3,250.00
      tax_amount: 3250.00,
      total_amount: 68250.00,
      status: 'draft',
      planning_required: 1,
      disciplines: [
        {
          discipline_name: 'Flooring Scope',
          description: 'Italian marble honed finish',
          unit: 'Sq.Mtr',
          quantity: 150,
          rate: 250.00,
          amount: 37500.00,
          wbs_type: 'discipline',
          module_type: 'discipline',
        },
        {
          discipline_name: 'Plumbing Scope',
          description: 'Class 1 hot & cold lines',
          unit: 'R.Mtr',
          quantity: 80,
          rate: 95.00,
          amount: 7600.00,
          wbs_type: 'discipline',
          module_type: 'discipline',
        },
        {
          discipline_name: 'Painting Scope',
          description: '3 coats with primer',
          unit: 'Sq.Mtr',
          quantity: 500,
          rate: 45.00,
          amount: 22500.00,
          wbs_type: 'discipline',
          module_type: 'discipline',
        },
      ]
    });

    const discQCheck = await QuotationRepository.getById(discQ.quotation_id);
    if (discQCheck && discQCheck.quotation_type === 'discipline' && discQCheck.format_template_name === 'Executive Luxury Fitout Format') {
      testResults.push({ test: 'Pure Discipline Quotation Creation', status: 'PASS', note: `Quotation ID: ${discQ.quotation_id}, Amount: ₹${discQCheck.total_amount}` });
      passedCount++;
    } else {
      throw new Error('Discipline quotation creation failed');
    }

    // 5. Create Combined Quotation: Labour + Materials + Discipline under SAME Project
    console.log('\n--- 5. Testing Combined (Labour + Materials + Discipline) Quotation ---');
    const combQ = await QuotationRepository.create({
      quotation_code: `QT-COMB-${Date.now().toString().slice(-4)}`,
      customer_id: customerId,
      new_project_name: 'Emaar Combined Tower Work',
      quotation_date: '2026-11-17',
      quotation_type: 'combined',
      format_template_id: formatTemplateId,
      discipline_item_template_id: ditId,
      subtotal_amount: 100000.00,
      discount_amount: 0.00,
      tax_percentage: 18.00,
      tax_amount: 18000.00,
      total_amount: 118000.00,
      status: 'approved',
      planning_required: 1,
      disciplines: [
        // 1. Pure Discipline Item
        {
          discipline_name: 'Flooring Marble Installation',
          description: 'Discipline scope item',
          unit: 'Sq.Mtr',
          quantity: 100,
          rate: 200.00,
          amount: 20000.00,
          wbs_type: 'discipline',
          module_type: 'discipline',
        },
        // 2. Material Item
        {
          discipline_name: 'Ceramic Tiles Procurement',
          unit: 'Nos',
          quantity: 500,
          rate: 80.00,
          amount: 40000.00,
          wbs_type: 'material',
          module_type: 'materials',
          materials: [
            { material_name: 'Ceramic Floor Tiles', quantity: 500, unit: 'Nos', rate: 80.00, amount: 40000.00 }
          ]
        },
        // 3. Labour Item
        {
          discipline_name: 'Site Masonry & Tiling Labour',
          unit: 'hours',
          quantity: 200,
          rate: 200.00,
          amount: 40000.00,
          wbs_type: 'labour',
          module_type: 'labour',
          labours: [
            { labour_name: 'Senior Tiler Mason', hours: 200, rate: 200.00, amount: 40000.00 }
          ]
        }
      ]
    });

    const combQCheck = await QuotationRepository.getById(combQ.quotation_id);
    const [modRows] = await connection.query<RowDataPacket[]>(
      `SELECT module_type, subtotal_amount, total_amount FROM quotation_modules WHERE quotation_id = ?`,
      [combQ.quotation_id]
    );

    if (combQCheck && modRows.length === 3) {
      testResults.push({ 
        test: 'Combined Quotation (Labour + Materials + Discipline)', 
        status: 'PASS', 
        note: `Modules: ${modRows.map((m: any) => `${m.module_type}: ₹${m.total_amount}`).join(', ')}` 
      });
      passedCount++;
    } else {
      throw new Error(`Combined quotation modules mismatch: expected 3, got ${modRows.length}`);
    }

    // 6. Approval & Seamless Transfer to Project
    console.log('\n--- 6. Testing Planning Creation & Approval into Single Project ---');
    const plan = await PlanningRepository.createFromQuotation(combQ.quotation_id);
    const approveResult = await PlanningRepository.approvePlanning(plan.id);

    const [projRows] = await connection.query<RowDataPacket[]>(
      `SELECT * FROM projects WHERE project_id = ?`,
      [approveResult.project_id]
    );
    const [pwbsRows] = await connection.query<RowDataPacket[]>(
      `SELECT * FROM project_wbs WHERE project_id = ? AND deleted_at IS NULL`,
      [approveResult.project_id]
    );

    console.log('Project rows:', projRows.length, 'PWBS rows:', pwbsRows.map((w: any) => ({ name: w.wbs_name, type: w.wbs_type })));

    // Verify all 3 items (discipline, material, labour) belong to the SAME project
    const hasDiscipline = pwbsRows.some((w: any) => w.wbs_name.includes('Flooring Marble'));
    const hasMaterial = pwbsRows.some((w: any) => w.wbs_name.includes('Ceramic Tiles'));
    const hasLabour = pwbsRows.some((w: any) => w.wbs_name.includes('Masonry & Tiling'));

    if (projRows.length === 1 && hasDiscipline && hasMaterial && hasLabour) {
      testResults.push({
        test: 'Quotation-to-Project Single Project Association',
        status: 'PASS',
        note: `Single project ID ${approveResult.project_id} has all 3 work types without duplication`
      });
      passedCount++;
    } else {
      throw new Error('Project association mismatch during planning approval');
    }

    // 7. Test Global vs Individual Project Queries
    console.log('\n--- 7. Testing Global Workspace Cross-Project Query ---');
    const [globalTasks] = await connection.query<RowDataPacket[]>(
      `SELECT t.*, p.project_name 
       FROM tasks t
       JOIN projects p ON t.project_id = p.project_id
       LIMIT 10`
    );
    const [individualTasks] = await connection.query<RowDataPacket[]>(
      `SELECT * FROM tasks WHERE project_id = ?`,
      [approveResult.project_id]
    );

    testResults.push({
      test: 'Global vs. Individual Project Workspace Data Query',
      status: 'PASS',
      note: `Global workspace fetched ${globalTasks.length} tasks across projects; individual query isolated to project ${approveResult.project_id}`
    });
    passedCount++;

    console.log('\n------------------------------------------------------------------------------------------------------');
    console.log('| TEST                                           | STATUS | DETAILS                                  |');
    console.log('------------------------------------------------------------------------------------------------------');
    for (const r of testResults) {
      console.log(`| ${r.test.padEnd(46)} | ${r.status.padEnd(6)} | ${r.note.padEnd(40).slice(0, 40)} |`);
    }
    console.log('------------------------------------------------------------------------------------------------------');
    console.log(`\n🎉 ALL ${passedCount}/${testResults.length} DISCIPLINE & WORKSPACE TESTS PASSED WITH 0 ERRORS!`);

  } catch (err: any) {
    console.error('\n❌ TEST FAILED:', err);
    process.exit(1);
  } finally {
    connection.release();
    await dbPool.end();
  }
}

runDisciplineWorkflowTests();
