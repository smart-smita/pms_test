import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Badge } from '../components/common/Badge';
import { showSuccess, showError } from '../utils/toast';
import { Plus, Edit, Trash2, Eye, CheckCircle2, Palette, Layout, FileText } from 'lucide-react';

export interface SiteSurveyTemplate {
  template_id: number;
  template_code: string;
  template_name: string;
  description?: string;
  design_style: string;
  color_theme: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  header_bg: string;
  table_header_bg: string;
  highlight_color: string;
  footer_bg: string;
  text_color: string;
  border_color: string;
  page_size: 'A4' | 'Letter';
  orientation: 'portrait' | 'landscape';
  font_family: string;
  font_size: number;
  header_config: any;
  footer_config: any;
  sections_config: any;
  custom_notes?: string;
  is_default: boolean;
  is_active: boolean;
}

const SURVEY_STYLES = [
  { id: 'corporate', label: 'Professional Corporate Survey' },
  { id: 'minimal', label: 'Modern Minimal Survey' },
  { id: 'construction', label: 'Construction Site Survey' },
  { id: 'engineering', label: 'Engineering Inspection Survey' },
  { id: 'detailed', label: 'Detailed Project Survey' },
  { id: 'image_based', label: 'Image-Based Site Survey' },
  { id: 'technical', label: 'Technical Assessment Survey' },
  { id: 'premium', label: 'Premium Business Survey' },
];

const COLOR_THEMES = [
  { id: 'blue_white', name: 'Blue & White', primary: '#1e3a8a', secondary: '#3b82f6', accent: '#eff6ff', footer: '#f8fafc', text: '#0f172a', border: '#cbd5e1' },
  { id: 'navy_gold', name: 'Navy & Gold', primary: '#0f172a', secondary: '#b45309', accent: '#fef3c7', footer: '#f8fafc', text: '#0f172a', border: '#94a3b8' },
  { id: 'green_white', name: 'Green & White', primary: '#065f46', secondary: '#10b981', accent: '#ecfdf5', footer: '#f0fdf4', text: '#064e3b', border: '#a7f3d0' },
  { id: 'black_gold', name: 'Black & Gold', primary: '#18181b', secondary: '#ca8a04', accent: '#fefce8', footer: '#18181b', text: '#18181b', border: '#d4af37' },
  { id: 'orange_white', name: 'Orange & White', primary: '#c2410c', secondary: '#ea580c', accent: '#fff7ed', footer: '#fff7ed', text: '#1c1917', border: '#fdba74' },
  { id: 'purple_white', name: 'Purple & White', primary: '#6d28d9', secondary: '#8b5cf6', accent: '#f5f3ff', footer: '#faf5ff', text: '#1e1b4b', border: '#ddd6fe' },
  { id: 'red_white', name: 'Red & White', primary: '#991b1b', secondary: '#dc2626', accent: '#fef2f2', footer: '#fef2f2', text: '#1f2937', border: '#fca5a5' },
  { id: 'grey_blue', name: 'Grey & Blue', primary: '#334155', secondary: '#2563eb', accent: '#f1f5f9', footer: '#ffffff', text: '#1e293b', border: '#e2e8f0' },
];

