import React, { useEffect, useState, useCallback } from 'react';
import { apiRequest } from '../services/api';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { Badge } from '../components/common/Badge';
import { showSuccess, showError } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import { useWorkCategory } from '../context/WorkCategoryContext';
import {
  Plus, Edit, Trash2, Layout, Users, CheckCircle2,
  Search, Shield, FileText, Check, Settings, Layers, Copy, ShieldAlert
} from 'lucide-react';
import { QuotationTemplateBuilderModal } from '../components/quotations/QuotationTemplateBuilderModal';

interface QuotationFormatTemplate {
  id: number;
  template_name: string;
  project_type_id?: number | null;
  project_type_name?: string;
  description?: string;
  layout_type: string;
  print_layout_type?: 'with_header_footer' | 'without_header_footer';
  show_header?: number;
  show_footer?: number;
  reserve_header_space?: number;
  reserve_footer_space?: number;
  header_space_mm?: number;
  footer_space_mm?: number;
  left_margin_mm?: number;
  right_margin_mm?: number;
  sections_config?: any;
  show_company_header: number;
  show_customer_details: number;
  show_project_summary: number;
  show_discipline_summary: number;
  show_terms_and_conditions: number;
  show_payment_slabs: number;
  show_signature_block: number;
  footer_note?: string;
  is_active: number;
  assigned_customers_count?: number;
}

interface Customer {
  customer_id: number;
  customer_name: string;
  customer_code: string;
}

interface Props {
  isEmbedded?: boolean;
}

