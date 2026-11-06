import { QuotationService } from '../services/quotation.service';
import { MaterialRepository } from '../repositories/material.repository';
import assert from 'assert';

async function testAll() {
  console.log('--- 1. Testing Quotation Project Costing Source Endpoint ---');
  const costingSource = await QuotationService.getProjectCostingSource(2);
  assert(costingSource !== null, 'Costing source should be returned');
  assert(costingSource.project_id === 2, 'Project ID should be 2');
  console.log(`Project: ${costingSource.project_name} (ID: ${costingSource.project_id})`);
  console.log(`WBS Count: ${costingSource.wbs_list.length}`);

  for (const wbs of costingSource.wbs_list) {
    console.log(`\n  WBS: ${wbs.wbs_name} (ID: ${wbs.wbs_id}) - ${wbs.tasks.length} tasks`);
    for (const t of wbs.tasks) {
      console.log(`    Task #${t.task_id}: ${t.task_name}`);
      console.log(`    Available Costing Types: [${t.available_costing_types.join(', ')}]`);
      if (t.costing.labour.length > 0) {
        console.log(`      Labour records: ${t.costing.labour.length}`);
      }
      if (t.costing.contractor.length > 0) {
        console.log(`      Contractor records: ${t.costing.contractor.length}`);
      }
      if (t.costing.material.length > 0) {
        console.log(`      Material records: ${t.costing.material.length}`);
      }
      if (t.costing.equipment.length > 0) {
        console.log(`      Equipment records: ${t.costing.equipment.length}`);
      }
      if (t.costing.other_expenses.length > 0) {
        console.log(`      Other Expense records: ${t.costing.other_expenses.length}`);
      }
    }
  }

  console.log('\n--- 2. Testing Material Management WBS-wise with Task Used Materials ---');
  const matRepo = new MaterialRepository();

  // Test WBS 6 (Civil Foundation Works)
  const matsWbs6 = await matRepo.getProjectMaterials({ project_id: 2, project_wbs_id: 6 });
  console.log(`\nMaterials for WBS 6 (Civil Foundation Works): ${matsWbs6.length} items`);
  for (const m of matsWbs6) {
    console.log(`  - ${m.material_name} | Plan Qty: ${m.planned_quantity} | Used Qty: ${m.used_quantity} | Unit Rate: ${m.unit_rate} | Act Cost: ${m.actual_cost} | WBS: ${m.wbs_name}`);
  }
  assert(matsWbs6.length > 0, 'WBS 6 should show consumed task material (e.g. Cement)');
  assert(matsWbs6.some(m => m.material_name.includes('Cement') && Number(m.used_quantity) === 200), 'Ordinary Portland Cement should have used_quantity = 200');

  // Test WBS 4 (Civil Works)
  const matsWbs4 = await matRepo.getProjectMaterials({ project_id: 2, project_wbs_id: 4 });
  console.log(`\nMaterials for WBS 4 (Civil Works): ${matsWbs4.length} items`);
  for (const m of matsWbs4) {
    console.log(`  - ${m.material_name} | Plan Qty: ${m.planned_quantity} | Used Qty: ${m.used_quantity} | Unit Rate: ${m.unit_rate} | Act Cost: ${m.actual_cost} | WBS: ${m.wbs_name}`);
  }
  assert(matsWbs4.length > 0, 'WBS 4 should show materials for WBS 4');
  assert(matsWbs4.every(m => m.wbs_id === 4), 'All materials returned must belong strictly to WBS 4');

  console.log('\nALL VERIFICATION CHECKS PASSED SUCCESSFULLY!');
}

testAll()
  .then(() => process.exit(0))
  .catch(err => {
    console.error('Test error:', err);
    process.exit(1);
  });

