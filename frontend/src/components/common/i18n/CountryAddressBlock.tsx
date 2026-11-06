import React, { useEffect, useState } from 'react';
import { CountryConfig } from '../../../utils/countryConfig';
import { apiRequest } from '../../../services/api';
import { ChevronDown } from 'lucide-react';

interface StateOption {
  state_id?: number;
  country_id?: number;
  state_code: string;
  state_name: string;
  tin_code?: string;
}

const DEFAULT_INDIAN_STATES: StateOption[] = [
  { state_name: 'Andhra Pradesh', state_code: 'AP', tin_code: '37' },
  { state_name: 'Assam', state_code: 'AS', tin_code: '18' },
  { state_name: 'Bihar', state_code: 'BR', tin_code: '10' },
  { state_name: 'Chandigarh', state_code: 'CH', tin_code: '04' },
  { state_name: 'Chhattisgarh', state_code: 'CG', tin_code: '22' },
  { state_name: 'Delhi', state_code: 'DL', tin_code: '07' },
  { state_name: 'Goa', state_code: 'GA', tin_code: '30' },
  { state_name: 'Gujarat', state_code: 'GJ', tin_code: '24' },
  { state_name: 'Haryana', state_code: 'HR', tin_code: '06' },
  { state_name: 'Himachal Pradesh', state_code: 'HP', tin_code: '02' },
  { state_name: 'Jammu and Kashmir', state_code: 'JK', tin_code: '01' },
  { state_name: 'Jharkhand', state_code: 'JH', tin_code: '20' },
  { state_name: 'Karnataka', state_code: 'KA', tin_code: '29' },
  { state_name: 'Kerala', state_code: 'KL', tin_code: '32' },
  { state_name: 'Madhya Pradesh', state_code: 'MP', tin_code: '23' },
  { state_name: 'Maharashtra', state_code: 'MH', tin_code: '27' },
  { state_name: 'Odisha', state_code: 'OD', tin_code: '21' },
  { state_name: 'Punjab', state_code: 'PB', tin_code: '03' },
  { state_name: 'Rajasthan', state_code: 'RJ', tin_code: '08' },
  { state_name: 'Tamil Nadu', state_code: 'TN', tin_code: '33' },
  { state_name: 'Telangana', state_code: 'TS', tin_code: '36' },
  { state_name: 'Uttar Pradesh', state_code: 'UP', tin_code: '09' },
  { state_name: 'Uttarakhand', state_code: 'UK', tin_code: '05' },
  { state_name: 'West Bengal', state_code: 'WB', tin_code: '19' }
];

const DEFAULT_US_STATES: StateOption[] = [
  { state_name: 'California', state_code: 'CA' },
  { state_name: 'Texas', state_code: 'TX' },
  { state_name: 'Florida', state_code: 'FL' },
  { state_name: 'New York', state_code: 'NY' },
  { state_name: 'Illinois', state_code: 'IL' },
  { state_name: 'Washington', state_code: 'WA' }
];

const DEFAULT_UAE_EMIRATES: StateOption[] = [
  { state_name: 'Abu Dhabi', state_code: 'AZ' },
  { state_name: 'Dubai', state_code: 'DU' },
  { state_name: 'Sharjah', state_code: 'SH' },
  { state_name: 'Ajman', state_code: 'AJ' },
  { state_name: 'Ras Al Khaimah', state_code: 'RK' },
  { state_name: 'Fujairah', state_code: 'FU' }
];

interface CountryAddressBlockProps {
  countryConfig: CountryConfig;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  onAddressChange: (val: string) => void;
  onCityChange: (val: string) => void;
  onStateChange: (val: string, stateObj?: StateOption) => void;
  onPostalCodeChange: (val: string) => void;
  disabled?: boolean;
  required?: boolean;
  errors?: {
    address?: string;
    city?: string;
    state?: string;
    postalCode?: string;
  };
}