export const QuotationFormatTemplates: React.FC<Props> = ({ isEmbedded }) => {
  const { user, hasPermission } = useAuth();
  const canManage = user?.role_name === 'Admin' || user?.role_name === 'Super Admin' || hasPermission('quotation_templates', 'manage') || hasPermission('vendor_templates', 'manage');
  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration, isDisciplineEnabled, isLabourEnabled, isMaterialEnabled } = useWorkCategory();

  const isLabourWorkspace = clientModuleConfiguration === 'labour_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'labour');
  const isMaterialsWorkspace = clientModuleConfiguration === 'materials_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'materials');
  const moduleContext: 'discipline' | 'labour' | 'materials' = isLabourWorkspace ? 'labour' : isMaterialsWorkspace ? 'materials' : 'discipline';
  const isDisciplineAllowed = isLabourWorkspace
    ? isLabourEnabled
    : isMaterialsWorkspace
      ? isMaterialEnabled
      : isDisciplineEnabled;

  const [templates, setTemplates] = useState<QuotationFormatTemplate[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [projectTypes, setProjectTypes] = useState<{ type_id: number; type_name: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Visual Drag-and-Drop Builder Modal State
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);

  // Assign Customer / Vendor Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assigningTemplate, setAssigningTemplate] = useState<QuotationFormatTemplate | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [isDefaultFormat, setIsDefaultFormat] = useState(true);
  const [isAssigning, setIsAssigning] = useState(false);

  const fetchTemplates = useCallback(async () => {
    if (!isDisciplineAllowed) {
      setIsLoading(false);
      return;
    }
    try {
      setIsLoading(true);
      const res = await apiRequest<QuotationFormatTemplate[]>(`/quotation-format-templates?module_context=${moduleContext}`);
      if (res.success && res.data) {
        setTemplates(res.data);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to fetch quotation format templates');
    } finally {
      setIsLoading(false);
    }
  }, [isDisciplineAllowed]);

  const fetchCustomers = useCallback(async () => {
    try {
      const [cRes, vRes] = await Promise.all([
        apiRequest<Customer[]>('/customers'),
        apiRequest<any[]>('/vendors').catch(() => ({ success: false, data: [] })),
      ]);
      if (cRes.success && cRes.data) setCustomers(cRes.data);
      if (vRes.success && Array.isArray(vRes.data)) setVendors(vRes.data);
    } catch (_err) {}
  }, []);

  const fetchProjectTypes = useCallback(async () => {
    try {
      const res = await apiRequest<{ type_id: number; type_name: string }[]>('/masters/project-types');
      if (res.success && res.data) {
        setProjectTypes(res.data);
      }
    } catch (_err) {}
  }, []);

  useEffect(() => {
    if (isDisciplineAllowed) {
      fetchTemplates();
      fetchCustomers();
      fetchProjectTypes();
    } else {
      setIsLoading(false);
    }
  }, [isDisciplineAllowed, fetchTemplates, fetchCustomers, fetchProjectTypes]);

  const handleOpenCreate = () => {
    setSelectedTemplateId(null);
    setIsBuilderOpen(true);
  };

  const handleOpenEdit = (t: QuotationFormatTemplate) => {
    setSelectedTemplateId(t.id);
    setIsBuilderOpen(true);
  };

  const handleDuplicate = async (id: number) => {
    try {
      const res = await apiRequest(`/quotation-format-templates/${id}/duplicate`, {
        method: 'POST',
      });
      if (res.success) {
        showSuccess('Quotation format template duplicated successfully');
        fetchTemplates();
      } else {
        showError(res.message || 'Failed to duplicate template');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to duplicate template');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to deactivate this format template? Existing quotations will remain unaffected.')) {
      return;
    }
    try {
      const res = await apiRequest(`/quotation-format-templates/${id}`, {
        method: 'DELETE',
      });
      if (res.success) {
        showSuccess('Quotation format template deactivated');
        fetchTemplates();
      } else {
        showError(res.message || 'Failed to deactivate template');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to deactivate template');
    }
  };

  const handleOpenAssign = (t: QuotationFormatTemplate) => {
    setAssigningTemplate(t);
    setSelectedCustomerId('');
    setIsDefaultFormat(true);
    setIsAssignModalOpen(true);
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningTemplate || !selectedCustomerId) {
      showError('Please select a customer');
      return;
    }

    try {
      setIsAssigning(true);
      let targetCustomerId = Number(selectedCustomerId);
      if (String(selectedCustomerId).startsWith('v:')) {
        const vId = Number(String(selectedCustomerId).slice(2));
        const vRes = await apiRequest<any>(`/vendors/${vId}/ensure-customer`, { method: 'POST' });
        if (!vRes.success || !vRes.data?.customer_id) {
          throw new Error(vRes.message || 'Failed to resolve vendor as customer');
        }
        targetCustomerId = Number(vRes.data.customer_id);
      }
      await apiRequest('/quotation-format-templates/assign-customer', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: targetCustomerId,
          template_id: assigningTemplate.id,
          is_default: isDefaultFormat ? 1 : 0,
        }),
      });
      showSuccess(`Mapped ${assigningTemplate.template_name} to selected customer successfully`);
      setIsAssignModalOpen(false);
      fetchTemplates();
    } catch (err: any) {
      showError(err.message || 'Failed to assign format template to customer');
    } finally {
      setIsAssigning(false);
    }
  };

  const filtered = templates.filter((t) => {
    const q = searchQuery.toLowerCase();
    return (
      t.template_name.toLowerCase().includes(q) ||
      (t.description && t.description.toLowerCase().includes(q)) ||
      t.layout_type.toLowerCase().includes(q)
    );
  });

  if (!isDisciplineAllowed) {
    return (
      <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center', maxWidth: '600px', margin: '2rem auto' }}>
        <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
          <ShieldAlert size={28} />
        </div>
        <h3 style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
          Discipline Quotation Templates Unavailable
        </h3>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.5, marginBottom: '1.25rem' }}>
          Quotation Format Templates are exclusively available within the Discipline module. Switch your workspace or module filter to Discipline to view, design, and configure these templates.
        </p>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Layout size={22} color="#4f46e5" />
            Discipline Quotation Templates
          </h2>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Unified master for turnkey discipline quotations: customize multi-page layout, discipline scope items, payment milestones, and terms.
          </p>
        </div>
        {canManage && (
          <Button onClick={handleOpenCreate} variant="primary">
            <Plus size={16} /> New Quotation Template
          </Button>
        )}
      </div>

      {/* Filter / Search Bar */}
      <div className="glass-card" style={{ padding: '0.85rem 1.25rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={16} style={{ position: 'absolute', left: '0.8rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
          <input
            type="text"
            placeholder="Search quotation format templates by name, layout..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '0.55rem 0.8rem 0.55rem 2.4rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)',
              fontSize: '0.85rem',
            }}
          />
        </div>
      </div>

      {/* Grid of Templates */}
      {isLoading ? (
        <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          Loading quotation format templates...
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          No quotation format templates found. Click "New Format Template" to create one.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1.25rem' }}>
          {filtered.map((t) => (
            <div
              key={t.id}
              className="glass-card"
              style={{
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)' }}>{t.template_name}</h3>
                  <Badge variant={t.layout_type === 'modern' || t.layout_type === 'modern_geometric' ? 'info' : t.layout_type === 'curved_wave' || t.layout_type === 'detailed' ? 'warning' : 'secondary'}>
                    {t.layout_type === 'modern_geometric' || t.layout_type === 'modern'
                      ? '🔷 Ref 1: Geometric'
                      : t.layout_type === 'curved_wave' || t.layout_type === 'detailed'
                      ? '🌊 Ref 2: Wave'
                      : t.layout_type === 'card_split'
                      ? '📑 Ref 3: Dual Card'
                      : '🏛️ Ref 4: Classic'}
                  </Badge>
                </div>
                {t.project_type_name && (
                  <div style={{ fontSize: '0.8rem', color: '#059669', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.25rem', fontWeight: 600 }}>
                    <Layers size={13} /> {t.project_type_name}
                  </div>
                )}
                <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', marginBottom: '1rem', minHeight: '2.4rem' }}>
                  {t.description || 'Standard layout template for customer quotations.'}
                </p>

                {/* Section toggles and print layout summary */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.25rem' }}>
                  {t.print_layout_type === 'without_header_footer' ? (
                    <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(234, 88, 12, 0.12)', color: '#ea580c', borderRadius: '4px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      📄 Pre-Printed (Top: {Number(t.header_space_mm ?? 45)}mm, Btm: {Number(t.footer_space_mm ?? 30)}mm)
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(59, 130, 246, 0.12)', color: '#2563eb', borderRadius: '4px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                      🖨️ Digital Header & Footer
                    </span>
                  )}
                  {t.show_company_header === 1 && <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary-color, #4f46e5)', borderRadius: '4px', fontWeight: 600 }}>Header</span>}
                  {t.show_customer_details === 1 && <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary-color, #4f46e5)', borderRadius: '4px', fontWeight: 600 }}>Customer</span>}
                  {t.show_discipline_summary === 1 && <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary-color, #4f46e5)', borderRadius: '4px', fontWeight: 600 }}>Disciplines</span>}
                  {t.show_payment_slabs === 1 && <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary-color, #4f46e5)', borderRadius: '4px', fontWeight: 600 }}>Slabs</span>}
                  {t.show_terms_and_conditions === 1 && <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary-color, #4f46e5)', borderRadius: '4px', fontWeight: 600 }}>Terms</span>}
                  {t.show_signature_block === 1 && <span style={{ fontSize: '0.725rem', padding: '0.2rem 0.5rem', background: 'rgba(79, 70, 229, 0.12)', color: 'var(--primary-color, #4f46e5)', borderRadius: '4px', fontWeight: 600 }}>Signature</span>}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <Button variant="outline" size="sm" onClick={() => handleOpenAssign(t)}>
                  <Users size={14} /> Assign Customer / Vendor
                </Button>
                {canManage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDuplicate(t.id)}
                      title="Duplicate this template"
                    >
                      <Copy size={14} /> Duplicate
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenEdit(t)}
                      title="Open visual drag-and-drop builder"
                    >
                      <Edit size={14} /> Edit
                    </Button>
                    <button
                      type="button"
                      onClick={() => handleDelete(t.id)}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: 'var(--danger, #ef4444)',
                        cursor: 'pointer',
                        padding: '0.35rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        borderRadius: '4px',
                      }}
                      title="Deactivate template"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Visual Drag & Drop Multi-Page Template Builder Modal */}
      <QuotationTemplateBuilderModal
        isOpen={isBuilderOpen}
        onClose={() => setIsBuilderOpen(false)}
        templateId={selectedTemplateId}
        onSaved={() => {
          fetchTemplates();
        }}
        projectTypes={projectTypes}
        moduleContext={moduleContext}
      />

      {/* Assign Customer Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`Assign Format: ${assigningTemplate?.template_name || ''}`}
        size="md"
      >
        <form onSubmit={handleAssignSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Choose a customer or vendor/contractor who will automatically use this layout when generating quotations.
          </p>

          <FormSelect
            label="Select Customer / Vendor"
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            options={[
              { value: '', label: '-- Choose Customer or Vendor --' },
              ...customers.map((c) => ({
                value: String(c.customer_id),
                label: `${c.customer_name} (${c.customer_code})`,
              })),
              ...vendors.map((v) => ({
                value: `v:${v.vendor_id}`,
                label: `[Vendor] ${v.vendor_name} (${v.vendor_code || v.vendor_id})`,
              })),
            ]}
            required
          />

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isDefaultFormat}
              onChange={(e) => setIsDefaultFormat(e.target.checked)}
            />
            Set as Default Format for this Customer
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button type="button" variant="outline" onClick={() => setIsAssignModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isAssigning}>
              {isAssigning ? 'Assigning...' : 'Assign Format'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
