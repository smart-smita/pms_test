/**
 * Automated Verification Script for Internationalization & Multi-Country Architecture
 */
import { getCountryConfig, formatToE164, numberToWords } from '../utils/countryConfig';
import { SupplierInvoiceService } from '../services/supplierInvoice.service';

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`✅ PASSED: ${message}`);
}

async function runTests() {
  console.log('=== STARTING INTERNATIONALIZATION TEST SUITE ===\n');

  // Scenario 1: Indian Country Metadata & Defaults
  console.log('--- Test 1: India Jurisdiction Metadata ---');
  const india = getCountryConfig('IN');
  assert(india.country_code === 'IN', 'India ISO code is IN');
  assert(india.currency_code === 'INR', 'India currency is INR');
  assert(india.tax_id_label === 'GSTIN Number', 'India statutory tax label is GSTIN Number');
  assert(india.business_reg_label === 'PAN Number', 'India business registration label is PAN Number');
  assert(india.bank_code_label === 'IFSC Code', 'India bank clearing code is IFSC Code');
  assert(india.has_predefined_states === true, 'India has predefined states table');

  // Scenario 2: United States Jurisdiction Metadata
  console.log('\n--- Test 2: United States Jurisdiction Metadata ---');
  const usa = getCountryConfig('US');
  assert(usa.country_code === 'US', 'USA ISO code is US');
  assert(usa.currency_code === 'USD', 'USA currency is USD');
  assert(usa.phone_code === '+1', 'USA dial code is +1');
  assert(usa.tax_id_label.includes('EIN'), 'USA tax label is Employer Identification Number (EIN)');
  assert(usa.bank_code_label === 'Routing Number (ABA)', 'USA bank code is Routing Number');
  assert(usa.postal_code_label === 'ZIP Code', 'USA postal code label is ZIP Code');

  // Scenario 3: United Kingdom Jurisdiction Metadata
  console.log('\n--- Test 3: United Kingdom Jurisdiction Metadata ---');
  const uk = getCountryConfig('GB');
  assert(uk.country_code === 'GB', 'UK ISO code is GB');
  assert(uk.currency_code === 'GBP', 'UK currency is GBP');
  assert(uk.phone_code === '+44', 'UK dial code is +44');
  assert(uk.tax_id_label.includes('VAT'), 'UK tax label is VAT Registration Number');
  assert(uk.bank_code_label === 'Sort Code', 'UK bank code is Sort Code');
  assert(uk.requires_iban === true, 'UK supports IBAN');

  // Scenario 4: United Arab Emirates Jurisdiction Metadata
  console.log('\n--- Test 4: United Arab Emirates Jurisdiction Metadata ---');
  const uae = getCountryConfig('AE');
  assert(uae.country_code === 'AE', 'UAE ISO code is AE');
  assert(uae.currency_code === 'AED', 'UAE currency is AED');
  assert(uae.phone_code === '+971', 'UAE dial code is +971');
  assert(uae.tax_id_label.includes('TRN'), 'UAE tax label is Tax Registration Number (TRN)');
  assert(uae.business_reg_label.includes('Trade License'), 'UAE business registration is Trade License');
  assert(uae.state_label === 'Emirate', 'UAE state label is Emirate');

  // Scenario 5: Generic Fallback for Other ISO Countries
  console.log('\n--- Test 5: Generic Country Fallback ---');
  const brazil = getCountryConfig('BR');
  assert(brazil.country_code === 'BR', 'Fallback returns code BR');
  assert(brazil.tax_id_label.includes('Tax Identification Number'), 'Generic fallback has standard TIN label');

  // Scenario 6: Phone Formatting to E.164
  console.log('\n--- Test 6: International Phone Normalization (E.164) ---');
  assert(formatToE164('9876543210', 'IN') === '+919876543210', 'Indian phone normalized to +919876543210');
  assert(formatToE164('+919876543210', 'IN') === '+919876543210', 'Already formatted +91 preserved');
  assert(formatToE164('4155552671', 'US') === '+14155552671', 'US phone normalized to +14155552671');
  assert(formatToE164('501234567', 'AE') === '+971501234567', 'UAE phone normalized to +971501234567');

  // Scenario 7: Number to Words for INR (Lakhs & Crores)
  console.log('\n--- Test 7: Indian Number to Words (Lakhs & Crores) ---');
  const inrWords = numberToWords(1250000, 'INR');
  assert(inrWords.includes('Twelve Lakh') && inrWords.includes('Fifty Thousand'), `INR Words: ${inrWords}`);

  // Scenario 8: Number to Words for International Currencies (Millions & Billions)
  console.log('\n--- Test 8: International Number to Words (Millions & Billions) ---');
  const usdWords = numberToWords(1250000, 'USD');
  assert(usdWords.includes('One Million') && usdWords.includes('Two Hundred and Fifty Thousand'), `USD Words: ${usdWords}`);

  // Scenario 9: Indian Intra-State GST Calculation (CGST 9% + SGST 9%)
  console.log('\n--- Test 9: India Intra-State GST Calculation ---');
  const invoiceService = new SupplierInvoiceService();
  const intraGst = invoiceService.calculateInvoice({
    vendor_gst_number: '27AAACH1234F1Z5',
    company_gst_number: '27AAACH1234F1Z5',
    tax_type: 'AUTO',
    currency_code: 'INR',
    items: [
      {
        material_name: 'Ready Mix Concrete M25',
        quantity: 10,
        rate: 5000,
        tax_percentage: 18,
      },
    ],
  });
  assert(intraGst.tax_mode === 'CGST_SGST', 'Tax mode is CGST_SGST');
  assert(intraGst.taxable_amount === 50000, 'Taxable amount is 50,000');
  assert(intraGst.cgst_amount === 4500, 'CGST is 4,500 (9%)');
  assert(intraGst.sgst_amount === 4500, 'SGST is 4,500 (9%)');
  assert(intraGst.igst_amount === 0, 'IGST is 0');
  assert(intraGst.payable_amount === 59000, 'Payable amount is 59,000');
  assert(intraGst.amount_in_words.includes('Fifty Nine Thousand'), 'Amount in words matches');

  // Scenario 10: India Inter-State GST Calculation (IGST 18%)
  console.log('\n--- Test 10: India Inter-State GST Calculation ---');
  const interGst = invoiceService.calculateInvoice({
    vendor_gst_number: '29AAACH1234F1Z5', // Karnataka (29) vs Maharashtra (27)
    company_gst_number: '27AAACH1234F1Z5',
    tax_type: 'AUTO',
    currency_code: 'INR',
    items: [
      {
        material_name: 'TMT Steel Bars Fe 550D',
        quantity: 2,
        rate: 60000,
        tax_percentage: 18,
      },
    ],
  });
  assert(interGst.tax_mode === 'IGST', 'Tax mode is IGST');
  assert(interGst.cgst_amount === 0, 'CGST is 0 for inter-state');
  assert(interGst.sgst_amount === 0, 'SGST is 0 for inter-state');
  assert(interGst.igst_amount === 21600, 'IGST is 21,600 (18% of 120,000)');
  assert(interGst.payable_amount === 141600, 'Payable amount is 141,600');
  assert(interGst.amount_in_words.includes('One Lakh Forty One Thousand'), 'Amount in words uses Indian scale');

  // Scenario 11: International VAT Calculation (e.g. UAE 5% or UK 20%)
  console.log('\n--- Test 11: International VAT Calculation ---');
  const vatInvoice = invoiceService.calculateInvoice({
    tax_type: 'VAT',
    currency_code: 'AED',
    items: [
      {
        material_name: 'HVAC Chiller Unit',
        quantity: 1,
        rate: 100000,
        tax_percentage: 5,
      },
    ],
  });
  assert(vatInvoice.tax_mode === 'VAT', 'Tax mode is VAT');
  assert(vatInvoice.tax_amount === 5000, 'VAT amount is 5,000 (5%)');
  assert(vatInvoice.payable_amount === 105000, 'Payable amount is 105,000 AED');
  assert(vatInvoice.amount_in_words.includes('One Hundred and Five Thousand'), 'Amount in words uses international scale');

  // Scenario 12: Tax Exempt Calculation
  console.log('\n--- Test 12: Tax Exempt Calculation ---');
  const exemptInvoice = invoiceService.calculateInvoice({
    tax_type: 'EXEMPT',
    currency_code: 'USD',
    items: [
      {
        material_name: 'Consulting Architecture Service',
        quantity: 10,
        rate: 1500,
        tax_percentage: 18, // Should be ignored under EXEMPT
      },
    ],
  });
  assert(exemptInvoice.tax_mode === 'EXEMPT', 'Tax mode is EXEMPT');
  assert(exemptInvoice.tax_amount === 0, 'Tax amount is 0 under EXEMPT');
  assert(exemptInvoice.payable_amount === 15000, 'Payable amount is 15,000 USD');

  console.log('\n======================================================');
  console.log('🎉 ALL 12 VERIFICATION TEST SCENARIOS PASSED WITH 100% SUCCESS!');
  console.log('======================================================\n');
}

runTests().catch((err) => {
  console.error('Test execution failed:', err);
  process.exit(1);
});

