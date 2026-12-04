import React, { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../../services/api';
import { X, Printer, Download, RefreshCw, CheckCircle, ShieldCheck, CreditCard, Building2, User } from 'lucide-react';
import { downloadWithAuth } from '../../utils/authenticatedDownload';

interface ReceiptLivePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  receiptId: number;
  templateId?: number;
}

export const ReceiptLivePreviewModal: React.FC<ReceiptLivePreviewModalProps> = ({
  isOpen,
  onClose,
  receiptId,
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

  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (viewportRef.current) {
      viewportRef.current.scrollTop = 0;
    }
  }, [isOpen, receiptId]);

  useEffect(() => {
    if (!isOpen || !receiptId) return;

    const fetchPreviewAndTemplates = async () => {
      setLoading(true);
      try {
        const [prevRes, tmplRes] = await Promise.all([
          apiRequest(`/invoice-templates/preview-receipt/${receiptId}${selectedTemplateId ? `?template_id=${selectedTemplateId}` : ''}`),
          apiRequest('/invoice-templates?document_type=receipt&is_active=true'),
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
          const list = tmplRes.data || [];
          setTemplates(list);
          if (!selectedTemplateId && list.length === 1 && list[0]?.template_id) {
            setSelectedTemplateId(Number(list[0].template_id));
          }
        }
      } catch (err) {
        console.error('Failed to load receipt live preview:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPreviewAndTemplates();
  }, [isOpen, receiptId, selectedTemplateId]);

  if (!isOpen) return null;

  const receipt = data?.receipt || {};
  const template = data?.template || {};
  const settledInvoices = data?.settled_invoices || [];
  const headerCfg = template.header_config || {};

  const primaryColor = template.primary_color || '#047857';
  const secondaryColor = template.secondary_color || '#3b82f6';
  const accentColor = template.accent_color || '#eff6ff';
  const designStyle = template.design_style || 'classic';

  const rawSymbol = receipt.currency_symbol || (receipt.currency_code === 'AED' ? 'AED' : '₹');
  const currencySymbol = rawSymbol === '₹' ? 'Rs.' : rawSymbol;
  const curCode = (receipt.currency_code || (currencySymbol === 'AED' ? 'AED' : 'INR')).toUpperCase();

  const totalAmount = Number(receipt.total_amount_received || 0);
  const avComponent = Number(receipt.amount_towards_av ?? totalAmount);
  const gstComponent = Number(receipt.amount_towards_gst || 0);

  const formatCurr = (val: any): string => {
    const n = Number(val) || 0;
    return `${currencySymbol} ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      const qs = selectedTemplateId ? `?template_id=${selectedTemplateId}` : '';
      await downloadWithAuth(
        `/invoices/receipt-vouchers/${receiptId}/pdf${qs}`,
        { filename: `Receipt-${receipt.receipt_number || receiptId}.pdf` }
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
                backgroundColor: 'rgba(5, 150, 105, 0.15)',
                color: '#059669',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.74rem',
              }}
            >
              CUSTOMER RECEIPT VOUCHER
            </span>

            <div style={{ fontWeight: 800, fontSize: '0.98rem', color: 'var(--text-primary, #0f172a)' }}>
              {receipt.receipt_number || `RCP-${receiptId}`}
            </div>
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
                title="Switch Active Receipt Voucher Template"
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
              <Download size={13} /> {downloading ? 'Downloading...' : 'PDF Voucher'}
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

        {/* Viewport Canvas */}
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
          }}
        >
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '300px', gap: '0.75rem' }}>
              <RefreshCw size={28} className="animate-spin" color="#059669" />
              <span style={{ fontSize: '0.85rem', color: '#64748b', fontWeight: 600 }}>Loading receipt voucher live preview...</span>
            </div>
          ) : (
            <div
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
              {/* Header Accent Band */}
              {!isLetterheadMode && (
                <div style={{ height: '5px', backgroundColor: primaryColor, borderRadius: '4px 4px 0 0', marginBottom: '1.25rem' }} />
              )}

              {/* Company & Title Header */}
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
                      {headerCfg.company_name || 'PMS Engineering & Construction'}
                    </h1>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748b', lineHeight: 1.4 }}>
                      {headerCfg.address || 'Corporate Towers, 24 Wallstreet Commercial Hub'}
                    </p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#475569', fontWeight: 500 }}>
                      {headerCfg.tax_id_label || (curCode === 'AED' ? 'TRN' : 'GSTIN')}: <strong>{headerCfg.tax_id_value || '100234567800003'}</strong>
                    </p>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 900, color: primaryColor, letterSpacing: '0.5px' }}>
                      RECEIPT VOUCHER
                    </h2>
                    <div style={{ marginTop: '0.35rem', fontSize: '0.8rem', color: '#64748b' }}>
                      <div>Voucher No: <strong style={{ color: '#0f172a' }}>{receipt.receipt_number || 'RCP-001'}</strong></div>
                      <div>Receipt Date: <strong>{receipt.receipt_date ? String(receipt.receipt_date).split('T')[0] : 'N/A'}</strong></div>
                      <div style={{ marginTop: '0.25rem' }}>
                        Status: <span style={{ textTransform: 'uppercase', fontWeight: 700, fontSize: '0.72rem', padding: '0.12rem 0.4rem', borderRadius: '4px', backgroundColor: '#dcfce7', color: '#15803d' }}>{receipt.clearance_status || 'realised'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0', margin: '0.85rem 0' }} />

              {/* Customer & Payment Instrument Boxes */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem', marginBottom: '1.25rem' }}>
                <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                    Received From (Client Details)
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                    {receipt.customer_name || 'Valued Customer'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
                    {receipt.customer_address || 'Address'}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#334155', marginTop: '0.2rem' }}>
                    Unit / Allocation: <strong>{receipt.allocation_name || receipt.allocation_code || receipt.unit_number || '-'}</strong>
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '0.2rem' }}>
                    Project: <strong>{receipt.project_name || 'Project'}</strong>
                  </div>
                </div>

                <div style={{ padding: '0.75rem 0.9rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                    Payment Instrument Details
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#334155', lineHeight: 1.6 }}>
                    <div>Payment Mode: <strong style={{ textTransform: 'uppercase' }}>{receipt.payment_mode || 'BANK TRANSFER'}</strong></div>
                    <div>Instrument Ref / UTR: <strong>{receipt.instrument_reference || 'DIRECT'}</strong></div>
                    <div>Drawee Bank: <strong>{receipt.bank_name || '-'}</strong></div>
                    <div>Clearance: <strong style={{ color: '#059669', textTransform: 'uppercase' }}>{receipt.clearance_status || 'Realised'}</strong></div>
                  </div>
                </div>
              </div>

              {/* Settlement Component Breakdown Table */}
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', marginBottom: '1.25rem', border: '1px solid #e2e8f0', borderRadius: '6px' }}>
                <table style={{ width: '100%', minWidth: '500px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: primaryColor, color: '#ffffff', textAlign: 'left' }}>
                      <th style={{ padding: '0.6rem 0.7rem', width: '8%' }}>#</th>
                      <th style={{ padding: '0.6rem 0.7rem', width: '52%' }}>Settlement Component Description</th>
                      <th style={{ padding: '0.6rem 0.7rem', width: '20%', textAlign: 'right' }}>Allocation %</th>
                      <th style={{ padding: '0.6rem 0.7rem', width: '20%', textAlign: 'right' }}>Received Amount ({currencySymbol})</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '0.6rem 0.7rem', color: '#64748b' }}>1</td>
                      <td style={{ padding: '0.6rem 0.7rem', fontWeight: 600 }}>Amount Credited Towards Contract / Agreement Base</td>
                      <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right' }}>{totalAmount > 0 ? ((avComponent / totalAmount) * 100).toFixed(2) : '100.00'}%</td>
                      <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right', fontWeight: 700 }}>{formatCurr(avComponent)}</td>
                    </tr>
                    {gstComponent > 0 && (
                      <tr style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
                        <td style={{ padding: '0.6rem 0.7rem', color: '#64748b' }}>2</td>
                        <td style={{ padding: '0.6rem 0.7rem', fontWeight: 600 }}>Amount Credited Towards Tax / VAT Output Liability</td>
                        <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right' }}>{totalAmount > 0 ? ((gstComponent / totalAmount) * 100).toFixed(2) : '0.00'}%</td>
                        <td style={{ padding: '0.6rem 0.7rem', textAlign: 'right', fontWeight: 700 }}>{formatCurr(gstComponent)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Words & Total Box */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ padding: '0.85rem', backgroundColor: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.78rem' }}>
                  <div style={{ fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.35rem' }}>
                    Total Received in Words
                  </div>
                  <div style={{ fontStyle: 'italic', fontWeight: 700, color: '#0f172a' }}>
                    {receipt.amount_in_words || `${curCode} ${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} Only`}
                  </div>
                </div>

                <div style={{ padding: '1rem', backgroundColor: primaryColor, color: '#ffffff', borderRadius: '8px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, opacity: 0.9, textTransform: 'uppercase' }}>TOTAL AMOUNT RECEIVED</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 900, marginTop: '0.2rem' }}>{formatCurr(totalAmount)}</div>
                </div>
              </div>

              {/* Invoices Settled List if applicable */}
              {settledInvoices.length > 0 && (
                <div style={{ marginBottom: '1.25rem' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: primaryColor, textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                    Invoices Settled Against this Receipt Voucher:
                  </div>
                  <div style={{ border: '1px solid #e2e8f0', borderRadius: '6px', overflow: 'hidden' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', color: '#475569', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '0.45rem 0.65rem' }}>Invoice #</th>
                          <th style={{ padding: '0.45rem 0.65rem' }}>Invoice Date</th>
                          <th style={{ padding: '0.45rem 0.65rem', textAlign: 'right' }}>Total Invoice</th>
                          <th style={{ padding: '0.45rem 0.65rem', textAlign: 'right' }}>Settled Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {settledInvoices.map((inv: any, iIdx: number) => (
                          <tr key={iIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '0.45rem 0.65rem', fontWeight: 700, color: '#2563eb' }}>{inv.invoice_number}</td>
                            <td style={{ padding: '0.45rem 0.65rem' }}>{inv.invoice_date ? String(inv.invoice_date).split('T')[0] : 'N/A'}</td>
                            <td style={{ padding: '0.45rem 0.65rem', textAlign: 'right' }}>{formatCurr(inv.total_amount)}</td>
                            <td style={{ padding: '0.45rem 0.65rem', textAlign: 'right', fontWeight: 700, color: '#16a34a' }}>{formatCurr(inv.allocated_amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Signatory & Confirmation Box */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: '1.25rem', borderTop: '1px solid #e2e8f0', marginTop: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ fontSize: '0.72rem', color: '#64748b', maxWidth: '380px' }}>
                  Official acknowledgment of customer payment. Cheques / drafts subject to final bank realisation.
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ width: '160px', borderBottom: '1px solid #94a3b8', marginBottom: '0.35rem' }} />
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>
                    {receipt.authorised_signatory_name ? `${receipt.authorised_signatory_name} (Accounts)` : 'Authorized Accounts Officer'}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

