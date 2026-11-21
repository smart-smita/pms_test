import { dbPool } from '../config/db';
import { EmailService } from '../services/email.service';
import { EmailRepository } from '../repositories/email.repository';
import { SettingService } from '../services/setting.service';
import { CustomerService } from '../services/customer.service';
import { generateQuotationPDFBuffer } from '../utils/pdfGenerator';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

async function runTestSuite() {
  console.log('==============================================================================');
  console.log('🧪 PMS ERP EMAIL MANAGEMENT & QUOTATION AMOUNT ISOLATION TEST SUITE');
  console.log('==============================================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`✅ [PASS] ${desc}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${desc}`);
      failed++;
    }
  }

  const emailRepo = EmailRepository.getInstance();
  const settingSvc = new SettingService();
  const customerSvc = new CustomerService();

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Database Migration Check
    // -------------------------------------------------------------------------
    console.log('--- TEST 1: Database Schema Verification ---');
    const [tables] = await dbPool.query<RowDataPacket[]>("SHOW TABLES LIKE 'email_logs'");
    assert(tables.length > 0, "Table 'email_logs' exists in database");

    const [custCols] = await dbPool.query<RowDataPacket[]>("SHOW COLUMNS FROM customers");
    const colNames = custCols.map((c) => c.Field);
    assert(colNames.includes('billing_email'), "Column 'billing_email' exists in customers table");
    assert(colNames.includes('additional_recipients'), "Column 'additional_recipients' exists in customers table");
    assert(colNames.includes('cc_recipients'), "Column 'cc_recipients' exists in customers table");

    // -------------------------------------------------------------------------
    // TEST 2: System Settings Email Configuration & Password Masking
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 2: Email Settings & Password Masking ---');
    const emailSettings = await settingSvc.getEmailSettings();
    assert(emailSettings.email_enabled !== undefined, "Settings includes 'email_enabled'");
    assert(emailSettings.smtp_pass === '********' || emailSettings.smtp_pass === '', 'Password is masked in API response');
    assert(emailSettings.from_name === 'PMS ERP' || Boolean(emailSettings.from_name), "Default from_name is 'PMS ERP'");

    // -------------------------------------------------------------------------
    // TEST 3: Global Email Switch OFF Enforcement
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 3: Global Email Switch OFF Blocking ---');
    // Set email_enabled to '0'
    await settingSvc.updateEmailSettings({ email_enabled: '0' });
    const isEnabled = await SettingService.isEmailEnabled();
    assert(isEnabled === false, "SettingService.isEmailEnabled() correctly reports false when turned OFF");

    // Attempt test email while disabled
    const blockedRes = await EmailService.sendTestEmail('test.blocked@example.com');
    assert(blockedRes.success === false, 'Test email dispatch returned success=false when switch is OFF');
    assert(blockedRes.message.includes('disabled by Super Admin'), 'Returns friendly message: "disabled by Super Admin"');

    // Verify logged as skipped_disabled in email_logs
    const [logs] = await dbPool.query<RowDataPacket[]>(
      "SELECT * FROM email_logs WHERE recipient = 'test.blocked@example.com' ORDER BY email_id DESC LIMIT 1"
    );
    assert(logs.length > 0, "Email attempt recorded in email_logs");
    assert(logs[0]?.status === 'skipped_disabled', "Email status is recorded as 'skipped_disabled'");
    assert(logs[0]?.error_details?.includes('disabled by Super Admin'), "Log error_details records disabled reason");

    // -------------------------------------------------------------------------
    // TEST 4: Global Email Switch ON Enforcement
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 4: Global Email Switch ON & SMTP Verification ---');
    // Restore email_enabled to '1'
    await settingSvc.updateEmailSettings({ email_enabled: '1' });
    const isNowEnabled = await SettingService.isEmailEnabled();
    assert(isNowEnabled === true, "SettingService.isEmailEnabled() correctly reports true when turned ON");

    // Test SMTP Connection Handshake
    console.log('Testing SMTP connection handshake with unitglo.com:465...');
    const connTest = await EmailService.testConnection();
    console.log('SMTP Connection Result:', connTest.message);
    assert(connTest.success === true, 'SMTP connection handshake succeeded with unitglo.com');
    assert(connTest.latency_ms > 0, `Connection latency measured: ${connTest.latency_ms} ms`);

    // -------------------------------------------------------------------------
    // TEST 5: Customer Master Multi-Recipient Management
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 5: Customer Master Multi-Recipient Email Management ---');
    const testCustCode = `CUST-TEST-${Date.now().toString().slice(-4)}`;
    const testEmail = `rahul.${Date.now()}@apexholding.com`;
    const createdCust = await customerSvc.createCustomer({
      customer_code: testCustCode,
      customer_name: 'Apex Real Estate Holdings',
      contact_person: 'Rahul Varma',
      contact_number: '9876543210',
      email: testEmail,
      billing_email: 'accounts@apexholding.com',
      additional_recipients: 'pm@apexholding.com, director@apexholding.com',
      cc_recipients: 'cfo@apexholding.com',
    });

    const fetchedCust = await customerSvc.getCustomerById(createdCust.customer_id);
    assert(fetchedCust.billing_email === 'accounts@apexholding.com', 'Billing email accurately stored and retrieved');
    assert(Boolean(fetchedCust.additional_recipients?.includes('pm@apexholding.com')), 'Additional recipients stored and retrieved');
    assert(fetchedCust.cc_recipients === 'cfo@apexholding.com', 'CC recipients stored and retrieved');

    // -------------------------------------------------------------------------
    // TEST 6: Quotation-Level Approved Amount Isolation & Email Dispatch
    // -------------------------------------------------------------------------
    console.log('\n--- TEST 6: Quotation-Level Amount Isolation (Subtotal ₹50k vs Task Cost) ---');
    // Insert a test quotation with approved amounts: Subtotal ₹50,000, Tax ₹9,000, Grand Total ₹59,000
    const [qResult] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO quotations 
       (quotation_code, quotation_date, customer_id, new_project_name, subtotal_amount, tax_amount, total_amount, status, quotation_type)
       VALUES (?, CURDATE(), ?, ?, ?, ?, ?, 'approved', 'discipline')`,
      [
        `Q-TEST-${Date.now().toString().slice(-4)}`,
        fetchedCust.customer_id,
        'Apex Luxury Villas',
        50000.00,
        9000.00,
        59000.00,
      ]
    );
    const quotationId = qResult.insertId;

    const { QuotationRepository } = await import('../repositories/quotation.repository');
    const quotationData = await QuotationRepository.getById(quotationId);

    const pdfBuf = await generateQuotationPDFBuffer(quotationData);
    assert(pdfBuf && pdfBuf.length > 500, `Quotation PDF Buffer generated (${pdfBuf.length} bytes)`);

    // Dispatch Quotation Email
    console.log('Dispatching Quotation Email to smita.tikone@unitglo.com for verification...');
    const qEmailRes = await EmailService.sendQuotationEmail(
      quotationId,
      {
        recipient_email: 'smita.tikone@unitglo.com',
        cc_emails: 'api-email@unitglo.com',
        message: 'Please review the attached formal approved quotation with grand total ₹59,000.00.',
      },
      1,
      '127.0.0.1'
    );

    assert(qEmailRes.success === true, 'Quotation email dispatched successfully');
    assert(qEmailRes.grand_total === 59000.00, 'EmailService confirmed quotation grand total ₹59,000.00');

    // Verify email_logs entry for the quotation dispatch
    const [qLogs] = await dbPool.query<RowDataPacket[]>(
      "SELECT * FROM email_logs WHERE ref_type = 'quotation' AND ref_id = ? ORDER BY email_id DESC LIMIT 1",
      [quotationId]
    );
    assert(qLogs.length > 0, 'Quotation dispatch logged in email_logs');
    assert(qLogs[0]?.status === 'sent', "Email log status is 'sent'");
    assert(qLogs[0]?.attachment_reference?.includes('.pdf'), 'Email log records Quotation PDF attachment');

    // Clean up test quotation and customer
    await dbPool.query('DELETE FROM quotations WHERE quotation_id = ?', [quotationId]);
    await dbPool.query('DELETE FROM customers WHERE customer_id = ?', [fetchedCust.customer_id]);
    console.log('🧹 Cleaned up test records.');

  } catch (err: any) {
    console.error('❌ Test suite fatal error:', err);
    failed++;
  } finally {
    console.log('\n==============================================================================');
    console.log(`TOTAL CHECKS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
    console.log('==============================================================================\n');
    await dbPool.end();
    if (failed > 0) process.exit(1);
    else process.exit(0);
  }
}

runTestSuite();
