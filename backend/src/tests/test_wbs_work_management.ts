import { WbsService } from '../services/wbs.service';
import { dbPool } from '../config/db';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASSED: ${message}`);
}

async function runWbsWorkManagementTests() {
  console.log('========================================================');
  console.log('🚀 TESTING WBS PROJECT TYPE WISE & LOG TIME UNDER WBS');
  console.log('========================================================\n');

  const wbsService = new WbsService();
  const timestamp = Date.now().toString().slice(-4);

  try {
    // 1. Verify Project Type Wise WBS Catalog
    console.log('--- 1. Testing Project Type Wise WBS Catalog ---');
    const catalog = await wbsService.getProjectTypeWiseWbsList();
    assert(Array.isArray(catalog.templateWbs), 'templateWbs is an array');
    assert(catalog.allWbs.length > 0, `Catalog contains ${catalog.allWbs.length} WBS items`);

    const hasWarehouse = catalog.allWbs.some(w => w.project_type_name === 'Warehouse');
    const hasMainContract = catalog.allWbs.some(w => w.project_type_name === 'Main Contract');
    const hasLandscaping = catalog.allWbs.some(w => w.project_type_name === 'Landscaping');
    assert(hasWarehouse, 'Warehouse WBS present in catalog');
    assert(hasMainContract, 'Main Contract WBS present in catalog');
    assert(hasLandscaping, 'Landscaping WBS present in catalog');

    // 2. Add WBS to Project
    console.log('\n--- 2. Testing Add WBS into Project (Project Type Wise) ---');
    // Find an active project
    const [projects]: any = await dbPool.execute('SELECT project_id, project_name FROM projects LIMIT 1');
    if (projects.length === 0) {
      console.log('No project found, skipping allocation step.');
      return;
    }
    const testProjectId = projects[0].project_id;

    const testWbsName = `Industrial Heavy Flooring ${timestamp}`;
    const newAllocation = await wbsService.addProjectWbsAllocation({
      project_id: testProjectId,
      wbs_name: testWbsName,
      wbs_code: `WBS-TEST-${timestamp}`,
      start_date: '2026-11-10',
      end_date: '2026-12-10',
      total_hours: 80,
      budget_amount: 150000,
      note: 'Added from project-type-wise catalog',
    });

    assert(Boolean(newAllocation && newAllocation.id), 'WBS allocated to project with ID');
    if (!newAllocation) return;
    assert(newAllocation.wbs_name === testWbsName, 'WBS name matched');
    assert(Number(newAllocation.total_hours) === 80, 'Total planned hours matches 80');

    // 3. Test Log Time under WBS (ONLY WBS Name, Plan Start/End/Hrs, Actual Start/End/Hrs)
    console.log('\n--- 3. Testing Log Time under WBS (Plan & Actual Dates and Hours Only) ---');
    await wbsService.updateProjectWbsAllocation(newAllocation.id, {
      start_date: '2026-11-12',
      end_date: '2026-12-15',
      total_hours: 90,
      actual_start_date: '2026-11-12',
      actual_end_date: '2026-11-20',
      actual_hours: 45.5,
    });

    const updated = await wbsService.getProjectWbsAllocations(testProjectId);
    const updatedRow = updated.find(w => w.id === newAllocation.id);
    assert(Boolean(updatedRow), 'Updated WBS found in project');
    assert(Number(updatedRow?.total_hours) === 90, 'Plan Hrs updated to 90');
    assert(Number(updatedRow?.actual_hours) === 45.5, 'Actual Hrs logged as 45.5');
    assert(updatedRow?.start_date?.toString().includes('2026-11-12') || false, 'Plan Start Date updated');
    assert(updatedRow?.actual_start_date?.toString().includes('2026-11-12') || false, 'Actual Start Date updated');

    // 4. Cleanup
    console.log('\n--- 4. Cleaning up test WBS allocation ---');
    await dbPool.execute('DELETE FROM project_wbs WHERE id = ?', [newAllocation.id]);
    console.log('✅ Cleaned up successfully');

    console.log('\n========================================================');
    console.log('🎉 WBS WORK MANAGEMENT TESTS PASSED 100%!');
    console.log('========================================================');
  } catch (err: any) {
    console.error('❌ Error during testing:', err.message);
    process.exit(1);
  } finally {
    await dbPool.end();
  }
}

runWbsWorkManagementTests();
