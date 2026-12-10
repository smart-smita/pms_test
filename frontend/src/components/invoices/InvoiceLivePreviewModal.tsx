import React, { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../../services/api';
import { X, Printer, Download, AlertTriangle, RefreshCw, Camera, FileCheck, MapPin, Calendar, User, FileText } from 'lucide-react';
import { downloadWithAuth } from '../../utils/authenticatedDownload';

interface InvoiceLivePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceId: number;
  templateId?: number;
}

export const InvoiceLivePreviewModal: React.FC<InvoiceLivePreviewModalProps> = ({
  isOpen,
  onClose,
  invoiceId,
  templateId: initialTemplateId,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | undefined>(initialTemplateId);
  const [downloading, setDownloading] = useState<boolean>(false);

  // Letterhead Stationery Print Controls
  const [isLetterheadMode, setIsLetterheadMode] = useState<boolean>(false);
  const [topMarginMm, setTopMarginMm] = useState<number>(45);
  const [isHideFooter, setIsHideFooter] = useState<boolean>(false);
  const [bottomMarginMm, setBottomMarginMm] = useState<number>(30);

  // Page Navigation & Scroll State
  const [activePageView, setActivePageView] = useState<'all' | 'page1' | 'page2'>('all');
  const page1Ref = useRef<HTMLDivElement>(null);
  const page2Ref = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  // Auto-scroll viewport to top whenever modal opens or page view changes
  useEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [isOpen, invoiceId, activePageView]);

  useEffect(() => {
    if (!isOpen || !invoiceId) return;

    const fetchPreviewAndTemplates = async () => {
      setLoading(true);
      try {
        const [prevRes, tmplRes] = await Promise.all([
          apiRequest(`/invoice-templates/preview/${invoiceId}${selectedTemplateId ? `?template_id=${selectedTemplateId}` : ''}`),
          apiRequest('/invoice-templates?is_active=true'),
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
          if (tmpl?.footer_config?.show_footer === false) {
            setIsHideFooter(true);
            if (tmpl.footer_config.letterhead_bottom_margin_mm) {
              setBottomMarginMm(Number(tmpl.footer_config.letterhead_bottom_margin_mm));
            }
          }
          // Reset viewport scroll to top
          if (viewportRef.current) {
            viewportRef.current.scrollTop = 0;
          }
        }
        if (tmplRes.success) {
          setTemplates(tmplRes.data || []);
        }
      } catch (err) {
        console.error('Failed to load invoice live preview:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPreviewAndTemplates();
  }, [isOpen, invoiceId, selectedTemplateId]);

  if (!isOpen) return null;

  const invoice = data?.invoice || {};
  const customer = data?.customer || {};
  const template = data?.template || {};
  const items = data?.filtered_items || invoice.items || [];
  const matchingSurvey = data?.matching_survey || null;
  const headerCfg = template.header_config || {};
  const custCfg = template.customer_config || {};
  const paymentCfg = template.payment_config || {};
  const footerCfg = template.footer_config || {};

  const primaryColor = template.primary_color || '#1e3a8a';
  const secondaryColor = template.secondary_color || '#3b82f6';
  const accentColor = template.accent_color || '#eff6ff';
  const designStyle = template.design_style || 'classic';

  const rawSymbol = invoice.currency_symbol || customer.currency_symbol || '₹';
  const currencySymbol = rawSymbol === '₹' ? 'Rs.' : rawSymbol;
  const isAedOrVat = currencySymbol === 'AED' || invoice.tax_type === 'VAT' || (invoice.tax_name || '').toUpperCase().includes('VAT');

  // Parse Survey Photos
  let surveyPhotos: any[] = [];
  if (matchingSurvey?.photos) {
    try {
      surveyPhotos = typeof matchingSurvey.photos === 'string' ? JSON.parse(matchingSurvey.photos) : matchingSurvey.photos;
    } catch (e) {
      surveyPhotos = [];
    }
  }

  const handlePrint = () => {
    const el = document.querySelector('.invoice-print-sheet') || document.querySelector('[data-invoice-print]');
    if (!el) {
      window.print();
      return;
    }
    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) {
      window.print();
      return;
    }
    win.document.write(`<!DOCTYPE html><html><head><title>Invoice Print</title><style>@page{size:A4;margin:10mm;}body{font-family:Inter,Arial,sans-serif;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}.no-print{display:none!important;}</style></head><body>${el.outerHTML}</body></html>`);
    win.document.close();
    win.focus();
    setTimeout(() => { win.print(); win.close(); }, 300);
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const qParams = new URLSearchParams();
      if (selectedTemplateId) qParams.set('template_id', String(selectedTemplateId));
      if (isLetterheadMode) {
        qParams.set('letterhead', '1');
        qParams.set('top_margin', String(topMarginMm));
      }
      if (isHideFooter) {
        qParams.set('hide_footer', '1');
        qParams.set('bottom_margin', String(bottomMarginMm));
      }
      const queryString = qParams.toString() ? `?${qParams.toString()}` : '';

      await downloadWithAuth(
        `/invoices/${invoiceId}/pdf${queryString}`,
        { filename: `Invoice-${invoice.invoice_number || invoiceId}.pdf` }
      );
    } catch (e) {
      console.error('PDF download error:', e);
      alert('Failed to download invoice PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const scrollToPage = (ref: React.RefObject<HTMLDivElement>) => {
    if (ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      className="invoice-live-preview-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(0.25rem, 1.5vw, 1rem)',
        overflowY: 'auto',
      }}
      onClick={onClose}
    >
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          body, html {
            background: #ffffff !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          body * {
            visibility: hidden !important;
          }
          .invoice-live-preview-backdrop {
            position: static !important;
            background: transparent !important;
            padding: 0 !important;
            margin: 0 !important;
            display: block !important;
            overflow: visible !important;
            inset: auto !important;
          }
          .invoice-live-preview-card {
            position: static !important;
            box-shadow: none !important;
            border: none !important;
            max-height: none !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            background: transparent !important;
          }
          .no-print, .no-print * {
            display: none !important;
          }
          .invoice-page-sheet, .invoice-page-sheet * {
            visibility: visible !important;
          }
          .invoice-page-sheet {
            position: relative !important;
            width: 100% !important;
            max-width: 100% !important;
            min-height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: #ffffff !important;
            color: #000000 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            page-break-after: always !important;
            break-after: page !important;
          }
          .invoice-page-sheet:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .avoid-break-inside {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
          .letterhead-spacer-box {
            border: none !important;
            background: transparent !important;
            color: transparent !important;
            visibility: hidden !important;
            min-height: ${topMarginMm}mm !important;
            height: ${topMarginMm}mm !important;
            margin: 0 !important;
            padding: 0 !important;
          }
          .stationery-footer-spacer-box {
            border: none !important;
            background: transparent !important;
            color: transparent !important;
            visibility: hidden !important;
            min-height: ${bottomMarginMm}mm !important;
            height: ${bottomMarginMm}mm !important;
            margin: 0 !important;
            padding: 0 !important;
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
          {/* Left Title, Status & Page Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <span
              style={{
                display: 'inline-flex',
                padding: '0.3rem 0.6rem',
                backgroundColor: 'rgba(79, 70, 229, 0.15)',
                color: '#6366f1',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.74rem',
              }}
            >
              Live Invoice Preview
            </span>
            <span style={{ fontWeight: 800, color: 'var(--text-primary, #0f172a)', fontSize: '0.94rem' }}>
              {invoice.invoice_number || `Invoice #${invoiceId}`}
            </span>
            <span
              style={{
                textTransform: 'uppercase',
                fontWeight: 700,
                fontSize: '0.68rem',
                padding: '0.12rem 0.45rem',
                borderRadius: '4px',
                backgroundColor: invoice.status === 'paid' ? '#dcfce7' : '#fef3c7',
                color: invoice.status === 'paid' ? '#166534' : '#92400e',
              }}
            >
              {invoice.status || 'draft'}
            </span>

            {/* Prominent Page Switcher Tabs */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', backgroundColor: '#e2e8f0', padding: '0.2rem', borderRadius: '8px', marginLeft: '0.35rem' }}>
              <button
                type="button"
                onClick={() => { setActivePageView('page1'); if (viewportRef.current) viewportRef.current.scrollTop = 0; }}
                style={{
                  padding: '0.25rem 0.65rem',
                  fontSize: '0.74rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: activePageView === 'page1' ? '#ffffff' : 'transparent',
                  color: activePageView === 'page1' ? '#1e3a8a' : '#64748b',
                  fontWeight: activePageView === 'page1' ? 700 : 500,
                  boxShadow: activePageView === 'page1' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  transition: 'all 0.15s ease',
                }}
                title="View Page 1: Tax Invoice"
              >
                <FileText size={13} color={activePageView === 'page1' ? '#1e3a8a' : 'currentColor'} /> Page 1: Tax Invoice
              </button>
              {matchingSurvey && (
                <button
                  type="button"
                  onClick={() => { setActivePageView('page2'); if (viewportRef.current) viewportRef.current.scrollTop = 0; }}
                  style={{
                    padding: '0.25rem 0.65rem',
                    fontSize: '0.74rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: activePageView === 'page2' ? '#ffffff' : 'transparent',
                    color: activePageView === 'page2' ? '#1d4ed8' : '#64748b',
                    fontWeight: activePageView === 'page2' ? 700 : 500,
                    boxShadow: activePageView === 'page2' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    transition: 'all 0.15s ease',
                  }}
                  title="View Page 2: Site Survey Photographic Report"
                >
                  <Camera size={13} color={activePageView === 'page2' ? '#1d4ed8' : 'currentColor'} /> Page 2: Site Survey
                </button>
              )}
              {matchingSurvey && (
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
                    boxShadow: activePageView === 'all' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                  title="View All Pages (Continuous Sheet View)"
                >
                  All Pages (2)
                </button>
              )}
            </div>
          </div>

          {/* Right Controls: Template Selector, Print, PDF, Close */}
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
                title="Switch Active Invoice Layout"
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
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.38rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-card, #ffffff)',
                color: 'var(--text-primary, #334155)',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              title="Print document or letterhead stationery"
            >
              <Printer size={14} /> Print
            </button>

            <button
              onClick={handleDownloadPdf}
              disabled={downloading}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.38rem 0.85rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: downloading ? 'not-allowed' : 'pointer',
              }}
              title="Download official multi-page PDF"
            >
              <Download size={14} /> {downloading ? 'Downloading...' : 'PDF'}
            </button>

            <button
              onClick={onClose}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '0.4rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'transparent',
                color: 'var(--text-secondary, #64748b)',
                cursor: 'pointer',
              }}
              title="Close Preview"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Quick Letterhead & Stationery Print Mode Toolbar */}
        <div
          className="no-print"
          style={{
            padding: '0.5rem 1.25rem',
            backgroundColor: isLetterheadMode ? 'rgba(234, 88, 12, 0.08)' : 'var(--bg-card, #ffffff)',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.65rem',
            fontSize: '0.78rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 600, color: isLetterheadMode ? '#c2410c' : 'var(--text-primary, #334155)' }}>
              <input
                type="checkbox"
                checked={isLetterheadMode}
                onChange={(e) => setIsLetterheadMode(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#ea580c' }}
              />
              Pre-printed Letterhead Paper (Hide Company Header)
            </label>

            {isLetterheadMode && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <span style={{ color: '#9a3412', fontWeight: 600 }}>Top Margin:</span>
                <input
                  type="number"
                  min={10}
                  max={150}
                  value={topMarginMm}
                  onChange={(e) => setTopMarginMm(Number(e.target.value))}
                  style={{ width: '55px', padding: '0.2rem 0.35rem', borderRadius: '4px', border: '1px solid #cbd5e1', textAlign: 'center', fontSize: '0.78rem', fontWeight: 700 }}
                />
                <span style={{ color: '#9a3412' }}>mm</span>
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', fontWeight: 600, color: isHideFooter ? '#c2410c' : 'var(--text-primary, #334155)' }}>
              <input
                type="checkbox"
                checked={isHideFooter}
                onChange={(e) => setIsHideFooter(e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#ea580c' }}
              />
              Hide Footer Terms & Signatures
            </label>

            {isHideFooter && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <span style={{ color: '#9a3412', fontWeight: 600 }}>Bottom Margin:</span>
                <input
                  type="number"
                  min={10}
                  max={120}
                  value={bottomMarginMm}
                  onChange={(e) => setBottomMarginMm(Number(e.target.value))}
                  style={{ width: '55px', padding: '0.2rem 0.35rem', borderRadius: '4px', border: '1px solid #cbd5e1', textAlign: 'center', fontSize: '0.78rem', fontWeight: 700 }}
                />
                <span style={{ color: '#9a3412' }}>mm</span>
              </div>
            )}
          </div>

          <div style={{ fontSize: '0.72rem', color: isLetterheadMode ? '#9a3412' : 'var(--text-secondary, #64748b)' }}>
            {isLetterheadMode ? '⚡ Letterhead Stationery Mode: Header omitted. Prints middle details only.' : '✓ Full Digital Mode: Standard header & footer will be printed.'}
          </div>
        </div>

        {/* Fallback Warning Notice if no template configured for country */}
        {!loading && data && !data.has_configured_template && (
          <div
            className="no-print"
            style={{
              padding: '0.55rem 1.25rem',
              backgroundColor: '#fffbeb',
              borderBottom: '1px solid #fef3c7',
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem',
              fontSize: '0.8rem',
              color: '#b45309',
            }}
          >
            <AlertTriangle size={15} color="#d97706" style={{ flexShrink: 0 }} />
            <span>
              <strong>Configuration Notice:</strong> No active template configured for country{' '}
              <strong>{customer.country_name || customer.country_code || 'Unknown'}</strong>. Showing standard fallback template.
            </span>
          </div>
        )}

        {/* Scrollable Viewport Containing All PDF Pages */}
        <div
          ref={viewportRef}
          className="no-scrollbar"
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 'clamp(0.5rem, 1.5vw, 1.5rem)',
            backgroundColor: 'var(--bg-primary, #f1f5f9)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '1.5rem',
            scrollBehavior: 'smooth',
          }}
        >
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '3rem', color: 'var(--text-secondary, #64748b)' }}>
              <RefreshCw size={20} className="animate-spin" /> Loading invoice layout preview...
            </div>
          ) : (
            <>
              {/* ── PAGE 1: TAX INVOICE ─────────────────────────────────────── */}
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
                  {/* Page 1 Header Indicator Badge */}
                  <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', background: '#f1f5f9', padding: '0.15rem 0.55rem', borderRadius: '4px' }}>
                      Page 1 {matchingSurvey ? 'of 2 (Tax Invoice)' : 'of 1 (Tax Invoice)'}
                    </span>
                  </div>
                  {/* Top Accent Band (Hidden on Letterhead Mode) */}
                  {!isLetterheadMode && (
                    <div style={{ height: '5px', backgroundColor: primaryColor, borderRadius: '4px 4px 0 0', marginBottom: '1.25rem' }} />
                  )}

                  {/* Header: Company & Title OR Letterhead Reserved Space */}
                  {isLetterheadMode ? (
                    <div>
                      <div
                        className="letterhead-spacer-box"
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
                          boxSizing: 'border-box',
                        }}
                      >
                        <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          <Printer size={16} /> PRE-PRINTED COMPANY LETTERHEAD RESERVED SPACE ({topMarginMm} mm)
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#9a3412', marginTop: '0.2rem' }}>
                          Digital company header is hidden. Middle invoice details start below this reserved margin directly on your company stationery.
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.8rem', backgroundColor: '#f1f5f9', borderRadius: '6px', marginBottom: '1rem', fontSize: '0.82rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div>
                          <span style={{ fontSize: '0.95rem', fontWeight: 900, color: primaryColor, textTransform: 'uppercase' }}>
                            {headerCfg.invoice_title || 'TAX INVOICE'}
                          </span>
                          <span style={{ marginLeft: '0.65rem', fontWeight: 700, color: '#0f172a' }}>
                            #{invoice.invoice_number}
                          </span>
                        </div>
                        <div style={{ display: 'flex', gap: '0.75rem', color: '#64748b', fontSize: '0.76rem', flexWrap: 'wrap' }}>
                          <span>Date: <strong>{invoice.invoice_date ? String(invoice.invoice_date).split('T')[0] : 'N/A'}</strong></span>
                          <span>Due: <strong style={{ color: '#ef4444' }}>{invoice.due_date ? String(invoice.due_date).split('T')[0] : 'Net 30 Days'}</strong></span>
                          <span style={{ textTransform: 'uppercase', fontWeight: 700, color: '#166534' }}>{invoice.status || 'draft'}</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
                      <div>
                        <h1 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>
                          {headerCfg.company_name || 'PMS Construction & Infrastructure Ltd.'}
                        </h1>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b', lineHeight: 1.4 }}>
                          {headerCfg.address || 'Sector 62, Noida, Uttar Pradesh, India'}
                        </p>
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#475569', fontWeight: 500 }}>
                          {headerCfg.tax_id_label || 'GSTIN'}: <strong>{headerCfg.tax_id_value || '09AAACP1234D1Z8'}</strong>
                          {headerCfg.pan_number ? ` | PAN: ${headerCfg.pan_number}` : ''}
                        </p>
                      </div>

                      <div style={{ textAlign: 'right' }}>
                        <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800, color: primaryColor, letterSpacing: '0.5px' }}>
                          {headerCfg.invoice_title || 'TAX INVOICE'}
                        </h2>
                        <div style={{ marginTop: '0.35rem', fontSize: '0.8rem', color: '#64748b' }}>
                          <div>Invoice No: <strong style={{ color: '#0f172a' }}>{invoice.invoice_number}</strong></div>
                          <div>Date: <strong>{invoice.invoice_date ? String(invoice.invoice_date).split('T')[0] : 'N/A'}</strong></div>
                          <div>Due Date: <strong>{invoice.due_date ? String(invoice.due_date).split('T')[0] : 'Net 30 Days'}</strong></div>
                          <div style={{ marginTop: '0.25rem' }}>
                            Status:{' '}
                            <span
                              style={{
                                textTransform: 'uppercase',
                                fontWeight: 700,
                                fontSize: '0.72rem',
                                padding: '0.12rem 0.4rem',
                                borderRadius: '4px',
                                backgroundColor: invoice.status === 'paid' ? '#dcfce7' : '#fef3c7',
                                color: invoice.status === 'paid' ? '#166534' : '#92400e',
                              }}
                            >
                              {invoice.status || 'draft'}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.85rem 0' }} />

                  {/* Two Column Meta: Customer Details & Project Details */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                    {/* Customer Details Box */}
                    <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Billed To (Customer Details)
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                        {invoice.customer_name || customer.customer_name || customer.name || 'Client Name'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                        {invoice.customer_address || customer.address || customer.billing_address || 'Billing Address'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: '0.2rem' }}>
                        {custCfg.tax_id_label || (isAedOrVat ? 'TRN' : 'GSTIN')}:{' '}
                        <strong>{customer.tax_number || customer.gst_number || invoice.customer_gstin || 'N/A'}</strong>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.2rem' }}>
                        {invoice.customer_email || customer.email || ''} {invoice.customer_phone ? `• ${invoice.customer_phone}` : ''}
                      </div>
                    </div>

                    {/* Project Details Box */}
                    <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Project & Contract Details
                      </div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                        {invoice.project_name || 'Project Name'}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                        Project Code: <strong>{invoice.project_code || 'PRJ-001'}</strong>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: '0.2rem' }}>
                        Quotation Ref: <strong>{invoice.quotation_code || '-'}</strong>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.2rem' }}>
                        Billing Schedule: Schedule #{invoice.schedule_id || 1} • {invoice.billing_month || 'Current Period'}
                      </div>
                    </div>
                  </div>

                  {/* Items Table */}
                  <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginBottom: '1.25rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                    <table style={{ width: '100%', minWidth: '540px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: primaryColor, color: '#ffffff', textAlign: 'left' }}>
                          <th style={{ padding: '0.6rem 0.7rem', width: '5%', borderRadius: '4px 0 0 0' }}>#</th>
                          <th style={{ padding: '0.6rem 0.7rem', width: '50%' }}>Description of Work / Supply</th>
                          <th style={{ padding: '0.6rem 0.7rem', width: '15%', textAlign: 'center' }}>Qty / Hours</th>
                          <th style={{ padding: '0.6rem 0.7rem', width: '15%', textAlign: 'right' }}>Rate ({currencySymbol})</th>
                          <th style={{ padding: '0.6rem 0.7rem', width: '15%', textAlign: 'right', borderRadius: '0 4px 0 0' }}>Amount ({currencySymbol})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ padding: '1rem', textAlign: 'center', color: '#94a3b8' }}>
                              No specific line items recorded. Consolidated under project execution milestone.
                            </td>
                          </tr>
                        ) : (
                          items.map((item: any, idx: number) => {
                            const qty = Number(item.quantity || 1);
                            const rate = Number(item.rate || item.unit_price || item.amount || 0);
                            const amt = Number(item.amount || qty * rate);
                            return (
                              <tr
                                key={idx}
                                style={{
                                  borderBottom: '1px solid #f1f5f9',
                                  backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                                }}
                              >
                                <td style={{ padding: '0.6rem 0.7rem', color: '#64748b' }}>{idx + 1}</td>
                                <td style={{ padding: '0.6rem 0.7rem', fontWeight: 600, color: '#1e293b' }}>
                                  {item.description || item.wbs_name || item.task_name || 'Project Work'}
                                  {item.item_type && (
                                    <span
                                      style={{
                                        marginLeft: '0.45rem',
                                        fontSize: '0.66rem',
                                        fontWeight: 700,
                                        textTransform: 'uppercase',
                                        padding: '0.1rem 0.35rem',
                                        borderRadius: '4px',
                                        backgroundColor: item.item_type === 'labour' ? '#e0e7ff' : (item.item_type === 'material' ? '#fef3c7' : '#dcfce7'),
                                        color: item.item_type === 'labour' ? '#4338ca' : (item.item_type === 'material' ? '#b45309' : '#15803d'),
                                      }}
                                    >
                                      {item.item_type}
                                    </span>
                                  )}
                                </td>
                                <td style={{ padding: '0.6rem 0.7rem', textAlign: 'center', color: '#475569' }}>
                                  {qty} {item.unit || ''}
                                </td>
                                <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right', color: '#475569' }}>
                                  {rate.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right', fontWeight: 700, color: '#0f172a' }}>
                                  {amt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Calculation & Bank Details Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                    {/* Left: Bank Details & Terms */}
                    <div style={{ padding: '0.85rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                      <div style={{ fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                        Payment & Bank Remittance Details
                      </div>
                      <div style={{ color: '#334155', lineHeight: 1.5 }}>
                        <div>Bank Name: <strong>{paymentCfg.bank_name || 'HDFC Bank Ltd'}</strong></div>
                        <div>Account Name: <strong>{paymentCfg.account_name || headerCfg.company_name || 'PMS Construction Ltd'}</strong></div>
                        <div>Account No: <strong>{paymentCfg.account_number || '50200012345678'}</strong></div>
                        {paymentCfg.ifsc_code && <div>IFSC Code: <strong>{paymentCfg.ifsc_code}</strong></div>}
                        {paymentCfg.iban && <div>IBAN: <strong>{paymentCfg.iban}</strong></div>}
                        {paymentCfg.swift_code && <div>SWIFT / BIC: <strong>{paymentCfg.swift_code}</strong></div>}
                        <div style={{ marginTop: '0.35rem', color: '#64748b' }}>
                          Payment Terms: {paymentCfg.payment_terms || 'Net 30 Days.'}
                        </div>
                      </div>
                    </div>

                    {/* Right: Calculations */}
                    <div style={{ padding: '0.85rem', backgroundColor: '#ffffff', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2rem 0', color: '#475569' }}>
                        <span>Taxable Subtotal:</span>
                        <strong style={{ color: '#0f172a' }}>
                          {currencySymbol} {Number(invoice.subtotal_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </div>

                      {Number(invoice.cgst_amount || 0) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2rem 0', color: '#475569' }}>
                          <span>CGST:</span>
                          <strong>{currencySymbol} {Number(invoice.cgst_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                        </div>
                      )}
                      {Number(invoice.sgst_amount || 0) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2rem 0', color: '#475569' }}>
                          <span>SGST:</span>
                          <strong>{currencySymbol} {Number(invoice.sgst_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                        </div>
                      )}
                      {Number(invoice.igst_amount || 0) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2rem 0', color: '#475569' }}>
                          <span>IGST:</span>
                          <strong>{currencySymbol} {Number(invoice.igst_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                        </div>
                      )}
                      {Number(invoice.tax_amount || 0) > 0 && !invoice.cgst_amount && !invoice.igst_amount && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.2rem 0', color: '#475569' }}>
                          <span>Tax ({invoice.tax_name || 'Applicable Tax'}):</span>
                          <strong>{currencySymbol} {Number(invoice.tax_amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                        </div>
                      )}

                      <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.45rem 0' }} />

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          padding: '0.45rem 0.7rem',
                          backgroundColor: primaryColor,
                          color: '#ffffff',
                          borderRadius: '6px',
                          fontWeight: 700,
                          fontSize: '0.9rem',
                        }}
                      >
                        <span>Grand Total:</span>
                        <span>{currencySymbol} {Number(invoice.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Section OR Pre-printed Stationery Footer Reserved Space */}
                  {isHideFooter ? (
                    <div
                      className="stationery-footer-spacer-box"
                      style={{
                        minHeight: `${bottomMarginMm}mm`,
                        border: '2px dashed #f97316',
                        borderRadius: '8px',
                        backgroundColor: 'rgba(249, 115, 22, 0.05)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: '1rem',
                        textAlign: 'center',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#c2410c', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <Printer size={15} /> PRE-PRINTED STATIONERY FOOTER RESERVED SPACE ({bottomMarginMm} mm)
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#9a3412', marginTop: '0.2rem' }}>
                        Terms and signatures omitted. Blank space reserved for company letterhead stationery paper.
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        padding: '0.75rem 0.9rem',
                        backgroundColor: '#f8fafc',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                      }}
                    >
                      <div style={{ maxWidth: '65%', minWidth: '220px', fontSize: '0.74rem', color: '#64748b', lineHeight: 1.4 }}>
                        <strong>Terms & Conditions:</strong>
                        <p style={{ margin: '0.2rem 0 0' }}>
                          {footerCfg.terms_and_conditions || '1. Valid computer-generated tax invoice. 2. Subject to local jurisdiction.'}
                        </p>
                        <p style={{ margin: '0.3rem 0 0', fontWeight: 600, color: '#4338ca' }}>
                          {footerCfg.thank_you_message || 'Thank you for your business!'}
                        </p>
                      </div>

                      <div style={{ textAlign: 'right', fontSize: '0.76rem', minWidth: '150px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {footerCfg.signatory_label || `For ${headerCfg.company_name || 'PMS Construction Ltd'}`}
                        </div>
                        <div style={{ marginTop: '1.75rem', borderTop: '1px solid #cbd5e1', paddingTop: '0.3rem', color: '#64748b' }}>
                          Authorized Signatory
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ── PAGE 2: ATTACHED PHOTOGRAPHIC SITE SURVEY REPORT ──────── */}
              {matchingSurvey && (activePageView === 'all' || activePageView === 'page2') && (
                <>
                  {activePageView === 'all' && (
                    <div
                      className="no-print"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        width: '100%',
                        maxWidth: '820px',
                        margin: '0.5rem 0',
                      }}
                    >
                      <div style={{ flex: 1, height: '1px', backgroundColor: '#cbd5e1' }} />
                      <span style={{ fontSize: '0.75rem', fontWeight: 800, color: primaryColor, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Camera size={14} color="#2563eb" /> Page 2: Attached Photographic Site Survey Report
                      </span>
                      <div style={{ flex: 1, height: '1px', backgroundColor: '#cbd5e1' }} />
                    </div>
                  )}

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
                    {/* Page 2 Header Indicator Badge */}
                    <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.5rem' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1d4ed8', background: '#eff6ff', padding: '0.15rem 0.55rem', borderRadius: '4px' }}>
                        Page 2 of 2 (Site Inspection & Photos)
                      </span>
                    </div>

                    {/* Survey Sheet Top Band */}
                    <div style={{ height: '5px', backgroundColor: '#2563eb', borderRadius: '4px 4px 0 0', marginBottom: '1.25rem' }} />

                    {/* Survey Sheet Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.85rem' }}>
                      <div>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.2rem 0.5rem', backgroundColor: '#eff6ff', color: '#1d4ed8', borderRadius: '6px', fontWeight: 700, fontSize: '0.72rem', marginBottom: '0.35rem' }}>
                          <FileCheck size={13} /> SITE INSPECTION & EXECUTION VERIFICATION
                        </div>
                        <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a' }}>
                          Photographic Survey Report
                        </h2>
                        <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                          Report Ref: <strong>{matchingSurvey.report_number || matchingSurvey.survey_code || `SSR-${matchingSurvey.survey_id}`}</strong>
                        </p>
                      </div>

                      <div style={{ textAlign: 'right', fontSize: '0.78rem', color: '#64748b' }}>
                        <div>Survey Date: <strong style={{ color: '#0f172a' }}>{matchingSurvey.survey_date ? String(matchingSurvey.survey_date).split('T')[0] : 'N/A'}</strong></div>
                        <div style={{ marginTop: '0.15rem' }}>Surveyor: <strong>{matchingSurvey.surveyor_name || 'Chief Quality Engineer'}</strong></div>
                        <div style={{ marginTop: '0.25rem' }}>
                          Status:{' '}
                          <span
                            style={{
                              textTransform: 'uppercase',
                              fontWeight: 700,
                              fontSize: '0.7rem',
                              padding: '0.12rem 0.4rem',
                              borderRadius: '4px',
                              backgroundColor: '#dcfce7',
                              color: '#15803d',
                            }}
                          >
                            {matchingSurvey.status || 'Verified'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.85rem 0' }} />

                    {/* Project & Inspection Metadata */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                      <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                        <div style={{ fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <MapPin size={13} /> Location & Contract
                        </div>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{invoice.project_name}</div>
                        <div style={{ color: '#64748b', marginTop: '0.15rem' }}>Client: {customer.customer_name || invoice.customer_name}</div>
                        <div style={{ color: '#334155', marginTop: '0.15rem' }}>Contract / Quotation: {invoice.quotation_code || '-'}</div>
                      </div>

                      <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                        <div style={{ fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                          <User size={13} /> Verification Scope
                        </div>
                        <div style={{ color: '#334155', lineHeight: 1.4 }}>
                          {matchingSurvey.notes || matchingSurvey.survey_scope || 'Turnkey civil and finishing milestones verified on physical site inspection against engineering specifications.'}
                        </div>
                      </div>
                    </div>

                    {/* Photographic Evidence Gallery */}
                    <div style={{ marginBottom: '1.25rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0f172a', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Camera size={14} color="#2563eb" /> Certified Photographic Evidence ({surveyPhotos.length > 0 ? surveyPhotos.length : 2} Photos)
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
                        {surveyPhotos.length > 0 ? (
                          surveyPhotos.map((photo: any, pIdx: number) => (
                            <div key={pIdx} className="avoid-break-inside" style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#f8fafc' }}>
                              <div style={{ height: '160px', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                                {photo.file_path || photo.photo_url ? (
                                  <img
                                    src={photo.file_path || photo.photo_url}
                                    alt={photo.caption || photo.photo_name || `Site Photo ${pIdx + 1}`}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    onError={(e: any) => {
                                      e.target.style.display = 'none';
                                    }}
                                  />
                                ) : (
                                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', color: '#94a3b8' }}>
                                    <Camera size={28} />
                                    <span style={{ fontSize: '0.72rem' }}>Verified Site Photo #{pIdx + 1}</span>
                                  </div>
                                )}
                              </div>
                              <div style={{ padding: '0.55rem 0.75rem', fontSize: '0.74rem' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>{photo.photo_name || `Inspection Point #${pIdx + 1}`}</div>
                                <div style={{ color: '#64748b', marginTop: '0.15rem' }}>{photo.caption || 'Work progress verified and approved'}</div>
                              </div>
                            </div>
                          ))
                        ) : (
                          <>
                            <div className="avoid-break-inside" style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#f8fafc' }}>
                              <div style={{ height: '150px', backgroundColor: '#e0f2fe', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', color: '#0369a1' }}>
                                <Camera size={30} />
                                <span style={{ fontSize: '0.74rem', fontWeight: 600 }}>Pre-Milestone Structural Alignment</span>
                              </div>
                              <div style={{ padding: '0.55rem 0.75rem', fontSize: '0.74rem' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>Site Photo #1: Structural Alignment</div>
                                <div style={{ color: '#64748b', marginTop: '0.15rem' }}>Level checks and masonry verified against shop drawings</div>
                              </div>
                            </div>
                            <div className="avoid-break-inside" style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#f8fafc' }}>
                              <div style={{ height: '150px', backgroundColor: '#dcfce7', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', color: '#15803d' }}>
                                <Camera size={30} />
                                <span style={{ fontSize: '0.74rem', fontWeight: 600 }}>Milestone Completion Verification</span>
                              </div>
                              <div style={{ padding: '0.55rem 0.75rem', fontSize: '0.74rem' }}>
                                <div style={{ fontWeight: 700, color: '#0f172a' }}>Site Photo #2: Completion Inspection</div>
                                <div style={{ color: '#64748b', marginTop: '0.15rem' }}>Finishing quality signed off by supervising engineer</div>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Surveyor Signatory Block */}
                    <div
                      className="avoid-break-inside"
                      style={{
                        padding: '0.75rem 0.9rem',
                        backgroundColor: '#f8fafc',
                        borderRadius: '8px',
                        border: '1px solid #e2e8f0',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-end',
                        flexWrap: 'wrap',
                        gap: '0.75rem',
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', color: '#64748b', maxWidth: '60%' }}>
                        <strong>Engineer Verification Certification:</strong>
                        <p style={{ margin: '0.2rem 0 0' }}>
                          I hereby certify that the physical work detailed above was inspected on site and conforms to certified quality standards and milestones.
                        </p>
                      </div>

                      <div style={{ textAlign: 'right', fontSize: '0.76rem', minWidth: '150px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {matchingSurvey.surveyor_name || 'Chief Quality Engineer'}
                        </div>
                        <div style={{ marginTop: '1.75rem', borderTop: '1px solid #cbd5e1', paddingTop: '0.3rem', color: '#64748b' }}>
                          Lead Surveyor & Quality Auditor
                        </div>
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* Informative notice if user chose Page 2 but no survey is linked */}
              {!matchingSurvey && activePageView === 'page2' && (
                <div
                  style={{
                    padding: '3rem 2rem',
                    textAlign: 'center',
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    boxShadow: '0 4px 12px -2px rgba(0, 0, 0, 0.08)',
                    maxWidth: '560px',
                    width: '100%',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  <Camera size={38} color="#94a3b8" style={{ margin: '0 auto 0.85rem' }} />
                  <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#0f172a' }}>
                    No Photographic Survey Linked
                  </div>
                  <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '0.4rem 0 1.25rem', lineHeight: 1.5 }}>
                    This milestone invoice is billed directly against project scope without a linked photographic survey report.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActivePageView('page1')}
                    style={{
                      padding: '0.45rem 1.1rem',
                      background: '#4f46e5',
                      color: '#ffffff',
                      borderRadius: '8px',
                      border: 'none',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    Switch to Page 1: Tax Invoice
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
