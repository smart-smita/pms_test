import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  Search,
  Filter,
  Edit,
  Trash2,
  CheckCircle,
  AlertCircle,
  Truck,
  Wrench,
  Users,
  CreditCard,
  Phone,
  Mail,
  MapPin,
  FileText,
  Globe
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal';
import { showSuccess, showError } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import {
  CountrySelect,
  InternationalPhoneInput,
  CountryAddressBlock,
  CountryStatutoryBlock,
  CountryBankingBlock,
} from '../components/common/i18n';
import { COUNTRIES_CONFIG, CountryConfig, getCountryConfig } from '../utils/countryConfig';

export interface Vendor {
  vendor_id: number;
  vendor_code: string;
  vendor_name: string;
  vendor_type: 'material' | 'equipment' | 'contractor' | 'general';
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  phone_country_code?: string | null;
  address: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country_id?: number | null;
  country_name?: string | null;
  country_code?: string | null;
  flag_emoji?: string | null;
  tax_identifier_type?: string | null;
  tax_identifier_value?: string | null;
  business_reg_type?: string | null;
  business_reg_value?: string | null;
  gst_number: string | null;
  pan_number: string | null;
  bank_name: string | null;
  account_number: string | null;
  ifsc_code: string | null;
  swift_bic?: string | null;
  iban?: string | null;
  payment_terms_days: number;
  status: 'active' | 'inactive';
  created_at: string;
}

