import React, { useEffect, useState } from 'react';
import { apiRequest } from '../services/api';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { showSuccess, showError } from '../utils/toast';
import {
  Plus,
  Edit,
  Trash2,
  Eye,
  CheckCircle2,
  ArrowLeft,
  Upload,
  Image as ImageIcon,
  Building2,
  FileText,
  Palette,
  Layout,
  Camera,
  X,
  RefreshCw,
} from 'lucide-react';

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
  fields_config: any;
  custom_notes?: string;
  is_default: boolean;
  is_active: boolean;
}

interface SamplePhoto {
  caption: string;
  dataUrl: string;
}

interface SiteSurveyTemplatesProps {
  initialMode?: 'gallery' | 'create' | 'edit';
  initialEditId?: number;
  onNavigate?: (page: string) => void;
}

const SURVEY_STYLES = [
  { id: 'corporate', label: 'Professional Corporate Survey' },
  { id: 'minimal', label: 'Modern Minimal Survey' },
  { id: 'construction', label: 'Construction Site Survey' },
  { id: 'engineering', label: 'Engineering Inspection Survey' },
  { id: 'detailed', label: 'Detailed Project Survey' },
  { id: 'image_based', label: 'Image-Based Site Survey (Photographic)' },
  { id: 'technical', label: 'Technical Assessment Survey' },
  { id: 'premium', label: 'Premium Business Survey' },
];

const COLOR_THEMES = [
  { id: 'blue_white', name: 'Blue & White', primary: '#1e3a8a', secondary: '#3b82f6', accent: '#eff6ff', footer: '#f8fafc', text: '#0f172a', border: '#cbd5e1' },
  { id: 'navy_gold', name: 'Navy & Gold', primary: '#0f172a', secondary: '#b45309', accent: '#fef3c7', footer: '#f8fafc', text: '#0f172a', border: '#94a3b8' },
  { id: 'green_white', name: 'Green & White', primary: '#065f46', secondary: '#10b981', accent: '#ecfdf5', footer: '#f0fdf4', text: '#064e3b', border: '#a7f3d0' },
  { id: 'black_gold', name: 'Black & Gold', primary: '#18181b', secondary: '#ca8a04', accent: '#fefce8', footer: '#f8fafc', text: '#18181b', border: '#d4af37' },
  { id: 'orange_white', name: 'Orange & White', primary: '#c2410c', secondary: '#ea580c', accent: '#fff7ed', footer: '#fff7ed', text: '#1c1917', border: '#fdba74' },
  { id: 'purple_white', name: 'Purple & White', primary: '#6d28d9', secondary: '#8b5cf6', accent: '#f5f3ff', footer: '#faf5ff', text: '#1e1b4b', border: '#ddd6fe' },
  { id: 'red_white', name: 'Red & White', primary: '#991b1b', secondary: '#dc2626', accent: '#fef2f2', footer: '#fef2f2', text: '#1f2937', border: '#fca5a5' },
  { id: 'grey_blue', name: 'Grey & Blue', primary: '#334155', secondary: '#2563eb', accent: '#f1f5f9', footer: '#ffffff', text: '#1e293b', border: '#cbd5e1' },
];

const buildDefaultForm = (): Partial<SiteSurveyTemplate> => {
  const pal = COLOR_THEMES[0];
  return {
    template_code: '',
    template_name: '',
    description: '',
    design_style: 'image_based',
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
    header_config: {
      show_header: true,
      show_logo: true,
      logo_position: 'left',
      report_title: 'PHOTOGRAPHIC REPORT',
      company_name: '',
      company_tagline: '',
      company_address: '',
      company_logo_base64: '',
      sample_cover_base64: '',
    },
    footer_config: {
      show_footer: true,
      show_page_numbers: true,
      show_signatures: true,
      doc_no: 'PLN-03-F04',
      rev_no: 'R1',
      footer_title: 'Photographic Report',
      prepared_by_label: 'Prepared By',
      sig1_label: 'Prepared By:',
      sig1_role: 'Senior Er./ Site Er.',
      sig2_label: 'Verified By:',
      sig2_role: 'Project Manager',
      sig3_label: 'Endorsed By:',
      sig3_role: 'AGM/GM',
    },
    sections_config: {
      cover_page: true,
      company: true,
      customer: true,
      project: true,
      survey: true,
      technical: true,
      photos: true,
      approvals: true,
    },
    fields_config: {
      photos_per_page: 2,
      show_photo_numbers: true,
      show_photo_captions: true,
      show_company_details_on_first_page: true,
    },
    custom_notes: '',
    is_default: false,
    is_active: true,
  };
};