export const SiteSurveyTemplates: React.FC = () => {
  const [templates, setTemplates] = useState<SiteSurveyTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [previewTpl, setPreviewTpl] = useState<SiteSurveyTemplate | null>(null);
  const [editing, setEditing] = useState<SiteSurveyTemplate | null>(null);
  const [form, setForm] = useState<Partial<SiteSurveyTemplate>>({});

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<SiteSurveyTemplate[]>('/site-survey-templates');
      if (res.success && Array.isArray(res.data)) setTemplates(res.data);
    } catch {
      showError('Failed to load site survey templates');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTemplates();
  }, []);

  const openCreate = () => {
    setEditing(null);
    const pal = COLOR_THEMES[0];
    setForm({
      template_name: '',
      description: '',
      design_style: 'corporate',
      color_theme: pal.id,
      primary_color: pal.primary,
      secondary_color: pal.secondary,
      accent_color: pal.accent,
      header_bg: pal.primary,
      table_header_bg: pal.primary,
      highlight_color: pal.accent,
      footer_bg: pal.footer,
      text_color: pal.text,
      border_color: pal.border,
      page_size: 'A4',
      orientation: 'portrait',
      font_family: 'Helvetica',
      font_size: 9,
      header_config: { show_header: true, show_logo: true, logo_position: 'left', report_title: 'SITE INSPECTION & SURVEY REPORT' },
      footer_config: { show_footer: true, show_page_numbers: true, show_signatures: true },
      sections_config: { company: true, customer: true, project: true, survey: true, technical: true, photos: true, approvals: true },
      is_active: true,
    });
    setIsEditorOpen(true);
  };

  const openEdit = (tpl: SiteSurveyTemplate) => {
    setEditing(tpl);
    setForm({ ...tpl });
    setIsEditorOpen(true);
  };

  const applyTheme = (pal: typeof COLOR_THEMES[0]) => {
    setForm((prev) => ({
      ...prev,
      color_theme: pal.id,
      primary_color: pal.primary,
      secondary_color: pal.secondary,
      accent_color: pal.accent,
      header_bg: pal.primary,
      table_header_bg: pal.primary,
      highlight_color: pal.accent,
      footer_bg: pal.footer,
      text_color: pal.text,
      border_color: pal.border,
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.template_name?.trim()) return showError('Template name is required');
    const res = editing
      ? await apiRequest(`/site-survey-templates/${editing.template_id}`, { method: 'PUT', body: JSON.stringify(form) })
      : await apiRequest('/site-survey-templates', { method: 'POST', body: JSON.stringify(form) });
    if (res.success) {
      showSuccess(editing ? 'Survey template updated' : 'Survey template created');
      setIsEditorOpen(false);
      fetchTemplates();
    } else {
      showError(res.message || 'Save failed');
    }
  };

  const handleDelete = async (id: number) => {
    const res = await apiRequest(`/site-survey-templates/${id}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Template removed');
      fetchTemplates();
    } else {
      showError(res.message || 'Delete failed');
    }
  };

  return (
    <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Site Survey Templates Gallery
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Manage 8+ ready-made site survey layouts, color themes, page sizes, and section visibility.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus size={15} /> Create Survey Template
        </Button>
      </div>

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading templates...</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '1rem' }}>
          {templates.map((tpl) => (
            <div
              key={tpl.template_id}
              style={{
                background: 'var(--bg-card)',
                border: `1px solid ${tpl.is_default ? tpl.primary_color : 'var(--border-color)'}`,
                borderRadius: '10px',
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
              }}
            >
              {/* Mini Visual Thumbnail */}
              <div
                style={{
                  background: tpl.accent_color || '#f8fafc',
                  padding: '0.75rem',
                  borderBottom: `2px solid ${tpl.primary_color}`,
                  cursor: 'pointer',
                }}
                onClick={() => setPreviewTpl(tpl)}
              >
                <div style={{ background: tpl.header_bg || tpl.primary_color, color: '#fff', padding: '0.45rem 0.6rem', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                  <span>{tpl.header_config?.report_title || 'SITE SURVEY REPORT'}</span>
                  <span>{tpl.page_size}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', marginTop: '0.45rem' }}>
                  <div style={{ height: '20px', background: '#fff', border: `1px solid ${tpl.border_color}`, borderRadius: '3px' }} />
                  <div style={{ height: '20px', background: '#fff', border: `1px solid ${tpl.border_color}`, borderRadius: '3px' }} />
                </div>
                <div style={{ height: '24px', background: '#fff', border: `1px dashed ${tpl.secondary_color}`, borderRadius: '3px', marginTop: '0.35rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.68rem', color: tpl.text_color }}>
                  Photos & Technical Observations
                </div>
              </div>

              <div style={{ padding: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.4rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>{tpl.template_name}</div>
                  {tpl.is_default && <Badge variant="success">Default</Badge>}
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', flex: 1 }}>
                  {tpl.description || `${tpl.design_style} layout • ${tpl.page_size} ${tpl.orientation}`}
                </div>
                <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  <span style={{ width: 12, height: 12, borderRadius: '50%', background: tpl.primary_color, display: 'inline-block' }} />
                  <span>{tpl.color_theme.replace(/_/g, ' ')}</span>
                  <span>• {tpl.design_style}</span>
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                  <Button variant="secondary" onClick={() => setPreviewTpl(tpl)}><Eye size={13} /> Preview</Button>
                  <Button variant="secondary" onClick={() => openEdit(tpl)}><Edit size={13} /> Edit</Button>
                  <Button variant="secondary" onClick={() => handleDelete(tpl.template_id)}><Trash2 size={13} color="#ef4444" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Template Editor Modal */}
      <Modal isOpen={isEditorOpen} onClose={() => setIsEditorOpen(false)} size="xl" title={editing ? `Edit: ${editing.template_name}` : 'Create Site Survey Template'}>
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Template Name *</label>
              <input className="form-input" required value={form.template_name || ''} onChange={(e) => setForm({ ...form, template_name: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Design Layout</label>
              <select className="form-input" value={form.design_style || 'corporate'} onChange={(e) => setForm({ ...form, design_style: e.target.value })}>
                {SURVEY_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Page Size</label>
              <select className="form-input" value={form.page_size || 'A4'} onChange={(e) => setForm({ ...form, page_size: e.target.value as any })}>
                <option value="A4">A4</option>
                <option value="Letter">Letter</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Orientation</label>
              <select className="form-input" value={form.orientation || 'portrait'} onChange={(e) => setForm({ ...form, orientation: e.target.value as any })}>
                <option value="portrait">Portrait</option>
                <option value="landscape">Landscape</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Predefined Color Themes</label>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {COLOR_THEMES.map((pal) => (
                <button
                  key={pal.id}
                  type="button"
                  onClick={() => applyTheme(pal)}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: '6px',
                    border: form.color_theme === pal.id ? `2px solid ${pal.primary}` : '1px solid var(--border-color)',
                    background: pal.accent,
                    color: pal.primary,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {pal.name}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '0.6rem' }}>
            {[
              { k: 'primary_color', l: 'Primary' },
              { k: 'secondary_color', l: 'Secondary' },
              { k: 'header_bg', l: 'Header Bg' },
              { k: 'table_header_bg', l: 'Table Header' },
              { k: 'highlight_color', l: 'Highlight' },
              { k: 'footer_bg', l: 'Footer Bg' },
              { k: 'text_color', l: 'Text' },
              { k: 'border_color', l: 'Border' },
            ].map((c) => (
              <div key={c.k}>
                <label style={{ fontSize: '0.72rem', fontWeight: 600 }}>{c.l}</label>
                <input type="color" className="form-input" style={{ height: '32px', padding: '2px' }} value={(form as any)[c.k] || '#1e3a8a'} onChange={(e) => setForm({ ...form, [c.k]: e.target.value })} />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsEditorOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary"><CheckCircle2 size={14} /> Save Template</Button>
          </div>
        </form>
      </Modal>

      {/* Live Preview Modal */}
      {previewTpl && (
        <Modal isOpen={!!previewTpl} onClose={() => setPreviewTpl(null)} size="xl" title={`Preview: ${previewTpl.template_name}`}>
          <div style={{ background: previewTpl.accent_color, padding: '1.25rem', borderRadius: '8px', border: `2px solid ${previewTpl.border_color}`, color: previewTpl.text_color }}>
            <div style={{ background: previewTpl.header_bg, color: '#fff', padding: '1rem', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>PMS Construction & Engineering Ltd.</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>Dynamic Company Info • Address • GSTIN / TRN</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, fontSize: '1rem' }}>{previewTpl.header_config?.report_title || 'SITE SURVEY REPORT'}</div>
                <div style={{ fontSize: '0.74rem' }}>Style: {previewTpl.design_style} • {previewTpl.page_size} ({previewTpl.orientation})</div>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '0.85rem' }}>
              <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '6px', border: `1px solid ${previewTpl.border_color}` }}>
                <div style={{ fontWeight: 700, fontSize: '0.78rem', color: previewTpl.primary_color }}>CUSTOMER & PROJECT</div>
                <div style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>Populated dynamically from Project, Customer & Quotation records.</div>
              </div>
              <div style={{ background: '#fff', padding: '0.75rem', borderRadius: '6px', border: `1px solid ${previewTpl.border_color}` }}>
                <div style={{ fontWeight: 700, fontSize: '0.78rem', color: previewTpl.primary_color }}>SURVEY & MEASUREMENTS</div>
                <div style={{ fontSize: '0.76rem', marginTop: '0.25rem' }}>Empty optional fields are automatically hidden.</div>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};