export const Vendors: React.FC = () => {
  const { hasPermission } = useAuth();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedCountryFilter, setSelectedCountryFilter] = useState<string>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<Vendor | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [countryConfig, setCountryConfig] = useState<CountryConfig>(getCountryConfig('IN'));
  const [isRegisteredBusiness, setIsRegisteredBusiness] = useState(true);

  // Delete State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingVendor, setDeletingVendor] = useState<Vendor | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    vendor_code: '',
    vendor_name: '',
    vendor_type: 'material' as 'material' | 'equipment' | 'contractor' | 'general',
    contact_person: '',
    email: '',
    phone: '',
    phone_country_code: '+91',
    address: '',
    city: '',
    state: '',
    postal_code: '',
    country_id: 1,
    country_code: 'IN',
    tax_identifier_type: 'GSTIN',
    tax_identifier_value: '',
    business_reg_type: 'PAN',
    business_reg_value: '',
    gst_number: '',
    pan_number: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    swift_bic: '',
    iban: '',
    payment_terms_days: 30,
    opening_balance: 0,
    categories: ['discipline'] as ('labour' | 'materials' | 'discipline')[],
    status: 'active' as 'active' | 'inactive'
  });

  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const fetchVendors = async () => {
    setIsLoading(true);
    let url = '/vendors';
    const params: string[] = [];
    if (selectedType !== 'all') params.push(`vendor_type=${selectedType}`);
    if (selectedStatus !== 'all') params.push(`status=${selectedStatus}`);
    if (selectedCountryFilter !== 'all') params.push(`country_id=${selectedCountryFilter}`);
    if (searchQuery.trim()) params.push(`search=${encodeURIComponent(searchQuery.trim())}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    const res = await apiRequest<Vendor[]>(url);
    if (res.success && res.data) {
      setVendors(res.data);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchVendors();
  }, [selectedType, selectedStatus, selectedCountryFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchVendors();
  };

  const handleCountryChange = (code: string, config: CountryConfig) => {
    setCountryConfig(config);
    setFormData((prev) => ({
      ...prev,
      country_code: code,
      country_id: config.country_id,
      phone_country_code: config.phone_code,
      tax_identifier_type: config.tax_id_label.split(' ')[0] || 'TAX_ID',
      business_reg_type: config.business_reg_label.split(' ')[0] || 'REG_NO',
      // If switching country, keep values or adjust
    }));
  };

  const openCreateModal = () => {
    setEditingVendor(null);
    const initialConfig = getCountryConfig('IN');
    setCountryConfig(initialConfig);
    setIsRegisteredBusiness(true);
    setFormData({
      vendor_code: `VEN-${Date.now().toString().slice(-4)}`,
      vendor_name: '',
      vendor_type: 'material',
      contact_person: '',
      email: '',
      phone: '',
      phone_country_code: initialConfig.phone_code,
      address: '',
      city: '',
      state: '',
      postal_code: '',
      country_id: initialConfig.country_id,
      country_code: initialConfig.country_code,
      tax_identifier_type: 'GSTIN',
      tax_identifier_value: '',
      business_reg_type: 'PAN',
      business_reg_value: '',
      gst_number: '',
      pan_number: '',
      bank_name: '',
      account_number: '',
      ifsc_code: '',
      swift_bic: '',
      iban: '',
      payment_terms_days: 30,
      opening_balance: 0,
      categories: ['discipline'],
      status: 'active'
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (v: Vendor) => {
    setEditingVendor(v);
    const resolvedCountry = v.country_code || v.country_id || 'IN';
    const config = getCountryConfig(resolvedCountry);
    setCountryConfig(config);
    
    const taxVal = v.tax_identifier_value || v.gst_number || '';
    const regVal = v.business_reg_value || v.pan_number || '';
    setIsRegisteredBusiness(Boolean(taxVal || regVal));

    setFormData({
      vendor_code: v.vendor_code,
      vendor_name: v.vendor_name,
      vendor_type: v.vendor_type,
      contact_person: v.contact_person || '',
      email: v.email || '',
      phone: v.phone || '',
      phone_country_code: v.phone_country_code || config.phone_code,
      address: v.address || '',
      city: v.city || '',
      state: v.state || '',
      postal_code: v.postal_code || '',
      country_id: v.country_id || config.country_id,
      country_code: v.country_code || config.country_code,
      tax_identifier_type: v.tax_identifier_type || (config.country_code === 'IN' ? 'GSTIN' : 'TAX_ID'),
      tax_identifier_value: taxVal,
      business_reg_type: v.business_reg_type || (config.country_code === 'IN' ? 'PAN' : 'REG_NO'),
      business_reg_value: regVal,
      gst_number: v.gst_number || taxVal,
      pan_number: v.pan_number || regVal,
      bank_name: v.bank_name || '',
      account_number: v.account_number || '',
      ifsc_code: v.ifsc_code || '',
      swift_bic: v.swift_bic || '',
      iban: v.iban || '',
      payment_terms_days: v.payment_terms_days || 30,
      opening_balance: Number((v as any).opening_balance || 0),
      categories: Array.isArray((v as any).categories) && (v as any).categories.length > 0
        ? (v as any).categories
        : (v.vendor_type === 'material' ? ['materials'] : v.vendor_type === 'contractor' ? ['discipline', 'labour'] : ['discipline']),
      status: v.status
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    const nameLower = formData.vendor_name.trim().toLowerCase();
    const codeLower = formData.vendor_code.trim().toLowerCase();
    const taxLower = formData.tax_identifier_value.trim().toLowerCase();
    const phoneDigits = formData.phone.replace(/[^\d]/g, '');

    if (!nameLower) errs.vendor_name = 'Vendor name is required';
    if (!codeLower) errs.vendor_code = 'Vendor code is required';

    const dupVendor = vendors.find((v) => {
      if (editingVendor && v.vendor_id === editingVendor.vendor_id) return false;
      if (nameLower && v.vendor_name?.trim().toLowerCase() === nameLower) return true;
      if (codeLower && v.vendor_code?.trim().toLowerCase() === codeLower) return true;
      if (taxLower && (v.tax_identifier_value || v.gst_number || '').trim().toLowerCase() === taxLower) return true;
      return false;
    });
    if (dupVendor) {
      if (dupVendor.vendor_name?.trim().toLowerCase() === nameLower) {
        errs.vendor_name = `Vendor "${dupVendor.vendor_name}" already exists`;
      }
      if (dupVendor.vendor_code?.trim().toLowerCase() === codeLower) {
        errs.vendor_code = `Vendor code "${dupVendor.vendor_code}" already exists`;
      }
      if (taxLower && (dupVendor.tax_identifier_value || dupVendor.gst_number || '').trim().toLowerCase() === taxLower) {
        errs.tax_identifier = `${countryConfig.tax_id_label} already registered to ${dupVendor.vendor_name}`;
      }
    }

    if (formData.email && !formData.email.includes('@')) errs.email = 'Invalid email address';

    // International Phone Validation (7-15 digits)
    if (formData.phone) {
      if (phoneDigits.length < 7 || phoneDigits.length > 15) {
        errs.phone = 'Phone number must contain between 7 and 15 digits';
      }
    }

    // Country-specific Tax ID validation
    const taxVal = formData.tax_identifier_value.trim();
    if (taxVal && countryConfig.tax_id_regex) {
      if (!countryConfig.tax_id_regex.test(taxVal)) {
        errs.tax_identifier = `Invalid ${countryConfig.tax_id_label} format. (${countryConfig.tax_id_placeholder})`;
      }
    }

    // Country-specific Business Reg validation
    const regVal = formData.business_reg_value.trim();
    if (regVal && countryConfig.business_reg_regex) {
      if (!countryConfig.business_reg_regex.test(regVal)) {
        errs.business_reg = `Invalid ${countryConfig.business_reg_label} format.`;
      }
    }

    // Country-specific Postal code validation
    const postal = formData.postal_code.trim();
    if (postal && countryConfig.postal_code_regex) {
      if (!countryConfig.postal_code_regex.test(postal)) {
        errs.postal_code = `Invalid ${countryConfig.postal_code_label} format. (${countryConfig.postal_code_placeholder})`;
      }
    }

    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    // Sync backward compatible fields
    const payload = {
      ...formData,
      gst_number: formData.country_code === 'IN' || !formData.gst_number ? formData.tax_identifier_value : formData.gst_number,
      pan_number: formData.country_code === 'IN' || !formData.pan_number ? formData.business_reg_value : formData.pan_number,
    };

    try {
      if (editingVendor) {
        const res = await apiRequest(`/vendors/${editingVendor.vendor_id}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        if (res.success) {
          showSuccess('Vendor updated successfully');
          setIsModalOpen(false);
          fetchVendors();
        } else {
          showError(res.message || 'Failed to update vendor');
        }
      } else {
        const res = await apiRequest('/vendors', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        if (res.success) {
          showSuccess('Vendor created successfully');
          setIsModalOpen(false);
          fetchVendors();
        } else {
          showError(res.message || 'Failed to create vendor');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingVendor) return;
    setIsDeleting(true);
    try {
      const res = await apiRequest(`/vendors/${deletingVendor.vendor_id}`, {
        method: 'DELETE'
      });
      if (res.success) {
        showSuccess('Vendor deleted successfully');
        setIsDeleteModalOpen(false);
        setDeletingVendor(null);
        fetchVendors();
      } else {
        showError(res.message || 'Failed to delete vendor');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  // KPI calculations
  const totalCount = vendors.length;
  const materialSuppliers = vendors.filter(v => v.vendor_type === 'material').length;
  const equipmentVendors = vendors.filter(v => v.vendor_type === 'equipment').length;
  const contractors = vendors.filter(v => v.vendor_type === 'contractor').length;

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'material':
        return <Badge variant="info">Material Supplier</Badge>;
      case 'equipment':
        return <Badge variant="warning">Equipment Rental</Badge>;
      case 'contractor':
        return <Badge variant="success">Subcontractor</Badge>;
      default:
        return <Badge variant="secondary">General</Badge>;
    }
  };

  const columns: Column<Vendor>[] = [
    {
      header: 'Code & Name',
      accessor: (row) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span>{row.flag_emoji || '🇮🇳'}</span>
            <span>{row.vendor_name}</span>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {row.vendor_code} {row.country_name ? `• ${row.country_name}` : ''}
          </div>
        </div>
      )
    },
    {
      header: 'Category Type',
      accessor: (row) => {
        const cats: string[] = Array.isArray((row as any).categories) ? (row as any).categories : [];
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {getTypeBadge(row.vendor_type)}
            {cats.length > 0 && (
              <div style={{ display: 'flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                {cats.map((c) => (
                  <span key={c} style={{ fontSize: '0.68rem', padding: '0.1rem 0.4rem', borderRadius: '999px', background: 'rgba(79,70,229,0.12)', color: '#6366f1', fontWeight: 600, textTransform: 'capitalize' }}>
                    {c}
                  </span>
                ))}
              </div>
            )}
          </div>
        );
      }
    },
    {
      header: 'Contact Person',
      accessor: (row) => row.contact_person || '—'
    },
    {
      header: 'Contact Details',
      accessor: (row) => (
        <div style={{ fontSize: '0.82rem' }}>
          {row.phone && <div>{row.phone_country_code ? `${row.phone_country_code} ` : ''}{row.phone}</div>}
          {row.email && <div style={{ color: 'var(--text-muted)' }}>{row.email}</div>}
          {!row.phone && !row.email && <span>—</span>}
        </div>
      )
    },
    {
      header: 'Statutory / Tax Details',
      accessor: (row) => {
        const taxVal = row.tax_identifier_value || row.gst_number;
        const regVal = row.business_reg_value || row.pan_number;
        const taxLabel = row.tax_identifier_type || (row.country_code === 'IN' || !row.country_code ? 'GSTIN' : 'Tax ID');
        const regLabel = row.business_reg_type || (row.country_code === 'IN' || !row.country_code ? 'PAN' : 'Reg No');
        return (
          <div style={{ fontSize: '0.82rem' }}>
            {taxVal && <div><span style={{ color: 'var(--text-muted)' }}>{taxLabel}:</span> {taxVal}</div>}
            {regVal && <div><span style={{ color: 'var(--text-muted)' }}>{regLabel}:</span> {regVal}</div>}
            {!taxVal && !regVal && <span>—</span>}
          </div>
        );
      }
    },
    {
      header: 'Credit Terms',
      accessor: (row) => `${row.payment_terms_days || 30} Days`
    },
    {
      header: 'Status',
      accessor: (row) => (
        <Badge variant={row.status === 'active' ? 'success' : 'danger'}>
          {row.status.toUpperCase()}
        </Badge>
      )
    },
    {
      header: 'Actions',
      accessor: (row) => (
        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
          {hasPermission('vendors', 'update') && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => openEditModal(row)}
              title="Edit Vendor"
            >
              <Edit size={16} />
            </Button>
          )}
          {hasPermission('vendors', 'delete') && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setDeletingVendor(row);
                setIsDeleteModalOpen(true);
              }}
              title="Deactivate Vendor"
            >
              <Trash2 size={16} color="var(--danger)" />
            </Button>
          )}
        </div>
      )
    }
  ];

  return (
    <div style={{ padding: '2rem', maxWidth: '1440px', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Building2 color="#4f46e5" size={28} />
            Suppliers & Contractors Master
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Manage approved vendors, material suppliers, equipment plant agencies, and civil subcontractors
          </p>
        </div>
        {hasPermission('vendors', 'create') && (
          <Button onClick={openCreateModal} variant="primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Plus size={18} /> Add Supplier / Contractor
          </Button>
        )}
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
            <span>Total Vendors</span>
            <Building2 size={20} color="#4f46e5" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.5rem' }}>{totalCount}</div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
            <span>Material Suppliers</span>
            <Truck size={20} color="#0284c7" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.5rem' }}>{materialSuppliers}</div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
            <span>Equipment Agencies</span>
            <Wrench size={20} color="#d97706" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.5rem' }}>{equipmentVendors}</div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)' }}>
            <span>Subcontractors</span>
            <Users size={20} color="#16a34a" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.5rem' }}>{contractors}</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.5rem', flex: 1, minWidth: '280px' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={18} style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search by vendor name, code, GSTIN, or contact person..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ width: '100%', padding: '0.65rem 1rem 0.65rem 2.65rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}
            />
          </div>
          <Button type="submit" variant="secondary">Search</Button>
        </form>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={selectedCountryFilter}
            onChange={(e) => setSelectedCountryFilter(e.target.value)}
            style={{ padding: '0.65rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}
          >
            <option value="all">🌐 All Countries</option>
            {Object.values(COUNTRIES_CONFIG).map((c) => (
              <option key={c.country_id} value={c.country_id}>
                {c.flag_emoji} {c.country_name}
              </option>
            ))}
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            style={{ padding: '0.65rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}
          >
            <option value="all">All Vendor Types</option>
            <option value="material">Material Suppliers</option>
            <option value="equipment">Equipment Rental</option>
            <option value="contractor">Subcontractors</option>
            <option value="general">General Suppliers</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            style={{ padding: '0.65rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)' }}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>
        </div>
      </div>

      {/* Vendors Table */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden' }}>
        <DataTable
          columns={columns}
          data={vendors}
          keyExtractor={(v) => v.vendor_id}
          isLoading={isLoading}
          emptyMessage="No suppliers or contractors found. Click 'Add Supplier / Contractor' to register the first vendor."
        />
      </div>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Building2 size={22} color="#4f46e5" />
            <span>{editingVendor ? `Edit Vendor (${editingVendor.vendor_code})` : 'Register New Supplier / Contractor'}</span>
          </div>
        }
      >
        <form onSubmit={handleSubmit} noValidate>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* 1. Basic & Commercial Details */}
            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.75rem', color: 'var(--text-primary)' }}>1. Basic & Commercial Details</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <CountrySelect
                    value={formData.country_code}
                    onChange={handleCountryChange}
                    label="Country / Operating Jurisdiction"
                    required
                  />
                </div>
                <FormInput
                  label="Vendor / Firm Name"
                  placeholder={countryConfig.country_code === 'IN' ? 'e.g. UltraTech Cement Ltd.' : 'e.g. Global Supplies LLC'}
                  value={formData.vendor_name}
                  onChange={(e) => setFormData({ ...formData, vendor_name: e.target.value })}
                  error={formErrors.vendor_name}
                  required
                />
                <FormInput
                  label="Vendor Code"
                  placeholder="Auto-generated or custom code"
                  value={formData.vendor_code}
                  onChange={(e) => setFormData({ ...formData, vendor_code: e.target.value })}
                  error={formErrors.vendor_code}
                  required
                />
                <FormSelect
                  label="Vendor Type"
                  value={formData.vendor_type}
                  onChange={(e) => setFormData({ ...formData, vendor_type: e.target.value as any })}
                  options={[
                    { value: 'material', label: 'Material Supplier' },
                    { value: 'equipment', label: 'Equipment Rental Agency' },
                    { value: 'contractor', label: 'Civil / Labour Subcontractor' },
                    { value: 'general', label: 'General / Service Vendor' }
                  ]}
                  required
                />
                <FormInput
                  label="Opening Balance"
                  type="number"
                  step="0.01"
                  value={String(formData.opening_balance ?? 0)}
                  onChange={(e) => setFormData({ ...formData, opening_balance: Number(e.target.value) || 0 })}
                />
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.4rem' }}>
                    Vendor Categories (Single, Multi-Select, or All) <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    {(['labour', 'materials', 'discipline'] as const).map((cat) => {
                      const active = formData.categories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? formData.categories.filter((c) => c !== cat)
                              : [...formData.categories, cat];
                            setFormData({ ...formData, categories: next.length ? next : [cat] });
                          }}
                          style={{
                            padding: '0.4rem 0.85rem',
                            borderRadius: '999px',
                            border: active ? '1px solid #4f46e5' : '1px solid var(--border-color)',
                            background: active ? '#4f46e5' : 'var(--bg-secondary)',
                            color: active ? '#ffffff' : 'var(--text-primary)',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            textTransform: 'capitalize',
                          }}
                        >
                          {active ? '✓ ' : ''}{cat}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, categories: ['labour', 'materials', 'discipline'] })}
                      style={{
                        padding: '0.4rem 0.85rem',
                        borderRadius: '999px',
                        border: formData.categories.length === 3 ? '1px solid #10b981' : '1px solid var(--border-color)',
                        background: formData.categories.length === 3 ? '#10b981' : 'var(--bg-secondary)',
                        color: formData.categories.length === 3 ? '#ffffff' : 'var(--text-primary)',
                        fontSize: '0.8rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {formData.categories.length === 3 ? '✓ ' : ''}All Modules
                    </button>
                  </div>
                </div>
                <FormSelect
                  label="Account Status"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                  options={[
                    { value: 'active', label: 'Active (Approved)' },
                    { value: 'inactive', label: 'Inactive (Blacklisted / On-Hold)' }
                  ]}
                />
              </div>
            </div>

            {/* 2. Contact Information & Address */}
            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.75rem', color: 'var(--text-primary)' }}>2. Contact & Address Information</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', marginBottom: '1rem' }}>
                <FormInput
                  label="Contact Person"
                  placeholder="Key Account Manager"
                  value={formData.contact_person}
                  onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                />
                <FormInput
                  label="Corporate Email"
                  placeholder="e.g. sales@vendor.com"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  error={formErrors.email}
                />
                <div style={{ gridColumn: '1 / -1' }}>
                  <InternationalPhoneInput
                    label="Phone / Mobile"
                    phoneCountryCode={formData.phone_country_code}
                    phoneNumber={formData.phone}
                    onPhoneChange={(raw, _e164) => setFormData((p) => ({ ...p, phone: raw }))}
                    onCodeChange={(code) => setFormData((p) => ({ ...p, phone_country_code: code }))}
                    error={formErrors.phone}
                    placeholder={countryConfig.country_code === 'IN' ? 'e.g. 9876543210' : 'Local contact number'}
                  />
                </div>
              </div>

              {/* Dynamic Address Block */}
              <CountryAddressBlock
                countryConfig={countryConfig}
                address={formData.address}
                city={formData.city}
                state={formData.state}
                postalCode={formData.postal_code}
                onAddressChange={(val) => setFormData((p) => ({ ...p, address: val }))}
                onCityChange={(val) => setFormData((p) => ({ ...p, city: val }))}
                onStateChange={(val) => setFormData((p) => ({ ...p, state: val }))}
                onPostalCodeChange={(val) => setFormData((p) => ({ ...p, postal_code: val }))}
                errors={{
                  address: formErrors.address,
                  city: formErrors.city,
                  state: formErrors.state,
                  postalCode: formErrors.postal_code,
                }}
              />
            </div>

            {/* 3. Statutory & Banking Details */}
            <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem' }}>
              <div style={{ fontWeight: 600, fontSize: '0.9rem', marginBottom: '0.75rem', color: 'var(--text-primary)' }}>3. Statutory & Banking Details</div>
              
              {/* Dynamic Statutory Block */}
              <div style={{ marginBottom: '1.25rem' }}>
                <CountryStatutoryBlock
                  countryConfig={countryConfig}
                  taxIdentifier={formData.tax_identifier_value}
                  businessRegIdentifier={formData.business_reg_value}
                  onTaxIdentifierChange={(val) =>
                    setFormData((p) => ({
                      ...p,
                      tax_identifier_value: val,
                      gst_number: p.country_code === 'IN' || !p.gst_number ? val : p.gst_number,
                    }))
                  }
                  onBusinessRegChange={(val) =>
                    setFormData((p) => ({
                      ...p,
                      business_reg_value: val,
                      pan_number: p.country_code === 'IN' || !p.pan_number ? val : p.pan_number,
                    }))
                  }
                  isRegisteredBusiness={isRegisteredBusiness}
                  onRegistrationTypeChange={setIsRegisteredBusiness}
                  errors={{
                    taxIdentifier: formErrors.tax_identifier,
                    businessReg: formErrors.business_reg,
                  }}
                />
              </div>

              {/* Dynamic Banking Block */}
              <CountryBankingBlock
                countryConfig={countryConfig}
                bankName={formData.bank_name}
                accountNumber={formData.account_number}
                bankCode={formData.ifsc_code}
                swiftBic={formData.swift_bic}
                iban={formData.iban}
                creditPeriodDays={formData.payment_terms_days}
                onBankNameChange={(val) => setFormData((p) => ({ ...p, bank_name: val }))}
                onAccountNumberChange={(val) => setFormData((p) => ({ ...p, account_number: val }))}
                onBankCodeChange={(val) => setFormData((p) => ({ ...p, ifsc_code: val }))}
                onSwiftBicChange={(val) => setFormData((p) => ({ ...p, swift_bic: val }))}
                onIbanChange={(val) => setFormData((p) => ({ ...p, iban: val }))}
                onCreditPeriodChange={(val) => setFormData((p) => ({ ...p, payment_terms_days: parseInt(val, 10) || 0 }))}
                errors={{
                  bankName: formErrors.bank_name,
                  accountNumber: formErrors.account_number,
                  bankCode: formErrors.ifsc_code,
                  swiftBic: formErrors.swift_bic,
                  iban: formErrors.iban,
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingVendor ? 'Save Changes' : 'Register Vendor'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        onConfirm={handleDelete}
        title="Deactivate Vendor"
        recordName={`${deletingVendor?.vendor_name || ''} (${deletingVendor?.vendor_code || ''})`}
        isLoading={isDeleting}
      />
    </div>
  );
};
