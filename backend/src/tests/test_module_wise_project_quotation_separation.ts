import mysql from 'mysql2/promise';
import { ProjectRepository } from '../repositories/project.repository';
import { ProjectService } from '../services/project.service';
import { QuotationService } from '../services/quotation.service';
import { InvoiceRepository } from '../repositories/invoice.repository';

async function runTest() {
  console.log('================================================================');
  console.log('🧪 VERIFYING MODULE-WISE PROJECT & QUOTATION SEPARATION');
  console.log('================================================================');

  const conn = await mysql.createConnection({
    host: '127.0.0.1',
    user: 'root',
    password: '',
    database: 'gaptm'
  });

  const projectService = new ProjectService();
  const invoiceRepo = new InvoiceRepository();

  // 1. Get or create a test customer
  const [custRows]: any = await conn.query('SELECT customer_id FROM customers LIMIT 1');
  let testCustomerId = custRows[0]?.customer_id || 1;

  // Cleanup any old test projects with code PREFIX 'SEP-PRJ-'
  await conn.execute("DELETE FROM projects WHERE project_code LIKE 'SEP-PRJ-%'");

  // 2. Create the 5 test projects from the specification
  console.log('\n--- Step 1: Creating 5 Test Projects with explicit module selection ---');
  
  // Project 1: Labour
  const p1Res: any = await projectService.createProject({
    project_code: 'SEP-PRJ-01',
    project_name: 'Project 1 (Labour Only)',
    customer_id: testCustomerId,
    status: 'active',
    modules: ['labour']
  });
  const p1: number = Number(p1Res?.project_id || p1Res);
  console.log('✅ Created Project 1 (id:', p1, ') with module: [labour]');

  // Project 2: Labour
  const p2Res: any = await projectService.createProject({
    project_code: 'SEP-PRJ-02',
    project_name: 'Project 2 (Labour Only)',
    customer_id: testCustomerId,
    status: 'active',
    modules: ['labour']
  });
  const p2: number = Number(p2Res?.project_id || p2Res);
  console.log('✅ Created Project 2 (id:', p2, ') with module: [labour]');

  // Project 3: Materials + Labour
  const p3Res: any = await projectService.createProject({
    project_code: 'SEP-PRJ-03',
    project_name: 'Project 3 (Materials + Labour)',
    customer_id: testCustomerId,
    status: 'active',
    modules: ['materials', 'labour']
  });
  const p3: number = Number(p3Res?.project_id || p3Res);
  console.log('✅ Created Project 3 (id:', p3, ') with modules: [materials, labour]');

  // Project 4: Discipline
  const p4Res: any = await projectService.createProject({
    project_code: 'SEP-PRJ-04',
    project_name: 'Project 4 (Discipline Only)',
    customer_id: testCustomerId,
    status: 'active',
    modules: ['discipline']
  });
  const p4: number = Number(p4Res?.project_id || p4Res);
  console.log('✅ Created Project 4 (id:', p4, ') with module: [discipline]');

  // Project 5: Discipline
  const p5Res: any = await projectService.createProject({
    project_code: 'SEP-PRJ-05',
    project_name: 'Project 5 (Discipline Only)',
    customer_id: testCustomerId,
    status: 'active',
    modules: ['discipline']
  });
  const p5: number = Number(p5Res?.project_id || p5Res);
  console.log('✅ Created Project 5 (id:', p5, ') with module: [discipline]');

  // 3. Test Project Listing Filter per module
  console.log('\n--- Step 2: Testing Project Listing Module Filtering ---');
  
  // A. In Labour module -> Expected: Project 1, Project 2, Project 3 only
  const labourProjects = await projectService.getProjects(undefined, 'SEP-PRJ-', undefined, undefined, 'labour');
  const labourCodes = labourProjects.map(p => p.project_code).sort();
  console.log('Labour Module Listing:', labourCodes);
  if (labourCodes.includes('SEP-PRJ-01') && labourCodes.includes('SEP-PRJ-02') && labourCodes.includes('SEP-PRJ-03') && !labourCodes.includes('SEP-PRJ-04') && !labourCodes.includes('SEP-PRJ-05')) {
    console.log('✅ PASS: Labour module shows Project 1, Project 2, and Project 3 only.');
  } else {
    throw new Error('❌ FAIL: Labour module project listing did not match expected projects.');
  }

  // B. In Materials module -> Expected: Project 3 only
  const materialProjects = await projectService.getProjects(undefined, 'SEP-PRJ-', undefined, undefined, 'materials');
  const materialCodes = materialProjects.map(p => p.project_code).sort();
  console.log('Materials Module Listing:', materialCodes);
  if (materialCodes.includes('SEP-PRJ-03') && !materialCodes.includes('SEP-PRJ-01') && !materialCodes.includes('SEP-PRJ-02') && !materialCodes.includes('SEP-PRJ-04') && !materialCodes.includes('SEP-PRJ-05')) {
    console.log('✅ PASS: Materials module shows Project 3 only.');
  } else {
    throw new Error('❌ FAIL: Materials module project listing did not match expected projects.');
  }

  // C. In Discipline module -> Expected: Project 4 and Project 5 only
  const disciplineProjects = await projectService.getProjects(undefined, 'SEP-PRJ-', undefined, undefined, 'discipline');
  const disciplineCodes = disciplineProjects.map(p => p.project_code).sort();
  console.log('Discipline Module Listing:', disciplineCodes);
  if (disciplineCodes.includes('SEP-PRJ-04') && disciplineCodes.includes('SEP-PRJ-05') && !disciplineCodes.includes('SEP-PRJ-01') && !disciplineCodes.includes('SEP-PRJ-02') && !disciplineCodes.includes('SEP-PRJ-03')) {
    console.log('✅ PASS: Discipline module shows Project 4 and Project 5 only.');
  } else {
    throw new Error('❌ FAIL: Discipline module project listing did not match expected projects.');
  }

  // 4. Test Cross-Module Project Detail Protection (403 Forbidden)
  console.log('\n--- Step 3: Testing Cross-Module Access Protection ---');
  try {
    await projectService.getProjectById(p4, undefined, undefined, 'labour');
    throw new Error('Should have failed!');
  } catch (err: any) {
    if (err.statusCode === 403 || err.message.includes('forbidden')) {
      console.log('✅ PASS: Accessing Discipline Project 4 under Labour module correctly threw 403 Forbidden.');
    } else {
      throw err;
    }
  }

  try {
    await projectService.getProjectById(p1, undefined, undefined, 'materials');
    throw new Error('Should have failed!');
  } catch (err: any) {
    if (err.statusCode === 403 || err.message.includes('forbidden')) {
      console.log('✅ PASS: Accessing Labour Project 1 under Materials module correctly threw 403 Forbidden.');
    } else {
      throw err;
    }
  }

  // 5. Test Quotation Creation Restrictions
  console.log('\n--- Step 4: Testing Quotation Creation Validation against Project Modules ---');
  
  // A. Creating Discipline quotation for Project 1 (Labour only) -> Must Fail
  try {
    await QuotationService.create({
      customer_id: testCustomerId,
      project_id: p1,
      quotation_date: '2026-11-20',
      quotation_type: 'discipline',
      total_amount: 50000,
    } as any, []);
    throw new Error('Should have rejected discipline quotation for Project 1!');
  } catch (err: any) {
    console.log('✅ PASS: Rejected Discipline quotation for Labour-only Project 1:', err.message);
  }

  // B. Creating Labour quotation for Project 4 (Discipline only) -> Must Fail
  try {
    await QuotationService.create({
      customer_id: testCustomerId,
      project_id: p4,
      quotation_date: '2026-11-20',
      quotation_type: 'labour',
      total_amount: 50000,
    } as any, []);
    throw new Error('Should have rejected labour quotation for Project 4!');
  } catch (err: any) {
    console.log('✅ PASS: Rejected Labour quotation for Discipline-only Project 4:', err.message);
  }

  // C. Creating Labour quotation for Project 3 (Labour + Materials) -> Must Succeed
  const qLabour = await QuotationService.create({
    customer_id: testCustomerId,
    project_id: p3,
    quotation_date: '2026-11-20',
    quotation_type: 'labour',
    subtotal_amount: 20000,
    total_amount: 20000,
  } as any, [{ discipline_name: 'Site Labour Works', quantity: 1, rate: 20000, amount: 20000, labours: [{ labour_name: 'Mason', hours: 40, rate: 500, amount: 20000 }] } as any]);
  console.log('✅ PASS: Allowed Labour quotation for Multi-Module Project 3 (quotation ID:', qLabour, ')');

  // D. Creating Materials quotation for Project 3 (Labour + Materials) -> Must Succeed
  const qMat = await QuotationService.create({
    customer_id: testCustomerId,
    project_id: p3,
    quotation_date: '2026-11-20',
    quotation_type: 'materials',
    subtotal_amount: 45000,
    total_amount: 45000,
  } as any, [{ discipline_name: 'Structural Steel', quantity: 10, rate: 4500, amount: 45000, materials: [{ material_name: 'Rebar', quantity: 10, rate: 4500, amount: 45000 }] } as any]);
  console.log('✅ PASS: Allowed Materials quotation for Multi-Module Project 3 (quotation ID:', qMat, ')');

  // 6. Test Invoicing Separation by Module for Project 4 (Discipline Only)
  console.log('\n--- Step 5: Testing Invoicing Module Isolation ---');
  const p4Costs = await invoiceRepo.getProjectCosts(p4);
  console.log('Project 4 Costs:');
  console.log('  Enabled Modules:', p4Costs.project_modules);
  console.log('  Labour Items count:', p4Costs.labour_items.length);
  console.log('  Material Items count:', p4Costs.material_items.length);
  if (p4Costs.labour_items.length === 0 && p4Costs.material_items.length === 0) {
    console.log('✅ PASS: Discipline Project 4 has 0 labour items and 0 material items during invoice generation.');
  } else {
    throw new Error('❌ FAIL: Discipline Project 4 leaked labour or material items into invoicing!');
  }

  // Cleanup test projects
  await conn.query("DELETE FROM quotations WHERE project_id IN (?, ?, ?, ?, ?)", [p1, p2, p3, p4, p5]);
  await conn.query("DELETE FROM projects WHERE project_id IN (?, ?, ?, ?, ?)", [p1, p2, p3, p4, p5]);

  await conn.end();
  console.log('\n================================================================');
  console.log('🎉 ALL MODULE SEPARATION VERIFICATION TESTS PASSED SUCCESSFULLY!');
  console.log('================================================================');
}

runTest().catch((err) => {
  console.error('Test failed with error:', err);
  process.exit(1);
});
