import React, { useEffect, useState, useMemo } from 'react';
import { apiRequest } from '../services/api';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { Badge } from '../components/common/Badge';
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal';
import { showSuccess, showError, showWarning } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import {
  Plus, Edit, Trash2, HardHat, Copy, Eye, Search,
  CheckCircle2, DollarSign, Layers, ChevronDown, ChevronRight,
  Briefcase, Users, RefreshCw
} from 'lucide-react';

export interface LabourDisciplineTemplateItem {
  id?: number;
  template_id?: number;
  item_category?: 'labour' | 'contractor';
  discipline_id?: number | null;
  discipline_name: string;
  labour_id?: number | null;
  labour_role: string;
  labour_type: string;
  contract_type?: 'fixed' | 'quantity_rate' | 'milestone' | 'percentage';
  scope_of_work?: string;
  milestone_terms?: string;
  crew_size: number;
  default_hours: number;
  unit: string;
  default_rate: number;
  default_amount: number;
  sort_order?: number;
}

export interface LabourDisciplineTemplate {
  id: number;
  template_code: string;
  template_name: string;
  template_mode?: 'labour_only' | 'contractor_only' | 'labour_contractor';
  project_type_id?: number | null;
  project_type_name?: string;
  country_id?: number | null;
  currency_id?: number | null;
  tax_id?: number | null;
  format_template_id?: number | null;
  payment_terms?: string;
  terms_conditions?: string;
  validity_days?: number;
  description?: string;
  status: number;
  total_roles?: number;
  total_disciplines?: number;
  estimated_total_amount?: number;
  created_at?: string;
  items?: LabourDisciplineTemplateItem[];
}

interface LabourDisciplineTemplatesProps {
  isEmbedded?: boolean;
}

