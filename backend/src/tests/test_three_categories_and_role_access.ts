import { dbPool } from '../config/db';
import { SettingService } from '../services/setting.service';
import { ProjectRepository } from '../repositories/project.repository';
import { SettingRepository } from '../repositories/setting.repository';

async function runTests() {
  console.log('========================================================================');
  console.log(' PMS Automated Test Suite: Three Work Categories & Role-Based Access    ');
  console.log('========================================================================\n');

  let passed = 0;
  let total = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    total++;
    if (condition) {
      console.log(`✅ PASS [${total}]: ${testName}`);
      passed++;
    } else {
      console.error(`❌ FAIL [${total}]: ${testName}`);
      if (detail) console.error(`   Detail: ${detail}`);
    }
  }

  const settingSvc = new SettingService();
  const settingRepo = new SettingRepository();
  const projectRepo = new ProjectRepository();

  try {
    // -------------------------------------------------------------------------
    // Test 1: Migration 122 verification in system_settings
    // -------------------------------------------------------------------------
    const [rows]: any = await dbPool.query(
      `SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN ('is_labour_enabled', 'is_material_enabled', 'is_discipline_enabled', 'smtp_host', 'cron_enabled')`
    );
    const keys = rows.map((r: any) => r.setting_key);
    assert(
      keys.includes('is_labour_enabled') &&
      keys.includes('is_material_enabled') &&
      keys.includes('is_discipline_enabled'),
      'Migration 122: system_settings table contains the three independent work category keys'
    );
    assert(
      keys.includes('smtp_host') && keys.includes('cron_enabled'),
      'Migration 122: system_settings table contains SMTP and Cron installation settings'
    );

    // -------------------------------------------------------------------------
    // Test 2: SettingService reads the three independent flags
    // -------------------------------------------------------------------------
    const initialConfig = await settingSvc.getWorkCategoriesConfig();
    assert(
      typeof initialConfig.is_labour_enabled === 'boolean' &&
      typeof initialConfig.is_material_enabled === 'boolean' &&
      typeof initialConfig.is_discipline_enabled === 'boolean',
      'SettingService: returns boolean flags for all three categories independently'
    );

    // -------------------------------------------------------------------------
    // Test 3: Updating to single category (e.g., Discipline Only)
    // -------------------------------------------------------------------------
    await settingSvc.updateWorkCategories({
      is_labour_enabled: false,
      is_material_enabled: false,
      is_discipline_enabled: true,
    }, 1);

    let config = await settingSvc.getWorkCategoriesConfig();
    assert(
      !config.is_labour_enabled && !config.is_material_enabled && config.is_discipline_enabled,
      'SettingService: Can configure Discipline Only independently'
    );
    assert(
      await SettingService.isCategoryEnabled('discipline') === true &&
      await SettingService.isCategoryEnabled('material') === false &&
      await SettingService.isCategoryEnabled('labour') === false,
      'Fast static check: isCategoryEnabled reflects active status accurately'
    );

    // -------------------------------------------------------------------------
    // Test 4: Updating to two categories (e.g., Labour + Discipline)
    // -------------------------------------------------------------------------
    await settingSvc.updateWorkCategories({
      is_labour_enabled: true,
      is_material_enabled: false,
      is_discipline_enabled: true,
    }, 1);

    config = await settingSvc.getWorkCategoriesConfig();
    assert(
      config.is_labour_enabled && !config.is_material_enabled && config.is_discipline_enabled,
      'SettingService: Can configure Labour + Discipline combination'
    );

    // -------------------------------------------------------------------------
    // Test 5: Validation - Attempting to disable all 3 categories must fail
    // -------------------------------------------------------------------------
    let disableAllError = false;
    try {
      await settingSvc.updateWorkCategories({
        is_labour_enabled: false,
        is_material_enabled: false,
        is_discipline_enabled: false,
      }, 1);
    } catch (e: any) {
      disableAllError = true;
    }
    assert(disableAllError, 'Validation: Disabling all 3 work categories is strictly rejected with an error');

    // Restore all three enabled
    await settingSvc.updateWorkCategories({
      is_labour_enabled: true,
      is_material_enabled: true,
      is_discipline_enabled: true,
    }, 1);

    config = await settingSvc.getWorkCategoriesConfig();
    assert(
      config.is_labour_enabled && config.is_material_enabled && config.is_discipline_enabled,
      'SettingService: All three categories successfully re-enabled together'
    );

    // -------------------------------------------------------------------------
    // Test 6: Impact Calculation
    // -------------------------------------------------------------------------
    const impact = await settingSvc.getWorkCategoryImpact();
    assert(
      impact.laboursCount !== undefined &&
      impact.materialsCount !== undefined &&
      impact.disciplineTemplatesCount !== undefined,
      'Impact Statistics: Calculates active record counts for Labour, Materials, and Discipline'
    );

    // -------------------------------------------------------------------------
    // Test 7: Sensitive Credentials Masking (SMTP Password)
    // -------------------------------------------------------------------------
    await settingRepo.setSetting('smtp_pass', 'SuperSecretSmtp123!', 'email_configuration', 'SMTP Secret', 1);
    const emailSettings = await settingSvc.getEmailSettings();
    assert(
      emailSettings.smtp_pass === '********',
      'Security: SMTP passwords are masked as ******** and never exposed in plain text'
    );

    // Updating email without changing masked password preserves secret
    await settingSvc.updateEmailSettings({ smtp_host: 'smtp.sendgrid.net', smtp_pass: '********' }, 1);
    const rawSecret = await settingRepo.getSetting('smtp_pass');
    assert(
      rawSecret === 'SuperSecretSmtp123!',
      'Security: Updating SMTP configuration without touching masked password preserves original secret'
    );

    // -------------------------------------------------------------------------
    // Test 8: Project Manager Strict Scoping (No Unassigned Fallback)
    // -------------------------------------------------------------------------
    // Check with a non-existent manager ID (e.g. 999999) who has 0 projects assigned
    const unassignedManagerProjects = await projectRepo.findAll(undefined, undefined, 999999);
    assert(
      unassignedManagerProjects.length === 0,
      'Project Scoping: Manager with 0 assigned projects receives an empty array, NOT all projects'
    );

    // Test findById for an unauthorized manager
    const [sampleProj]: any = await dbPool.query('SELECT project_id FROM projects WHERE is_deleted = 0 LIMIT 1');
    if (sampleProj.length > 0) {
      const pid = sampleProj[0].project_id;
      const denied = await projectRepo.findById(pid, 999999);
      assert(
        denied === null,
        'Project Scoping: findById returns null for a project not assigned to the manager'
      );
    }

    // -------------------------------------------------------------------------
    // Test 9: Field Staff Scoping (No Unassigned Fallback)
    // -------------------------------------------------------------------------
    const unassignedEmpProjects = await projectRepo.findAll(undefined, undefined, undefined, 999999);
    assert(
      unassignedEmpProjects.length === 0,
      'Field Staff Scoping: Employee with 0 assigned projects receives an empty array, NOT all projects'
    );

    // -------------------------------------------------------------------------
    // Test 10: Role permissions in Database
    // -------------------------------------------------------------------------
    const [superAdminRole]: any = await dbPool.query("SELECT role_id FROM roles WHERE role_name = 'Super Admin'");
    const [adminRole]: any = await dbPool.query("SELECT role_id FROM roles WHERE role_name = 'Admin'");
    const [pmRole]: any = await dbPool.query("SELECT role_id FROM roles WHERE role_name IN ('Project Manager', 'Manager')");

    assert(
      superAdminRole.length > 0 && adminRole.length > 0 && pmRole.length > 0,
      'Roles: System has distinct role entries for Super Admin, Admin, and Project Manager'
    );

    console.log('\n========================================================================');
    console.log(` Summary: ${passed}/${total} Tests Passed Successfully!`);
    console.log('========================================================================\n');

    process.exit(passed === total ? 0 : 1);
  } catch (err: any) {
    console.error('Unhandled test failure:', err);
    process.exit(1);
  }
}

runTests();

