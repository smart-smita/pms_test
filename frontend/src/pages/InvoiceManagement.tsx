import React, { useState, useEffect, useMemo } from 'react';
import { apiRequest } from '../services/api';
import { useModuleFilter } from '../context/ModuleFilterContext';
import {
  FileText,
  Globe,
  Settings,
  Plus,
  Eye,
  Edit,
  Trash2,
  Filter,
  RefreshCw,
  Sliders,
  X,
  Sparkles,
  ArrowLeft,
  CheckCircle,
} from 'lucide-react';
import { DataTable, Column } from '../components/common/DataTable';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { InvoiceTemplateBuilderModal } from '../components/invoices/InvoiceTemplateBuilderModal';
import { InvoiceLivePreviewModal } from '../components/invoices/InvoiceLivePreviewModal';

interface InvoiceManagementProps {
  initialTab?: 'templates' | 'countries' | 'settings';
  isEmbedded?: boolean;
}

export const InvoiceManagement: React.FC<InvoiceManagementProps> = ({ initialTab = 'templates', isEmbedded = false }) => {
  const { moduleFilter: globalModule } = useModuleFilter();
  const [activeTab, setActiveTab] = useState<'templates' | 'countries' | 'settings'>(
    (initialTab as any) === 'history' ? 'templates' : initialTab
  );

  // Templates Tab State
  const [templates, setTemplates] = useState<any[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [countryFilter, setCountryFilter] = useState<number | ''>('');
  const [moduleFilter, setModuleFilter] = useState<string>(globalModule && globalModule !== 'all' ? globalModule : 'all');
  const [documentTypeFilter, setDocumentTypeFilter] = useState<'all' | 'invoice' | 'demand' | 'receipt'>('invoice');
  const [designStyleFilter, setDesignStyleFilter] = useState<'all' | 'classic' | 'modern' | 'minimalist' | 'compact'>('all');
  const [builderModalOpen, setBuilderModalOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);

  // Live Preview Modal State
  const [previewInvoiceId, setPreviewInvoiceId] = useState<number | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<number | undefined>(undefined);

  // Sync with global module switcher
  useEffect(() => {
    if (globalModule && globalModule !== 'all') {
      setModuleFilter(globalModule);
    }
  }, [globalModule]);

  // Countries Tab State
  const [countries, setCountries] = useState<any[]>([]);
  const [loadingCountries, setLoadingCountries] = useState(false);

  // Settings / Numbering Rules State
  const [numberingRules, setNumberingRules] = useState<any[]>([]);
  const [loadingRules, setLoadingRules] = useState(false);
  const [ruleEditModalOpen, setRuleEditModalOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState<any>(null);

  // Filter templates strictly by module, document type, and design style
  const displayedTemplates = useMemo(() => {
    const targetMod = moduleFilter !== 'all' ? moduleFilter : (globalModule !== 'all' ? globalModule : 'all');
    return templates.filter((t) => {
      if (countryFilter && Number(t.country_id) !== Number(countryFilter)) {
        return false;
      }
      if (documentTypeFilter !== 'all') {
        const docType = t.document_type || 'invoice';
        if (docType !== documentTypeFilter) return false;
      }
      if (designStyleFilter !== 'all') {
        const style = t.design_style || 'classic';
        if (style !== designStyleFilter) return false;
      }
      if (targetMod === 'discipline') {
        return t.module_type === 'discipline' || t.module_type === 'all';
      }
      if (targetMod === 'labour') {
        return t.module_type === 'labour' || t.module_type === 'all';
      }
      if (targetMod === 'materials') {
        return t.module_type === 'materials' || t.module_type === 'all';
      }
      return true;
    });
  }, [templates, moduleFilter, globalModule, countryFilter, documentTypeFilter, designStyleFilter]);

  // Load Templates
  const fetchTemplates = async () => {
    setLoadingTemplates(true);
    try {
      let url = '/invoice-templates?';
      if (countryFilter) url += `country_id=${countryFilter}&`;
      const res = await apiRequest(url);
      if (res.success) {
        setTemplates(res.data || []);
      }
    } catch (e) {
      console.error('Failed to load templates:', e);
    } finally {
      setLoadingTemplates(false);
    }
  };

  // Load Countries with resilient fallback
  const fetchCountries = async () => {
    setLoadingCountries(true);
    try {
      let res = await apiRequest('/invoice-templates/meta/countries').catch(() => null);
      if (!res || !res.success) {
        res = await apiRequest('/masters/countries').catch(() => null);
      }
      if (res && res.success) {
        setCountries(res.data || []);
      }
    } catch (e) {
      console.error('Failed to load countries:', e);
    } finally {
      setLoadingCountries(false);
    }
  };

  // Load Numbering Rules
  const fetchNumberingRules = async () => {
    setLoadingRules(true);
    try {
      const res = await apiRequest('/invoice-templates/numbering/rules');
      if (res.success) {
        setNumberingRules(res.data || []);
      }
    } catch (e) {
      console.error('Failed to load numbering rules:', e);
    } finally {
      setLoadingRules(false);
    }
  };

  useEffect(() => {
    fetchCountries();
  }, []);

  useEffect(() => {
    if (activeTab === 'templates') fetchTemplates();
    else if (activeTab === 'countries') fetchCountries();
    else if (activeTab === 'settings') fetchNumberingRules();
  }, [activeTab, countryFilter, moduleFilter]);

  const handleDeleteTemplate = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete or deactivate this template?')) return;
    try {
      await apiRequest(`/invoice-templates/${id}`, { method: 'DELETE' });
      fetchTemplates();
    } catch (e) {
      alert('Failed to delete template');
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRule) return;
    try {
      const res = await apiRequest('/invoice-templates/numbering/rules', {
        method: 'POST',
        body: JSON.stringify(selectedRule),
      });
      if (!res.success) throw new Error(res.message);
      setRuleEditModalOpen(false);
      fetchNumberingRules();
    } catch (e: any) {
      alert(e.message || 'Failed to save numbering rule');
    }
  };

  // ── FULL PAGE TEMPLATE BUILDER MODE ──
  if (builderModalOpen) {
    return (
      <div style={{ padding: isEmbedded ? '0.5rem 0' : '1.5rem', maxWidth: '1440px', margin: '0 auto' }}>
        <InvoiceTemplateBuilderModal
          isOpen={true}
          isFullPage={true}
          templateId={editingTemplateId}
          defaultModuleType={moduleFilter !== 'all' ? (moduleFilter as any) : (globalModule !== 'all' ? (globalModule as any) : 'discipline')}
          onClose={() => {
            setBuilderModalOpen(false);
            setEditingTemplateId(null);
          }}
          onSaved={() => {
            setBuilderModalOpen(false);
            setEditingTemplateId(null);
            fetchTemplates();
          }}
        />
      </div>
    );
  }

  // ── TEMPLATES DATATABLE COLUMNS ──
  const templateColumns: Column<any>[] = [
    {
      header: 'Template Name',
      accessor: (t) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: 'rgba(79, 70, 229, 0.12)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#4f46e5',
              flexShrink: 0,
            }}
          >
            <FileText size={17} />
          </div>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
              {t.template_name}
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              {t.invoice_type === 'tax_invoice' ? 'Official Tax Invoice' : 'Commercial Invoice'}
            </div>
          </div>
        </div>
      ),
      sortKey: 'template_name',
    },
    {
      header: 'Country',
      accessor: (t) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <span
            style={{
              fontSize: '0.74rem',
              fontFamily: 'monospace',
              fontWeight: 800,
              padding: '0.15rem 0.45rem',
              borderRadius: '4px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              color: '#6366f1',
            }}
          >
            {t.country_code || 'ALL'}
          </span>
          <span style={{ fontWeight: 500, fontSize: '0.84rem' }}>{t.country_name || 'Universal'}</span>
        </div>
      ),
      sortKey: 'country_name',
    },
    {
      header: 'Doc Type',
      accessor: (t) => {
        const docType = t.document_type || 'invoice';
        const label = docType === 'demand' ? 'Demand Note' : docType === 'receipt' ? 'Receipt Voucher' : 'Tax Invoice';
        const color = docType === 'demand' ? '#d97706' : docType === 'receipt' ? '#059669' : '#2563eb';
        const bg = docType === 'demand' ? 'rgba(217, 119, 6, 0.1)' : docType === 'receipt' ? 'rgba(5, 150, 105, 0.1)' : 'rgba(37, 99, 235, 0.1)';
        return (
          <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.2rem 0.5rem', borderRadius: '4px', color, background: bg }}>
            {label}
          </span>
        );
      },
      sortKey: 'document_type',
    },
    {
      header: 'Design & Color',
      accessor: (t) => {
        const styleName = t.design_style === 'modern' ? 'Modern Tech' : t.design_style === 'minimalist' ? 'Minimalist' : t.design_style === 'compact' ? 'Compact Eng.' : 'Classic Corporate';
        const color = t.primary_color || '#1e3a8a';
        return (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span style={{ width: '12px', height: '12px', borderRadius: '50%', backgroundColor: color, border: '1px solid rgba(0,0,0,0.15)', display: 'inline-block', flexShrink: 0 }} />
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>{styleName}</span>
          </div>
        );
      },
      sortKey: 'design_style',
    },
    {
      header: 'Module',
      accessor: (t) => {
        const mod = t.module_type;
        const badgeVariant =
          mod === 'discipline' ? 'info' : mod === 'labour' ? 'success' : mod === 'materials' ? 'warning' : 'primary';
        return <Badge variant={badgeVariant as any}>{mod ? mod.toUpperCase() : 'ALL'}</Badge>;
      },
      sortKey: 'module_type',
    },
    {
      header: 'Currency',
      accessor: (t) => (
        <span style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
          {t.currency_code ? `${t.currency_code} (${t.currency_symbol || ''})` : 'System Default'}
        </span>
      ),
      sortKey: 'currency_code',
    },
    {
      header: 'Prefix & Format',
      accessor: (t) => (
        <div>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.82rem', color: '#6366f1' }}>
            {t.invoice_prefix || 'INV'}
          </span>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
            {t.numbering_format || '{PREFIX}-{YYYY}-{SEQ}'}
          </div>
        </div>
      ),
      sortKey: 'invoice_prefix',
    },
    {
      header: 'Status',
      accessor: (t) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          {t.is_default && <Badge variant="warning">★ Default</Badge>}
          <Badge variant={t.is_active ? 'success' : 'secondary'}>
            {t.is_active ? 'Active' : 'Inactive'}
          </Badge>
        </div>
      ),
      sortKey: 'is_active',
    },
  ];

  // ── COUNTRIES DATATABLE COLUMNS ──
  const countryColumns: Column<any>[] = [
    {
      header: 'Code',
      accessor: (c) => (
        <span
          style={{
            fontFamily: 'monospace',
            fontWeight: 800,
            color: '#6366f1',
            background: 'rgba(99, 102, 241, 0.1)',
            padding: '0.2rem 0.5rem',
            borderRadius: '4px',
            fontSize: '0.82rem',
          }}
        >
          {c.country_code}
        </span>
      ),
      sortKey: 'country_code',
    },
    {
      header: 'Country Name',
      accessor: (c) => (
        <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
          {c.country_name}
        </div>
      ),
      sortKey: 'country_name',
    },
    {
      header: 'Currency',
      accessor: (c) => (
        <span style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
          {c.currency_code} ({c.currency_symbol})
        </span>
      ),
      sortKey: 'currency_code',
    },
    {
      header: 'Government Tax ID Label',
      accessor: (c) => (
        <span
          style={{
            fontWeight: 600,
            color: '#0284c7',
            background: 'rgba(2, 132, 199, 0.08)',
            padding: '0.15rem 0.45rem',
            borderRadius: '4px',
            fontSize: '0.78rem',
          }}
        >
          {c.tax_id_label || 'Tax ID / VAT'}
        </span>
      ),
      sortKey: 'tax_id_label',
    },
    {
      header: 'Postal Code Label',
      accessor: (c) => c.postal_code_label || 'PIN / ZIP',
      sortKey: 'postal_code_label',
    },
    {
      header: 'Date Format',
      accessor: (c) => (
        <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
          {c.date_format || 'DD/MM/YYYY'}
        </span>
      ),
      sortKey: 'date_format',
    },
    {
      header: 'Configured Templates',
      accessor: (c) => {
        const count = templates.filter((t) => t.country_id === c.country_id).length;
        return count > 0 ? (
          <Badge variant="success">{count} Active</Badge>
        ) : (
          <Badge variant="secondary">None (Fallback)</Badge>
        );
      },
    },
  ];

  // ── NUMBERING RULES DATATABLE COLUMNS ──
  const numberingColumns: Column<any>[] = [
    {
      header: 'Country',
      accessor: (r) => (
        <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
          {r.country_name || r.country_code}
        </span>
      ),
      sortKey: 'country_name',
    },
    {
      header: 'Module',
      accessor: (r) => (
        <Badge
          variant={
            (r.module_type === 'discipline'
              ? 'info'
              : r.module_type === 'labour'
                ? 'success'
                : r.module_type === 'materials'
                  ? 'warning'
                  : 'primary') as any
          }
        >
          {r.module_type?.toUpperCase()}
        </Badge>
      ),
      sortKey: 'module_type',
    },
    {
      header: 'Prefix',
      accessor: (r) => (
        <span
          style={{
            fontFamily: 'monospace',
            fontWeight: 700,
            color: '#6366f1',
            background: 'rgba(99, 102, 241, 0.1)',
            padding: '0.2rem 0.45rem',
            borderRadius: '4px',
          }}
        >
          {r.prefix}
        </span>
      ),
      sortKey: 'prefix',
    },
    {
      header: 'Separator',
      accessor: (r) => <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>{r.separator}</span>,
    },
    {
      header: 'Include Year',
      accessor: (r) => (r.include_year ? <Badge variant="success">Yes</Badge> : <Badge variant="secondary">No</Badge>),
      sortKey: 'include_year',
    },
    {
      header: 'Digits',
      accessor: (r) => r.sequence_digits,
      sortKey: 'sequence_digits',
    },
    {
      header: 'Current Sequence',
      accessor: (r) => <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{r.current_sequence}</span>,
      sortKey: 'current_sequence',
    },
    {
      header: 'Sample Output',
      accessor: (r) => (
        <span
          style={{
            fontFamily: 'monospace',
            fontWeight: 700,
            color: '#059669',
            background: 'rgba(5, 150, 105, 0.1)',
            padding: '0.2rem 0.5rem',
            borderRadius: '4px',
          }}
        >
          {r.sample_output}
        </span>
      ),
      sortKey: 'sample_output',
    },
  ];

  return (
    <div style={{ padding: isEmbedded ? '0.5rem 0' : '1.5rem', maxWidth: '1440px', margin: '0 auto' }}>
      {/* Page Header (Embedded vs Standalone) */}
      {isEmbedded ? (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.25rem',
            paddingBottom: '0.85rem',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-primary, #0f172a)' }}>
                Country-Wise Dynamic Invoice Management
              </h2>
              {globalModule !== 'all' && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '0.2rem 0.55rem',
                    borderRadius: '12px',
                    background: '#e0e7ff',
                    color: '#4338ca',
                    textTransform: 'uppercase',
                  }}
                >
                  {globalModule} Module
                </span>
              )}
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary, #64748b)' }}>
              Configure dynamic country-wise invoice layouts, tax registrations, and numbering sequences.
            </p>
          </div>

          {activeTab === 'templates' && (
            <button
              onClick={() => {
                setEditingTemplateId(null);
                setBuilderModalOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(79, 70, 229, 0.35)',
              }}
            >
              <Plus size={16} /> Create Invoice Template
            </button>
          )}
        </div>
      ) : (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1.5rem',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary, #0f172a)' }}>
              Invoice Management
            </h1>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary, #64748b)' }}>
              Configure dynamic country-wise invoice layouts, tax registrations, and numbering sequences.
            </p>
          </div>

          {activeTab === 'templates' && (
            <button
              onClick={() => {
                setEditingTemplateId(null);
                setBuilderModalOpen(true);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(79, 70, 229, 0.35)',
              }}
            >
              <Plus size={16} /> Create Invoice Template
            </button>
          )}
        </div>
      )}

      {/* Main Tab Navigation */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.4rem',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          marginBottom: '1.25rem',
          paddingBottom: '0.5rem',
        }}
      >
        {[
          { id: 'templates', label: 'Invoice Templates', icon: FileText, count: displayedTemplates.length },
          { id: 'countries', label: 'Country Configuration', icon: Globe, count: countries.length },
          { id: 'settings', label: 'Invoice Settings & Numbering', icon: Settings, count: numberingRules.length },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.5rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid',
                borderColor: isActive ? '#4f46e5' : 'transparent',
                backgroundColor: isActive ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                color: isActive ? '#4f46e5' : 'var(--text-secondary, #64748b)',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={16} />
              {tab.label}
              {tab.count > 0 && (
                <span
                  style={{
                    fontSize: '0.72rem',
                    padding: '0.12rem 0.45rem',
                    borderRadius: '12px',
                    backgroundColor: isActive ? '#4f46e5' : 'var(--bg-secondary, #f1f5f9)',
                    color: isActive ? '#ffffff' : 'var(--text-secondary, #64748b)',
                    fontWeight: 700,
                  }}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: INVOICE TEMPLATES DATATABLE ── */}
      {activeTab === 'templates' && (
        <div>
          {/* Document Type Switcher Pills */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.9rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary, #64748b)', marginRight: '0.3rem' }}>Document Type:</span>
            {[
              { id: 'all', label: 'All Documents', count: templates.length },
              { id: 'invoice', label: '📄 Tax Invoices', count: templates.filter(t => (t.document_type || 'invoice') === 'invoice').length },
              { id: 'demand', label: '📑 Payment Demands', count: templates.filter(t => t.document_type === 'demand').length },
              { id: 'receipt', label: '🧾 Receipt Vouchers', count: templates.filter(t => t.document_type === 'receipt').length },
            ].map(d => {
              const isSelected = documentTypeFilter === d.id;
              return (
                <button
                  key={d.id}
                  onClick={() => setDocumentTypeFilter(d.id as any)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '20px',
                    fontSize: '0.8rem',
                    fontWeight: isSelected ? 700 : 500,
                    border: '1px solid',
                    borderColor: isSelected ? '#4f46e5' : 'var(--border-color, #e2e8f0)',
                    background: isSelected ? '#4f46e5' : 'var(--bg-card, #ffffff)',
                    color: isSelected ? '#ffffff' : 'var(--text-secondary, #64748b)',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {d.label}
                  <span style={{
                    fontSize: '0.7rem',
                    padding: '0.1rem 0.35rem',
                    borderRadius: '10px',
                    background: isSelected ? 'rgba(255,255,255,0.25)' : 'var(--bg-secondary, #f1f5f9)',
                    color: isSelected ? '#ffffff' : 'var(--text-muted, #94a3b8)'
                  }}>
                    {d.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Filters Bar */}
          <div
            style={{
              display: 'flex',
              gap: '1rem',
              alignItems: 'center',
              padding: '1rem',
              backgroundColor: 'var(--bg-secondary, #f8fafc)',
              borderRadius: '10px',
              marginBottom: '1.25rem',
              border: '1px solid var(--border-color, #e2e8f0)',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Filter size={15} color="var(--text-secondary, #64748b)" />
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #475569)' }}>Filter By:</span>
            </div>

            <select
              value={countryFilter}
              onChange={(e) => setCountryFilter(e.target.value ? Number(e.target.value) : '')}
              style={{
                fontSize: '0.82rem',
                padding: '0.45rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--input-border, #cbd5e1)',
                backgroundColor: 'var(--input-bg, #ffffff)',
                color: 'var(--input-text, #0f172a)',
              }}
            >
              <option value="">All Countries</option>
              {countries.map((c) => (
                <option key={c.country_id} value={c.country_id}>
                  {c.country_name} ({c.country_code})
                </option>
              ))}
            </select>

            <select
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              style={{
                fontSize: '0.82rem',
                padding: '0.45rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--input-border, #cbd5e1)',
                backgroundColor: 'var(--input-bg, #ffffff)',
                color: 'var(--input-text, #0f172a)',
              }}
            >
              <option value="all">All Modules</option>
              <option value="discipline">Discipline & Milestones</option>
              <option value="labour">Labour Workforce</option>
              <option value="materials">Materials & Procurement</option>
            </select>

            <select
              value={designStyleFilter}
              onChange={(e) => setDesignStyleFilter(e.target.value as any)}
              style={{
                fontSize: '0.82rem',
                padding: '0.45rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--input-border, #cbd5e1)',
                backgroundColor: 'var(--input-bg, #ffffff)',
                color: 'var(--input-text, #0f172a)',
              }}
            >
              <option value="all">All Design Styles</option>
              <option value="classic">Classic Corporate</option>
              <option value="modern">Modern Tech</option>
              <option value="minimalist">Minimalist Clean</option>
              <option value="compact">Compact Engineering</option>
            </select>

            <button
              onClick={fetchTemplates}
              style={{
                marginLeft: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-card, #ffffff)',
                color: 'var(--text-primary, #0f172a)',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>

          <div className="glass-card">
            <DataTable
              columns={templateColumns}
              data={displayedTemplates}
              searchPlaceholder="Search invoice templates by name, country, module, prefix..."
              isLoading={loadingTemplates}
              actions={(t) => (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setPreviewTemplateId(t.template_id);
                      setPreviewInvoiceId(184); // Preview using sample or latest milestone invoice
                    }}
                    style={{ padding: '0.3rem 0.55rem', fontSize: '0.78rem' }}
                    title="Live A4 Preview"
                  >
                    <Eye size={13} /> Preview
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setEditingTemplateId(t.template_id);
                      setBuilderModalOpen(true);
                    }}
                    style={{ padding: '0.3rem 0.55rem', fontSize: '0.78rem' }}
                    title="Edit Template in Full Page"
                  >
                    <Edit size={13} /> Edit
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => handleDeleteTemplate(t.template_id)}
                    style={{ padding: '0.3rem 0.55rem', fontSize: '0.78rem', color: '#ef4444' }}
                    title="Deactivate or Delete Template"
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              )}
            />
          </div>
        </div>
      )}

      {/* ── TAB 2: COUNTRY CONFIGURATION DATATABLE ── */}
      {activeTab === 'countries' && (
        <div className="glass-card">
          <DataTable
            columns={countryColumns}
            data={countries}
            searchPlaceholder="Search countries by name, code, tax identifier label, currency..."
            isLoading={loadingCountries}
          />
        </div>
      )}

      {/* ── TAB 3: INVOICE SETTINGS & NUMBERING DATATABLE ── */}
      {activeTab === 'settings' && (
        <div className="glass-card">
          <DataTable
            columns={numberingColumns}
            data={numberingRules}
            searchPlaceholder="Search numbering rules by country, module, prefix..."
            isLoading={loadingRules}
            actions={(r) => (
              <Button
                variant="secondary"
                onClick={() => {
                  setSelectedRule({ ...r });
                  setRuleEditModalOpen(true);
                }}
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                title="Configure Numbering Sequence"
              >
                <Sliders size={13} /> Edit Rule
              </Button>
            )}
          />
        </div>
      )}

      {/* Live Preview Modal */}
      {previewInvoiceId && (
        <InvoiceLivePreviewModal
          isOpen={true}
          onClose={() => setPreviewInvoiceId(null)}
          invoiceId={previewInvoiceId}
          templateId={previewTemplateId}
        />
      )}

      {/* Numbering Rule Edit Modal */}
      {ruleEditModalOpen && selectedRule && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(0, 0, 0, 0.75)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
          }}
          onClick={() => setRuleEditModalOpen(false)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '520px',
              backgroundColor: 'var(--bg-card, #ffffff)',
              borderRadius: '12px',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
              border: '1px solid var(--border-color, #e2e8f0)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)' }}>
                Edit Numbering Rule: {selectedRule.country_name || selectedRule.country_code} ({selectedRule.module_type})
              </h3>
              <button
                onClick={() => setRuleEditModalOpen(false)}
                style={{ border: 'none', backgroundColor: 'transparent', cursor: 'pointer', color: 'var(--text-secondary, #64748b)' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveRule} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #334155)', marginBottom: '0.3rem' }}>
                  Prefix
                </label>
                <input
                  type="text"
                  value={selectedRule.prefix || ''}
                  onChange={(e) => setSelectedRule({ ...selectedRule, prefix: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--input-border, #cbd5e1)',
                    backgroundColor: 'var(--input-bg, #ffffff)',
                    color: 'var(--input-text, #0f172a)',
                  }}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #334155)', marginBottom: '0.3rem' }}>
                  Separator
                </label>
                <input
                  type="text"
                  value={selectedRule.separator || '-'}
                  onChange={(e) => setSelectedRule({ ...selectedRule, separator: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--input-border, #cbd5e1)',
                    backgroundColor: 'var(--input-bg, #ffffff)',
                    color: 'var(--input-text, #0f172a)',
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #334155)', marginBottom: '0.3rem' }}>
                  Sequence Digits
                </label>
                <input
                  type="number"
                  min={3}
                  max={8}
                  value={selectedRule.sequence_digits || 4}
                  onChange={(e) => setSelectedRule({ ...selectedRule, sequence_digits: Number(e.target.value) })}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--input-border, #cbd5e1)',
                    backgroundColor: 'var(--input-bg, #ffffff)',
                    color: 'var(--input-text, #0f172a)',
                  }}
                />
              </div>

              <div style={{ display: 'flex', gap: '1.5rem', color: 'var(--text-primary, #334155)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedRule.include_year)}
                    onChange={(e) => setSelectedRule({ ...selectedRule, include_year: e.target.checked })}
                  />
                  Include Year (e.g. 2026)
                </label>

                <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedRule.include_month)}
                    onChange={(e) => setSelectedRule({ ...selectedRule, include_month: e.target.checked })}
                  />
                  Include Month (e.g. 11)
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setRuleEditModalOpen(false)}
                  style={{
                    padding: '0.45rem 1rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    backgroundColor: 'var(--bg-card, #ffffff)',
                    color: 'var(--text-primary, #0f172a)',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: '0.45rem 1.25rem',
                    borderRadius: '6px',
                    border: 'none',
                    backgroundColor: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Save Rule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