export const LabourDisciplineTemplates: React.FC<LabourDisciplineTemplatesProps> = ({ isEmbedded = false }) => {
  const { user } = useAuth();
  const canManage = user?.role_name === 'Admin' || user?.role_name === 'Super Admin' || user?.role_name === 'Manager';

  const [templates, setTemplates] = useState<LabourDisciplineTemplate[]>([]);
  const [projectTypes, setProjectTypes] = useState<any[]>([]);
  const [disciplinesList, setDisciplinesList] = useState<any[]>([]);
  const [laboursMaster, setLaboursMaster] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterProjectType, setFilterProjectType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [selectedTemplate, setSelectedTemplate] = useState<LabourDisciplineTemplate | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Delete modal
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<LabourDisciplineTemplate | null>(null);

  // Form state
  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formTemplateMode, setFormTemplateMode] = useState<'labour_only' | 'contractor_only' | 'labour_contractor'>('labour_only');
  const [formProjectTypeId, setFormProjectTypeId] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formStatus, setFormStatus] = useState('1');
  const [formItems, setFormItems] = useState<LabourDisciplineTemplateItem[]>([]);

  // Selected discipline to add
  const [selectedDisciplineToAdd, setSelectedDisciplineToAdd] = useState('');

  const fetchTemplates = async () => {
    setIsLoading(true);
    try {
      const res = await apiRequest<LabourDisciplineTemplate[]>('/labour-discipline-templates');
      if (res.success && res.data) {
        setTemplates(res.data);
      }
    } catch (err: any) {
      showError('Failed to load labour discipline templates');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchDependencies = async () => {
    try {
      const [ptRes, discRes, labRes] = await Promise.all([
        apiRequest<any[]>('/masters/project-types'),
        apiRequest<any[]>('/disciplines'),
        apiRequest<any[]>('/labours'),
      ]);
      if (ptRes.success && ptRes.data) setProjectTypes(ptRes.data);
      if (discRes.success && discRes.data) {
        setDisciplinesList(discRes.data.filter((d: any) => d.status === 1 || d.status === undefined));
      }
      if (labRes.success && labRes.data) setLaboursMaster(labRes.data);
    } catch (err) {
      console.error('Failed to load dependencies', err);
    }
  };

  useEffect(() => {
    fetchTemplates();
    fetchDependencies();
  }, []);

  const openCreateModal = () => {
    setModalMode('create');
    setSelectedTemplate(null);
    setFormCode(`TPL-LAB-${Date.now().toString().slice(-4)}`);
    setFormName('');
    setFormTemplateMode('labour_only');
    setFormProjectTypeId('');
    setFormDescription('');
    setFormStatus('1');
    setFormItems([]);
    setSelectedDisciplineToAdd('');
    setIsModalOpen(true);
  };

  const openEditModal = async (tpl: LabourDisciplineTemplate, mode: 'edit' | 'view' = 'edit') => {
    setModalMode(mode);
    setSelectedTemplate(tpl);
    setFormCode(tpl.template_code);
    setFormName(tpl.template_name);
    setFormTemplateMode(tpl.template_mode || 'labour_only');
    setFormProjectTypeId(tpl.project_type_id ? String(tpl.project_type_id) : '');
    setFormDescription(tpl.description || '');
    setFormStatus(String(tpl.status));
    setSelectedDisciplineToAdd('');

    try {
      const res = await apiRequest<LabourDisciplineTemplate>(`/labour-discipline-templates/${tpl.id}`);
      if (res.success && res.data && res.data.items) {
        setFormItems(res.data.items);
      } else {
        setFormItems([]);
      }
    } catch (err) {
      showError('Failed to load template items');
      setFormItems([]);
    }

    setIsModalOpen(true);
  };

  const handleDuplicate = async (tpl: LabourDisciplineTemplate) => {
    try {
      const res = await apiRequest<any>(`/labour-discipline-templates/${tpl.id}/duplicate`, {
        method: 'POST',
      });
      if (res.success) {
        showSuccess(`Duplicated as "${res.data.template_name}"`);
        fetchTemplates();
      } else {
        showError(res.message || 'Duplicate failed');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to duplicate template');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      const res = await apiRequest(`/labour-discipline-templates/${deleteTarget.id}`, {
        method: 'DELETE',
      });
      if (res.success) {
        showSuccess('Template deleted successfully');
        setIsDeleteModalOpen(false);
        setDeleteTarget(null);
        fetchTemplates();
      } else {
        showError(res.message || 'Failed to delete template');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to delete template');
    }
  };

  // Group form items by discipline_name
  const groupedItems = useMemo(() => {
    const groups: Record<string, LabourDisciplineTemplateItem[]> = {};
    for (const item of formItems) {
      const dName = item.discipline_name || 'General Labour';
      if (!groups[dName]) groups[dName] = [];
      groups[dName].push(item);
    }
    return groups;
  }, [formItems]);

  const handleAddDisciplineGroup = () => {
    if (!selectedDisciplineToAdd) {
      showWarning('Please select a discipline');
      return;
    }
    const matchedDisc = disciplinesList.find((d) => String(d.discipline_id || d.id) === selectedDisciplineToAdd);
    const discName = matchedDisc ? matchedDisc.discipline_name : selectedDisciplineToAdd;
    const discId = matchedDisc ? (matchedDisc.discipline_id || matchedDisc.id) : null;

    if (groupedItems[discName]) {
      showWarning(`Discipline "${discName}" is already added`);
      return;
    }

    // Add 1 default labour row under this discipline
    const newItem: LabourDisciplineTemplateItem = {
      discipline_id: discId,
      discipline_name: discName,
      labour_id: null,
      labour_role: 'Skilled Labour',
      labour_type: 'direct_labour',
      crew_size: 1,
      default_hours: 8.0,
      unit: 'Hours',
      default_rate: 100.0,
      default_amount: 800.0,
      sort_order: formItems.length + 1,
    };

    setFormItems((prev) => [...prev, newItem]);
    setSelectedDisciplineToAdd('');
  };

  const handleAddLabourRow = (disciplineName: string, disciplineId?: number | null) => {
    const newItem: LabourDisciplineTemplateItem = {
      discipline_id: disciplineId || null,
      discipline_name: disciplineName,
      labour_id: null,
      labour_role: '',
      labour_type: 'direct_labour',
      crew_size: 1,
      default_hours: 8.0,
      unit: 'Hours',
      default_rate: 100.0,
      default_amount: 800.0,
      sort_order: formItems.length + 1,
    };
    setFormItems((prev) => [...prev, newItem]);
  };

  const handleUpdateItem = (index: number, field: keyof LabourDisciplineTemplateItem, value: any) => {
    setFormItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[index], [field]: value };

      if (field === 'labour_id' && value) {
        const found = laboursMaster.find((l) => String(l.labour_id) === String(value));
        if (found) {
          item.labour_role = found.name;
          item.labour_type = found.labour_type || 'direct_labour';
          if (found.hourly_rate) {
            item.default_rate = Number(found.hourly_rate);
          }
        }
      }

      if (field === 'default_hours' || field === 'default_rate' || field === 'crew_size') {
        const hrs = Number(item.default_hours) || 0;
        const rate = Number(item.default_rate) || 0;
        const crew = Number(item.crew_size) || 1;
        item.default_amount = hrs * rate * crew;
      }

      updated[index] = item;
      return updated;
    });
  };

  const handleRemoveItem = (index: number) => {
    setFormItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRemoveDisciplineGroup = (disciplineName: string) => {
    setFormItems((prev) => prev.filter((item) => item.discipline_name !== disciplineName));
  };

  const grandTotal = useMemo(() => {
    return formItems.reduce((acc, it) => acc + (Number(it.default_amount) || 0), 0);
  }, [formItems]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formName.trim()) {
      showError('Please enter a template name');
      return;
    }
    if (formItems.length === 0) {
      showWarning('Please add at least one discipline and labour role');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        template_code: formCode.trim().toUpperCase(),
        template_name: formName.trim(),
        template_mode: formTemplateMode,
        project_type_id: formProjectTypeId ? Number(formProjectTypeId) : null,
        description: formDescription.trim(),
        status: Number(formStatus),
        items: formItems.map((it) => ({
          ...it,
          item_category: it.item_category || (it.labour_type === 'contractor' ? 'contractor' : 'labour'),
        })),
      };

      let res;
      if (modalMode === 'create') {
        res = await apiRequest('/labour-discipline-templates', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } else {
        res = await apiRequest(`/labour-discipline-templates/${selectedTemplate?.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      }

      if (res.success) {
        showSuccess(modalMode === 'create' ? 'Template created successfully' : 'Template updated successfully');
        setIsModalOpen(false);
        fetchTemplates();
      } else {
        showError(res.message || 'Operation failed');
      }
    } catch (err: any) {
      showError(err.message || 'Submission error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const match =
          t.template_name.toLowerCase().includes(q) ||
          t.template_code.toLowerCase().includes(q) ||
          (t.description && t.description.toLowerCase().includes(q));
        if (!match) return false;
      }
      if (filterProjectType && String(t.project_type_id) !== filterProjectType) return false;
      if (filterStatus && String(t.status) !== filterStatus) return false;
      return true;
    });
  }, [templates, searchQuery, filterProjectType, filterStatus]);

  return (
    <div style={{ padding: isEmbedded ? '0.5rem 0' : '1.5rem', minHeight: '600px' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
            <HardHat size={22} color="var(--warning, #f59e0b)" />
            Labour Discipline Templates
          </h2>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: '0.25rem 0 0' }}>
            Pre-configured discipline packages with standard labour roles, crew sizes, hours, and billing rates for instant quotation generation.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <Button variant="secondary" onClick={fetchTemplates} disabled={isLoading} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} /> Refresh
          </Button>
          {canManage && (
            <Button variant="primary" onClick={openCreateModal} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Plus size={15} /> Create Labour Template
            </Button>
          )}
        </div>
      </div>

      {/* Filters Bar */}
      <div
        className="glass-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          alignItems: 'center',
          padding: '0.85rem 1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div style={{ flex: 1, minWidth: '220px', position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search by template name or code..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingLeft: '2rem', width: '100%', fontSize: '0.85rem' }}
          />
        </div>

        <div style={{ width: '200px' }}>
          <select
            className="form-input"
            value={filterProjectType}
            onChange={(e) => setFilterProjectType(e.target.value)}
            style={{ width: '100%', fontSize: '0.85rem' }}
          >
            <option value="">All Project Types</option>
            {projectTypes.map((pt) => (
              <option key={pt.type_id || pt.id} value={pt.type_id || pt.id}>
                {pt.type_name}
              </option>
            ))}
          </select>
        </div>

        <div style={{ width: '140px' }}>
          <select
            className="form-input"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            style={{ width: '100%', fontSize: '0.85rem' }}
          >
            <option value="">All Statuses</option>
            <option value="1">Active</option>
            <option value="0">Inactive</option>
          </select>
        </div>
      </div>

      {/* Grid of Templates */}
      {isLoading ? (
        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
          <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
          Loading templates...
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '3.5rem 1rem',
            background: 'var(--bg-secondary)',
            borderRadius: '12px',
            border: '1px dashed var(--border-color)',
          }}
        >
          <HardHat size={36} color="var(--text-muted)" style={{ margin: '0 auto 0.5rem', opacity: 0.6 }} />
          <h4 style={{ margin: 0, color: 'var(--text-primary)' }}>No Labour Discipline Templates Found</h4>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: '0.35rem 0 1rem' }}>
            {searchQuery || filterProjectType ? 'Try adjusting your search filters.' : 'Get started by creating your first template.'}
          </p>
          {canManage && (
            <Button variant="primary" onClick={openCreateModal}>
              <Plus size={14} /> Create Template
            </Button>
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '1rem' }}>
          {filteredTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="glass-card"
              style={{
                borderRadius: '10px',
                padding: '1.15rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                border: '1px solid var(--border-color)',
                transition: 'all 0.15s ease-in-out',
                position: 'relative',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.2rem 0.5rem', background: 'rgba(245, 158, 11, 0.12)', color: 'var(--warning, #d97706)', borderRadius: '4px' }}>
                    {tpl.template_code}
                  </span>
                  <Badge variant={tpl.status === 1 ? 'success' : 'secondary'}>
                    {tpl.status === 1 ? 'Active' : 'Inactive'}
                  </Badge>
                </div>

                <h3 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-primary)', margin: '0.2rem 0 0.4rem' }}>
                  {tpl.template_name}
                </h3>

                {tpl.project_type_name && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Briefcase size={13} /> {tpl.project_type_name}
                  </div>
                )}

                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1rem', lineHeight: 1.4, minHeight: '2.2rem' }}>
                  {tpl.description || 'No description provided.'}
                </p>
              </div>

              <div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.6rem 0.85rem',
                    background: 'var(--bg-secondary)',
                    borderRadius: '6px',
                    marginBottom: '0.85rem',
                    fontSize: '0.78rem',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.85rem' }}>
                    <div>
                      <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.7rem' }}>Disciplines</span>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>{tpl.total_disciplines || 0}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.7rem' }}>Roles</span>
                      <strong style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>{tpl.total_roles || 0}</strong>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.7rem' }}>Est. Total</span>
                    <strong style={{ color: 'var(--accent-primary, #4f46e5)', fontSize: '0.92rem' }}>
                      ₹{Number(tpl.estimated_total_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <Button variant="secondary" size="sm" onClick={() => openEditModal(tpl, 'view')} title="View Template Details">
                    <Eye size={13} /> View
                  </Button>
                  {canManage && (
                    <>
                      <Button variant="secondary" size="sm" onClick={() => handleDuplicate(tpl)} title="Duplicate Template">
                        <Copy size={13} />
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => openEditModal(tpl, 'edit')} title="Edit Template">
                        <Edit size={13} /> Edit
                      </Button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(tpl);
                          setIsDeleteModalOpen(true);
                        }}
                        style={{
                          background: 'rgba(239, 68, 68, 0.1)',
                          color: 'var(--danger)',
                          border: 'none',
                          borderRadius: '6px',
                          padding: '0.35rem 0.55rem',
                          cursor: 'pointer',
                        }}
                        title="Delete Template"
                      >
                        <Trash2 size={13} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit / View Modal */}
      {isModalOpen && (
        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title={modalMode === 'create' ? 'Create Labour Discipline Template' : modalMode === 'edit' ? 'Edit Labour Discipline Template' : 'View Labour Discipline Template'}
          size="xl"
        >
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Template Header Fields */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                  Template Code *
                </label>
                <input
                  type="text"
                  className="form-input"
                  value={formCode}
                  onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                  required
                  disabled={modalMode === 'view'}
                  style={{ width: '100%', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                  Template Name *
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Turnkey Civil & Foundation Workforce Package"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  required
                  disabled={modalMode === 'view'}
                  style={{ width: '100%', fontSize: '0.85rem' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                  Project Type
                </label>
                <select
                  className="form-input"
                  value={formProjectTypeId}
                  onChange={(e) => setFormProjectTypeId(e.target.value)}
                  disabled={modalMode === 'view'}
                  style={{ width: '100%', fontSize: '0.85rem' }}
                >
                  <option value="">General (All Types)</option>
                  {projectTypes.map((pt) => (
                    <option key={pt.type_id || pt.id} value={pt.type_id || pt.id}>
                      {pt.type_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                  Template Mode
                </label>
                <select
                  className="form-input"
                  value={formTemplateMode}
                  onChange={(e) => setFormTemplateMode(e.target.value as any)}
                  disabled={modalMode === 'view'}
                  style={{ width: '100%', fontSize: '0.85rem' }}
                >
                  <option value="labour_only">Labour Only</option>
                  <option value="contractor_only">Contractor Only</option>
                  <option value="labour_contractor">Labour + Contractor Combined</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                  Status
                </label>
                <select
                  className="form-input"
                  value={formStatus}
                  onChange={(e) => setFormStatus(e.target.value)}
                  disabled={modalMode === 'view'}
                  style={{ width: '100%', fontSize: '0.85rem' }}
                >
                  <option value="1">Active</option>
                  <option value="0">Inactive</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.25rem' }}>
                Description
              </label>
              <textarea
                className="form-input"
                rows={2}
                placeholder="Scope summary, included crew specialties, standard shifts, and application criteria..."
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                disabled={modalMode === 'view'}
                style={{ width: '100%', fontSize: '0.85rem' }}
              />
            </div>

            {/* Discipline Scopes & Labour Roles */}
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Layers size={16} color="var(--accent-primary)" />
                    Disciplines & Standard Labour Roles ({Object.keys(groupedItems).length} disciplines, {formItems.length} roles)
                  </h4>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Add disciplines and configure the standard workforce gang for each.
                  </span>
                </div>

                {modalMode !== 'view' && (
                  <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                    <select
                      className="form-input"
                      value={selectedDisciplineToAdd}
                      onChange={(e) => setSelectedDisciplineToAdd(e.target.value)}
                      style={{ fontSize: '0.82rem', padding: '0.35rem 0.6rem' }}
                    >
                      <option value="">-- Select Discipline to Add --</option>
                      {disciplinesList.map((d) => (
                        <option key={d.discipline_id || d.id} value={d.discipline_id || d.id}>
                          {d.discipline_name}
                        </option>
                      ))}
                    </select>
                    <Button type="button" variant="secondary" size="sm" onClick={handleAddDisciplineGroup}>
                      <Plus size={14} /> Add Discipline
                    </Button>
                  </div>
                )}
              </div>

              {Object.keys(groupedItems).length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                    No disciplines added to this template yet. Select a discipline above to add standard labour roles.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {Object.entries(groupedItems).map(([disciplineName, itemsInDisc]) => {
                    const discSubtotal = itemsInDisc.reduce((acc, it) => acc + (Number(it.default_amount) || 0), 0);
                    return (
                      <div
                        key={disciplineName}
                        style={{
                          background: 'var(--bg-secondary)',
                          border: '1px solid var(--border-color)',
                          borderRadius: '8px',
                          padding: '0.85rem 1rem',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                              {disciplineName}
                            </span>
                            <Badge variant="info" style={{ fontSize: '0.72rem' }}>
                              {itemsInDisc.length} role(s)
                            </Badge>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--accent-primary)' }}>
                              Subtotal: ₹{discSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                            </span>
                            {modalMode !== 'view' && (
                              <button
                                type="button"
                                onClick={() => handleRemoveDisciplineGroup(disciplineName)}
                                style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '2px' }}
                                title="Remove entire discipline"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Items Table */}
                        <div style={{ overflowX: 'auto' }}>
                          <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                            <thead>
                              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                                <th style={{ textAlign: 'left', padding: '0.4rem 0.5rem', width: '220px' }}>Labour Role / Trade</th>
                                <th style={{ textAlign: 'left', padding: '0.4rem 0.5rem', width: '130px' }}>Type</th>
                                <th style={{ textAlign: 'right', padding: '0.4rem 0.5rem', width: '75px' }}>Crew Size</th>
                                <th style={{ textAlign: 'right', padding: '0.4rem 0.5rem', width: '85px' }}>Std Hours</th>
                                <th style={{ textAlign: 'center', padding: '0.4rem 0.5rem', width: '70px' }}>Unit</th>
                                <th style={{ textAlign: 'right', padding: '0.4rem 0.5rem', width: '95px' }}>Rate/hr (₹)</th>
                                <th style={{ textAlign: 'right', padding: '0.4rem 0.5rem', width: '105px' }}>Amount (₹)</th>
                                {modalMode !== 'view' && <th style={{ width: '40px' }}></th>}
                              </tr>
                            </thead>
                            <tbody>
                              {itemsInDisc.map((item) => {
                                const globalIdx = formItems.findIndex((it) => it === item);
                                return (
                                  <tr key={`item_${globalIdx}`} style={{ borderBottom: '1px solid rgba(0,0,0,0.05)' }}>
                                    <td style={{ padding: '0.35rem 0.5rem' }}>
                                      {modalMode === 'view' ? (
                                        <span>{item.labour_role}</span>
                                      ) : (
                                        <input
                                          type="text"
                                          className="form-input"
                                          placeholder="e.g. Master Mason"
                                          value={item.labour_role}
                                          onChange={(e) => handleUpdateItem(globalIdx, 'labour_role', e.target.value)}
                                          style={{ width: '100%', fontSize: '0.8rem', padding: '0.25rem 0.45rem' }}
                                          required
                                        />
                                      )}
                                    </td>
                                    <td style={{ padding: '0.35rem 0.5rem' }}>
                                      {modalMode === 'view' ? (
                                        <span>{item.labour_type}</span>
                                      ) : (
                                        <select
                                          className="form-input"
                                          value={item.labour_type}
                                          onChange={(e) => handleUpdateItem(globalIdx, 'labour_type', e.target.value)}
                                          style={{ width: '100%', fontSize: '0.8rem', padding: '0.25rem 0.45rem' }}
                                        >
                                          <option value="direct_labour">Direct Labour</option>
                                          <option value="contractor">Contractor</option>
                                          <option value="temporary">Temporary</option>
                                        </select>
                                      )}
                                    </td>
                                    <td style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>
                                      {modalMode === 'view' ? (
                                        <span>{item.crew_size}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          min="1"
                                          className="form-input"
                                          value={item.crew_size}
                                          onChange={(e) => handleUpdateItem(globalIdx, 'crew_size', e.target.value)}
                                          style={{ width: '100%', fontSize: '0.8rem', padding: '0.25rem 0.45rem', textAlign: 'right' }}
                                        />
                                      )}
                                    </td>
                                    <td style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>
                                      {modalMode === 'view' ? (
                                        <span>{item.default_hours}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          step="0.5"
                                          min="0"
                                          className="form-input"
                                          value={item.default_hours}
                                          onChange={(e) => handleUpdateItem(globalIdx, 'default_hours', e.target.value)}
                                          style={{ width: '100%', fontSize: '0.8rem', padding: '0.25rem 0.45rem', textAlign: 'right' }}
                                        />
                                      )}
                                    </td>
                                    <td style={{ padding: '0.35rem 0.5rem', textAlign: 'center' }}>
                                      {modalMode === 'view' ? (
                                        <span>{item.unit}</span>
                                      ) : (
                                        <input
                                          type="text"
                                          className="form-input"
                                          value={item.unit}
                                          onChange={(e) => handleUpdateItem(globalIdx, 'unit', e.target.value)}
                                          style={{ width: '100%', fontSize: '0.8rem', padding: '0.25rem 0.45rem', textAlign: 'center' }}
                                        />
                                      )}
                                    </td>
                                    <td style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>
                                      {modalMode === 'view' ? (
                                        <span>{item.default_rate}</span>
                                      ) : (
                                        <input
                                          type="number"
                                          step="0.5"
                                          min="0"
                                          className="form-input"
                                          value={item.default_rate}
                                          onChange={(e) => handleUpdateItem(globalIdx, 'default_rate', e.target.value)}
                                          style={{ width: '100%', fontSize: '0.8rem', padding: '0.25rem 0.45rem', textAlign: 'right' }}
                                        />
                                      )}
                                    </td>
                                    <td style={{ padding: '0.35rem 0.5rem', textAlign: 'right', fontWeight: 600, color: 'var(--accent-primary)' }}>
                                      ₹{Number(item.default_amount).toFixed(2)}
                                    </td>
                                    {modalMode !== 'view' && (
                                      <td style={{ textAlign: 'center', padding: '0.35rem' }}>
                                        <button
                                          type="button"
                                          onClick={() => handleRemoveItem(globalIdx)}
                                          style={{ background: 'transparent', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '2px' }}
                                          title="Remove row"
                                        >
                                          <Trash2 size={13} />
                                        </button>
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        {modalMode !== 'view' && (
                          <div style={{ marginTop: '0.5rem' }}>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleAddLabourRow(disciplineName, itemsInDisc[0]?.discipline_id)}
                              style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                            >
                              <Plus size={12} /> Add Labour Role
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Grand Total Summary */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '0.85rem 1.15rem',
                background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                borderRadius: '8px',
              }}
            >
              <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.92rem' }}>
                Total Estimated Labour Value ({formItems.length} roles across {Object.keys(groupedItems).length} disciplines):
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                ₹{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
                {modalMode === 'view' ? 'Close' : 'Cancel'}
              </Button>
              {modalMode !== 'view' && (
                <Button type="submit" variant="primary" disabled={isSubmitting}>
                  {isSubmitting ? 'Saving...' : modalMode === 'create' ? 'Create Template' : 'Save Changes'}
                </Button>
              )}
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirmation Modal */}
      {isDeleteModalOpen && deleteTarget && (
        <ConfirmDeleteModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={handleDelete}
          title="Delete Labour Discipline Template"
          recordName={`${deleteTarget.template_name} (${deleteTarget.template_code})`}
        />
      )}
    </div>
  );
};

export default LabourDisciplineTemplates;

