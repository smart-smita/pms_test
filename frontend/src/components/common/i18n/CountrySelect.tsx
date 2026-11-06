import React from 'react';
import { COUNTRIES_CONFIG, CountryConfig, getCountryConfig } from '../../../utils/countryConfig';
import { ChevronDown, Globe } from 'lucide-react';

export interface CountryOption {
  country_id: number;
  country_code: string;
  country_name: string;
  phone_code: string;
  flag_emoji: string;
  currency_code: string;
}

interface CountrySelectProps {
  label?: string;
  value: string | number; // Country code (e.g. 'IN') or ID (e.g. 1)
  onChange: (countryCode: string, countryConfig: CountryConfig) => void;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helperText?: string;
  className?: string;
}

export const CountrySelect: React.FC<CountrySelectProps> = ({
  label = 'Country / Jurisdiction',
  value,
  onChange,
  disabled = false,
  required = false,
  error,
  helperText,
  className = '',
}) => {
  const currentConfig = getCountryConfig(value);

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const code = e.target.value;
    const config = getCountryConfig(code);
    onChange(code, config);
  };

  const countries = Object.values(COUNTRIES_CONFIG).sort((a, b) => {
    // Keep India first, then alphabetical
    if (a.country_code === 'IN') return -1;
    if (b.country_code === 'IN') return 1;
    return a.country_name.localeCompare(b.country_name);
  });

  return (
    <div className={className} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
      {label && (
        <label
          style={{
            display: 'block',
            fontSize: '0.75rem',
            fontWeight: 600,
            color: 'var(--text-secondary, #64748b)',
            textTransform: 'uppercase',
            letterSpacing: '0.04em',
          }}
        >
          {label} {required && <span style={{ color: '#ef4444' }}>*</span>}
        </label>
      )}
      <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
        <div
          style={{
            position: 'absolute',
            left: '0.75rem',
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            fontSize: '1rem',
            zIndex: 1,
          }}
        >
          {currentConfig.flag_emoji || <Globe size={16} color="var(--text-muted, #94a3b8)" />}
        </div>
        <select
          value={currentConfig.country_code}
          onChange={handleChange}
          disabled={disabled}
          style={{
            width: '100%',
            padding: '0.65rem 2.25rem 0.65rem 2.35rem',
            fontSize: '0.875rem',
            borderRadius: '8px',
            border: `1px solid ${error ? '#ef4444' : 'var(--border-color, #e2e8f0)'}`,
            background: disabled ? 'var(--bg-secondary, #f8fafc)' : 'var(--bg-primary, #ffffff)',
            color: 'var(--text-primary, #0f172a)',
            cursor: disabled ? 'not-allowed' : 'pointer',
            appearance: 'none',
            WebkitAppearance: 'none',
            MozAppearance: 'none',
            outline: 'none',
            boxSizing: 'border-box',
            lineHeight: 1.4,
          }}
        >
          {countries.map((c) => (
            <option key={c.country_code} value={c.country_code}>
              {c.flag_emoji} {c.country_name} ({c.phone_code}) [{c.currency_code}]
            </option>
          ))}
        </select>
        <div
          style={{
            position: 'absolute',
            right: '0.75rem',
            top: '50%',
            transform: 'translateY(-50%)',
            pointerEvents: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--text-muted, #94a3b8)',
            width: '16px',
            height: '16px',
          }}
        >
          <ChevronDown size={16} />
        </div>
      </div>
      {error && (
        <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem' }}>
          {error}
        </span>
      )}
      {!error && helperText && (
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted, #94a3b8)', marginTop: '0.2rem' }}>
          {helperText}
        </span>
      )}
    </div>
  );
};
