process.env.NODE_ENV = 'test';

import http from 'http';
import bcrypt from 'bcrypt';
import app from '../app';
import { dbPool } from '../config/db';

interface HttpResult {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: any;
  rawBuffer: Buffer;
}

function assert(cond: boolean, label: string, detail?: any) {
  if (!cond) {
    console.error(`❌ [FAIL] ${label}`, detail !== undefined ? detail : '');
    throw new Error(`Assertion failed: ${label}`);
  }
  console.log(`✅ [PASS] ${label}`);
}

async function reqJson(
  baseUrl: string,
  method: string,
  path: string,
  token?: string,
  payload?: any
): Promise<HttpResult> {
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  let bodyStr: string | undefined;
  if (payload !== undefined) {
    bodyStr = JSON.stringify(payload);
    headers['Content-Type'] = 'application/json';
  }

  const url = `${baseUrl}${path}`;
  const res = await fetch(url, { method, headers, body: bodyStr });
  const arrBuf = await res.arrayBuffer();
  const rawBuffer = Buffer.from(arrBuf);
  const ct = String(res.headers.get('content-type') || '');
  let parsed: any = null;
  if (ct.includes('application/json') || rawBuffer.toString('utf8').trim().startsWith('{')) {
    try {
      parsed = JSON.parse(rawBuffer.toString('utf8'));
    } catch {
      parsed = rawBuffer.toString('utf8');
    }
  } else {
    parsed = rawBuffer.toString('utf8');
  }
  const hdrObj: http.IncomingHttpHeaders = {};
  res.headers.forEach((v, k) => {
    hdrObj[k.toLowerCase()] = v;
  });
  return { status: res.status, headers: hdrObj, body: parsed, rawBuffer };
}

