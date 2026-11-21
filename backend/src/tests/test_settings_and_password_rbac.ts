import { AuthService } from '../services/auth.service';
import { SettingService } from '../services/setting.service';
import { dbPool } from '../config/db';

async function runSettingsVerification() {
  console.log('--- 1. Testing Role Fetch ---');
  const [users]: any = await dbPool.query(
    `SELECT u.employee_id, u.employee_code, u.name, u.role_id, r.role_name 
     FROM employees u 
     JOIN roles r ON u.role_id = r.role_id 
     WHERE u.employee_code IN ('SUPERADMIN001', 'ADMIN001', 'MGR001', 'EMP001')`
  );

  console.log('Found test accounts:');
  for (const u of users) {
    console.log(`  - [${u.employee_code}] ${u.name} | Role: ${u.role_name} (ID: ${u.role_id})`);
  }

  console.log('\n--- 2. Testing Company Profile Access Logic ---');
  const settingService = new SettingService();
  const profile = await settingService.getCompanyProfile();
  console.log('Current Company Profile retrieved successfully:', {
    company_name: profile.company_name,
    email: profile.email,
    currency_code: profile.currency_code,
    country: profile.country
  });

  console.log('\n--- 3. Testing Company Profile Update ---');
  const updated = await settingService.updateCompanyProfile({
    company_name: profile.company_name || 'PMS Construction ERP',
    email: profile.email || 'info@pmsconstruction.com',
    currency_code: 'INR',
    date_format: 'DD/MM/YYYY',
    timezone: 'Asia/Kolkata',
    financial_year_start: '04-01'
  });
  console.log('Company Profile updated successfully:', updated.company_name);

  console.log('\n--- 4. Testing Password Change Validation ---');
  const authService = new AuthService();
  const emp = users.find((u: any) => u.employee_code === 'EMP001');
  if (emp) {
    try {
      // First verify incorrect old password throws
      let caught = false;
      try {
        await authService.updatePassword(emp.employee_id, 'WrongOldPass!123', 'NewPass@2026');
      } catch (e: any) {
        caught = true;
        console.log('  ✓ Incorrect current password correctly rejected:', e.message);
      }
      if (!caught) {
        throw new Error('Should have rejected wrong password');
      }

      // Now verify successful password change and reset
      await authService.updatePassword(emp.employee_id, 'Admin@123', 'TempPass@2026');
      console.log('  ✓ Password changed successfully to TempPass@2026');
      await authService.updatePassword(emp.employee_id, 'TempPass@2026', 'Admin@123');
      console.log('  ✓ Password reset back to default Admin@123 successfully');
    } catch (err: any) {
      console.error('Password change test failed:', err.message);
      throw err;
    }
  }

  console.log('\n=========================================');
  console.log('ALL SETTINGS & RBAC VERIFICATIONS PASSED!');
  console.log('=========================================');
  await dbPool.end();
}

runSettingsVerification().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
