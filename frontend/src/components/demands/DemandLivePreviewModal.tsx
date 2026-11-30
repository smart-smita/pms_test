import React, { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../../services/api';
import { X, Printer, Download, AlertTriangle, RefreshCw, Camera, FileCheck, MapPin, Calendar, User, FileText } from 'lucide-react';
import { downloadWithAuth } from '../../utils/authenticatedDownload';

interface DemandLivePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  demandId: number;
  templateId?: number;
}

export const DemandLivePreviewModal: React.FC<DemandLivePreviewModalProps> = ({
  isOpen,
  onClose,
  demandId,
  templateId: initialTemplateId,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | undefined>(initialTemplateId);
  const [downloading, setDownloading] = useState<boolean>(false);

  // Letterhead Stationery Print Controls
  const [isLetterheadMode, setIsLetterheadMode] = useState<boolean>(false);
  const [topMarginMm, setTopMarginMm] = useState<number>(35);

  // Page Navigation State
  const [activePageView, setActivePageView] = useState<'all' | 'page1' | 'page2'>('all');
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [isOpen, demandId, activePageView]);

  useEffect(() => {
    if (!isOpen || !demandId) return;

    const fetchPreviewAndTemplates = async () => {
      setLoading(true);
      try {
        const [prevRes, tmplRes] = await Promise.all([
          apiRequest(`/invoice-templates/preview-demand/${demandId}${selectedTemplateId ? `?template_id=${selectedTemplateId}` : ''}`),
          apiRequest('/invoice-templates?document_type=demand&is_active=true'),
        ]);
        if (prevRes.success) {
          setData(prevRes.data);
          const tmpl = (prevRes.data as any)?.template;
          if (!selectedTemplateId && tmpl?.template_id) {
            setSelectedTemplateId(tmpl.template_id);
          }
          if (tmpl?.header_config?.show_header === false) {
            setIsLetterheadMode(true);
            if (tmpl.header_config.letterhead_top_margin_mm) {
              setTopMarginMm(Number(tmpl.header_config.letterhead_top_margin_mm));
            }
          }
        }
        if (tmplRes.success) {
          setTemplates(tmplRes.data || []);
        }
      } catch (err) {
        console.error('Failed to load demand live preview:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPreviewAndTemplates();
  }, [isOpen, demandId, selectedTemplateId]);

  if (!isOpen) return null;

  const demand = data?.demand || {};
  const customer = data?.customer || {};
  const template = data?.template || {};
  const items = data?.items || demand.items || [];
  const matchingSurvey = data?.matching_survey || null;
  const headerCfg = template.header_config || {};

  const primaryColor = template.primary_color || '#1e3a8a';
  const secondaryColor = template.secondary_color || '#3b82f6';
  const accentColor = template.accent_color || '#eff6ff';
  const designStyle = template.design_style || 'classic';

  const curSymbol = demand.currency_symbol || (demand.currency_code === 'AED' ? 'AED' : '₹');
  const curCode = (demand.currency_code || (curSymbol === 'AED' ? 'AED' : 'INR')).toUpperCase();

  const formatCurr = (val: any): string => {
    const n = Number(val) || 0;
    return `${curSymbol} ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const isReceiptDemand = demand.demand_type === 'receipt_demand';
  const hasSurvey = Boolean(matchingSurvey || demand.survey_id || demand.survey_code);

  // Parse Survey Photos
  let surveyPhotos: any[] = [];
  if (matchingSurvey?.photos) {
    try {
      surveyPhotos = typeof matchingSurvey.photos === 'string' ? JSON.parse(matchingSurvey.photos) : matchingSurvey.photos;
    } catch {
      surveyPhotos = [];
    }
  }

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadWithAuth(
        `/demands/${demandId}/pdf`,
        { filename: `Demand-${demand.demand_number || demandId}.pdf` }
      );
    } catch (e) {
      console.error('PDF download error:', e);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0.75rem',
      }}
      onClick={onClose}
    >
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .invoice-live-preview-card,
          .invoice-live-preview-card * {
            visibility: visible;
          }
          .no-print {
            display: none !important;
          }
          .invoice-live-preview-card {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            height: auto !important;
            padding: 0 !important;
            margin: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
          }
          .invoice-page-sheet {
            box-shadow: none !important;
            margin: 0 !important;
            padding: 10mm 15mm !important;
            border: none !important;
            background: #ffffff !important;
            page-break-after: always !important;
            break-after: page !important;
          }
        }
      `}</style>

      <div
        className="invoice-live-preview-card"
        style={{
          width: 'min(98vw, 980px)',
          height: 'min(96vh, 920px)',
          maxHeight: '96vh',
          backgroundColor: 'var(--bg-card, #ffffff)',
          borderRadius: '16px',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          border: '1px solid var(--border-color, #e2e8f0)',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar */}
        <div
          className="no-print"
          style={{
            padding: '0.75rem 1.25rem',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            backgroundColor: 'var(--bg-secondary, #f8fafc)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                padding: '0.3rem 0.6rem',
                backgroundColor: 'rgba(217, 119, 6, 0.15)',
                color: '#d97706',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.74rem',
              }}
            >
              MILESTONE DEMAND NOTE
            </span>

            <div style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-primary, #0f172a)' }}>
              {demand.demand_number || `DMD-${demandId}`}
            </div>

            {/* Page View Tabs */}
            {hasSurvey && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '2px', background: 'var(--bg-card, #ffffff)', padding: '2px', borderRadius: '8px', border: '1px solid var(--border-color, #cbd5e1)' }}>
                <button
                  type="button"
                  onClick={() => { setActivePageView('page1'); if (viewportRef.current) viewportRef.current.scrollTop = 0; }}
                  style={{
                    padding: '0.25rem 0.65rem',
                    fontSize: '0.74rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: activePageView === 'page1' ? primaryColor : 'transparent',
                    color: activePageView === 'page1' ? '#ffffff' : '#64748b',
                    fontWeight: activePageView === 'page1' ? 700 : 500,
                    cursor: 'pointer',
                  }}
                >
                  Page 1: Demand
                </button>
                <button
                  type="button"
                  onClick={() => { setActivePageView('page2'); if (viewportRef.current) viewportRef.current.scrollTop = 0; }}
                  style={{
                    padding: '0.25rem 0.65rem',
                    fontSize: '0.74rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: activePageView === 'page2' ? primaryColor : 'transparent',
                    color: activePageView === 'page2' ? '#ffffff' : '#64748b',
                    fontWeight: activePageView === 'page2' ? 700 : 500,
                    cursor: 'pointer',
                  }}
                >
                  Page 2: Survey
                </button>
                <button
                  type="button"
                  onClick={() => { setActivePageView('all'); if (viewportRef.current) viewportRef.current.scrollTop = 0; }}
                  style={{
                    padding: '0.25rem 0.65rem',
                    fontSize: '0.74rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: activePageView === 'all' ? '#ffffff' : 'transparent',
                    color: activePageView === 'all' ? '#0f172a' : '#64748b',
                    fontWeight: activePageView === 'all' ? 700 : 500,
                    cursor: 'pointer',
                  }}
                >
                  All Pages
                </button>
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            {templates.length > 0 && (
              <select
                value={selectedTemplateId || ''}
                onChange={(e) => setSelectedTemplateId(Number(e.target.value))}
                style={{
                  fontSize: '0.78rem',
                  padding: '0.35rem 0.55rem',
                  borderRadius: '8px',
                  border: '1px solid var(--input-border, #cbd5e1)',
                  backgroundColor: 'var(--input-bg, #ffffff)',
                  color: 'var(--input-text, #334155)',
                  outline: 'none',
                  maxWidth: '220px',
                }}
                title="Switch Active Demand Template"
              >
                {templates.map((t) => (
                  <option key={t.template_id} value={t.template_id}>
                    {t.country_name || t.country_code} - {t.template_name}
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handlePrint}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.35rem 0.65rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-card, #ffffff)',
                color: 'var(--text-secondary, #475569)',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              <Printer size={13} /> Print
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={downloading}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.35rem 0.85rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: primaryColor,
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: downloading ? 'not-allowed' : 'pointer',
              }}
            >
              <Download size={13} /> {downloading ? 'Downloading...' : 'PDF'}
            </button>

            <button
              onClick={onClose}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '30px',
                height: '30px',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-card, #ffffff)',
                color: 'var(--text-secondary, #64748b)',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Viewport Scroll Container */}
        <div
          ref={viewportRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '1.5rem',
            backgroundColor: 'var(--bg-primary, #f1f5f9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.5rem',
          }}
        >
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '300px', gap: '0.75rem' }}>
              <RefreshCw size={28} className="animate-spin" color="#4f46e5" />
              <span style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>Loading demand note live preview...</span>
            </div>
          ) : (
            <>
              {/* PAGE 1: DEMAND NOTE */}
              {(activePageView === 'all' || activePageView === 'page1') && (
                <div
                  ref={page1Ref}
                  className="invoice-page-sheet"
                  style={{
                    width: '100%',
                    maxWidth: '820px',
                    backgroundColor: '#ffffff',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px -2px rgba(0, 0, 0, 0.08)',
                    padding: 'clamp(1rem, 3vw, 2.25rem)',
                    fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                    color: '#1e293b',
                    boxSizing: 'border-box',
                  }}
                >
                  {/* Top Decorative Brand Bar */}
                  {!isLetterheadMode && (
                    <div style={{ height: '5px', backgroundColor: primaryColor, borderRadius: '4px 4px 0 0', marginBottom: '1.25rem' }} />
                  )}

                  {/* Header */}
                  {isLetterheadMode ? (
                    <div
                      style={{
                        minHeight: `${topMarginMm}mm`,
                        border: '2px dashed #f97316',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(249, 115, 22, 0.05)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1rem',
                        marginBottom: '1rem',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Printer size={16} /> PRE-PRINTED COMPANY LETTERHEAD RESERVED SPACE ({topMarginMm} mm)
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                      <div>
                        <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>
                          {headerCfg.company_name || (curCode === 'AED' ? 'PMS Engineering & Contracting LLC' : 'PMS Engineering & Infrastructure Ltd.')}
                        </h1>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b', lineHeight: 1.4 }}>
                          {headerCfg.address || (curCode === 'AED' ? 'Level 14, Business Bay Tower, P.O. Box 48512, Dubai, UAE' : 'Corporate Towers, 24 Wallstreet Commercial Hub, Pune - 411014')}
                        </p>
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#475569', fontWeight: 500 }}>
                          {headerCfg.tax_id_label || (curCode === 'AED' ? 'TRN' : 'GSTIN')}: <strong>{headerCfg.tax_id_value || (curCode === 'AED' ? '100234567800003' : '27AABCP1234F1Z9')}</strong>
                        </p>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: primaryColor, letterSpacing: '0.5px' }}>
                          {isReceiptDemand ? 'PAYMENT DEMAND NOTE / RECEIPT' : (hasSurvey ? 'DISCIPLINE WORK DEMAND NOTE\n(WITH SITE SURVEY)' : 'DISCIPLINE WORK DEMAND NOTE')}
                        </h2>
                        <div style={{ marginTop: '0.35rem', fontSize: '0.8rem', color: '#64748b' }}>
                          <div>Demand No: <strong style={{ color: '#0f172a' }}>{demand.demand_number || 'N/A'}</strong></div>
                          <div>Date: <strong>{demand.created_at ? String(demand.created_at).split('T')[0] : 'N/A'}</strong></div>
                          <div style={{ marginTop: '0.25rem' }}>
                            Status: <span style={{ textTransform: 'uppercase', fontWeight: 700, fontSize: '0.72rem', padding: '0.12rem 0.4rem', borderRadius: '4px', backgroundColor: '#fef3c7', color: '#92400e' }}>{demand.status || 'draft'}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.85rem 0' }} />

                  {/* Customer & Project Box */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                    <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Customer / Allottee Information
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                        {demand.customer_name || customer.customer_name || 'Client Name'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                        {demand.customer_address || customer.customer_address || 'Address'}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.2rem' }}>
                        {demand.customer_email || customer.customer_email || ''} {demand.customer_phone ? `• ${demand.customer_phone}` : ''}
                      </div>
                    </div>

                    <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Project & Property Unit Details
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                        {demand.project_name || 'Project Name'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                        Project Code: <strong>{demand.project_code || 'PRJ-001'}</strong>
                      </div>
                      {demand.unit_number && (
                        <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: '0.2rem' }}>
                          Unit: <strong>{demand.unit_number}</strong> (Floor: {demand.floor_number || '-'})
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Items Table */}
                  {items && items.length > 0 && (
                    <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginBottom: '1.25rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                      <table style={{ width: '100%', minWidth: '540px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                        <thead>
                          <tr style={{ backgroundColor: primaryColor, color: '#ffffff', textAlign: 'left' }}>
                            <th style={{ padding: '0.6rem 0.7rem', width: '5%' }}>#</th>
                            <th style={{ padding: '0.6rem 0.7rem', width: '50%' }}>Milestone / Scope Description</th>
                            <th style={{ padding: '0.6rem 0.7rem', width: '15%', textAlign: 'center' }}>Qty</th>
                            <th style={{ padding: '0.6rem 0.7rem', width: '15%', textAlign: 'right' }}>Rate ({curSymbol})</th>
                            <th style={{ padding: '0.6rem 0.7rem', width: '15%', textAlign: 'right' }}>Amount ({curSymbol})</th>
                          </tr>
                        </thead>
                        <tbody>
                          {items.map((it: any, idx: number) => (
                            <tr key={it.item_id || idx} style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                              <td style={{ padding: '0.6rem 0.7rem', color: '#64748b' }}>{idx + 1}</td>
                              <td style={{ padding: '0.6rem 0.7rem', fontWeight: 600 }}>{it.item_name || it.description}</td>
                              <td style={{ padding: '0.6rem 0.7rem', textAlign: 'center' }}>{Number(it.approved_quantity || 1).toFixed(2)} {it.unit || ''}</td>
                              <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right' }}>{Number(it.approved_rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                              <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right', fontWeight: 700 }}>{Number(it.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* Financial Breakdown & Totals Box */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.25rem' }}>
                    <div style={{ width: '320px', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1', padding: '0.85rem', fontSize: '0.8rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', color: '#475569' }}>
                        <span>Basic Value:</span>
                        <strong style={{ color: '#0f172a' }}>{formatCurr(demand.basic_value)}</strong>
                      </div>
                      {Number(demand.discount_amount || 0) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', color: '#16a34a' }}>
                          <span>Discount:</span>
                          <strong>- {formatCurr(demand.discount_amount)}</strong>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.25rem 0', color: '#475569' }}>
                        <span>Total Tax Amount:</span>
                        <strong>{formatCurr(demand.total_tax_amount || demand.gst_tax_amount)}</strong>
                      </div>
                      <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.45rem 0' }} />
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.7rem', backgroundColor: primaryColor, color: '#ffffff', borderRadius: '6px', fontWeight: 700 }}>
                        <span>GRAND TOTAL DUE:</span>
                        <span>{formatCurr(demand.grand_total)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Signatory Footer */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '1.5rem', borderTop: '1px solid #e2e8f0', marginTop: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                    <div style={{ fontSize: '0.74rem', color: '#64748b', maxWidth: '350px' }}>
                      Certified project milestone execution. Payments are requested within the agreed terms.
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ width: '150px', borderBottom: '1px solid #94a3b8', marginBottom: '0.35rem' }} />
                      <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>Authorized Signature</div>
                    </div>
                  </div>
                </div>
              )}

              {/* PAGE 2: PHOTOGRAPHIC SITE SURVEY */}
              {hasSurvey && (activePageView === 'all' || activePageView === 'page2') && (
                <div
                  ref={page2Ref}
                  className="invoice-page-sheet"
                  style={{
                    width: '100%',
                    maxWidth: '820px',
                    backgroundColor: '#ffffff',
                    borderRadius: '8px',
                    boxShadow: '0 4px 12px -2px rgba(0, 0, 0, 0.08)',
                    padding: 'clamp(1rem, 3vw, 2.25rem)',
                    fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
                    color: '#1e293b',
                    boxSizing: 'border-box',
                  }}
                >
                  <div style={{ height: '5px', backgroundColor: primaryColor, borderRadius: '4px 4px 0 0', marginBottom: '1.25rem' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem' }}>
                    <div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.2rem 0.5rem', backgroundColor: accentColor, color: primaryColor, borderRadius: '6px', fontWeight: 700, fontSize: '0.72rem', marginBottom: '0.35rem' }}>
                        <FileCheck size={13} /> SITE INSPECTION & EXECUTION VERIFICATION
                      </div>
                      <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>Photographic Survey Report</h2>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                        Report Ref: <strong>{matchingSurvey?.report_number || matchingSurvey?.survey_code || 'SSR-001'}</strong>
                      </p>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginTop: '1rem' }}>
                    {surveyPhotos.length > 0 ? (
                      surveyPhotos.map((photo: any, pIdx: number) => (
                        <div key={pIdx} style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
                          <div style={{ height: '180px', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {photo.file_path ? (
                              <img src={photo.file_path} alt={photo.caption || 'Site Photo'} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <Camera size={28} color="#94a3b8" />
                            )}
                          </div>
                          <div style={{ padding: '0.5rem 0.75rem', fontSize: '0.75rem', fontWeight: 600, color: '#334155', backgroundColor: '#ffffff' }}>
                            #{pIdx + 1}: {photo.caption || photo.photo_name || 'Physical inspection milestone photo'}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8', fontStyle: 'italic', gridColumn: 'span 2' }}>
                        [Inspection photos verified on physical site audit. Attached in survey records.]
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