async function runMultiCustomerE2ETests() {
  console.log('==============================================================================');
  console.log('🧪 MULTI-CUSTOMER PROJECT & CUSTOMER PORTAL E2E + CONCURRENCY TEST SUITE');
  console.log('==============================================================================');

  const ts = Date.now().toString().slice(-6);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  const createdIds = {
    employeeId: 0,
    categoryId: 0,
    projectTypeId: 0,
    customerIds: [] as number[],
    projectIds: [] as number[],
    quotationIds: [] as number[],
  };

  try {
    // ── 0. SETUP: Temp Super Admin + Currency + Tax + Project Type ──
    const [roles]: any = await dbPool.query(`SELECT role_id FROM roles WHERE role_name = 'Super Admin' LIMIT 1`);
    const superRoleId = roles[0]?.role_id || 4;
    const empCode = `E2EAD-${ts}`;
    const empPass = 'TestPass@123';
    const empHash = await bcrypt.hash(empPass, 10);
    const [empRes]: any = await dbPool.query(
      `INSERT INTO employees (employee_code, name, email, password_hash, role_id, status)
       VALUES (?, ?, ?, ?, ?, 'active')`,
      [empCode, `E2E Super Admin ${ts}`, `e2eadmin_${ts}@example.com`, empHash, superRoleId]
    );
    createdIds.employeeId = empRes.insertId;

    const loginRes = await reqJson(baseUrl, 'POST', '/auth/login', undefined, {
      employee_code: empCode,
      password: empPass,
    });
    assert(loginRes.status === 200 && loginRes.body?.data?.accessToken, 'Super Admin HTTP login succeeds', loginRes.body);
    const adminToken: string = loginRes.body.data.accessToken;

    const [currRows]: any = await dbPool.query(`SELECT currency_id, currency_code FROM currencies WHERE status = 1 ORDER BY currency_id ASC LIMIT 1`);
    const currencyId = currRows[0]?.currency_id || 1;

    const [taxRows]: any = await dbPool.query(`SELECT tax_id, tax_name, tax_percentage, tax_type FROM taxes WHERE status = 1 ORDER BY tax_percentage ASC LIMIT 1`);
    const taxRow = taxRows[0] || null;

    const [ptRows]: any = await dbPool.query(`SELECT type_id FROM project_types WHERE status = 1 LIMIT 1`);
    let projectTypeId = ptRows[0]?.type_id;
    if (!projectTypeId) {
      const [ptIns]: any = await dbPool.query(`INSERT INTO project_types (type_code, type_name, status) VALUES (?, ?, 1)`, [`PT-${ts}`, `Commercial Services ${ts}`]);
      projectTypeId = ptIns.insertId;
      createdIds.projectTypeId = projectTypeId;
    }

    // Create 3 Test Customers (Cust A, Cust B, Cust C)
    const createCust = async (idx: string, name: string) => {
      const r = await reqJson(baseUrl, 'POST', '/customers', adminToken, {
        customer_code: `MC-C${idx}-${ts}`,
        customer_name: name,
        email: `mc_${idx.toLowerCase()}_${ts}@example.com`,
        contact_number: `98000${ts.slice(-5)}`,
        status: 'active',
      });
      assert(r.status === 201 && r.body?.data?.customer_id, `Create Customer ${name}`, r.body);
      createdIds.customerIds.push(r.body.data.customer_id);
      return Number(r.body.data.customer_id);
    };

    const custAId = await createCust('A', `Alpha Enterprise ${ts}`);
    const custBId = await createCust('B', `Beta Logistics ${ts}`);
    const custCId = await createCust('C', `Gamma Holdings ${ts}`);

    // =========================================================================
    // TEST A: SINGLE-CUSTOMER REGRESSION WORKFLOW
    // =========================================================================
    console.log('\n--- TEST A: Single-Customer Regression Check ---');
    const singleProjRes = await reqJson(baseUrl, 'POST', '/projects', adminToken, {
      project_code: `SC-PRJ-${ts}`,
      project_name: `Single Customer Baseline ${ts}`,
      customer_management_type: 'single_customer',
      customer_id: custAId,
      project_type_id: projectTypeId,
      currency_id: currencyId,
      status: 'active',
      modules: ['discipline'],
    });
    assert(singleProjRes.status === 201 && singleProjRes.body?.data?.project_id, 'Single-Customer project created', singleProjRes.body);
    const singleProjId = Number(singleProjRes.body.data.project_id);
    createdIds.projectIds.push(singleProjId);

    const singleQuotRes = await reqJson(baseUrl, 'POST', '/quotations', adminToken, {
      quotation_code: `SC-QT-${ts}`,
      customer_id: custAId,
      project_id: singleProjId,
      project_type_id: projectTypeId,
      currency_id: currencyId,
      exchange_rate: 1,
      quotation_date: new Date().toISOString().slice(0, 10),
      validity_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
      quotation_type: 'discipline',
      subtotal_amount: 100000,
      discount_amount: 0,
      tax_amount: 0,
      total_amount: 100000,
      disciplines: [
        { discipline_name: 'Core Retainer', item_name: 'Baseline Advisory', description: 'Phase 1', quantity: 1, unit: 'Lot', rate: 100000, amount: 100000, status: 'pending' },
      ],
      payment_slabs: [
        { slab_name: 'Sign-off', percentage: 100, description: 'Full stage' },
      ],
    });
    assert(singleQuotRes.status === 201 && singleQuotRes.body?.data?.quotation_id, 'Single-Customer quotation created', singleQuotRes.body);
    const singleQuotId = Number(singleQuotRes.body.data.quotation_id);
    createdIds.quotationIds.push(singleQuotId);

    const singleAppRes = await reqJson(baseUrl, 'PATCH', `/quotations/${singleQuotId}/status`, adminToken, { status: 'approved' });
    assert(singleAppRes.status === 200, 'Single-Customer quotation approved', singleAppRes.body);

    // =========================================================================
    // TEST B: MULTI-CUSTOMER NON-BUILDING WORKFLOW & CONCURRENCY GUARDS
    // =========================================================================
    console.log('\n--- TEST B: Multi-Customer Non-Building E2E + Double-Booking/Double-Invoice Concurrency ---');

    // 1. Allocation Category Master (Non-building: Commercial IT/Service Package)
    const catRes = await reqJson(baseUrl, 'POST', '/masters/allocation-categories', adminToken, {
      category_code: `SRVP-${ts}`,
      category_name: `Managed Service Package ${ts}`,
      project_type_id: projectTypeId,
      description: 'Project-agnostic service delivery package',
      status: 'active',
    });
    assert(catRes.status === 201 || catRes.status === 200, 'Allocation Category Master created', catRes.body);
    const categoryId = Number(catRes.body?.data?.id || 0);
    createdIds.categoryId = categoryId;

    // 2. Multi-Customer Project (customer_id = null!)
    const mcProjRes = await reqJson(baseUrl, 'POST', '/projects', adminToken, {
      project_code: `MC-PRJ-${ts}`,
      project_name: `Managed Delivery Program ${ts}`,
      customer_management_type: 'multiple_customers',
      customer_id: null,
      project_type_id: projectTypeId,
      currency_id: currencyId,
      status: 'active',
      modules: ['discipline'],
    });
    assert(mcProjRes.status === 201 && mcProjRes.body?.data?.project_id, 'Multi-Customer project created with NULL customer_id', mcProjRes.body);
    const mcProjId = Number(mcProjRes.body.data.project_id);
    createdIds.projectIds.push(mcProjId);

    // Guard check: switching back to single_customer fails once allocations exist; batch generate 3 packages
    const batchRes = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/allocations`, adminToken, {
      items: [
        { allocation_code: `PKG-101-${ts}`, allocation_name: 'Cloud Infrastructure Retainer', category_id: categoryId || null, unit_symbol: 'Seats', quantity_or_size: 50, base_rate: 2000, base_value: 100000 },
        { allocation_code: `PKG-102-${ts}`, allocation_name: 'SOC Security Suite', category_id: categoryId || null, unit_symbol: 'Nodes', quantity_or_size: 40, base_rate: 5000, base_value: 200000 },
        { allocation_code: `PKG-103-${ts}`, allocation_name: 'Disaster Recovery Pack', category_id: categoryId || null, unit_symbol: 'TB', quantity_or_size: 10, base_rate: 8000, base_value: 80000 },
      ],
    });
    assert(batchRes.status === 201 || batchRes.status === 200, 'Batch created 3 non-building allocations', batchRes.body);
    const allocsListRes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/allocations`, adminToken);
    const allocs = allocsListRes.body?.data || [];
    assert(allocs.length === 3, 'Fetched 3 allocations cleanly', allocs);
    const pkg101Id = Number(allocs[0].id);
    const pkg102Id = Number(allocs[1].id);
    const pkg103Id = Number(allocs[2].id);

    // 3. Concurrency Double-Booking Test on PKG-101
    const [bookR1, bookR2] = await Promise.all([
      reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/allocate`, adminToken, {
        allocation_id: pkg101Id,
        customer_id: custAId,
        status: 'active',
        booking_date: new Date().toISOString().slice(0, 10),
        base_amount: 100000,
        discount_amount: 0,
        tax_percentage: 0,
        tax_amount: 0,
        agreement_value: 100000,
        co_applicants: [{ co_applicant_name: 'Joint Operations Partner', relationship: 'Partner', contact_number: '9999900001' }],
      }),
      reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/allocate`, adminToken, {
        allocation_id: pkg101Id,
        customer_id: custBId,
        status: 'active',
        booking_date: new Date().toISOString().slice(0, 10),
        base_amount: 100000,
        discount_amount: 0,
        tax_percentage: 0,
        tax_amount: 0,
        agreement_value: 100000,
      }),
    ]);
    const bookStatuses = [bookR1.status, bookR2.status].sort();
    assert(
      bookStatuses.includes(201) && bookStatuses.includes(409),
      `Concurrent double-booking on same allocation returned 1x 201 and 1x 409 Conflict (got [${bookStatuses.join(', ')}])`,
      { bookR1: bookR1.body, bookR2: bookR2.body }
    );

    const pcAWrap = bookR1.status === 201 ? bookR1.body.data : bookR2.body.data;
    const pcAResRow = pcAWrap?.customer || pcAWrap;
    const pcAWinnerCustId = Number(pcAResRow.customer_id);
    const loserCustId = pcAWinnerCustId === custAId ? custBId : custAId;
    const pcAId = Number(pcAResRow.project_customer_id || pcAResRow.id);

    // Assign loser customer cleanly to PKG-102
    const bookBRes = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/allocate`, adminToken, {
      allocation_id: pkg102Id,
      customer_id: loserCustId,
      status: 'active',
      booking_date: new Date().toISOString().slice(0, 10),
      base_amount: 200000,
      discount_amount: 0,
      tax_percentage: 0,
      tax_amount: 0,
      agreement_value: 200000,
    });
    const pcBWrap = bookBRes.body?.data;
    const pcBRow = pcBWrap?.customer || pcBWrap;
    assert(bookBRes.status === 201 && Number(pcBRow?.project_customer_id || pcBRow?.id) > 0, 'Assigned second customer cleanly to PKG-102', bookBRes.body);
    const pcBId = Number(pcBRow.project_customer_id || pcBRow.id);

    // Assign Cust C to PKG-103 temporarily for unbilled cancellation test
    const bookTempRes = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/allocate`, adminToken, {
      allocation_id: pkg103Id,
      customer_id: custCId,
      status: 'booked',
      booking_date: new Date().toISOString().slice(0, 10),
      base_amount: 80000,
      discount_amount: 0,
      tax_percentage: 0,
      tax_amount: 0,
      agreement_value: 80000,
    });
    const pcTempWrap = bookTempRes.body?.data;
    const pcTempRow = pcTempWrap?.customer || pcTempWrap;
    assert(bookTempRes.status === 201 && Number(pcTempRow?.project_customer_id || pcTempRow?.id) > 0, 'Assigned PKG-103 for cancellation test', bookTempRes.body);
    const pcTempCancelId = Number(pcTempRow.project_customer_id || pcTempRow.id);

    // 4. Separate Customer Quotations & Approvals
    const createMcQuote = async (suffix: string, custId: number, pcId: number, allocId: number, subTotal: number, disc: number, useTax: boolean) => {
      const pct = useTax && taxRow ? Number(taxRow.tax_percentage || 0) : 0;
      const taxable = subTotal - disc;
      const taxAmt = Math.round(((taxable * pct) / 100) * 100) / 100;
      const grand = Math.round((taxable + taxAmt) * 100) / 100;
      const qr = await reqJson(baseUrl, 'POST', '/quotations', adminToken, {
        quotation_code: `MC-QT-${suffix}-${ts}`,
        customer_id: custId,
        project_id: mcProjId,
        project_customer_id: pcId,
        allocation_id: allocId,
        project_type_id: projectTypeId,
        currency_id: currencyId,
        exchange_rate: 1,
        quotation_date: new Date().toISOString().slice(0, 10),
        validity_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
        quotation_type: 'discipline',
        discount_type: disc > 0 ? 'fixed' : 'none',
        discount_amount: disc,
        subtotal_amount: subTotal,
        tax_id: useTax && taxRow ? taxRow.tax_id : null,
        tax_percentage: pct,
        tax_amount: taxAmt,
        total_amount: grand,
        taxes: useTax && taxRow ? [{ tax_id: taxRow.tax_id, tax_percentage: pct, tax_name: taxRow.tax_name, tax_type: taxRow.tax_type }] : [],
        disciplines: [
          { discipline_name: `Deliverable ${suffix}`, item_name: `Scope ${suffix}`, description: 'Service delivery', quantity: 1, unit: 'Lot', rate: subTotal, amount: subTotal, status: 'pending' },
        ],
        payment_slabs: [
          { slab_name: 'Milestone 1', percentage: 50, description: 'Initial' },
          { slab_name: 'Milestone 2', percentage: 50, description: 'Final' },
        ],
      });
      assert(qr.status === 201 && qr.body?.data?.quotation_id, `Create Multi-Customer Quotation ${suffix}`, qr.body);
      const qId = Number(qr.body.data.quotation_id);
      createdIds.quotationIds.push(qId);

      const appQr = await reqJson(baseUrl, 'PATCH', `/quotations/${qId}/status`, adminToken, { status: 'approved' });
      assert(appQr.status === 200, `Approve Multi-Customer Quotation ${suffix}`, appQr.body);
      return { quotationId: qId, subtotal: subTotal, discount: disc, taxAmt, grand };
    };

    const quotAInfo = await createMcQuote('A', pcAWinnerCustId, pcAId, pkg101Id, 100000, 10000, true);
    const quotBInfo = await createMcQuote('B', loserCustId, pcBId, pkg102Id, 200000, 0, true);
    const quotAId = quotAInfo.quotationId;

    // Verify projects.customer_id remained NULL
    const [projCheckRows]: any = await dbPool.query(`SELECT customer_id FROM projects WHERE project_id = ?`, [mcProjId]);
    assert(projCheckRows[0]?.customer_id === null, 'Multi-Customer project customer_id remained NULL after quotation approvals');

    // Fetch workspace A to verify synced agreed value from Quotation A
    const wsARes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/customers/${pcAId}/workspace`, adminToken);
    const syncedAgreedA = Number(wsARes.body?.data?.customer?.agreement_value || 0);
    assert(syncedAgreedA > 0, `Synced agreed value for Customer A = ${syncedAgreedA}`, wsARes.body?.data?.customer);

    // 5. Percentage Slabs + Final-Row Rounding on pcA (33.33% + 33.33% + 33.34% = 100%)
    const slabsSaveA = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/${pcAId}/slabs`, adminToken, {
      slabs: [
        { slab_name: 'Stage 1', percentage: 33.33, trigger_type: 'date' },
        { slab_name: 'Stage 2', percentage: 33.33, trigger_type: 'milestone' },
        { slab_name: 'Stage 3', percentage: 33.34, trigger_type: 'completion' },
      ],
    });
    assert(slabsSaveA.status === 200 && Array.isArray(slabsSaveA.body?.data), 'Saved percentage slabs for Customer A', slabsSaveA.body);
    const pcASlabs = slabsSaveA.body.data;
    const sumSlabsA = pcASlabs.reduce((s: number, sl: any) => s + Number(sl.calculated_amount || sl.fixed_amount || 0), 0);
    assert(
      Math.abs(sumSlabsA - syncedAgreedA) < 0.02,
      `Percentage slabs final-row rounding matches agreed value ${syncedAgreedA} (got ${sumSlabsA})`,
      pcASlabs
    );

    // Fetch Customer B slabs for later cross-customer isolation verification
    const slabsBRes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/customers/${pcBId}/slabs`, adminToken);
    const pcBSlabs = slabsBRes.body?.data || [];
    assert(pcBSlabs.length >= 2, 'Customer B has its own isolated payment slabs');

    // 6. Concurrent Duplicate Slab Invoice Generation -> MUST yield 1x 201 and 1x 409 Conflict
    const targetSlabA1Id = Number(pcASlabs[0].id);
    const [invRace1, invRace2] = await Promise.all([
      reqJson(baseUrl, 'POST', '/invoices/generate', adminToken, {
        type: 'milestone',
        project_id: mcProjId,
        project_customer_id: pcAId,
        allocation_id: pkg101Id,
        slab_ids: [targetSlabA1Id],
      }),
      reqJson(baseUrl, 'POST', '/invoices/generate', adminToken, {
        type: 'milestone',
        project_id: mcProjId,
        project_customer_id: pcAId,
        allocation_id: pkg101Id,
        slab_ids: [targetSlabA1Id],
      }),
    ]);
    const invRaceStatuses = [invRace1.status, invRace2.status].sort();
    assert(
      invRaceStatuses.includes(201) && invRaceStatuses.includes(409),
      `Concurrent duplicate slab invoice generation returned 1x 201 and 1x 409 (got [${invRaceStatuses.join(', ')}])`,
      { invRace1: invRace1.body, invRace2: invRace2.body }
    );
    const invA1Data = invRace1.status === 201 ? invRace1.body.data : invRace2.body.data;
    const invA1Obj = Array.isArray(invA1Data) ? invA1Data[0] : (invA1Data?.invoices?.[0] || invA1Data);
    const invA1Id = Number(invA1Obj?.invoice_id || 0);
    assert(invA1Id > 0, 'Winner slab invoice A1 ID resolved', invA1Data);
    assert(
      Math.abs(Number(invA1Obj.total_amount) - 31496.85) < 0.02,
      `Slab A1 (33.33%) invoice total = 31496.85 (no double-tax/discount, got ${invA1Obj.total_amount})`,
      invA1Obj
    );

    // Also generate 1 invoice for Customer B before transfer
    const invB1Res = await reqJson(baseUrl, 'POST', '/invoices/generate', adminToken, {
      type: 'milestone',
      project_id: mcProjId,
      project_customer_id: pcBId,
      allocation_id: pkg102Id,
      slab_ids: [Number(pcBSlabs[0].id)],
    });
    assert(invB1Res.status === 201, 'Customer B slab invoice generated cleanly', invB1Res.body);
    const invB1Data = invB1Res.body?.data;
    const invB1Obj = Array.isArray(invB1Data) ? invB1Data[0] : (invB1Data?.invoices?.[0] || invB1Data);
    const invB1Id = Number(invB1Obj?.invoice_id || 0);
    assert(invB1Id > 0, 'Customer B slab invoice B1 ID resolved', invB1Data);

    // 7. Completed-Work Demand (Without Survey & With Survey) + Double Demand->Invoice 409 Guard
    const demandNoSurveyRes = await reqJson(baseUrl, 'POST', '/demands/survey-completion', adminToken, {
      project_id: mcProjId,
      customer_id: pcAWinnerCustId,
      quotation_id: quotAId,
      project_customer_id: pcAId,
      allocation_id: pkg101Id,
      reporting_period_from: new Date().toISOString().slice(0, 10),
      reporting_period_to: new Date().toISOString().slice(0, 10),
      work_description: 'Phase 1 Cloud Deployment Completed',
      tax_percentage: 5,
      tax_name: 'VAT 5%',
      items: [
        { item_name: 'Cloud Node Provisioning', description: '50 nodes online', unit: 'Seats', approved_quantity: 10, approved_rate: 1000, completion_percentage: 100 },
      ],
    });
    assert(demandNoSurveyRes.status === 201 && demandNoSurveyRes.body?.data?.demand_id, 'Created Completed-Work Demand WITHOUT survey for Customer A', demandNoSurveyRes.body);
    const demandNoSurveyId = Number(demandNoSurveyRes.body.data.demand_id);

    const demandWithSurveyRes = await reqJson(baseUrl, 'POST', '/demands/survey-completion', adminToken, {
      project_id: mcProjId,
      customer_id: pcAWinnerCustId,
      quotation_id: quotAId,
      project_customer_id: pcAId,
      allocation_id: pkg101Id,
      reporting_period_from: new Date().toISOString().slice(0, 10),
      reporting_period_to: new Date().toISOString().slice(0, 10),
      work_description: 'Phase 2 Audit Verification',
      tax_percentage: 5,
      tax_name: 'VAT 5%',
      items: [
        { item_name: 'Security Sign-off', description: 'Verified QA checklist', unit: 'Lot', approved_quantity: 1, approved_rate: 5000, completion_percentage: 100 },
      ],
      survey: {
        report_number: `SRVE2E-${ts}`,
        document_number: 'QA-E2E-01',
        revision_number: 'R1',
        prepared_by_name: 'QA Lead',
        verified_by_name: 'Director',
        endorsed_by_name: 'Client Rep',
        observations: 'All deliverables verified',
        location_details: 'Cloud Region Zone A',
        photos: [],
      },
    });
    assert(demandWithSurveyRes.status === 201 && demandWithSurveyRes.body?.data?.demand_id, 'Created Completed-Work Demand WITH survey for Customer A', demandWithSurveyRes.body);

    const [demInv1, demInv2] = await Promise.all([
      reqJson(baseUrl, 'POST', `/demands/${demandNoSurveyId}/generate-invoice`, adminToken),
      reqJson(baseUrl, 'POST', `/demands/${demandNoSurveyId}/generate-invoice`, adminToken),
    ]);
    const demInvStatuses = [demInv1.status, demInv2.status].sort();
    assert(
      (demInvStatuses.includes(200) || demInvStatuses.includes(201)) && demInvStatuses.includes(409),
      `Concurrent double Demand->Invoice returned 1x success (200/201) and 1x 409 Conflict (got [${demInvStatuses.join(', ')}])`,
      { demInv1: demInv1.body, demInv2: demInv2.body }
    );

    // =========================================================================
    // TEST C: CROSS-CUSTOMER FIFO RECEIPT ISOLATION
    // =========================================================================
    console.log('\n--- TEST C: Cross-Customer FIFO Receipt Isolation ---');
    // Overpay Customer A hugely (500,000) and verify ZERO paisa leaks onto Customer B's invoice/slabs
    const hugePayment = 500000;
    const recARes = await reqJson(baseUrl, 'POST', '/receipts', adminToken, {
      project_id: mcProjId,
      customer_id: pcAWinnerCustId,
      project_customer_id: pcAId,
      allocation_id: pkg101Id,
      total_amount_received: hugePayment,
      receipt_date: new Date().toISOString().slice(0, 10),
      payment_mode: 'BANK_TRANSFER',
      allocation_method: 'fifo',
      remarks: 'Large advance from Customer A',
    });
    assert((recARes.status === 200 || recARes.status === 201) && recARes.body?.data, 'Recorded overpayment receipt for Customer A', recARes.body);
    assert(
      Number(recARes.body.data.unallocated_amount || 0) > 0,
      'Excess payment remained as unallocated credit on Customer A receipt',
      recARes.body.data
    );

    const [invBCheckRows]: any = await dbPool.query(
      `SELECT i.status, COALESCE((SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra JOIN customer_receipt_vouchers cr ON ra.receipt_id = cr.receipt_id WHERE ra.invoice_id = i.invoice_id AND COALESCE(cr.is_cancelled, 0) = 0), 0) AS paid_amount FROM invoices i WHERE i.invoice_id = ?`,
      [invB1Id]
    );
    const [slabBCheckRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(paid_amount), 0) AS total_slab_paid FROM payment_slabs WHERE project_customer_id = ?`,
      [pcBId]
    );
    assert(
      Number(invBCheckRows[0]?.paid_amount || 0) === 0 && Number(slabBCheckRows[0]?.total_slab_paid || 0) === 0 && invBCheckRows[0]?.status !== 'paid',
      `ZERO cross-customer leakage: Customer B invoice & slabs stayed completely unpaid`,
      { invB: invBCheckRows[0], slabB: slabBCheckRows[0] }
    );

    // =========================================================================
    // TEST D: ALLOCATION TRANSFER AUDIT SPLIT & CANCELLATION GUARD/RELEASE
    // =========================================================================
    console.log('\n--- TEST D: Allocation Transfer & Cancellation Rules ---');
    // Cancel unbilled PKG-103 agreement -> allowed and releases allocation back to available
    const cancelUnbilledRes = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/${pcTempCancelId}/cancel`, adminToken, {
      reason: 'Client rescinded unbilled booking before invoicing',
    });
    assert(cancelUnbilledRes.status === 200, 'Cancelled unbilled agreement & released PKG-103 back to available', cancelUnbilledRes.body);

    const [pkg103Check]: any = await dbPool.query(`SELECT status FROM project_allocations WHERE id = ?`, [pkg103Id]);
    assert(pkg103Check[0]?.status === 'available', `PKG-103 status reset to 'available' (got ${pkg103Check[0]?.status})`);

    // Attempt cancelling Customer A (has posted invoices & receipts) -> MUST BE BLOCKED!
    const cancelBilledRes = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/${pcAId}/cancel`, adminToken, {
      reason: 'Attempting illegal cancellation after invoicing',
    });
    assert(
      cancelBilledRes.status === 400 || cancelBilledRes.status === 409,
      `Blocked cancellation on billed Customer A agreement (HTTP ${cancelBilledRes.status})`,
      cancelBilledRes.body
    );

    // Transfer PKG-102 from loserCustId (pcBId) to custCId (when pcBId has 1 existing invoice invB1Id!)
    const transferRes = await reqJson(baseUrl, 'POST', `/projects/${mcProjId}/customers/${pcBId}/transfer`, adminToken, {
      new_customer_id: custCId,
      transfer_reason: 'Corporate entity novation to Gamma Holdings',
      new_agreement_value: 250000,
    });
    assert(transferRes.status === 200 || transferRes.status === 201, 'Transferred PKG-102 to Gamma Holdings cleanly', transferRes.body);
    let pcCId = Number(
      transferRes.body?.data?.incoming_project_customer_id ||
      transferRes.body?.data?.new_project_customer_id ||
      transferRes.body?.data?.incoming?.id ||
      transferRes.body?.data?.customer?.project_customer_id ||
      transferRes.body?.data?.id ||
      0
    );
    if (!pcCId) {
      const [activeTransRows]: any = await dbPool.query(
        `SELECT id FROM project_customers WHERE project_id = ? AND allocation_id = ? AND status = 'active' AND is_deleted = 0 LIMIT 1`,
        [mcProjId, pkg102Id]
      );
      pcCId = Number(activeTransRows[0]?.id || 0);
    }
    assert(pcCId > 0, 'Resolved incoming transferred agreement ID', transferRes.body);

    const [pcSplitRows]: any = await dbPool.query(`SELECT id, status, customer_id FROM project_customers WHERE id IN (?, ?) ORDER BY id ASC`, [pcBId, pcCId]);
    const outgoingRow = pcSplitRows.find((r: any) => Number(r.id) === pcBId);
    const incomingRow = pcSplitRows.find((r: any) => Number(r.id) === pcCId);
    assert(
      outgoingRow?.status === 'transferred' && incomingRow?.status === 'active' && Number(incomingRow?.customer_id) === custCId,
      'Transfer cleanly split agreement: outgoing marked transferred, incoming active',
      pcSplitRows
    );
    const [histInvCheck]: any = await dbPool.query(`SELECT project_customer_id, customer_id FROM invoices WHERE invoice_id = ?`, [invB1Id]);
    assert(
      Number(histInvCheck[0]?.project_customer_id) === pcBId && Number(histInvCheck[0]?.customer_id) === loserCustId,
      'Pre-transfer historical invoice remained immutably under outgoing customer',
      histInvCheck[0]
    );

    // =========================================================================
    // TEST E: CONSOLIDATED FINANCIALS, EXPORTS & CUSTOMER PORTAL IDOR/AUTH
    // =========================================================================
    console.log('\n--- TEST E: Consolidated Financials, PDF/Excel Streams & Customer Portal Security ---');
    const consRes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/consolidated-financials`, adminToken);
    assert(consRes.status === 200 && consRes.body?.data?.consolidated_financials, 'Fetched consolidated project financials', consRes.body);
    const consFin = consRes.body.data.consolidated_financials;
    const invSum = consRes.body.data.inventory_summary;
    assert(Number(invSum.total_allocations) === 3 && Number(invSum.available) === 1, 'Inventory summary reflects 2 assigned + 1 released available allocation', invSum);
    assert(Number(consFin.consolidated_paid_amount) >= hugePayment - 1, 'Consolidated paid matches Customer A receipts accurately (no truncation of unallocated advance)', consFin);
    assert(Math.abs(Number(consFin.consolidated_outstanding_balance) - 105000) < 0.02, `Consolidated outstanding remains strictly 105,000 for unpaid Customer B (no cross-customer netting from A's overpayment, got ${consFin.consolidated_outstanding_balance})`, consFin);

    // Check PDF & Excel streams return 200 with valid binary/text headers
    const ledgerPdfRes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/customers/${pcAId}/ledger/pdf`, adminToken);
    assert(ledgerPdfRes.status === 200 && ledgerPdfRes.rawBuffer.subarray(0, 5).toString('utf8') === '%PDF-', 'Customer Ledger PDF streamed cleanly');

    const ledgerXlsRes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/customers/${pcAId}/ledger/excel`, adminToken);
    assert(ledgerXlsRes.status === 200 && ledgerXlsRes.rawBuffer.length > 50, 'Customer Ledger Excel streamed cleanly');

    const consXlsRes = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/consolidated-financials/excel`, adminToken);
    assert(consXlsRes.status === 200 && consXlsRes.rawBuffer.length > 50, 'Consolidated Project Financials Excel streamed cleanly');

    // Unauthenticated PDF/Portal blocking (401)
    const unauthPdfRes = await reqJson(baseUrl, 'GET', `/invoices/${invA1Id}/pdf`);
    assert(unauthPdfRes.status === 401, `Unauthenticated invoice PDF blocked with 401 Unauthorized (got ${unauthPdfRes.status})`);

    const unauthPortalRes = await reqJson(baseUrl, 'GET', `/portal/my-allocations`);
    assert(unauthPortalRes.status === 401, `Unauthenticated portal request blocked with 401 Unauthorized (got ${unauthPortalRes.status})`);

    // Provision Portal Accounts for pcAWinnerCustId & custCId
    const portalPass = 'ClientPass@123';
    const portARes = await reqJson(baseUrl, 'POST', `/customers/${pcAWinnerCustId}/portal-account`, adminToken, {
      login_identifier: `portal_a_${ts}@example.com`,
      password: portalPass,
      status: 'active',
    });
    assert(portARes.status === 200, 'Provisioned Customer Portal credentials for Customer A', portARes.body);

    const portalLoginA = await reqJson(baseUrl, 'POST', '/auth/login', undefined, {
      employee_code: `portal_a_${ts}@example.com`,
      password: portalPass,
    });
    assert(portalLoginA.status === 200 && portalLoginA.body?.data?.accessToken, 'Customer Portal login succeeds', portalLoginA.body);
    const portalAToken: string = portalLoginA.body.data.accessToken;

    // Customer A fetches own allocations & ledger PDF -> 200
    const myAllocRes = await reqJson(baseUrl, 'GET', '/portal/my-allocations', portalAToken);
    assert(
      myAllocRes.status === 200 && (myAllocRes.body?.data?.allocations || []).some((a: any) => Number(a.project_customer_id) === pcAId),
      'Customer Portal /my-allocations returns Customer A allocation',
      myAllocRes.body
    );

    const ownPortalPdf = await reqJson(baseUrl, 'GET', `/portal/allocations/${pcAId}/ledger/pdf`, portalAToken);
    assert(ownPortalPdf.status === 200 && ownPortalPdf.rawBuffer.subarray(0, 5).toString('utf8') === '%PDF-', 'Customer Portal owns ledger PDF downloads cleanly');

    // IDOR Checks: Customer A tries accessing Customer B/C allocation, Customer B invoice PDF, and Staff Consolidated Endpoint -> 403 Forbidden!
    const idorPcRes = await reqJson(baseUrl, 'GET', `/portal/allocations/${pcCId}`, portalAToken);
    assert(idorPcRes.status === 403, `IDOR blocked: Customer A reading Customer C allocation returned 403 (got ${idorPcRes.status})`);

    const idorInvRes = await reqJson(baseUrl, 'GET', `/portal/invoices/${invB1Id}/pdf`, portalAToken);
    assert(idorInvRes.status === 403, `IDOR blocked: Customer A reading Customer B invoice PDF returned 403 (got ${idorInvRes.status})`);

    const idorStaffCons = await reqJson(baseUrl, 'GET', `/projects/${mcProjId}/consolidated-financials`, portalAToken);
    assert(idorStaffCons.status === 403, `RBAC blocked: Customer Portal user blocked from internal consolidated endpoint with 403 (got ${idorStaffCons.status})`);

    console.log('\n==============================================================================');
    console.log('🎉 ALL MULTI-CUSTOMER & CUSTOMER PORTAL E2E TESTS + CONCURRENCY GUARDS PASSED!');
    console.log('==============================================================================');
  } finally {
    // Clean up all synthetic rows in reverse FK order
    const safeDel = async (sql: string, params: any[] = []) => {
      try {
        await dbPool.query(sql, params);
      } catch (_e) {}
    };
    try {
      if (createdIds.projectIds.length > 0) {
        const pidList = createdIds.projectIds.join(',');
        await safeDel(`DELETE FROM receipt_allocations WHERE receipt_id IN (SELECT receipt_id FROM customer_receipt_vouchers WHERE project_id IN (${pidList}))`);
        await safeDel(`DELETE FROM financial_transaction_history WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM customer_receipt_vouchers WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM invoice_payments WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pidList}))`);
        await safeDel(`DELETE FROM invoice_item_sources WHERE invoice_item_id IN (SELECT item_id FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pidList})))`);
        await safeDel(`DELETE FROM invoice_items WHERE invoice_id IN (SELECT invoice_id FROM invoices WHERE project_id IN (${pidList}))`);
        await safeDel(`DELETE FROM invoices WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM discipline_demand_items WHERE demand_id IN (SELECT demand_id FROM discipline_demands WHERE project_id IN (${pidList}))`);
        await safeDel(`DELETE FROM discipline_demands WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM site_survey_photo_disciplines WHERE photo_id IN (SELECT photo_id FROM site_survey_photos WHERE survey_id IN (SELECT survey_id FROM site_surveys WHERE project_id IN (${pidList})))`);
        await safeDel(`DELETE FROM site_survey_photos WHERE survey_id IN (SELECT survey_id FROM site_surveys WHERE project_id IN (${pidList}))`);
        await safeDel(`DELETE FROM site_surveys WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM payment_slabs WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM customer_co_applicants WHERE project_customer_id IN (SELECT id FROM project_customers WHERE project_id IN (${pidList}))`);
        await safeDel(`DELETE FROM customer_tds_credits WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM billing_master WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM module_billing_details WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM billing_schedules WHERE project_id IN (${pidList})`);
      }
      if (createdIds.quotationIds.length > 0) {
        const qidList = createdIds.quotationIds.join(',');
        await safeDel(`DELETE FROM payment_slabs WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM quotation_disciplines WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM quotation_modules WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM quotation_wbs_items WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM quotation_taxes WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM quotation_terms_snapshots WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM planning_revisions WHERE planning_id IN (SELECT id FROM planning WHERE quotation_id IN (${qidList}))`);
        await safeDel(`DELETE FROM planning_disciplines WHERE planning_id IN (SELECT id FROM planning WHERE quotation_id IN (${qidList}))`);
        await safeDel(`DELETE FROM planning_tasks WHERE planning_id IN (SELECT id FROM planning WHERE quotation_id IN (${qidList}))`);
        await safeDel(`DELETE FROM planning_wbs WHERE planning_id IN (SELECT id FROM planning WHERE quotation_id IN (${qidList}))`);
        await safeDel(`DELETE FROM planning_taxes WHERE planning_id IN (SELECT id FROM planning WHERE quotation_id IN (${qidList}))`);
        await safeDel(`DELETE FROM planning WHERE quotation_id IN (${qidList})`);
        await safeDel(`DELETE FROM quotations WHERE quotation_id IN (${qidList})`);
      }
      if (createdIds.projectIds.length > 0) {
        const pidList = createdIds.projectIds.join(',');
        await safeDel(`DELETE FROM project_customers WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM project_allocations WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM project_modules WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM project_wbs WHERE project_id IN (${pidList})`);
        await safeDel(`DELETE FROM projects WHERE project_id IN (${pidList})`);
      }
      if (createdIds.customerIds.length > 0) {
        const cidList = createdIds.customerIds.join(',');
        await safeDel(`DELETE FROM customer_portal_accounts WHERE customer_id IN (${cidList})`);
        await safeDel(`DELETE FROM customers WHERE customer_id IN (${cidList})`);
      }
      if (createdIds.categoryId) {
        await safeDel(`DELETE FROM allocation_categories WHERE id = ?`, [createdIds.categoryId]);
      }
      if (createdIds.projectTypeId) {
        await safeDel(`DELETE FROM project_types WHERE type_id = ?`, [createdIds.projectTypeId]);
      }
      if (createdIds.employeeId) {
        await safeDel(`DELETE FROM audit_logs WHERE user_id = ?`, [createdIds.employeeId]);
        await safeDel(`DELETE FROM employees WHERE employee_id = ?`, [createdIds.employeeId]);
      }
    } catch (cleanErr: any) {
      console.warn('⚠️ Cleanup warning:', cleanErr.message);
    }

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await dbPool.end();
  }
}

runMultiCustomerE2ETests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ E2E Suite Failed:', err);
    process.exit(1);
  });
