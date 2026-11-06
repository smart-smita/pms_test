import React from 'react';
import { CountryConfig } from '../../../utils/countryConfig';

interface CountryBankingBlockProps {
  countryConfig: CountryConfig;
  bankName: string;
  accountNumber: string;
  bankCode: string; // IFSC / Routing / Sort Code
  swiftBic?: string;
  iban?: string;
  creditPeriodDays?: number | string;
  onBankNameChange: (val: string) => void;
  onAccountNumberChange: (val: string) => void;
  onBankCodeChange: (val: string) => void;
  onSwiftBicChange?: (val: string) => void;
  onIbanChange?: (val: string) => void;
  onCreditPeriodChange?: (val: string) => void;
  disabled?: boolean;
  errors?: {
    bankName?: string;
    accountNumber?: string;
    bankCode?: string;
    swiftBic?: string;
    iban?: string;
  };
}

export const CountryBankingBlock: React.FC<CountryBankingBlockProps> = ({
  countryConfig,
  bankName,
  accountNumber,
  bankCode,
  swiftBic = '',
  iban = '',
  creditPeriodDays = '30',
  onBankNameChange,
  onAccountNumberChange,
  onBankCodeChange,
  onSwiftBicChange,
  onIbanChange,
  onCreditPeriodChange,
  disabled = false,
  errors = {},
}) => {
  const isIndia = countryConfig.country_code === 'IN';

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 600,
    color: 'var(--text-secondary, #64748b)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    marginBottom: '0.35rem',
  };

  const inputStyle = (hasError?: boolean): React.CSSProperties => ({
    width: '100%',
    padding: '0.65rem 0.85rem',
    fontSize: '0.875rem',
    borderRadius: '8px',
    border: `1px solid ${hasError ? '#ef4444' : 'var(--border-color, #e2e8f0)'}`,
    background: disabled ? 'var(--bg-secondary, #f8fafc)' : 'var(--bg-primary, #ffffff)',
    color: 'var(--text-primary, #0f172a)',
    outline: 'none',
    boxSizing: 'border-box',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', width: '100%' }}>
      {/* Row 1: Bank Name & Account Number */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '0.85rem',
          width: '100%',
        }}
      >
        {/* Bank Name */}
        <div>
          <label style={labelStyle}>Bank Name</label>
          <input
            type="text"
            value={bankName}
            onChange={(e) => onBankNameChange(e.target.value)}
            disabled={disabled}
            placeholder={isIndia ? 'e.g. HDFC Bank Ltd.' : 'e.g. JPMorgan Chase Bank / Barclays'}
            style={inputStyle(!!errors.bankName)}
          />
          {errors.bankName && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.bankName}
            </span>
          )}
        </div>

        {/* Account Number */}
        <div>
          <label style={labelStyle}>
            {countryConfig.requires_iban ? 'Account Number / IBAN' : 'Account Number'}
          </label>
          <input
            type="text"
            value={accountNumber}
            onChange={(e) => onAccountNumberChange(e.target.value)}
            disabled={disabled}
            placeholder={
              countryConfig.requires_iban
                ? 'e.g. GB29 NWBK 6016 1331 9268 19'
                : 'e.g. 50200012345678'
            }
            style={inputStyle(!!errors.accountNumber)}
          />
          {errors.accountNumber && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.accountNumber}
            </span>
          )}
        </div>
      </div>

      {/* Row 2: Bank Code (IFSC/Routing/Sort Code) & Credit Terms */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '0.85rem',
          width: '100%',
        }}
      >
        {/* Dynamic Bank Code: IFSC / Routing / Sort Code / BSB */}
        <div>
          <label style={labelStyle}>{countryConfig.bank_code_label}</label>
          <input
            type="text"
            value={bankCode}
            onChange={(e) => onBankCodeChange(e.target.value.toUpperCase())}
            disabled={disabled}
            placeholder={countryConfig.bank_code_placeholder}
            style={{
              ...inputStyle(!!errors.bankCode),
              textTransform: 'uppercase',
            }}
          />
          {errors.bankCode && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.bankCode}
            </span>
          )}
        </div>

        {/* Credit Period (Days) */}
        {onCreditPeriodChange && (
          <div>
            <label style={labelStyle}>Payment Credit Period (Days)</label>
            <input
              type="number"
              min="0"
              max="365"
              value={creditPeriodDays}
              onChange={(e) => onCreditPeriodChange(e.target.value)}
              disabled={disabled}
              placeholder="30"
              style={inputStyle(false)}
            />
          </div>
        )}
      </div>

      {/* Row 3: International SWIFT / BIC (if supported/needed) */}
      {!isIndia && onSwiftBicChange && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '0.85rem',
            width: '100%',
          }}
        >
          <div>
            <label style={labelStyle}>SWIFT / BIC Code</label>
            <input
              type="text"
              value={swiftBic}
              onChange={(e) => onSwiftBicChange(e.target.value.toUpperCase())}
              disabled={disabled}
              placeholder="e.g. CHASUS33"
              style={{
                ...inputStyle(!!errors.swiftBic),
                textTransform: 'uppercase',
              }}
            />
            {errors.swiftBic && (
              <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
                {errors.swiftBic}
              </span>
            )}
          </div>

          {countryConfig.requires_iban && onIbanChange && (
            <div>
              <label style={labelStyle}>IBAN Number</label>
              <input
                type="text"
                value={iban}
                onChange={(e) => onIbanChange(e.target.value.toUpperCase())}
                disabled={disabled}
                placeholder="International Bank Account Number"
                style={{
                  ...inputStyle(!!errors.iban),
                  textTransform: 'uppercase',
                }}
              />
              {errors.iban && (
                <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
                  {errors.iban}
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
