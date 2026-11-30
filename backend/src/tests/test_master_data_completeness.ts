import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';

async function runMasterDataCompletenessTest() {
  console.log('================================================================');
  console.log('Builder PMS - Master Data Completeness & Duplicate Prevention Test');
  console.log('================================================================\n');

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
    // 1. Table Count Checks
    console.log('--- Checking Master Table Record Counts ---');

    const expectedCounts: { table: string; min: number; filter?: string; desc: string }[] = [
      { table: 'countries', min: 20, desc: 'Countries Master' },
      { table: 'states', min: 101, desc: 'States / Provinces Master' },
      { table: 'communities', min: 26, desc: 'Communities & Cities Master' },
      { table: 'currencies', min: 6, filter: 'status = 1', desc: 'Active Currencies' },
      { table: 'measurement_units', min: 28, desc: 'Measurement Units' },
      { table: 'allocation_categories', min: 10, desc: 'Allocation Categories' },
      { table: 'project_types', min: 18, desc: 'Project Types' },
      { table: 'disciplines', min: 28, desc: 'Disciplines Master' },
      { table: 'materials', min: 25, desc: 'Materials Master' },
      { table: 'labours', min: 17, desc: 'Labour & Workforce' },
      { table: 'equipment_master', min: 11, desc: 'Equipment Master' },
      { table: 'stores', min: 46, desc: 'Stores & Warehouses' },
      { table: 'vendors', min: 15, desc: 'Vendors / Suppliers' },
      { table: 'customers', min: 15, desc: 'Customers Master' },
      { table: 'employees', min: 13, desc: 'Employees / HR Roles' },
      { table: 'payment_modes', min: 9, desc: 'Payment Modes' },
      { table: 'payment_terms', min: 7, desc: 'Payment Terms' },
      { table: 'company_calendar', min: 6, desc: 'Company Calendars' },
      { table: 'holidays', min: 20, desc: 'Holidays Master' },
      { table: 'quotation_format_templates', min: 22, desc: 'Quotation Format Templates' },
      { table: 'invoice_templates', min: 10, desc: 'Invoice Templates' },
      { table: 'document_types', min: 15, desc: 'Document Types' },
    ];

    const countsBefore: Record<string, number> = {};

    for (const c of expectedCounts) {
      const sql = `SELECT COUNT(*) as cnt FROM ${c.table}${c.filter ? ' WHERE ' + c.filter : ''}`;
      const [rows]: any = await conn.query(sql);
      const count = rows[0].cnt;
      countsBefore[c.table + (c.filter ? '_' + c.filter : '')] = count;
      assert(
        count >= c.min,
        `${c.desc} (${c.table}) count check`,
        `Expected >= ${c.min}, found: ${count}`
      );
    }

    // 2. Duplicate Prevention & Entity Sanitization Checks
    console.log('\n--- Checking Specific Duplicate Prevention & Sanitization Rules ---');

    // Check duplicate Phase6 Electrical entries are inactive
    const [phase6Rows]: any = await conn.query(
      "SELECT discipline_id, discipline_code, discipline_name, status FROM disciplines WHERE discipline_name = 'Phase6 Electrical'"
    );
    const activePhase6 = phase6Rows.filter((r: any) => r.status === 1);
    const inactivePhase6 = phase6Rows.filter((r: any) => r.status === 0);
    assert(
      activePhase6.length === 1 && inactivePhase6.length === 3,
      'Phase6 Electrical duplicate disciplines deduplicated',
      `Active: ${activePhase6.length} (ID: ${activePhase6[0]?.discipline_id}), Inactive: ${inactivePhase6.length} (IDs: ${inactivePhase6.map((r: any) => r.discipline_id).join(',')})`
    );

    // Check TEST currency is inactive
    const [testCurrRows]: any = await conn.query(
      "SELECT currency_code, status FROM currencies WHERE currency_code = 'TEST'"
    );
    assert(
      testCurrRows.length > 0 && testCurrRows[0].status === 0,
      'TEST currency is deactivated',
      `Status: ${testCurrRows[0]?.status}`
    );

    // Check for duplicate material codes
    const [dupMat]: any = await conn.query(
      "SELECT material_code, COUNT(*) as cnt FROM materials GROUP BY material_code HAVING cnt > 1"
    );
    assert(dupMat.length === 0, 'No duplicate material codes', `Duplicates found: ${dupMat.length}`);

    // Check for duplicate labour phone numbers or aadhar
    const [dupLabPhone]: any = await conn.query(
      "SELECT contact_number, COUNT(*) as cnt FROM labours WHERE contact_number IS NOT NULL GROUP BY contact_number HAVING cnt > 1"
    );
    const [dupLabAadhar]: any = await conn.query(
      "SELECT aadhar_id, COUNT(*) as cnt FROM labours WHERE aadhar_id IS NOT NULL GROUP BY aadhar_id HAVING cnt > 1"
    );
    assert(
      dupLabPhone.length === 0 && dupLabAadhar.length === 0,
      'No duplicate labour contacts or national IDs',
      `Duplicate phones: ${dupLabPhone.length}, Duplicate aadhars: ${dupLabAadhar.length}`
    );

    // Check for duplicate vendor codes
    const [dupVen]: any = await conn.query(
      "SELECT vendor_code, COUNT(*) as cnt FROM vendors GROUP BY vendor_code HAVING cnt > 1"
    );
    assert(dupVen.length === 0, 'No duplicate vendor codes', `Duplicates found: ${dupVen.length}`);

    // Check for duplicate customer codes
    const [dupCust]: any = await conn.query(
      "SELECT customer_code, COUNT(*) as cnt FROM customers GROUP BY customer_code HAVING cnt > 1"
    );
    assert(dupCust.length === 0, 'No duplicate customer codes', `Duplicates found: ${dupCust.length}`);

    // Check for duplicate employee emails
    const [dupEmp]: any = await conn.query(
      "SELECT email, COUNT(*) as cnt FROM employees GROUP BY email HAVING cnt > 1"
    );
    assert(dupEmp.length === 0, 'No duplicate employee emails', `Duplicates found: ${dupEmp.length}`);

    // 3. Foreign Key / Relational Integrity Checks
    console.log('\n--- Checking Parent-Child Relational Integrity ---');

    // Customer countries & currencies exist
    const [invalidCustFk]: any = await conn.query(
      `SELECT c.customer_code, c.country_id, c.currency_id 
       FROM customers c 
       LEFT JOIN countries cnt ON c.country_id = cnt.country_id 
       LEFT JOIN currencies cur ON c.currency_id = cur.currency_id 
       WHERE (c.country_id IS NOT NULL AND cnt.country_id IS NULL)
          OR (c.currency_id IS NOT NULL AND cur.currency_id IS NULL)`
    );
    assert(
      invalidCustFk.length === 0,
      'All customers have valid country and currency relations',
      `Orphans found: ${invalidCustFk.length}`
    );

    // Employee role relations exist
    const [invalidEmpRole]: any = await conn.query(
      `SELECT e.employee_code, e.role_id 
       FROM employees e 
       LEFT JOIN roles r ON e.role_id = r.role_id 
       WHERE r.role_id IS NULL`
    );
    assert(
      invalidEmpRole.length === 0,
      'All employees have valid role relations',
      `Orphans found: ${invalidEmpRole.length}`
    );

    // Holidays calendar relations exist
    const [invalidHols]: any = await conn.query(
      `SELECT h.id, h.calendar_id 
       FROM holidays h 
       LEFT JOIN company_calendar c ON h.calendar_id = c.id 
       WHERE c.id IS NULL`
    );
    assert(
      invalidHols.length === 0,
      'All holidays link to valid company calendars',
      `Orphans found: ${invalidHols.length}`
    );

    // 4. Strict Idempotency Verification Test
    console.log('\n--- Checking Strict Idempotency (Re-running Migration 145) ---');
    const migrationPath = path.resolve(__dirname, '../../../database/migrations/145_comprehensive_demo_master_data_setup.sql');
    const migrationSql = fs.readFileSync(migrationPath, 'utf8');

    // Execute the migration again
    await conn.query(migrationSql);

    // Verify all counts are identical
    let allCountsMatch = true;
    for (const c of expectedCounts) {
      const sql = `SELECT COUNT(*) as cnt FROM ${c.table}${c.filter ? ' WHERE ' + c.filter : ''}`;
      const [rows]: any = await conn.query(sql);
      const countAfter = rows[0].cnt;
      const key = c.table + (c.filter ? '_' + c.filter : '');
      const countBefore = countsBefore[key];
      if (countAfter !== countBefore) {
        allCountsMatch = false;
        console.error(`Count changed for ${c.table}: Before=${countBefore}, After=${countAfter}`);
      }
    }

    assert(
      allCountsMatch,
      'Migration 145 is strictly idempotent (0 duplicate records added on re-run)',
      'All table record counts remain identical after re-execution'
    );

    console.log('\n================================================================');
    console.log(`TEST SUMMARY: ${passedTests} / ${totalTests} passed`);
    console.log('================================================================\n');

    if (passedTests === totalTests) {
      console.log('ALL MASTER DATA AND DUPLICATE PREVENTION VERIFICATIONS PASSED!\n');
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

runMasterDataCompletenessTest();

