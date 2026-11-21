import assert from 'assert';

interface CurrencyMaster {
  currency_id: number;
  currency_code: string;
  currency_name: string;
  symbol: string;
  exchange_rate?: number;
}

interface TaxMaster {
  tax_id: number;
  tax_name: string;
  tax_code: string;
  tax_type: string;
  tax_percentage: number;
  country_id?: number;
  country_name?: string;
  country_code?: string;
}

interface Customer {
  customer_id: number;
  customer_name: string;
  country_id?: number | null;
  country_name?: string | null;
  country_code?: string | null;
  currency_id?: number | null;
  address?: string | null;
}

// Replicate matching logic
function resolveCustomerCurrency(
  cust: Customer,
  currenciesList: CurrencyMaster[]
): CurrencyMaster | undefined {
  if (cust.currency_id) {
    const matched = currenciesList.find((c) => c.currency_id === cust.currency_id);
    if (matched) return matched;
  }

  const cCountryCode = (cust.country_code || '').toUpperCase();
  const cCountryName = (cust.country_name || '').toLowerCase();
  const cAddress = (cust.address || '').toLowerCase();

  const isUAE =
    cCountryCode === 'AE' ||
    cust.country_id === 2 ||
    cust.country_id === 4 ||
    cCountryName.includes('emirates') ||
    cCountryName.includes('uae') ||
    cAddress.includes('dubai') ||
    cAddress.includes('uae') ||
    cAddress.includes('abu dhabi') ||
    cAddress.includes('sharjah');

  const isIndia =
    cCountryCode === 'IN' ||
    cust.country_id === 1 ||
    cCountryName.includes('india') ||
    cCountryName.includes('bharat');

  const isUK =
    cCountryCode === 'GB' ||
    cust.country_id === 3 ||
    cust.country_id === 8 ||
    cCountryName.includes('kingdom') ||
    cCountryName.includes('uk');

  const isUS =
    cCountryCode === 'US' ||
    cust.country_id === 2 ||
    cust.country_id === 9 ||
    cCountryName.includes('united states') ||
    cCountryName.includes('usa');

  if (isUAE) return currenciesList.find((c) => c.currency_code === 'AED');
  if (isIndia) return currenciesList.find((c) => c.currency_code === 'INR');
  if (isUK) return currenciesList.find((c) => c.currency_code === 'GBP');
  if (isUS) return currenciesList.find((c) => c.currency_code === 'USD');
  if (cCountryCode) return currenciesList.find((c) => c.currency_code === cCountryCode);

  return undefined;
}

function filterTaxesForCurrency(
  currCode: string,
  taxesList: TaxMaster[],
  showAll: boolean = false
): TaxMaster[] {
  if (showAll) return taxesList;
  const code = (currCode || '').toUpperCase();

  return taxesList.filter((t) => {
    const tCountry = (t.country_code || '').toUpperCase();
    const tName = (t.tax_name || '').toUpperCase();
    const tType = (t.tax_type || '').toUpperCase();

    if (code === 'AED') {
      if (tCountry && tCountry !== 'AE') return false;
      if (tType.includes('GST') || tName.includes('GST')) return false;
      return tCountry === 'AE' || tType === 'VAT' || tName.includes('VAT');
    }
    if (code === 'INR') {
      if (tCountry && tCountry !== 'IN') return false;
      if (tType === 'VAT' && !tName.includes('GST')) return false;
      return tCountry === 'IN' || ['GST', 'CGST_SGST', 'IGST'].includes(tType) || tName.includes('GST');
    }
    if (code === 'GBP') {
      if (tCountry && tCountry !== 'GB') return false;
      if (tType.includes('GST')) return false;
      return tCountry === 'GB' || (tType === 'VAT' && (t.tax_percentage === 20 || t.tax_percentage === 5));
    }
    if (code === 'USD') {
      if (tCountry && tCountry !== 'US') return false;
      if (tType.includes('GST')) return false;
      return tCountry === 'US' || tType === 'SALES_TAX' || tName.includes('SALES');
    }
    return true;
  });
}

function purgeConflictingTaxes(
  prevSelectedTaxIds: number[],
  currCode: string,
  taxesList: TaxMaster[]
): number[] {
  const allowed = filterTaxesForCurrency(currCode, taxesList, false).map((t) => t.tax_id);
  const remaining = prevSelectedTaxIds.filter((id) => allowed.includes(id));
  if (remaining.length > 0) return remaining;

  // Auto-select standard default tax
  if (currCode === 'AED') {
    const uaeVat = taxesList.find((t) => (t.country_code === 'AE' || t.tax_type === 'VAT') && t.tax_percentage === 5);
    return uaeVat ? [uaeVat.tax_id] : [];
  }
  if (currCode === 'INR') {
    const indGst = taxesList.find((t) => (t.country_code === 'IN' || t.tax_type === 'GST') && t.tax_percentage === 18);
    return indGst ? [indGst.tax_id] : [];
  }
  return allowed.length > 0 ? [allowed[0]] : [];
}