// ─────────────────────────────────────────────────────────────────────────────
// LIVE MULTI-PAGE DOCUMENT PREVIEW COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
const SurveyTemplateLivePreview: React.FC<{
  tpl: Partial<SiteSurveyTemplate>;
  samplePhotos: SamplePhoto[];
  companyProfile: Record<string, string>;
  previewPage: 'all' | 'cover' | 'photos';
}> = ({ tpl, samplePhotos, companyProfile, previewPage }) => {
  const primary = tpl.primary_color || '#1e3a8a';
  const headerBg = tpl.header_bg || primary;
  const accent = tpl.accent_color || '#eff6ff';
  const footerBg = tpl.footer_bg || '#ffffff';
  const border = tpl.border_color || '#0f172a';
  const text = tpl.text_color || '#0f172a';
  const style = tpl.design_style || 'image_based';
  const hdr = tpl.header_config || {};
  const ftr = tpl.footer_config || {};
  const sec = tpl.sections_config || {};
  const fld = tpl.fields_config || {};

  const fontStack =
    tpl.font_family === 'Times-Roman'
      ? '"Times New Roman", Times, serif'
      : tpl.font_family === 'Courier'
      ? '"Courier New", Courier, monospace'
      : 'Inter, system-ui, -apple-system, sans-serif';
  const basePt = Number(tpl.font_size || 9);

  const companyName = hdr.company_name || companyProfile.company_name || 'PMS Construction & Engineering Ltd.';
  const companyTagline = hdr.company_tagline || companyProfile.legal_name || 'We Build Better';
  const companyDetails =
    hdr.company_address ||
    [companyProfile.address, companyProfile.city, companyProfile.phone, companyProfile.email]
      .filter(Boolean)
      .join(' • ') ||
    'Plot 45, Business District • +91 22 2876 5432 • info@company.com';
  const companyLogo = hdr.company_logo_base64 || companyProfile.company_logo_base64 || '';
  const coverImage = hdr.sample_cover_base64 || (samplePhotos.length > 0 ? samplePhotos[0].dataUrl : '');

  const showCover = sec.cover_page !== false;
  const showPhotos = sec.photos !== false;
  const photosPerPage = [1, 2, 4].includes(Number(fld.photos_per_page)) ? Number(fld.photos_per_page) : 2;

  const displayPhotos: SamplePhoto[] =
    samplePhotos.length > 0
      ? samplePhotos
      : [
          { caption: 'East side view — structural framing progress.', dataUrl: '' },
          { caption: 'South side view — slab shuttering & reinforcement.', dataUrl: '' },
        ];

  const photoPagesCount = showPhotos ? Math.max(1, Math.ceil(displayPhotos.length / photosPerPage)) : 0;
  const totalPages = (showCover ? 1 : 0) + photoPagesCount;

  const isMinimalHeader = style === 'minimal' || style === 'image_based';
  const showCompanyOnFirst = sec.company !== false && fld.show_company_details_on_first_page !== false;

  const paperStyle: React.CSSProperties = {
    background: '#ffffff',
    color: text,
    fontFamily: fontStack,
    fontSize: `${Math.max(10, basePt + 1.5)}px`,
    border: `${style === 'minimal' ? '1px' : '1.5px'} solid ${border}`,
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.12)',
    padding: '14px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    aspectRatio: tpl.orientation === 'landscape' ? '297 / 210' : '210 / 297',
    width: '100%',
    maxWidth: tpl.orientation === 'landscape' ? '720px' : '540px',
    margin: '0 auto',
    boxSizing: 'border-box',
  };

  const renderFooterBar = (pageNum: number) => {
    if (ftr.show_footer === false) return null;
    return (
      <div
        style={{
          marginTop: '10px',
          borderTop: `1px solid ${border}`,
          background: footerBg,
          padding: '6px 8px',
          display: 'grid',
          gridTemplateColumns: '1.2fr 0.9fr 1.2fr',
          gap: '6px',
          alignItems: 'center',
          fontSize: '0.72em',
        }}
      >
        <div>
          <div>Doc.No: <strong>{ftr.doc_no || 'PLN-03-F04'}</strong></div>
          <div>Title: {ftr.footer_title || hdr.report_title || 'Photographic Report'}</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div>Rev. No: <strong>{ftr.rev_no || 'R1'}</strong></div>
          <div>
            15/06/2026
            {ftr.show_page_numbers !== false && (
              <span style={{ marginLeft: '8px', fontWeight: 700 }}>
                Page {pageNum} of {Math.max(1, totalPages)}
              </span>
            )}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
          <span style={{ fontWeight: 600 }}>{ftr.prepared_by_label || 'Prepared By'}</span>
          {hdr.show_logo !== false && companyLogo ? (
            <img src={companyLogo} alt="Logo" style={{ maxHeight: '28px', maxWidth: '75px', objectFit: 'contain' }} />
          ) : (
            <div style={{ textAlign: 'right', lineHeight: 1.1 }}>
              <div style={{ fontWeight: 800, color: primary, fontSize: '1.05em' }}>{companyName}</div>
              {companyTagline && <div style={{ fontSize: '0.82em', color: '#64748b', fontStyle: 'italic' }}>{companyTagline}</div>}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* PAGE 1: COVER PAGE */}
      {showCover && (previewPage === 'all' || previewPage === 'cover') && (
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textAlign: 'center' }}>
            PAGE 1 — COVER / FIRST PAGE ({tpl.page_size || 'A4'} {tpl.orientation || 'portrait'})
          </div>
          <div style={paperStyle}>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: '8px' }}>
              {/* Top Header */}
              {hdr.show_header !== false && (
                <div
                  style={{
                    background: isMinimalHeader ? 'transparent' : headerBg,
                    color: isMinimalHeader ? text : '#ffffff',
                    borderBottom: isMinimalHeader ? `1.5px solid ${border}` : 'none',
                    padding: '8px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexDirection: hdr.logo_position === 'right' ? 'row-reverse' : 'row',
                    gap: '10px',
                  }}
                >
                  {showCompanyOnFirst && hdr.show_logo !== false && (
                    <div style={{ minWidth: '54px', display: 'flex', justifyContent: hdr.logo_position === 'center' ? 'center' : 'flex-start' }}>
                      {companyLogo ? (
                        <img src={companyLogo} alt="Company Logo" style={{ maxHeight: '40px', maxWidth: '80px', objectFit: 'contain', background: '#fff', padding: '2px', borderRadius: '3px' }} />
                      ) : (
                        <div style={{ width: '42px', height: '36px', border: `1px dashed ${isMinimalHeader ? border : '#cbd5e1'}`, borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.62em', opacity: 0.8 }}>
                          LOGO
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ flex: 1, textAlign: hdr.logo_position === 'center' ? 'center' : 'center' }}>
                    <div style={{ fontWeight: 800, fontSize: '1.2em', letterSpacing: '0.4px' }}>
                      {hdr.report_title || 'PHOTOGRAPHIC REPORT'}
                    </div>
                    {showCompanyOnFirst && (
                      <>
                        <div style={{ fontWeight: 700, fontSize: '0.82em', opacity: isMinimalHeader ? 1 : 0.95, color: isMinimalHeader ? primary : '#e2e8f0' }}>
                          {companyName}
                        </div>
                        <div style={{ fontSize: '0.68em', opacity: 0.85 }}>{companyDetails}</div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Project & Customer Metadata */}
              {sec.project !== false && (
                <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', rowGap: '3px', fontSize: '0.82em', padding: '0 4px' }}>
                  <strong>Project Name</strong><span>: 24 Wallstreet</span>
                  <strong>Project Code</strong><span>: PL1348</span>
                  <strong>Period From</strong><span>: 01/06/2026 &nbsp; To &nbsp; 15/06/2026</span>
                  <strong>Report No</strong><span>: PL1348PR55</span>
                  {sec.customer !== false && (
                    <>
                      <strong>Customer</strong><span>: Meridian Developers Pvt. Ltd.</span>
                    </>
                  )}
                </div>
              )}

              {/* Highlighted Project Banner */}
              <div style={{ background: accent, color: text, fontWeight: 800, fontSize: '1.05em', textAlign: 'center', padding: '5px 8px', borderRadius: '2px' }}>
                24 Wallstreet
              </div>

              {/* Cover Image */}
              <div
                style={{
                  flex: 1,
                  minHeight: '165px',
                  border: `1px solid ${border}`,
                  background: '#f1f5f9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  overflow: 'hidden',
                }}
              >
                {coverImage ? (
                  <img src={coverImage} alt="Project Cover" style={{ width: '100%', height: '100%', maxHeight: '260px', objectFit: 'cover' }} />
                ) : (
                  <div style={{ textAlign: 'center', color: '#64748b', fontSize: '0.82em', padding: '1rem' }}>
                    <ImageIcon size={28} style={{ margin: '0 auto 0.35rem', opacity: 0.5 }} />
                    <div>[Project Cover Visual / 3D Elevation]</div>
                    <div style={{ fontSize: '0.85em', opacity: 0.8 }}>Upload a Cover Image or Sample Photo to preview</div>
                  </div>
                )}
              </div>

              {/* Optional Survey / Technical Summary Pill */}
              {(sec.survey !== false || sec.technical !== false) && tpl.custom_notes && (
                <div style={{ fontSize: '0.72em', padding: '4px 6px', background: accent, borderLeft: `3px solid ${primary}` }}>
                  <strong>Note:</strong> {tpl.custom_notes}
                </div>
              )}

              {/* 3-Column Signatory Table */}
              {ftr.show_signatures !== false && sec.approvals !== false && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr 1fr',
                    border: `1px solid ${border}`,
                    fontSize: '0.76em',
                    textAlign: 'center',
                  }}
                >
                  {[
                    { label: ftr.sig1_label || 'Prepared By:', name: 'Kishan Khatke', role: ftr.sig1_role || 'Senior Er./ Site Er.' },
                    { label: ftr.sig2_label || 'Verified By:', name: 'Prashant Jadhav', role: ftr.sig2_role || 'Project Manager' },
                    { label: ftr.sig3_label || 'Endorsed By:', name: 'Sagar Patil', role: ftr.sig3_role || 'AGM/GM' },
                  ].map((s, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '5px 4px',
                        borderRight: idx < 2 ? `1px solid ${border}` : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <strong>{s.label}</strong>
                      <span>{s.name}</span>
                      <strong>{s.role}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {renderFooterBar(1)}
          </div>
        </div>
      )}

      {/* PAGE 2+: PHOTO REPORT PAGES */}
      {showPhotos && (previewPage === 'all' || previewPage === 'photos') && (
        <div>
          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem', textAlign: 'center' }}>
            PAGE {showCover ? 2 : 1} — PHOTOGRAPHIC REPORT ({photosPerPage} {photosPerPage === 1 ? 'photo' : 'photos'}/page)
          </div>
          <div style={paperStyle}>
            <div
              style={{
                flex: 1,
                display: 'grid',
                gridTemplateColumns: photosPerPage === 4 ? '1fr 1fr' : '1fr',
                gridTemplateRows: photosPerPage === 1 ? '1fr' : '1fr 1fr',
                gap: '10px',
              }}
            >
              {displayPhotos.slice(0, photosPerPage).map((p, idx) => (
                <div key={idx} style={{ border: `1px solid ${border}`, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  {(fld.show_photo_numbers !== false || fld.show_photo_captions !== false) && (
                    <div style={{ display: 'flex', borderBottom: `1px solid ${border}`, background: accent, fontSize: '0.78em', fontWeight: 700 }}>
                      {fld.show_photo_numbers !== false && (
                        <div style={{ width: '26px', textAlign: 'center', padding: '4px 0', borderRight: `1px solid ${border}` }}>
                          {idx + 1}
                        </div>
                      )}
                      {fld.show_photo_captions !== false && (
                        <div style={{ flex: 1, textAlign: 'center', padding: '4px 6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {p.caption || `Site Photo #${idx + 1}`}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ flex: 1, background: '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: photosPerPage === 1 ? '320px' : '150px', padding: '4px' }}>
                    {p.dataUrl ? (
                      <img src={p.dataUrl} alt={p.caption} style={{ width: '100%', height: '100%', maxHeight: photosPerPage === 1 ? '380px' : '180px', objectFit: 'contain' }} />
                    ) : (
                      <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: '0.78em' }}>
                        <Camera size={22} style={{ margin: '0 auto 0.25rem', opacity: 0.5 }} />
                        <div>Sample Site Photo #{idx + 1}</div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {renderFooterBar(showCover ? 2 : 1)}
          </div>
        </div>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT (GALLERY + FULL-PAGE EDITOR + FULL-PAGE PREVIEW)
// ─────────────────────────────────────────────────────────────────────────────
export const SiteSurveyTemplates: React.FC<SiteSurveyTemplatesProps> = ({
  initialMode = 'gallery',
  initialEditId,
  onNavigate,
}) => {
  const [templates, setTemplates] = useState<SiteSurveyTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'gallery' | 'editor' | 'preview'>(initialMode === 'gallery' ? 'gallery' : 'editor');
  const [editing, setEditing] = useState<SiteSurveyTemplate | null>(null);
  const [previewTpl, setPreviewTpl] = useState<SiteSurveyTemplate | null>(null);
  const [form, setForm] = useState<Partial<SiteSurveyTemplate>>(buildDefaultForm());
  const [editorTab, setEditorTab] = useState<'layout' | 'company' | 'footer' | 'colors' | 'photos'>('layout');
  const [previewPage, setPreviewPage] = useState<'all' | 'cover' | 'photos'>('all');
  const [saving, setSaving] = useState(false);
  const [companyProfile, setCompanyProfile] = useState<Record<string, string>>({});
  const [samplePhotos, setSamplePhotos] = useState<SamplePhoto[]>([
    { caption: 'East side view.', dataUrl: '' },
    { caption: 'South side view.', dataUrl: '' },
  ]);

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<SiteSurveyTemplate[]>('/site-survey-templates');
      if (res.success && Array.isArray(res.data)) {
        setTemplates(res.data);
        if (initialMode === 'edit' && initialEditId) {
          const found = res.data.find((t) => t.template_id === initialEditId);
          if (found) {
            setEditing(found);
            setForm({
              ...buildDefaultForm(),
              ...found,
              header_config: { ...buildDefaultForm().header_config, ...(found.header_config || {}) },
              footer_config: { ...buildDefaultForm().footer_config, ...(found.footer_config || {}) },
              sections_config: { ...buildDefaultForm().sections_config, ...(found.sections_config || {}) },
              fields_config: { ...buildDefaultForm().fields_config, ...(found.fields_config || {}) },
            });
            setViewMode('editor');
          }
        }
      }
    } catch {
      showError('Failed to load site survey templates');
    } finally {
      setLoading(false);
    }
  };

  const fetchCompanyProfile = async () => {
    try {
      const res = await apiRequest<any>('/company-profile/resolved');
      if (res.success && res.data?.flatProfile) {
        setCompanyProfile(res.data.flatProfile);
      }
    } catch {
      // Ignore gracefully if unavailable
    }
  };

  useEffect(() => {
    fetchTemplates();
    fetchCompanyProfile();
  }, [initialMode, initialEditId]);

  const openCreatePage = () => {
    setEditing(null);
    setForm(buildDefaultForm());
    setEditorTab('layout');
    setViewMode('editor');
    onNavigate?.('site-survey-templates/create');
  };

  const openEditPage = (tpl: SiteSurveyTemplate) => {
    setEditing(tpl);
    const defaults = buildDefaultForm();
    setForm({
      ...defaults,
      ...tpl,
      header_config: { ...defaults.header_config, ...(tpl.header_config || {}) },
      footer_config: { ...defaults.footer_config, ...(tpl.footer_config || {}) },
      sections_config: { ...defaults.sections_config, ...(tpl.sections_config || {}) },
      fields_config: { ...defaults.fields_config, ...(tpl.fields_config || {}) },
    });
    setEditorTab('layout');
    setViewMode('editor');
    onNavigate?.(`site-survey-templates/edit/${tpl.template_id}`);
  };

  const backToGallery = () => {
    setViewMode('gallery');
    setPreviewTpl(null);
    setEditing(null);
    onNavigate?.('site-survey-templates');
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

  const handleImageFile = (file: File | undefined, onLoad: (dataUrl: string) => void) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoad(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.template_name?.trim()) return showError('Template name is required');
    setSaving(true);
    try {
      const res = editing
        ? await apiRequest(`/site-survey-templates/${editing.template_id}`, { method: 'PUT', body: JSON.stringify(form) })
        : await apiRequest('/site-survey-templates', { method: 'POST', body: JSON.stringify(form) });
      if (res.success) {
        showSuccess(editing ? 'Survey template updated' : 'Survey template created');
        await fetchTemplates();
        backToGallery();
      } else {
        showError(res.message || 'Save failed');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete or deactivate this survey template?')) return;
    const res = await apiRequest(`/site-survey-templates/${id}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Template removed');
      fetchTemplates();
    } else {
      showError(res.message || 'Delete failed');
    }
  };

  // ── FULL-PAGE PREVIEW MODE ────────────────────────────────────────────────
  if (viewMode === 'preview' && previewTpl) {
    return (
      <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Button variant="secondary" onClick={backToGallery}>
              <ArrowLeft size={15} /> Back to Templates
            </Button>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Preview: {previewTpl.template_name}
              </h2>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                {previewTpl.design_style} • {previewTpl.page_size} ({previewTpl.orientation})
              </div>
            </div>
          </div>
          <Button variant="primary" onClick={() => openEditPage(previewTpl)}>
            <Edit size={15} /> Edit Template
          </Button>
        </div>
        <div style={{ background: 'var(--bg-secondary)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
          <SurveyTemplateLivePreview tpl={previewTpl} samplePhotos={samplePhotos} companyProfile={companyProfile} previewPage="all" />
        </div>
      </div>
    );
  }

  // ── FULL-PAGE EDITOR MODE (SPLIT-SCREEN WITH REAL-TIME PREVIEW) ───────────
  if (viewMode === 'editor') {
    return (
      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', minHeight: 'calc(100vh - 70px)' }}>
        {/* Sticky Editor Header */}
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            background: 'var(--bg-card)',
            borderBottom: '1px solid var(--border-color)',
            padding: '0.85rem 1.25rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Button type="button" variant="secondary" onClick={backToGallery}>
              <ArrowLeft size={15} /> Back to Templates
            </Button>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {editing ? `Edit Template: ${editing.template_name}` : 'Create New Site Survey Template'}
              </h2>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                Changes update the live multi-page preview on the right immediately.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={Boolean(form.is_default)} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
              Default Template
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={form.is_active !== false} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active
            </label>
            <Button type="button" variant="secondary" onClick={backToGallery}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saving}>
              <CheckCircle2 size={15} /> {saving ? 'Saving...' : 'Save Template'}
            </Button>
          </div>
        </div>

        {/* Split-Screen Body */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(360px, 1fr) minmax(420px, 1.15fr)',
            gap: '1.25rem',
            padding: '1.25rem',
            alignItems: 'start',
          }}
        >
          {/* LEFT PANEL: CONFIGURATION CONTROLS */}
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Editor Sub-Tabs */}
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.65rem' }}>
              {[
                { id: 'layout', label: 'Layout & Style', icon: Layout },
                { id: 'company', label: 'Company & 1st Page', icon: Building2 },
                { id: 'footer', label: 'Photos & Footer', icon: FileText },
                { id: 'colors', label: 'Sections & Colors', icon: Palette },
                { id: 'photos', label: 'Test Images', icon: Camera },
              ].map((t) => {
                const Icon = t.icon;
                const active = editorTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setEditorTab(t.id as any)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      padding: '0.45rem 0.7rem',
                      borderRadius: '7px',
                      border: active ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                      background: active ? 'var(--primary)' : 'transparent',
                      color: active ? '#fff' : 'var(--text-primary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size={13} /> {t.label}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: LAYOUT & STYLE */}
            {editorTab === 'layout' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Template Code</label>
                    <input className="form-input" placeholder="Auto-generated if blank" value={form.template_code || ''} onChange={(e) => setForm({ ...form, template_code: e.target.value })} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Template Name *</label>
                    <input className="form-input" required placeholder="e.g. Photographic Progress Report" value={form.template_name || ''} onChange={(e) => setForm({ ...form, template_name: e.target.value })} />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Design Format / Layout</label>
                  <select className="form-input" value={form.design_style || 'image_based'} onChange={(e) => setForm({ ...form, design_style: e.target.value })}>
                    {SURVEY_STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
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
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Font Family</label>
                    <select className="form-input" value={form.font_family || 'Helvetica'} onChange={(e) => setForm({ ...form, font_family: e.target.value })}>
                      <option value="Helvetica">Helvetica</option>
                      <option value="Times-Roman">Times New Roman</option>
                      <option value="Courier">Courier</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Font Size (pt)</label>
                    <input type="number" min="7" max="14" className="form-input" value={form.font_size || 9} onChange={(e) => setForm({ ...form, font_size: Number(e.target.value) || 9 })} />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Description</label>
                  <textarea className="form-input" rows={2} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Describe when to use this template (e.g. Monthly site photo report attached to project invoices)..." />
                </div>
              </div>
            )}

            {/* TAB 2: COMPANY & FIRST PAGE */}
            {editorTab === 'company' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.82rem', fontWeight: 700 }}>Company Branding (First Page & Footer)</span>
                  {companyProfile.company_name && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() =>
                        setForm({
                          ...form,
                          header_config: {
                            ...(form.header_config || {}),
                            company_name: companyProfile.company_name || '',
                            company_tagline: companyProfile.legal_name || '',
                            company_address: [companyProfile.address, companyProfile.city, companyProfile.phone, companyProfile.email].filter(Boolean).join(' • '),
                          },
                        })
                      }
                    >
                      <RefreshCw size={13} /> Fill from Company Settings
                    </Button>
                  )}
                </div>

                {/* Company Logo Upload */}
                <div style={{ border: '1px dashed var(--border-color)', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {form.header_config?.company_logo_base64 ? (
                      <img src={form.header_config.company_logo_base64} alt="Logo" style={{ height: '44px', maxWidth: '100px', objectFit: 'contain', background: '#fff', padding: '2px', borderRadius: '4px', border: '1px solid var(--border-color)' }} />
                    ) : (
                      <div style={{ width: '48px', height: '44px', background: 'var(--bg-secondary)', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                        <Building2 size={20} />
                      </div>
                    )}
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Company Logo</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Shown on Page 1 header & every page footer</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <label style={{ cursor: 'pointer', padding: '0.4rem 0.65rem', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.76rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Upload size={13} /> Upload Logo
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) =>
                          handleImageFile(e.target.files?.[0], (dataUrl) =>
                            setForm({ ...form, header_config: { ...(form.header_config || {}), company_logo_base64: dataUrl } })
                          )
                        }
                      />
                    </label>
                    {form.header_config?.company_logo_base64 && (
                      <Button type="button" variant="secondary" onClick={() => setForm({ ...form, header_config: { ...(form.header_config || {}), company_logo_base64: '' } })}>
                        <X size={13} />
                      </Button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Company Name</label>
                    <input className="form-input" placeholder={companyProfile.company_name || 'e.g. Planedge / PMS Ltd.'} value={form.header_config?.company_name || ''} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), company_name: e.target.value } })} />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Company Tagline</label>
                    <input className="form-input" placeholder="e.g. We Build Better" value={form.header_config?.company_tagline || ''} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), company_tagline: e.target.value } })} />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Company Address / Contact / GSTIN</label>
                  <input className="form-input" placeholder="Address • Phone • Email • GSTIN" value={form.header_config?.company_address || ''} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), company_address: e.target.value } })} />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Report Title (Page 1)</label>
                    <input className="form-input" value={form.header_config?.report_title || ''} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), report_title: e.target.value } })} placeholder="PHOTOGRAPHIC REPORT" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Logo Position</label>
                    <select className="form-input" value={form.header_config?.logo_position || 'left'} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), logo_position: e.target.value } })}>
                      <option value="left">Left</option>
                      <option value="center">Center</option>
                      <option value="right">Right</option>
                    </select>
                  </div>
                </div>

                {/* First Page Cover Image */}
                <div style={{ border: '1px dashed var(--border-color)', borderRadius: '8px', padding: '0.75rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    {form.header_config?.sample_cover_base64 ? (
                      <img src={form.header_config.sample_cover_base64} alt="Cover" style={{ height: '44px', width: '64px', objectFit: 'cover', borderRadius: '4px' }} />
                    ) : (
                      <div style={{ width: '48px', height: '44px', background: 'var(--bg-secondary)', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                        <ImageIcon size={20} />
                      </div>
                    )}
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Default / Preview Cover Image (Page 1)</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Used on First Page if survey has no custom cover</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <label style={{ cursor: 'pointer', padding: '0.4rem 0.65rem', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.76rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Upload size={13} /> Upload Cover
                      <input
                        type="file"
                        accept="image/*"
                        hidden
                        onChange={(e) =>
                          handleImageFile(e.target.files?.[0], (dataUrl) =>
                            setForm({ ...form, header_config: { ...(form.header_config || {}), sample_cover_base64: dataUrl } })
                          )
                        }
                      />
                    </label>
                    {form.header_config?.sample_cover_base64 && (
                      <Button type="button" variant="secondary" onClick={() => setForm({ ...form, header_config: { ...(form.header_config || {}), sample_cover_base64: '' } })}>
                        <X size={13} />
                      </Button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.sections_config?.cover_page !== false} onChange={(e) => setForm({ ...form, sections_config: { ...(form.sections_config || {}), cover_page: e.target.checked } })} />
                    Include First Cover Page
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.header_config?.show_header !== false} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), show_header: e.target.checked } })} />
                    Show Header
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.header_config?.show_logo !== false} onChange={(e) => setForm({ ...form, header_config: { ...(form.header_config || {}), show_logo: e.target.checked } })} />
                    Show Logo
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.fields_config?.show_company_details_on_first_page !== false} onChange={(e) => setForm({ ...form, fields_config: { ...(form.fields_config || {}), show_company_details_on_first_page: e.target.checked } })} />
                    Show Company Details on 1st Page
                  </label>
                </div>
              </div>
            )}

            {/* TAB 3: PHOTOS & FOOTER */}
            {editorTab === 'footer' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Photos Per Page</label>
                    <select className="form-input" value={form.fields_config?.photos_per_page || 2} onChange={(e) => setForm({ ...form, fields_config: { ...(form.fields_config || {}), photos_per_page: Number(e.target.value) } })}>
                      <option value={1}>1 Photo / Page (Large Full View)</option>
                      <option value={2}>2 Photos / Page (Standard Report)</option>
                      <option value={4}>4 Photos / Page (2×2 Grid)</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Footer Title</label>
                    <input className="form-input" value={form.footer_config?.footer_title || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), footer_title: e.target.value } })} placeholder="Photographic Report" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Default Doc. No</label>
                    <input className="form-input" value={form.footer_config?.doc_no || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), doc_no: e.target.value } })} placeholder="PLN-03-F04" />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Default Rev. No</label>
                    <input className="form-input" value={form.footer_config?.rev_no || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), rev_no: e.target.value } })} placeholder="R1" />
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.fields_config?.show_photo_numbers !== false} onChange={(e) => setForm({ ...form, fields_config: { ...(form.fields_config || {}), show_photo_numbers: e.target.checked } })} />
                    Show Photo Numbers
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.fields_config?.show_photo_captions !== false} onChange={(e) => setForm({ ...form, fields_config: { ...(form.fields_config || {}), show_photo_captions: e.target.checked } })} />
                    Show Photo Captions
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.footer_config?.show_footer !== false} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), show_footer: e.target.checked } })} />
                    Show Footer
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.footer_config?.show_page_numbers !== false} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), show_page_numbers: e.target.checked } })} />
                    Show Page X of Y
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
                    <input type="checkbox" checked={form.footer_config?.show_signatures !== false} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), show_signatures: e.target.checked } })} />
                    Show Signature Table
                  </label>
                </div>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.5rem' }}>Page 1 Approval / Signatory Columns</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                    <input className="form-input" placeholder="Col 1 Label (Prepared By:)" value={form.footer_config?.sig1_label || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), sig1_label: e.target.value } })} />
                    <input className="form-input" placeholder="Col 1 Role (Senior Er./ Site Er.)" value={form.footer_config?.sig1_role || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), sig1_role: e.target.value } })} />
                    <input className="form-input" placeholder="Col 2 Label (Verified By:)" value={form.footer_config?.sig2_label || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), sig2_label: e.target.value } })} />
                    <input className="form-input" placeholder="Col 2 Role (Project Manager)" value={form.footer_config?.sig2_role || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), sig2_role: e.target.value } })} />
                    <input className="form-input" placeholder="Col 3 Label (Endorsed By:)" value={form.footer_config?.sig3_label || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), sig3_label: e.target.value } })} />
                    <input className="form-input" placeholder="Col 3 Role (AGM/GM)" value={form.footer_config?.sig3_role || ''} onChange={(e) => setForm({ ...form, footer_config: { ...(form.footer_config || {}), sig3_role: e.target.value } })} />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: SECTIONS & COLORS */}
            {editorTab === 'colors' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.4rem' }}>Section Visibility</label>
                  <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', fontSize: '0.8rem' }}>
                    {[
                      { k: 'cover_page', l: 'Cover Page' },
                      { k: 'company', l: 'Company Info' },
                      { k: 'customer', l: 'Customer Info' },
                      { k: 'project', l: 'Project Info' },
                      { k: 'survey', l: 'Survey Details' },
                      { k: 'technical', l: 'Technical Notes' },
                      { k: 'photos', l: 'Site Photographs' },
                      { k: 'approvals', l: 'Approvals & Signatures' },
                    ].map((sec) => (
                      <label key={sec.k} style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={form.sections_config?.[sec.k] !== false}
                          onChange={(e) => setForm({ ...form, sections_config: { ...(form.sections_config || {}), [sec.k]: e.target.checked } })}
                        />
                        <span>{sec.l}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: '0.4rem' }}>Color Themes</label>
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

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.6rem' }}>
                  {[
                    { k: 'primary_color', l: 'Primary' },
                    { k: 'secondary_color', l: 'Secondary' },
                    { k: 'header_bg', l: 'Header Bg' },
                    { k: 'accent_color', l: 'Banner / Accent' },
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

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Custom Notes / Declaration</label>
                  <textarea className="form-input" rows={2} value={form.custom_notes || ''} onChange={(e) => setForm({ ...form, custom_notes: e.target.value })} placeholder="Optional custom notes printed on survey reports" />
                </div>
              </div>
            )}

            {/* TAB 5: SAMPLE / TEST IMAGES */}
            {editorTab === 'photos' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>Test Images for Live Preview</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Upload site images to test how they format in Page 1 & Page 2+</div>
                  </div>
                  <label style={{ cursor: 'pointer', padding: '0.45rem 0.75rem', borderRadius: '7px', background: 'var(--primary)', color: '#fff', fontSize: '0.78rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Upload size={14} /> Add Images
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      hidden
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        files.forEach((f) => {
                          handleImageFile(f, (dataUrl) => {
                            setSamplePhotos((prev) => [
                              ...prev.filter((p) => p.dataUrl !== ''),
                              { caption: f.name.replace(/\.[^/.]+$/, ''), dataUrl },
                            ]);
                          });
                        });
                      }}
                    />
                  </label>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {samplePhotos.map((p, idx) => (
                    <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.8rem', width: '20px' }}>{idx + 1}.</span>
                      {p.dataUrl ? (
                        <img src={p.dataUrl} alt={p.caption} style={{ width: '56px', height: '42px', objectFit: 'cover', borderRadius: '4px' }} />
                      ) : (
                        <div style={{ width: '56px', height: '42px', background: 'var(--bg-secondary)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                          <Camera size={16} />
                        </div>
                      )}
                      <input
                        className="form-input"
                        style={{ flex: 1 }}
                        value={p.caption}
                        onChange={(e) => {
                          const next = [...samplePhotos];
                          next[idx] = { ...next[idx], caption: e.target.value };
                          setSamplePhotos(next);
                        }}
                        placeholder="Photo caption (e.g. East side view.)"
                      />
                      <Button type="button" variant="secondary" onClick={() => setSamplePhotos(samplePhotos.filter((_, i) => i !== idx))}>
                        <X size={13} />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT PANEL: REAL-TIME MULTI-PAGE PREVIEW */}
          <div
            style={{
              position: 'sticky',
              top: '76px',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '1rem',
              maxHeight: 'calc(100vh - 96px)',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Eye size={15} color="var(--primary)" /> Live Template Preview
              </div>
              <div style={{ display: 'flex', gap: '0.35rem' }}>
                {[
                  { id: 'all', label: 'All Pages' },
                  { id: 'cover', label: 'Page 1 (Cover)' },
                  { id: 'photos', label: 'Page 2 (Photos)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPreviewPage(m.id as any)}
                    style={{
                      padding: '0.3rem 0.6rem',
                      borderRadius: '6px',
                      border: previewPage === m.id ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                      background: previewPage === m.id ? 'var(--primary)' : 'var(--bg-card)',
                      color: previewPage === m.id ? '#fff' : 'var(--text-primary)',
                      fontSize: '0.73rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <SurveyTemplateLivePreview
              tpl={form}
              samplePhotos={samplePhotos}
              companyProfile={companyProfile}
              previewPage={previewPage}
            />
          </div>
        </div>
      </form>
    );
  }

  // ── GALLERY VIEW ──────────────────────────────────────────────────────────
  return (
    <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Site Survey & Photographic Report Templates
          </h2>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Create and customize full-page site survey formats with company logo, first-page cover, and photo grids for automatic invoice attachments.
          </p>
        </div>
        <Button variant="primary" onClick={openCreatePage}>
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
                onClick={() => {
                  setPreviewTpl(tpl);
                  setViewMode('preview');
                }}
              >
                <div style={{ background: tpl.header_bg || tpl.primary_color, color: '#fff', padding: '0.45rem 0.6rem', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                  <span>{tpl.header_config?.report_title || 'PHOTOGRAPHIC REPORT'}</span>
                  <span>{tpl.page_size}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.35rem', marginTop: '0.45rem' }}>
                  <div style={{ height: '20px', background: '#fff', border: `1px solid ${tpl.border_color}`, borderRadius: '3px' }} />
                  <div style={{ height: '20px', background: '#fff', border: `1px solid ${tpl.border_color}`, borderRadius: '3px' }} />
                </div>
                <div style={{ height: '24px', background: '#fff', border: `1px dashed ${tpl.secondary_color}`, borderRadius: '3px', marginTop: '0.35rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.68rem', color: tpl.text_color }}>
                  Cover Page + {tpl.fields_config?.photos_per_page || 2} Photos/Page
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
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setPreviewTpl(tpl);
                      setViewMode('preview');
                    }}
                  >
                    <Eye size={13} /> Preview
                  </Button>
                  <Button variant="secondary" onClick={() => openEditPage(tpl)}><Edit size={13} /> Edit</Button>
                  <Button variant="secondary" onClick={() => handleDelete(tpl.template_id)}><Trash2 size={13} color="#ef4444" /></Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
