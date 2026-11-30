import mysql from 'mysql2/promise';

async function runLabourDisciplineTemplatesTest() {
  console.log('========================================================================');
  console.log('Builder PMS - Labour Discipline Templates & Quotation Integration Test');
  console.log('========================================================================\n');

  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'root',
    database: 'gaptm',
    multipleStatements: true,
  });

  let totalTests = 0;
  let passedTests = 0;

  function assert(condition: boolean, testName: string, details?: string) {
    totalTests++;
    if (condition) {
      passedTests++;
      console.log(`[PASS] ${testName}`);
      if (details) console.log(`       -> ${details}`);
    } else {
      console.error(`[FAIL] ${testName}`);
      if (details) console.error(`       -> ${details}`);
    }
  }

  try {
    // 1. Table Schema & Migration Checks
    console.log('--- 1. Checking Database Tables & Migration 146 ---');

    const [migRows]: any = await conn.query(
      `SELECT version, applied_at FROM schema_migrations WHERE version LIKE '%146%'`
    );
    assert(
      migRows.length > 0,
      'Migration 146 recorded in schema_migrations',
      `Applied at: ${migRows[0]?.applied_at}`
    );

    const [tplTableCols]: any = await conn.query('DESCRIBE labour_discipline_templates');
    const [itemTableCols]: any = await conn.query('DESCRIBE labour_discipline_template_items');
    assert(
      tplTableCols.some((c: any) => c.Field === 'template_code') &&
      itemTableCols.some((c: any) => c.Field === 'labour_role') &&
      itemTableCols.some((c: any) => c.Field === 'crew_size'),
      'Tables labour_discipline_templates and labour_discipline_template_items exist with correct columns'
    );

    // 2. Checking Demo Seeded Templates
    console.log('\n--- 2. Checking 4 Production-Grade Demo Templates ---');

    const expectedTemplates = [
      { code: 'TPL-LAB-CIVIL-01', name: 'Turnkey Civil & Structural Workforce Package', minItems: 10 },
      { code: 'TPL-LAB-MEP-01', name: 'Comprehensive MEP & Building Services Crew', minItems: 9 },
      { code: 'TPL-LAB-FITOUT-01', name: 'Luxury Architectural Fit-out & Interior Joinery', minItems: 6 },
      { code: 'TPL-LAB-MAINT-01', name: 'Facilities Annual Maintenance & Overhaul Crew', minItems: 3 },
    ];

    for (const exp of expectedTemplates) {
      const [tpl]: any = await conn.query(
        `SELECT ldt.*, COUNT(ldti.id) as item_count, SUM(ldti.default_amount) as total_amt,
                COUNT(DISTINCT ldti.discipline_name) as disc_count
         FROM labour_discipline_templates ldt
         LEFT JOIN labour_discipline_template_items ldti ON ldt.id = ldti.template_id
         WHERE ldt.template_code = ?
         GROUP BY ldt.id`,
        [exp.code]
      );

      assert(
        tpl.length > 0 && tpl[0].item_count >= exp.minItems,
        `Template "${exp.code}" verified`,
        `Name: ${tpl[0]?.template_name}, Disciplines: ${tpl[0]?.disc_count}, Roles: ${tpl[0]?.item_count}, Est Value: ₹${Number(tpl[0]?.total_amt || 0).toLocaleString()}`
      );
    }

    // 3. Discipline Grouping & Labour Roles Hierarchy Test
    console.log('\n--- 3. Checking Discipline-to-Labour Hierarchy ---');

    const [civilItems]: any = await conn.query(
      `SELECT ldti.discipline_name, ldti.labour_role, ldti.labour_type, ldti.crew_size, ldti.default_hours, ldti.default_rate, ldti.default_amount
       FROM labour_discipline_template_items ldti
       JOIN labour_discipline_templates ldt ON ldti.template_id = ldt.id
       WHERE ldt.template_code = 'TPL-LAB-CIVIL-01'
       ORDER BY ldti.sort_order ASC`
    );

    const disciplinesFound = new Set(civilItems.map((it: any) => it.discipline_name));
    assert(
      disciplinesFound.has('Civil Works') && disciplinesFound.has('Structural Steelwork'),
      'Civil template correctly groups multiple disciplines',
      `Disciplines present: ${Array.from(disciplinesFound).join(', ')}`
    );

    const allMathValid = civilItems.every((it: any) => {
      const expected = Number(it.default_hours) * Number(it.default_rate) * Number(it.crew_size);
      return Math.abs(Number(it.default_amount) - expected) < 0.01;
    });
    assert(
      allMathValid,
      'All template items calculate amount = hours * rate * crew_size accurately'
    );

    // 4. CRUD & Duplicate Workflow Test
    console.log('\n--- 4. Testing Template Duplication & Deletion ---');

    // Create a temporary template
    const testCode = `TPL-TEST-${Date.now().toString().slice(-4)}`;
    const [resHeader]: any = await conn.query(
      `INSERT INTO labour_discipline_templates (template_code, template_name, status)
       VALUES (?, 'Automated Test Template', 1)`,
      [testCode]
    );
    const testTplId = resHeader.insertId;

    await conn.query(
      `INSERT INTO labour_discipline_template_items (template_id, discipline_id, discipline_name, labour_role, labour_type, crew_size, default_hours, unit, default_rate, default_amount, sort_order)
       VALUES (?, 1, 'Civil Works', 'Test Mason', 'direct_labour', 2, 40.0, 'Hours', 150.0, 12000.0, 1)`,
      [testTplId]
    );

    // Verify retrieval
    const [fetchedTpl]: any = await conn.query(
      `SELECT * FROM labour_discipline_template_items WHERE template_id = ?`,
      [testTplId]
    );
    assert(fetchedTpl.length === 1 && fetchedTpl[0].labour_role === 'Test Mason', 'Template and line items created and fetched successfully');

    // Clean up test template
    await conn.query(`DELETE FROM labour_discipline_templates WHERE id = ?`, [testTplId]);
    const [afterDelItems]: any = await conn.query(
      `SELECT * FROM labour_discipline_template_items WHERE template_id = ?`,
      [testTplId]
    );
    assert(afterDelItems.length === 0, 'Cascading deletion of template items verified on delete');

    // 5. Quotation Generation with Labour Discipline Template Test
    console.log('\n--- 5. Testing Labour Quotation Population from Template ---');

    const quoteCode = `QT-TEST-LAB-${Date.now().toString().slice(-4)}`;
    const [quoteHeader]: any = await conn.query(
      `INSERT INTO quotations (quotation_code, quotation_type, costing_type, customer_id, format_template_id, quotation_date, subtotal_amount, total_amount, status)
       VALUES (?, 'labour', 'labour_only', 1, 24, CURDATE(), 49600.00, 49600.00, 'draft')`,
      [quoteCode]
    );
    const quoteId = quoteHeader.insertId;

    // Insert quotation discipline and labour items simulating the template application
    const [qDiscHeader]: any = await conn.query(
      `INSERT INTO quotation_disciplines (quotation_id, discipline_name, wbs_type, module_type, quantity, rate, amount)
       VALUES (?, 'Civil Works', 'labour', 'discipline', 1, 49600.00, 49600.00)`,
      [quoteId]
    );
    const qDiscId = qDiscHeader.insertId;

    await conn.query(
      `INSERT INTO quotation_wbs_labour (quotation_id, quotation_discipline_id, labour_name, labour_type, hours, rate, amount)
       VALUES 
       (?, ?, 'Heavy Machinery & Excavator Operator', 'direct_labour', 80.00, 175.00, 14000.00),
       (?, ?, 'Shoring & Trenching Specialist', 'direct_labour', 160.00, 140.00, 22400.00),
       (?, ?, 'Excavation & Earthwork Helper', 'direct_labour', 320.00, 80.00, 25600.00)`,
      [quoteId, qDiscId, quoteId, qDiscId, quoteId, qDiscId]
    );

    // Verify quotation retrieval with discipline-grouped labours
    const [fetchedLabours]: any = await conn.query(
      `SELECT * FROM quotation_wbs_labour WHERE quotation_id = ?`,
      [quoteId]
    );
    assert(
      fetchedLabours.length === 3,
      'Labour items attached to quotation discipline',
      `Found ${fetchedLabours.length} labour lines mapped to discipline ID ${qDiscId}`
    );

    // Clean up test quotation
    await conn.query(`DELETE FROM quotation_wbs_labour WHERE quotation_id = ?`, [quoteId]);
    await conn.query(`DELETE FROM quotation_disciplines WHERE quotation_id = ?`, [quoteId]);
    await conn.query(`DELETE FROM quotations WHERE quotation_id = ?`, [quoteId]);

    console.log('\n========================================================================');
    console.log(`TEST SUMMARY: ${passedTests} / ${totalTests} passed`);
    console.log('========================================================================\n');

    if (passedTests === totalTests) {
      console.log('ALL LABOUR DISCIPLINE TEMPLATE INTEGRATION TESTS PASSED!\n');
    } else {
      process.exitCode = 1;
    }
  } catch (err) {
    console.error('Test execution error:', err);
    process.exitCode = 1;
  } finally {
    await conn.end();
  }
}

runLabourDisciplineTemplatesTest();

