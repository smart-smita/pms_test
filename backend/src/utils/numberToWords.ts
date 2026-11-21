/**
 * Locale and Currency Aware Number-to-Words Converter
 * Supports Indian numbering system (Lakhs, Crores) and International numbering system (Millions, Billions).
 */

const ones = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen'
];

const tens = [
  '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
];

function convertTwoDigits(n: number): string {
  if (n < 20) return ones[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return tens[t] + (o > 0 ? ' ' + ones[o] : '');
}

function convertThreeDigits(n: number): string {
  const h = Math.floor(n / 100);
  const r = n % 100;
  let str = '';
  if (h > 0) {
    str += ones[h] + ' Hundred';
    if (r > 0) str += ' and ';
  }
  if (r > 0) {
    str += convertTwoDigits(r);
  }
  return str.trim();
}

/**
 * Currency terminology dictionary
 */
interface CurrencyUnit {
  major: string;
  majorPlural: string;
  minor: string;
  minorPlural: string;
  defaultSystem: 'indian' | 'international';
}

const currencyDictionary: Record<string, CurrencyUnit> = {
  INR: { major: 'Rupee', majorPlural: 'Rupees', minor: 'Paise', minorPlural: 'Paise', defaultSystem: 'indian' },
  USD: { major: 'Dollar', majorPlural: 'Dollars', minor: 'Cent', minorPlural: 'Cents', defaultSystem: 'international' },
  EUR: { major: 'Euro', majorPlural: 'Euros', minor: 'Cent', minorPlural: 'Cents', defaultSystem: 'international' },
  GBP: { major: 'Pound', majorPlural: 'Pounds', minor: 'Penny', minorPlural: 'Pence', defaultSystem: 'international' },
  AED: { major: 'Dirham', majorPlural: 'Dirhams', minor: 'Fil', minorPlural: 'Fils', defaultSystem: 'international' },
  SAR: { major: 'Riyal', majorPlural: 'Riyals', minor: 'Halala', minorPlural: 'Halalas', defaultSystem: 'international' },
  CAD: { major: 'Dollar', majorPlural: 'Dollars', minor: 'Cent', minorPlural: 'Cents', defaultSystem: 'international' },
  AUD: { major: 'Dollar', majorPlural: 'Dollars', minor: 'Cent', minorPlural: 'Cents', defaultSystem: 'international' },
  SGD: { major: 'Dollar', majorPlural: 'Dollars', minor: 'Cent', minorPlural: 'Cents', defaultSystem: 'international' },
  QAR: { major: 'Riyal', majorPlural: 'Riyals', minor: 'Dirham', minorPlural: 'Dirhams', defaultSystem: 'international' },
};

function convertInternationalNumber(n: number): string {
  if (n === 0) return 'Zero';

  const billion = Math.floor(n / 1000000000);
  n %= 1000000000;
  const million = Math.floor(n / 1000000);
  n %= 1000000;
  const thousand = Math.floor(n / 1000);
  const remainder = n % 1000;

  let words = '';
  if (billion > 0) words += convertThreeDigits(billion) + ' Billion ';
  if (million > 0) words += convertThreeDigits(million) + ' Million ';
  if (thousand > 0) words += convertThreeDigits(thousand) + ' Thousand ';
  if (remainder > 0) words += convertThreeDigits(remainder) + ' ';

  return words.trim();
}

function convertIndianNumber(n: number): string {
  if (n === 0) return 'Zero';

  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  const remainder = n % 1000;

  let words = '';
  if (crore > 0) words += convertTwoDigits(crore) + ' Crore ';
  if (lakh > 0) words += convertTwoDigits(lakh) + ' Lakh ';
  if (thousand > 0) words += convertTwoDigits(thousand) + ' Thousand ';
  if (remainder > 0) words += convertThreeDigits(remainder) + ' ';

  return words.trim();
}

/**
 * Universal Currency & Locale-aware Number to Words
 */
export function numberToWords(
  amount: number,
  currencyCode: string = 'INR',
  system?: 'indian' | 'international'
): string {
  if (isNaN(amount) || amount === 0) {
    const curr = currencyDictionary[currencyCode.toUpperCase()] || {
      majorPlural: currencyCode,
      minorPlural: 'Cents',
      defaultSystem: 'international',
    };
    return `${curr.majorPlural} Zero Only`;
  }

  const num = Math.abs(amount);
  const majorAmount = Math.floor(num);
  const minorAmount = Math.round((num - majorAmount) * 100);

  const curr = currencyDictionary[currencyCode.toUpperCase()] || {
    major: currencyCode,
    majorPlural: currencyCode,
    minor: 'Cent',
    minorPlural: 'Cents',
    defaultSystem: 'international',
  };

  const numberingSystem = system || curr.defaultSystem;
  const majorWords =
    numberingSystem === 'indian'
      ? convertIndianNumber(majorAmount)
      : convertInternationalNumber(majorAmount);

  const majorLabel = majorAmount === 1 ? curr.major : curr.majorPlural;
  let result = `${majorLabel} ${majorWords}`.trim();

  if (minorAmount > 0) {
    const minorWords = convertTwoDigits(minorAmount);
    const minorLabel = minorAmount === 1 ? curr.minor : curr.minorPlural;
    result += ` and ${minorWords} ${minorLabel}`;
  }

  result += ' Only';
  return result;
}

/**
 * Legacy backwards-compatible export
 */
export function numberToIndianWords(amount: number): string {
  return numberToWords(amount, 'INR', 'indian');
}
