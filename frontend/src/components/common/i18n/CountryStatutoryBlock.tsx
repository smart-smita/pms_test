import React from 'react';
import { CountryConfig } from '../../../utils/countryConfig';

interface CountryStatutoryBlockProps {
  countryConfig: CountryConfig;
  taxIdentifier: string; // GSTIN / EIN / VAT / TRN
  businessRegIdentifier: string; // PAN / Corporate ID / Trade License
  onTaxIdentifierChange: (val: string) => void;
  onBusinessRegChange: (val: string) => void;
  disabled?: boolean;
  isRegisteredBusiness?: boolean;
  onRegistrationTypeChange?: (isRegistered: boolean) => void;
  errors?: {
    taxIdentifier?: string;
    businessReg?: string;
  };
}

export const CountryStatutoryBlock: React.FC<CountryStatutoryBlockProps> = ({
  countryConfig,
  taxIdentifier,
  businessRegIdentifier,
  onTaxIdentifierChange,
  onBusinessRegChange,
  disabled = false,
  isRegisteredBusiness = true,
  onRegistrationTypeChange,
  errors = {},
}) => {
  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: '0.75rem',
    fontWeight: 600,
    color: 'var(--text-secondary, #64748b)',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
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
    textTransform: 'uppercase',
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', width: '100%' }}>
      {/* Entity Type Toggle if handler provided */}
      {onRegistrationTypeChange && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: '0.5rem',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary, #64748b)' }}>
            Entity Registration Status
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input
                type="radio"
                name="registered_status"
                checked={isRegisteredBusiness}
                onChange={() => onRegistrationTypeChange(true)}
                disabled={disabled}
              />
              Registered Business
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: 'var(--text-primary)', cursor: 'pointer' }}>
              <input
                type="radio"
                name="registered_status"
                checked={!isRegisteredBusiness}
                onChange={() => onRegistrationTypeChange(false)}
                disabled={disabled}
              />
              Individual / Unregistered
            </label>
          </div>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '0.85rem',
          width: '100%',
        }}
      >
        {/* Dynamic Tax Identifier (GSTIN / EIN / VAT / TRN) */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <label style={labelStyle}>
              {countryConfig.tax_id_label}
            </label>
            {isRegisteredBusiness && (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted, #94a3b8)' }}>
                {countryConfig.country_code === 'IN' ? '15 chars' : 'Country Tax ID'}
              </span>
            )}
          </div>
          <input
            type="text"
            value={taxIdentifier}
            onChange={(e) => onTaxIdentifierChange(e.target.value.toUpperCase())}
            disabled={disabled}
            placeholder={countryConfig.tax_id_placeholder}
            style={inputStyle(!!errors.taxIdentifier)}
          />
          {errors.taxIdentifier ? (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.taxIdentifier}
            </span>
          ) : (
            countryConfig.tax_id_help && (
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted, #94a3b8)', marginTop: '0.2rem', display: 'block' }}>
                {countryConfig.tax_id_help}
              </span>
            )
          )}
        </div>

        {/* Dynamic Business Registration / PAN */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
            <label style={labelStyle}>
              {countryConfig.business_reg_label}
            </label>
            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted, #94a3b8)' }}>
              {countryConfig.country_code === 'IN' ? '10 chars (PAN)' : 'Registration No.'}
            </span>
          </div>
          <input
            type="text"
            value={businessRegIdentifier}
            onChange={(e) => onBusinessRegChange(e.target.value.toUpperCase())}
            disabled={disabled}
            placeholder={countryConfig.business_reg_placeholder}
            style={inputStyle(!!errors.businessReg)}
          />
          {errors.businessReg && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.businessReg}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
