import { AuthService } from '../services/auth.service';
import { SettingService } from '../services/setting.service';
import { UserRepository } from '../repositories/user.repository';
import { dbPool } from '../config/db';

async function runVerification() {
  console.log('================================================================');
  console.log('🧪 VERIFYING SUPERADMIN VS CLIENT ADMIN & MODULE SCOPING');
  console.log('================================================================\n');

  const authService = new AuthService();
  const userRepo = new UserRepository();

  // Test 1: Verify SUPERADMIN001 (Developer Super Admin)
  console.log('--- Step 1: Testing SUPERADMIN001 (Developer) Authentication ---');
  const superUser = await authService.login('SUPERADMIN001', 'Admin@123');
  console.log('SUPERADMIN001 Authenticated:', {
    code: superUser.user.employee_code,
    name: superUser.user.name,
    role_name: superUser.user.role_name,
    role_id: superUser.user.role_id,
  });

  if (superUser.user.role_id !== 4 || superUser.user.role_name !== 'Super Admin') {
    throw new Error('FAIL: SUPERADMIN001 is not Super Admin (role_id 4)');
  }
  console.log('✅ PASS: SUPERADMIN001 is verified as Developer Super Admin (role_id 4).\n');

  // Test 2: Verify ADMIN001 (Client Company Admin)
  console.log('--- Step 2: Testing ADMIN001 (Client Company Admin) Authentication ---');
  const clientAdminUser = await authService.login('ADMIN001', 'Admin@123');
  console.log('ADMIN001 Authenticated:', {
    code: clientAdminUser.user.employee_code,
    name: clientAdminUser.user.name,
    role_name: clientAdminUser.user.role_name,
    role_id: clientAdminUser.user.role_id,
  });

  if (clientAdminUser.user.role_id !== 1 || clientAdminUser.user.role_name !== 'Admin') {
    throw new Error('FAIL: ADMIN001 is not Client Admin (role_id 1)');
  }
  console.log('✅ PASS: ADMIN001 is verified as Client Company Admin (role_id 1).\n');

  // Test 3: Setting client module installation configuration
  console.log('--- Step 3: Testing Client Installation Configuration Update ---');
  const settingService = new SettingService();
  // Configure to all_modules first
  await settingService.updateWorkCategories({ client_module_configuration: 'all_modules' });
  let currentConfig = await SettingService.getWorkCategoriesConfig();
  console.log('Current Work Category Settings (all_modules):', currentConfig);

  if (!currentConfig.is_labour_enabled || !currentConfig.is_material_enabled || !currentConfig.is_discipline_enabled) {
    throw new Error('FAIL: all_modules configuration did not enable all three modules');
  }
  console.log('✅ PASS: all_modules enables Labour, Materials, and Discipline.\n');

  // Test 4: Configure to discipline_only
  console.log('--- Step 4: Testing Single Client Installation (discipline_only) ---');
  await settingService.updateWorkCategories({ client_module_configuration: 'discipline_only' });
  currentConfig = await SettingService.getWorkCategoriesConfig();
  console.log('Current Work Category Settings (discipline_only):', currentConfig);

  if (currentConfig.is_labour_enabled || currentConfig.is_material_enabled || !currentConfig.is_discipline_enabled) {
    throw new Error('FAIL: discipline_only did not disable labour and materials while keeping discipline');
  }
  console.log('✅ PASS: discipline_only disables Labour and Materials, keeping Discipline active.\n');

  // Reset back to all_modules for development test suite
  await settingService.updateWorkCategories({ client_module_configuration: 'all_modules' });
  console.log('✅ PASS: Reset to all_modules for environment readiness.\n');

  console.log('================================================================');
  console.log('🎉 ALL SUPERADMIN AND CLIENT ADMIN VERIFICATIONS PASSED!');
  console.log('================================================================');

  process.exit(0);
}

runVerification().catch(err => {
  console.error('❌ Verification failed:', err);
  process.exit(1);
});