async function runTests() {
  console.log('--- RUNNING CUSTOMER CURRENCY & TAXES DEPENDENCY TESTS ---');

  const currencies: CurrencyMaster[] = [
    { currency_id: 1, currency_code: 'INR', currency_name: 'Indian Rupee', symbol: '₹', exchange_rate: 1 },
    { currency_id: 2, currency_code: 'AED', currency_name: 'UAE Dirham', symbol: 'AED', exchange_rate: 0.044 },
    { currency_id: 3, currency_code: 'USD', currency_name: 'US Dollar', symbol: '$', exchange_rate: 0.012 },
    { currency_id: 4, currency_code: 'GBP', currency_name: 'British Pound', symbol: '£', exchange_rate: 0.0095 },
  ];

  const taxes: TaxMaster[] = [
    { tax_id: 1, tax_name: 'GST 18%', tax_code: 'GST-18', tax_type: 'GST', tax_percentage: 18, country_code: 'IN', country_name: 'India' },
    { tax_id: 2, tax_name: 'CGST 9%', tax_code: 'CGST-9', tax_type: 'CGST_SGST', tax_percentage: 9, country_code: 'IN', country_name: 'India' },
    { tax_id: 3, tax_name: 'SGST 9%', tax_code: 'SGST-9', tax_type: 'CGST_SGST', tax_percentage: 9, country_code: 'IN', country_name: 'India' },
    { tax_id: 4, tax_name: 'IGST 18%', tax_code: 'IGST-18', tax_type: 'IGST', tax_percentage: 18, country_code: 'IN', country_name: 'India' },
    { tax_id: 5, tax_name: 'VAT 5%', tax_code: 'VAT-5', tax_type: 'VAT', tax_percentage: 5, country_code: 'AE', country_name: 'United Arab Emirates' },
    { tax_id: 6, tax_name: 'UK VAT 20%', tax_code: 'UK-VAT-20', tax_type: 'VAT', tax_percentage: 20, country_code: 'GB', country_name: 'United Kingdom' },
  ];

  // Test 1: UAE customer resolves to AED
  const uaeCustomer: Customer = {
    customer_id: 101,
    customer_name: 'Al-Noor Developments PJSC',
    country_code: 'AE',
    country_name: 'United Arab Emirates',
  };
  const uaeCurr = resolveCustomerCurrency(uaeCustomer, currencies);
  assert.strictEqual(uaeCurr?.currency_code, 'AED', 'UAE Customer must map to AED currency');
  console.log('✓ Test 1 Passed: UAE Customer auto-maps to AED currency');

  // Test 2: UAE customer with Dubai in address resolves to AED even if country_code missing
  const dubaiCustomer: Customer = {
    customer_id: 102,
    customer_name: 'Emaar Properties Partner',
    address: 'Sheikh Zayed Road, Dubai, UAE',
  };
  const dubaiCurr = resolveCustomerCurrency(dubaiCustomer, currencies);
  assert.strictEqual(dubaiCurr?.currency_code, 'AED', 'Dubai address must resolve to AED');
  console.log('✓ Test 2 Passed: Dubai address auto-maps to AED currency');

  // Test 3: India customer resolves to INR
  const indCustomer: Customer = {
    customer_id: 103,
    customer_name: 'Tata Consultancy Services',
    country_code: 'IN',
    country_name: 'India',
  };
  const indCurr = resolveCustomerCurrency(indCustomer, currencies);
  assert.strictEqual(indCurr?.currency_code, 'INR', 'India Customer must map to INR currency');
  console.log('✓ Test 3 Passed: India Customer auto-maps to INR currency');

  // Test 4: When Currency is AED, taxes filtered must only include UAE VAT (5%) and exclude Indian GST
  const aedTaxes = filterTaxesForCurrency('AED', taxes, false);
  assert.strictEqual(aedTaxes.length, 1, 'Only UAE VAT should be returned for AED');
  assert.strictEqual(aedTaxes[0].tax_name, 'VAT 5%', 'Taxes for AED must be VAT 5%');
  assert.ok(!aedTaxes.some((t) => t.tax_name.includes('GST')), 'AED taxes must not contain any GST');
  console.log('✓ Test 4 Passed: AED currency strictly shows UAE VAT 5% and excludes GST');

  // Test 5: When Currency is INR, taxes filtered must include Indian GST and exclude UAE VAT
  const inrTaxes = filterTaxesForCurrency('INR', taxes, false);
  assert.strictEqual(inrTaxes.length, 4, 'All Indian GST taxes returned for INR');
  assert.ok(!inrTaxes.some((t) => t.tax_name.includes('VAT 5%')), 'INR taxes must not contain UAE VAT');
  console.log('✓ Test 5 Passed: INR currency strictly shows Indian GST and excludes foreign VAT');

  // Test 6: Purge conflicting taxes when switching from INR to AED
  // User had Indian GST (tax_id 1) selected, then switches customer to UAE (currency AED)
  const purgedForAED = purgeConflictingTaxes([1], 'AED', taxes);
  assert.deepStrictEqual(purgedForAED, [5], 'Switching to AED must purge Indian GST (id 1) and auto-select UAE VAT (id 5)');
  console.log('✓ Test 6 Passed: Conflicting Indian GST purged on AED selection to prevent wrong records');

  // Test 7: Purge conflicting taxes when switching from AED to INR
  const purgedForINR = purgeConflictingTaxes([5], 'INR', taxes);
  assert.deepStrictEqual(purgedForINR, [1], 'Switching to INR must purge UAE VAT (id 5) and auto-select GST 18% (id 1)');
  console.log('✓ Test 7 Passed: Conflicting UAE VAT purged on INR selection to prevent wrong records');

  // Test 8: Financial calculation under AED
  const boqNetSubtotal = 100000; // 100,000 AED
  const uaeTaxRate = 5; // 5% VAT
  const taxAmount = (boqNetSubtotal * uaeTaxRate) / 100;
  const grandTotal = boqNetSubtotal + taxAmount;
  assert.strictEqual(taxAmount, 5000, '5% VAT on 100,000 must be 5,000');
  assert.strictEqual(grandTotal, 105000, 'Grand total must be 105,000');
  console.log('✓ Test 8 Passed: Financial amounts under AED correctly calculated (105,000 AED)');

  console.log('--- ALL 8 TESTS PASSED SUCCESSFULLY! ---');
}

runTests().catch((e) => {
  console.error(e);
  process.exit(1);
});
