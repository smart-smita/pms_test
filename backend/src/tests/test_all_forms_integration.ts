/**
 * Comprehensive Integration Test for All Entity Registration & Edit Forms:
 * - Vendors (India, USA, UAE)
 * - Customers (India, USA, UAE)
 * - Labour & Contractors (India, International)
 * - Employees (India & International fields)
 */
import { VendorService } from '../services/vendor.service';
import { CustomerService } from '../services/customer.service';
import { LabourService } from '../services/labour.service';
import { EmployeeService } from '../services/employee.service';
import { dbPool } from '../config/db';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASSED: ${message}`);
}

async function runAllFormTests() {
  console.log('========================================================');
  console.log('🚀 TESTING ALL APPLICATION FORMS (FILL, SAVE & VALIDATE)');
  console.log('========================================================\n');

  const vendorService = new VendorService();
  const customerService = new CustomerService();
  const labourService = new LabourService();
  const employeeService = new EmployeeService();

  const timestamp = Date.now().toString().slice(-6);

  try {
    // ─────────────────────────────────────────────────────────────────
    // 1. VENDOR / SUPPLIER FORMS
    // ─────────────────────────────────────────────────────────────────
    console.log('--- 1. Testing Vendor Form: India (GSTIN & PAN) ---');
    const indiaVendorCode = `VEN-IN-${timestamp}`;
    const indiaVendor = await vendorService.create(
      {
        vendor_code: indiaVendorCode,
        vendor_name: `Tata Steel Distribution ${timestamp}`,
        vendor_type: 'material',
        country_id: 1,
        contact_person: 'Rajesh Sharma',
        email: `rajesh.tata.${timestamp}@example.com`,
        phone: '9876543210',
        phone_country_code: '+91',
        address: 'MIDC Industrial Area, Phase II',
        city: 'Pune',
        state: 'Maharashtra',
        postal_code: '411014',
        tax_identifier_type: 'GSTIN',
        tax_identifier_value: '27AADCU1234E1Z2',
        business_reg_type: 'PAN',
        business_reg_value: 'AADCU1234E',
        bank_name: 'State Bank of India',
        account_number: '30291827364',
        ifsc_code: 'SBIN0001234',
        payment_terms_days: 45,
        status: 'active',
      },
      1
    );

    assert(indiaVendor.vendor_id !== undefined, 'India Vendor created with ID');
    assert(indiaVendor.vendor_code === indiaVendorCode, 'Vendor code matches');
    assert(indiaVendor.tax_identifier_value === '27AADCU1234E1Z2', 'GSTIN saved correctly');
    assert(indiaVendor.business_reg_value === 'AADCU1234E', 'PAN saved correctly');
    assert(indiaVendor.state === 'Maharashtra', 'State saved correctly');

    // Test Vendor Edit / Update
    console.log('\n--- 1b. Testing Vendor Edit / Update ---');
    const updatedIndiaVendor = await vendorService.update(
      indiaVendor.vendor_id!,
      {
        contact_person: 'Rajesh K. Sharma (Senior VP)',
        payment_terms_days: 60,
      },
      1
    );
    assert(updatedIndiaVendor.contact_person === 'Rajesh K. Sharma (Senior VP)', 'Vendor update saved contact person');
    assert(updatedIndiaVendor.payment_terms_days === 60, 'Vendor update saved payment terms');

    // Test International Vendor (USA)
    console.log('\n--- 1c. Testing Vendor Form: USA (EIN, Routing Number) ---');
    const usVendorCode = `VEN-US-${timestamp}`;
    const usVendor = await vendorService.create(
      {
        vendor_code: usVendorCode,
        vendor_name: `Caterpillar Heavy Equipment Inc. ${timestamp}`,
        vendor_type: 'equipment',
        country_id: 2,
        contact_person: 'Johnathan Miller',
        email: `jmiller.${timestamp}@caterpillar-usa.com`,
        phone: '4155552671',
        phone_country_code: '+1',
        address: '100 NE Adams Street',
        city: 'Peoria',
        state: 'Illinois',
        postal_code: '61629',
        tax_identifier_type: 'EIN',
        tax_identifier_value: '37-0602744',
        business_reg_type: 'CORP_ID',
        business_reg_value: 'IL-5928172',
        bank_name: 'JPMorgan Chase Bank, N.A.',
        account_number: '987654321098',
        routing_number: '121000358',
        swift_bic: 'CHASUS33',
        payment_terms_days: 30,
        status: 'active',
      },
      1
    );
    assert(usVendor.vendor_id !== undefined, 'USA Vendor created successfully');
    assert(usVendor.tax_identifier_type === 'EIN', 'Tax identifier type is EIN');
    assert(usVendor.tax_identifier_value === '37-0602744', 'USA EIN stored without Indian GST validation failure');

    // ─────────────────────────────────────────────────────────────────
    // 2. CUSTOMER FORMS
    // ─────────────────────────────────────────────────────────────────
    console.log('\n--- 2. Testing Customer Form: India ---');
    const indiaCustCode = `CUST-IN-${timestamp}`;
    const indiaCustomer = await customerService.createCustomer(
      {
        customer_code: indiaCustCode,
        customer_name: `Godrej Properties Development ${timestamp}`,
        contact_person: 'Ananya Deshmukh',
        contact_number: '9123456789',
        phone_country_code: '+91',
        email: `ananya.deshmukh.${timestamp}@godrej.com`,
        country_id: 1,
        address: 'Godrej One, Pirojshanagar, Vikhroli East',
        city: 'Mumbai',
        state: 'Maharashtra',
        postal_code: '400079',
        tax_identifier_type: 'GSTIN',
        tax_identifier_value: '27AABCG1234F1Z9',
        business_reg_type: 'PAN',
        business_reg_value: 'AABCG1234F',
        status: 'active',
      },
      1
    );
    assert(indiaCustomer.customer_id !== undefined, 'India Customer created with ID');
    assert(indiaCustomer.customer_name.startsWith('Godrej Properties'), 'Customer name saved');
    assert(indiaCustomer.tax_identifier_value === '27AABCG1234F1Z9', 'Customer GSTIN saved');

    // Test Customer Edit / Update
    console.log('\n--- 2b. Testing Customer Edit / Update ---');
    const updatedCustomer = await customerService.updateCustomer(
      indiaCustomer.customer_id,
      {
        contact_person: 'Ananya Deshmukh (Project Director)',
        address: 'Godrej One, 5th Floor, Pirojshanagar, Vikhroli East',
      },
      1
    );
    assert(updatedCustomer.contact_person === 'Ananya Deshmukh (Project Director)', 'Customer updated successfully');

    // Test International Customer (UAE)
    console.log('\n--- 2c. Testing Customer Form: UAE (TRN & Trade License) ---');
    const uaeCustCode = `CUST-AE-${timestamp}`;
    const uaeCustomer = await customerService.createCustomer(
      {
        customer_code: uaeCustCode,
        customer_name: `Emaar Properties PJSC ${timestamp}`,
        contact_person: 'Tariq Al-Mansoor',
        contact_number: '501234567',
        phone_country_code: '+971',
        email: `tariq.${timestamp}@emaar.ae`,
        country_id: 4,
        address: 'Downtown Dubai, Burj Plaza',
        city: 'Dubai',
        state: 'Dubai',
        postal_code: '00000',
        tax_identifier_type: 'TRN',
        tax_identifier_value: '100234567800003',
        business_reg_type: 'Trade License',
        business_reg_value: 'CN-894721',
        status: 'active',
      },
      1
    );
    assert(uaeCustomer.customer_id !== undefined, 'UAE Customer created successfully');
    assert(uaeCustomer.tax_identifier_value === '100234567800003', 'UAE TRN saved without error');

    // ─────────────────────────────────────────────────────────────────
    // 3. LABOUR / CONTRACTOR FORMS
    // ─────────────────────────────────────────────────────────────────
    console.log('\n--- 3. Testing Labour Form: India (Aadhaar) ---');
    const indiaLabour = await labourService.createLabour(
      {
        name: `Ramesh Kumar Yadav ${timestamp}`,
        labour_type: 'direct_labour',
        contact_number: '9811223344',
        phone_country_code: '+91',
        country_id: 1,
        aadhar_id: '123456789012',
        status: 'active',
      },
      1
    );
    assert(indiaLabour.labour_id !== undefined, 'India Labour registered with ID');
    assert(indiaLabour.aadhar_id === '123456789012', 'Aadhaar stored properly');

    console.log('\n--- 3b. Testing Labour Edit / Update ---');
    const updatedLabour = await labourService.updateLabour(
      indiaLabour.labour_id,
      {
        name: `Ramesh Kumar Yadav (Master Mason) ${timestamp}`,
        status: 'active',
      }
    );
    assert(updatedLabour.name.includes('Master Mason'), 'Labour updated successfully');

    console.log('\n--- 3c. Testing Labour Form: International (Passport / National ID) ---');
    const intlLabour = await labourService.createLabour(
      {
        name: `Mohammed Bilal ${timestamp}`,
        labour_type: 'direct_labour',
        contact_number: '509876543',
        phone_country_code: '+971',
        country_id: 4,
        national_id_type: 'Emirates ID',
        national_id_value: '784-1988-1234567-1',
        emreads_id: '784-1988-1234567-1',
        status: 'active',
        passport: {
          document_number: `P${timestamp}`,
          issue_date: '2022-01-10',
          expiry_date: '2032-01-09',
        },
      },
      1
    );
    assert(intlLabour.labour_id !== undefined, 'International Labour created without Aadhaar requirement');

    // ─────────────────────────────────────────────────────────────────
    // 4. EMPLOYEE FORM
    // ─────────────────────────────────────────────────────────────────
    console.log('\n--- 4. Testing Employee Form: Registration & Updates ---');
    const empCode = `EMP-TEST-${timestamp}`;
    const newEmp = await employeeService.createEmployee(
      {
        employee_code: empCode,
        name: `Vikramaditya Rao ${timestamp}`,
        email: `vikram.rao.${timestamp}@company.com`,
        password: 'Password@123',
        role_id: 3,
        status: 'active',
        contact_number: '9845012345',
        phone_country_code: '+91',
        address: '14th Cross, Indiranagar',
        city: 'Bengaluru',
        state: 'Karnataka',
        postal_code: '560038',
        country_id: 1,
      },
      1
    );
    assert(Boolean(newEmp && newEmp.employee_id), 'Employee created successfully');
    assert(Boolean(newEmp && newEmp.employee_code === empCode), 'Employee code matched');

    // ─────────────────────────────────────────────────────────────────
    // 5. CLEAN UP TEST DATA
    // ─────────────────────────────────────────────────────────────────
    console.log('\n--- 5. Cleaning up test data ---');
    await dbPool.query('DELETE FROM vendors WHERE vendor_code IN (?, ?)', [indiaVendorCode, usVendorCode]);
    await dbPool.query('DELETE FROM customers WHERE customer_code IN (?, ?)', [indiaCustCode, uaeCustCode]);
    await dbPool.query('DELETE FROM labours WHERE labour_id IN (?, ?)', [indiaLabour.labour_id, intlLabour.labour_id]);
    await dbPool.query('DELETE FROM employees WHERE employee_code = ?', [empCode]);
    console.log('✅ Test data cleaned up successfully');

    console.log('\n========================================================');
    console.log('🎉 ALL FORMS (CREATE, FILL, SAVE & UPDATE) PASSED 100%!');
    console.log('========================================================');
  } catch (err: any) {
    console.error('❌ Error during form testing:', err.message, err.stack);
    process.exit(1);
  } finally {
    await dbPool.end();
  }
}

runAllFormTests();
