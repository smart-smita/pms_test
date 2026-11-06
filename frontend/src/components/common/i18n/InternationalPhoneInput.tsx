import React from 'react';
import { COUNTRIES_CONFIG } from '../../../utils/countryConfig';
import { ChevronDown, Phone } from 'lucide-react';

interface InternationalPhoneInputProps {
  label?: string;
  phoneCountryCode: string; // e.g. "+91", "+1"
  phoneNumber: string;      // local number e.g. "9876543210"
  onPhoneChange: (number: string, e164: string) => void;
  onCodeChange?: (code: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  helperText?: string;
  className?: string;
}

export const InternationalPhoneInput: React.FC<InternationalPhoneInputProps> = ({
  label = 'Phone / Mobile',
  phoneCountryCode = '+91',
  phoneNumber = '',
  onPhoneChange,
  onCodeChange,
  placeholder = 'e.g. 9876543210',
  disabled = false,
  required = false,
  error,
  helperText,
  className = '',
}) => {
  // Common dial codes list sorted with +91 first
  const dialCodes = Object.values(COUNTRIES_CONFIG).map((c) => ({
    code: c.phone_code,
    flag: c.flag_emoji,
    name: c.country_name,
    iso: c.country_code,
  })).sort((a, b) => {
    if (a.code === '+91') return -1;
    if (b.code === '+91') return 1;
    return a.code.localeCompare(b.code);
  });

  // Remove duplicates by phone_code
  const uniqueDialCodes = dialCodes.filter(
    (item, index, self) => index === self.findIndex((t) => t.code === item.code)
  );

  const handleNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const cleanDigits = raw.replace(/[^\d\s-]/g, '');
    const digitsOnly = cleanDigits.replace(/[^\d]/g, '');
    const prefix = phoneCountryCode.startsWith('+') ? phoneCountryCode : `+${phoneCountryCode}`;
    const e164 = digitsOnly ? `${prefix}${digitsOnly}` : '';
    onPhoneChange(cleanDigits, e164);
  };

  const handlePrefixChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newCode = e.target.value;
    if (onCodeChange) {
      onCodeChange(newCode);
    }
    const digitsOnly = phoneNumber.replace(/[^\d]/g, '');
    const e164 = digitsOnly ? `${newCode}${digitsOnly}` : '';
    onPhoneChange(phoneNumber, e164);
  };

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
      <div
        style={{
          display: 'flex',
          width: '100%',
          borderRadius: '8px',
          border: `1px solid ${error ? '#ef4444' : 'var(--border-color, #e2e8f0)'}`,
          background: disabled ? 'var(--bg-secondary, #f8fafc)' : 'var(--bg-primary, #ffffff)',
          overflow: 'hidden',
          boxSizing: 'border-box',
        }}
      >
        {/* Dial Code Selector */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            borderRight: '1px solid var(--border-color, #e2e8f0)',
            background: 'var(--bg-secondary, #f8fafc)',
            minWidth: '95px',
            flexShrink: 0,
          }}
        >
          <select
            value={phoneCountryCode}
            onChange={handlePrefixChange}
            disabled={disabled}
            style={{
              width: '100%',
              padding: '0.65rem 1.6rem 0.65rem 0.65rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              background: 'transparent',
              color: 'var(--text-primary, #0f172a)',
              border: 'none',
              cursor: disabled ? 'not-allowed' : 'pointer',
              appearance: 'none',
              WebkitAppearance: 'none',
              MozAppearance: 'none',
              outline: 'none',
            }}
          >
            {uniqueDialCodes.map((d) => (
              <option key={`${d.iso}-${d.code}`} value={d.code}>
                {d.flag} {d.code}
              </option>
            ))}
          </select>
          <div
            style={{
              position: 'absolute',
              right: '0.4rem',
              top: '50%',
              transform: 'translateY(-50%)',
              pointerEvents: 'none',
              color: 'var(--text-muted, #94a3b8)',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <ChevronDown size={14} />
          </div>
        </div>

        {/* Local Number Input */}
        <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
          <input
            type="tel"
            value={phoneNumber}
            onChange={handleNumberChange}
            placeholder={placeholder}
            disabled={disabled}
            style={{
              width: '100%',
              padding: '0.65rem 2.25rem 0.65rem 0.75rem',
              fontSize: '0.875rem',
              background: 'transparent',
              color: 'var(--text-primary, #0f172a)',
              border: 'none',
              outline: 'none',
              boxSizing: 'border-box',
            }}
          />
          <div
            style={{
              position: 'absolute',
              right: '0.75rem',
              top: '50%',
              transform: 'translateY(-50%)',
              pointerEvents: 'none',
              color: 'var(--text-muted, #94a3b8)',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <Phone size={16} />
          </div>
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