export const CountryAddressBlock: React.FC<CountryAddressBlockProps> = ({
  countryConfig,
  address,
  city,
  state,
  postalCode,
  onAddressChange,
  onCityChange,
  onStateChange,
  onPostalCodeChange,
  disabled = false,
  required = false,
  errors = {},
}) => {
  const [statesList, setStatesList] = useState<StateOption[]>(() => {
    if (countryConfig.country_code === 'IN') return DEFAULT_INDIAN_STATES;
    if (countryConfig.country_code === 'US') return DEFAULT_US_STATES;
    if (countryConfig.country_code === 'AE') return DEFAULT_UAE_EMIRATES;
    return [];
  });
  const [loadingStates, setLoadingStates] = useState(false);

  // Fetch predefined states when country changes
  useEffect(() => {
    let isMounted = true;
    if (countryConfig.has_predefined_states && countryConfig.country_id) {
      setLoadingStates(true);
      apiRequest<StateOption[]>(`/masters/states?country_id=${countryConfig.country_id}`)
        .then((res) => {
          if (isMounted && res.success && res.data && res.data.length > 0) {
            setStatesList(res.data);
          } else if (isMounted) {
            // Use local fallback
            if (countryConfig.country_code === 'IN') setStatesList(DEFAULT_INDIAN_STATES);
            else if (countryConfig.country_code === 'US') setStatesList(DEFAULT_US_STATES);
            else if (countryConfig.country_code === 'AE') setStatesList(DEFAULT_UAE_EMIRATES);
            else setStatesList([]);
          }
        })
        .catch((_err) => {
          if (isMounted) {
            if (countryConfig.country_code === 'IN') setStatesList(DEFAULT_INDIAN_STATES);
            else if (countryConfig.country_code === 'US') setStatesList(DEFAULT_US_STATES);
            else if (countryConfig.country_code === 'AE') setStatesList(DEFAULT_UAE_EMIRATES);
            else setStatesList([]);
          }
        })
        .finally(() => {
          if (isMounted) setLoadingStates(false);
        });
    } else {
      setStatesList([]);
      setLoadingStates(false);
    }
    return () => {
      isMounted = false;
    };
  }, [countryConfig.country_id, countryConfig.country_code, countryConfig.has_predefined_states]);

  const handleStateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selectedName = e.target.value;
    const matched = statesList.find(
      (s) => s.state_name.toLowerCase() === selectedName.toLowerCase() || s.state_code.toLowerCase() === selectedName.toLowerCase()
    );
    onStateChange(selectedName, matched);
  };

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
      {/* Street / Registered Address */}
      <div>
        <label style={labelStyle}>
          Registered / Dispatch Address {required && <span style={{ color: '#ef4444' }}>*</span>}
        </label>
        <textarea
          rows={2}
          value={address}
          onChange={(e) => onAddressChange(e.target.value)}
          disabled={disabled}
          placeholder={
            countryConfig.country_code === 'IN'
              ? 'Building name, street, industrial area...'
              : 'Street address, suite/unit, building name...'
          }
          style={{
            ...inputStyle(!!errors.address),
            resize: 'vertical',
            minHeight: '60px',
            fontFamily: 'inherit',
          }}
        />
        {errors.address && (
          <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
            {errors.address}
          </span>
        )}
      </div>

      {/* Grid: City, State/Province, Postal/ZIP */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '0.85rem',
          width: '100%',
        }}
      >
        {/* City / District */}
        <div>
          <label style={labelStyle}>
            City / Town {required && <span style={{ color: '#ef4444' }}>*</span>}
          </label>
          <input
            type="text"
            value={city}
            onChange={(e) => onCityChange(e.target.value)}
            disabled={disabled}
            placeholder={countryConfig.country_code === 'IN' ? 'e.g. Mumbai' : 'e.g. New York'}
            style={inputStyle(!!errors.city)}
          />
          {errors.city && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.city}
            </span>
          )}
        </div>

        {/* State / Province / Emirate / Region */}
        <div>
          <label style={labelStyle}>
            {countryConfig.state_label} {required && <span style={{ color: '#ef4444' }}>*</span>}
          </label>

          {countryConfig.has_predefined_states && statesList.length > 0 ? (
            <div style={{ position: 'relative', width: '100%', display: 'flex', alignItems: 'center' }}>
              <select
                value={state}
                onChange={handleStateSelect}
                disabled={disabled || loadingStates}
                style={{
                  ...inputStyle(!!errors.state),
                  paddingRight: '2rem',
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  MozAppearance: 'none',
                  cursor: disabled ? 'not-allowed' : 'pointer',
                }}
              >
                <option value="">{loadingStates ? 'Loading...' : `Select ${countryConfig.state_label}...`}</option>
                {statesList.map((s, idx) => (
                  <option key={s.state_id || `${s.state_code}-${idx}`} value={s.state_name}>
                    {s.state_name} {s.tin_code ? `(${s.tin_code})` : s.state_code ? `(${s.state_code})` : ''}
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
                  color: 'var(--text-muted, #94a3b8)',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <ChevronDown size={16} />
              </div>
            </div>
          ) : (
            <input
              type="text"
              value={state}
              onChange={(e) => onStateChange(e.target.value)}
              disabled={disabled}
              placeholder={`Enter ${countryConfig.state_label.toLowerCase()}`}
              style={inputStyle(!!errors.state)}
            />
          )}
          {errors.state && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.state}
            </span>
          )}
        </div>

        {/* Postal Code / PIN Code / ZIP Code */}
        <div>
          <label style={labelStyle}>
            {countryConfig.postal_code_label} {required && <span style={{ color: '#ef4444' }}>*</span>}
          </label>
          <input
            type="text"
            value={postalCode}
            onChange={(e) => onPostalCodeChange(e.target.value)}
            disabled={disabled}
            placeholder={countryConfig.postal_code_placeholder}
            style={inputStyle(!!errors.postalCode)}
          />
          {errors.postalCode && (
            <span style={{ fontSize: '0.75rem', color: '#ef4444', marginTop: '0.2rem', display: 'block' }}>
              {errors.postalCode}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
