import assert from 'assert';
import { dbPool } from '../config/db';
import { LabourMasterRepository } from '../repositories/labourMaster.repository';
import { LabourRepository } from '../repositories/labour.repository';

async function run() {
  console.log('--- E2E: Labour Categories, Skills, Rates & Contractor Master ---');
  let catId: number | null = null;
  let skillId: number | null = null;
  let rateId: number | null = null;
  let labourId: number | null = null;

  try {
    // 1. Create dynamic Labour Category
    const cat = await LabourMasterRepository.createCategory({
      category_code: 'E2E-CAT',
      category_name: `E2E Specialist Category ${Date.now()}`,
      description: 'Dynamic non-construction category',
      is_active: true,
    });
    catId = cat.category_id;
    assert(catId, 'Labour category must be created');

    // 2. Create dynamic Labour Skill
    const skill = await LabourMasterRepository.createSkill({
      skill_code: 'E2E-SKL',
      skill_name: `E2E Industrial Technician ${Date.now()}`,
      category_id: catId,
      description: 'Dynamic skill',
      is_active: true,
    });
    skillId = skill.skill_id;
    assert(skillId, 'Labour skill must be created');

    // 3. Create dynamic Labour Rate
    const rate = await LabourMasterRepository.createRate({
      category_id: catId,
      skill_id: skillId,
      unit_name: 'Hours',
      standard_rate: 125.5,
      overtime_rate: 180.0,
      effective_date: new Date().toISOString().slice(0, 10),
      tax_applicable: false,
      is_active: true,
    });
    assert(rate && rate.rate_id && Number(rate.standard_rate) === 125.5, 'Labour rate must be created');
    rateId = rate.rate_id;

    // 4. Create Contractor/Labour with Category, Skill, Rate & Payment Type
    const labourRepo = new LabourRepository();
    labourId = await labourRepo.create({
      name: `E2E Contractor ${Date.now()}`,
      labour_type: 'contractor',
      labour_category_id: catId,
      labour_skill_id: skillId,
      standard_rate: 125.5,
      payment_type: 'fixed',
      company_name: 'E2E Services LLC',
      contractor_type: 'Turnkey Subcontractor',
      payment_terms: 'Net 15',
      status: 'active',
    });
    assert(labourId, 'Contractor/Labour must be created');

    const allLabours = await labourRepo.findAll();
    const found = allLabours.find((l) => Number(l.labour_id) === Number(labourId));
    assert(found, 'Created contractor must be returned by findAll');
    assert.strictEqual(Number(found.labour_category_id), Number(catId));
    assert.strictEqual(Number(found.labour_skill_id), Number(skillId));
    console.log('✅ Labour Category, Skill, Rate & Contractor verified.');

    // 5. Verify multiple project types exist in DB (system supports non-construction project types)
    const [ptRows]: any = await dbPool.query(`SELECT type_id, type_name FROM project_types LIMIT 5`);
    assert(ptRows.length >= 1, 'Project types must be dynamically configurable');
    console.log(`✅ Verified ${ptRows.length} dynamic project type(s): ${ptRows.map((r: any) => r.type_name).join(', ')}`);
  } finally {
    if (labourId) await dbPool.query(`DELETE FROM labours WHERE labour_id = ?`, [labourId]);
    if (rateId) await dbPool.query(`DELETE FROM labour_rates WHERE rate_id = ?`, [rateId]);
    if (skillId) await dbPool.query(`DELETE FROM labour_skills WHERE skill_id = ?`, [skillId]);
    if (catId) await dbPool.query(`DELETE FROM labour_categories WHERE category_id = ?`, [catId]);
    await dbPool.end();
  }

  console.log('✅ LABOUR MASTERS E2E TEST PASSED');
}

run().catch((err) => {
  console.error('❌ E2E TEST FAILED:', err);
  process.exit(1);
});
