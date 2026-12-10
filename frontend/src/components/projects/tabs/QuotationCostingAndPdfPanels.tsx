import React, { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../../../services/api';
import { downloadWithAuth } from '../../../utils/authenticatedDownload';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { Modal } from '../../common/Modal';
import { showSuccess, showError } from '../../../utils/toast';
import { useAuth } from '../../../context/AuthContext';
import { Download, FileText, RefreshCw, TrendingUp, Wallet, Camera, Search, Receipt } from 'lucide-react';

interface Props {
  quotationId: number;
  projectId: number;
  currencySymbol: string;
  section: 'overview' | 'costing' | 'surveys' | 'demands' | 'invoices' | 'receipts' | 'history';
  disciplines?: any[];
  onSelectSubSection: (sec: any) => void;
  onSelectWorkspaceTab: (tab: string) => void;
}

export const QuotationCostingAndPdfPanels: React.FC<Props> = ({
  quotationId,
  currencySymbol,
  section,
  disciplines = [],
  onSelectSubSection,
  onSelectWorkspaceTab,
}) => {
  const { hasPermission } = useAuth();
  const canCreateVendorInvoice = hasPermission('vendor_invoice.create') || hasPermission('quotations', 'update');
  const canRecordVendorPayment = hasPermission('vendor_payment.record') || hasPermission('quotations', 'update');
  const [finData, setFinData] = useState<any>(null);
  const [labourPnl, setLabourPnl] = useState<any>(null);
  const [vendorBilling, setVendorBilling] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [pdfLoading, setPdfLoading] = useState(false);

  // Slab Invoice Generation Modal State (with Invoice & Survey Templates)
  const [genInvoiceSlab, setGenInvoiceSlab] = useState<any>(null);
  const [invoiceTemplates, setInvoiceTemplates] = useState<any[]>([]);
  const [surveyTemplates, setSurveyTemplates] = useState<any[]>([]);
  const [invForm, setInvForm] = useState({
    invoice_date: new Date().toISOString().slice(0, 10),
    due_date: '',
    tax_percentage: '',
    invoice_template_id: '',
    survey_template_id: '',
    notes: '',
  });
  const [generatingInv, setGeneratingInv] = useState(false);

  // Vendor Invoice PDF Format Preview & Download Modal State
  const [previewInv, setPreviewInv] = useState<any>(null);
  const [previewTplId, setPreviewTplId] = useState<string>('');
  const [previewSrvTplId, setPreviewSrvTplId] = useState<string>('');
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string>('');
  const [previewPdfLoading, setPreviewPdfLoading] = useState(false);

  // Record Vendor Payment & Generate Receipt Modal State
  const [payInvoiceTarget, setPayInvoiceTarget] = useState<{ invoice: any; slab: any } | null>(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    tax_percentage: '5',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'Bank Transfer',
    reference_number: '',
    template_id: '',
    remarks: '',
  });
  const [paying, setPaying] = useState(false);

  // Slab Payment History Modal & Table Filters
  const [historySlab, setHistorySlab] = useState<any>(null);
  const [slabSearch, setSlabSearch] = useState('');
  const [slabStatusFilter, setSlabStatusFilter] = useState('all');
  const [slabPage, setSlabPage] = useState(1);
  const PAGE_SIZE = 10;

  const fmt = (v: any) =>
    `${currencySymbol} ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const loadFinancials = async () => {
    setLoading(true);
    try {
      const [finRes, vbRes, pnlRes] = await Promise.all([
        apiRequest<any>(`/quotations/${quotationId}/workspace-financials`),
        apiRequest<any>(`/quotations/${quotationId}/vendor-slabs`),
        apiRequest<any>(`/reports/labour-contractor-pnl?quotation_id=${quotationId}`),
      ]);
      if (finRes.success && finRes.data) setFinData(finRes.data);
      if (vbRes.success && vbRes.data) setVendorBilling(vbRes.data);
      if (pnlRes.success && pnlRes.data) setLabourPnl(pnlRes.data);
    } finally {
      setLoading(false);
    }
  };

  const loadInlinePdf = async () => {
    setPdfLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('access_token') || '';
      const baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';
      const resp = await fetch(`${baseUrl}/quotations/${quotationId}/pdf`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        setPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      }
    } catch {
      // fallback to download button
    } finally {
      setPdfLoading(false);
    }
  };

  useEffect(() => {
    loadFinancials();
    setSlabPage(1);
  }, [quotationId]);

  const loadTemplatesIfNeeded = async () => {
    if (invoiceTemplates.length === 0) {
      apiRequest<any[]>('/invoice-templates').then((r) => {
        if (r.success && Array.isArray(r.data)) setInvoiceTemplates(r.data);
      }).catch(() => {});
    }
    if (surveyTemplates.length === 0) {
      apiRequest<any[]>('/site-survey-templates').then((r) => {
        if (r.success && Array.isArray(r.data)) setSurveyTemplates(r.data);
      }).catch(() => {});
    }
  };

  const loadVendorInvoicePreviewPdf = async (vendorInvoiceId: number, tplId?: string, srvTplId?: string) => {
    setPreviewPdfLoading(true);
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('access_token') || '';
      const baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';
      const qs = new URLSearchParams();
      if (tplId) qs.set('template_id', tplId);
      if (srvTplId) qs.set('survey_template_id', srvTplId);
      const qStr = qs.toString() ? `?${qs.toString()}` : '';
      const resp = await fetch(`${baseUrl}/quotations/vendor-invoices/${vendorInvoiceId}/pdf${qStr}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        setPreviewPdfUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      }
    } finally {
      setPreviewPdfLoading(false);
    }
  };

  useEffect(() => {
    if (section === 'overview') {
      loadInlinePdf();
    }
    if (section === 'invoices' || section === 'receipts') {
      loadTemplatesIfNeeded();
    }
  }, [quotationId, section]);

  const slabs: any[] = vendorBilling?.slabs || finData?.vendor_slabs || [];
  const vendorPayments: any[] = vendorBilling?.vendor_payments || finData?.vendor_payments || [];
  const vendorSummary: any = vendorBilling?.summary || finData?.vendor_summary || {};

  const filteredSlabs = useMemo(() => {
    const q = slabSearch.trim().toLowerCase();
    return slabs.filter((sl) => {
      const matchSearch =
        !q ||
        String(sl.slab_name || '').toLowerCase().includes(q) ||
        String(sl.invoice?.invoice_number || '').toLowerCase().includes(q);
      const matchStatus = slabStatusFilter === 'all' || sl.status === slabStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [slabs, slabSearch, slabStatusFilter]);

  const totalSlabPages = Math.max(1, Math.ceil(filteredSlabs.length / PAGE_SIZE));
  const pagedSlabs = filteredSlabs.slice((slabPage - 1) * PAGE_SIZE, slabPage * PAGE_SIZE);

  if (loading && !finData && !vendorBilling) {
    return <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading quotation workspace data...</div>;
  }

  const q = finData?.quotation || vendorBilling?.quotation || {};
  const s = finData?.summary || {};
  const vpnl = finData?.vendor_pnl || {};
  const cpnl = finData?.consolidated_project_pnl || {};
  const vrecon = finData?.vendor_reconciliation || {};
  const surveys = finData?.surveys || [];
  const pos = finData?.purchase_orders || [];

  const handleExportSlabsCsv = () => {
    const headers = ['Slab #', 'Milestone', 'Percentage', 'Slab Amount', 'Invoice #', 'Invoiced', 'Paid', 'Outstanding', 'Status'];
    const rows = filteredSlabs.map((sl) => [
      sl.slab_number,
      `"${String(sl.slab_name || '').replace(/"/g, '""')}"`,
      `${sl.percentage}%`,
      sl.slab_amount,
      sl.invoice?.invoice_number || '-',
      sl.invoiced_amount,
      sl.paid_amount,
      sl.outstanding_amount,
      sl.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Vendor-Slabs-${q.quotation_code || quotationId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // ── 1. OVERVIEW & INLINE QUOTATION PDF ────────────────────────────────────
  if (section === 'overview') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.9rem' }}>
          <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Quotation #</div><div style={{ fontWeight: 700 }}>{q.quotation_code}</div></div>
          <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Module / Type</div><div style={{ fontWeight: 700, textTransform: 'capitalize' }}>{q.quotation_type || 'discipline'} {q.is_extra ? '(Extra)' : ''}</div></div>
          <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Vendor / Contractor</div><div style={{ fontWeight: 700 }}>{vendorBilling?.quotation?.vendor_name || q.customer_name || 'Vendor'}</div></div>
          <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Base / Discount / Tax</div><div style={{ fontWeight: 600, fontSize: '0.8rem' }}>{fmt(s.quotation_amount)} / -{fmt(s.discount_amount)} / +{fmt(s.tax_amount)}</div></div>
          <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Grand Total</div><div style={{ fontWeight: 800, color: '#4f46e5' }}>{fmt(s.grand_total)}</div></div>
          <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Status</div><Badge variant={q.status === 'approved' ? 'success' : 'info'}>{q.status || 'draft'}</Badge></div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
          <div style={{ padding: '0.7rem 1rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <strong style={{ fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <FileText size={15} color="#4f46e5" /> Quotation PDF Format Preview ({q.quotation_code})
            </strong>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <Button variant="secondary" onClick={loadInlinePdf}><RefreshCw size={13} /> Refresh PDF</Button>
              <Button variant="primary" onClick={() => downloadWithAuth(`/quotations/${quotationId}/pdf`, { filename: `Quotation-${q.quotation_code || quotationId}.pdf` })}>
                <Download size={13} /> Download PDF
              </Button>
            </div>
          </div>
          {pdfLoading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Rendering Quotation PDF...</div>
          ) : pdfUrl ? (
            <iframe title="Quotation PDF Preview" src={pdfUrl} style={{ width: '100%', height: '640px', border: 'none', background: '#f8fafc' }} />
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              Click "Download PDF" or "Refresh PDF" to view the formatted quotation document.
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── 5. EXACT VENDOR-SIDE PROFIT & LOSS & COSTING REPORT (PLAN VS ACTUAL) ──
  if (section === 'costing') {
    const grossProfit = Number(vpnl.gross_profit ?? s.gross_profit_loss ?? 0);
    const marginPct = Number(vpnl.profit_margin_percent ?? s.profit_margin_percent ?? 0);
    const isProfit = grossProfit >= 0;
    const projGrossProfit = Number(cpnl.gross_profit ?? 0);
    const projMarginPct = Number(cpnl.profit_margin_percent ?? 0);

    const totPlanHrs = disciplines.reduce((acc, d) => acc + Number(d.planned_hours || 0), 0);
    const totActHrs = disciplines.reduce((acc, d) => acc + Number(d.actual_hours || 0), 0);
    const totPlanCost = disciplines.reduce((acc, d) => acc + Number(d.planned_cost || d.amount || 0), 0);
    const totActCost = disciplines.reduce((acc, d) => acc + Number(d.actual_cost || 0), 0);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Discipline-Wise Plan vs Actual Hours & Costing Table */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
          <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <strong style={{ fontSize: '0.9rem' }}>Discipline-Wise Planned vs Actual Hours &amp; Costing ({q.quotation_code})</strong>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{disciplines.length} Discipline(s)</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'var(--bg-secondary)' }}>
                  <th style={{ padding: '0.55rem 0.75rem' }}>Discipline</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Tasks</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Progress</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Plan Hrs</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Actual Hrs</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Hrs Var.</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Plan / Quoted</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Actual Cost</th>
                  <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Cost Var.</th>
                </tr>
              </thead>
              <tbody>
                {disciplines.length === 0 ? (
                  <tr><td colSpan={9} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>No disciplines added to this quotation yet.</td></tr>
                ) : (
                  disciplines.map((d: any) => {
                    const pHrs = Number(d.planned_hours || 0);
                    const aHrs = Number(d.actual_hours || 0);
                    const hVar = pHrs - aHrs;
                    const pCost = Number(d.planned_cost || d.amount || 0);
                    const aCost = Number(d.actual_cost || 0);
                    const cVar = pCost - aCost;
                    return (
                      <tr key={d.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.55rem 0.75rem', fontWeight: 700 }}>{d.discipline_name}</td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>{(d.tasks || []).length}</td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>{Number(d.progress_percentage || 0).toFixed(0)}%</td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>{pHrs.toFixed(1)}h</td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>{aHrs.toFixed(1)}h</td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', fontWeight: 700, color: hVar >= 0 ? '#10b981' : '#ef4444' }}>
                          {hVar >= 0 ? '+' : ''}{hVar.toFixed(1)}h
                        </td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>{fmt(pCost)}</td>
                        <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>{fmt(aCost)}</td>
                        <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: cVar >= 0 ? '#10b981' : '#ef4444' }}>
                          {cVar >= 0 ? '+' : ''}{fmt(cVar)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {disciplines.length > 0 && (
                <tfoot>
                  <tr style={{ background: 'var(--bg-secondary)', fontWeight: 800, borderTop: '2px solid var(--border-color)' }}>
                    <td style={{ padding: '0.6rem 0.75rem' }}>Total</td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right' }}>{disciplines.reduce((acc, d) => acc + (d.tasks || []).length, 0)}</td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right' }}>—</td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right' }}>{totPlanHrs.toFixed(1)}h</td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right' }}>{totActHrs.toFixed(1)}h</td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right', color: totPlanHrs - totActHrs >= 0 ? '#10b981' : '#ef4444' }}>
                      {totPlanHrs - totActHrs >= 0 ? '+' : ''}{(totPlanHrs - totActHrs).toFixed(1)}h
                    </td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right' }}>{fmt(totPlanCost)}</td>
                    <td style={{ padding: '0.6rem 0.6rem', textAlign: 'right' }}>{fmt(totActCost)}</td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', color: totPlanCost - totActCost >= 0 ? '#10b981' : '#ef4444' }}>
                      {totPlanCost - totActCost >= 0 ? '+' : ''}{fmt(totPlanCost - totActCost)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        {/* Exact Vendor-Side Profit & Loss (Quotation-Wise & Consolidated) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.82rem' }}>
            <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#4f46e5', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem' }}>
              Vendor-Side Profit &amp; Loss ({q.quotation_code})
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Original Approved Quotation:</span><strong>{fmt(vpnl.original_approved_amount)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Extra Approved Quotation:</span><strong>{fmt(vpnl.extra_approved_amount)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span><strong>Total Approved Contract Value:</strong></span><strong style={{ color: '#4f46e5' }}>{fmt(vpnl.total_approved_contract_value ?? s.grand_total)}</strong></div>
            <hr style={{ borderColor: 'var(--border-color)', margin: '0.2rem 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Actual Labour &amp; Contractor Cost:</span><strong>{fmt(vpnl.actual_labour_and_contractor_cost ?? (Number(s.actual_labour_cost || 0) + Number(s.actual_contractor_cost || 0)))}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Actual Employee Timesheet Cost:</span><strong>{fmt(vpnl.actual_employee_cost ?? s.actual_employee_cost)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Actual Material Cost:</span><strong>{fmt(vpnl.actual_material_cost ?? s.actual_material_cost)}</strong></div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span><strong>Total Actual Execution Cost:</strong></span><strong style={{ color: '#f59e0b' }}>{fmt(vpnl.total_actual_execution_cost ?? s.total_direct_cost)}</strong></div>
            <hr style={{ borderColor: 'var(--border-color)', margin: '0.25rem 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.92rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}><TrendingUp size={15} /> <strong>{isProfit ? 'Gross Profit:' : 'Net Loss:'}</strong></span>
              <strong style={{ color: isProfit ? '#10b981' : '#ef4444' }}>{fmt(grossProfit)} ({marginPct.toFixed(2)}%)</strong>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Consolidated Project Vendor P&L */}
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.82rem' }}>
              <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#0ea5e9', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.35rem' }}>
                Consolidated Project Vendor P&amp;L
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Original Approved Quotations:</span><strong>{fmt(cpnl.original_approved_amount)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Extra Approved Quotations:</span><strong>{fmt(cpnl.extra_approved_amount)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total Project Contract Value:</span><strong>{fmt(cpnl.total_approved_contract_value)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total Project Actual Execution Cost:</span><strong style={{ color: '#f59e0b' }}>{fmt(cpnl.total_actual_execution_cost)}</strong></div>
              <hr style={{ borderColor: 'var(--border-color)', margin: '0.2rem 0' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                <span><strong>Consolidated {projGrossProfit >= 0 ? 'Profit' : 'Loss'}:</strong></span>
                <strong style={{ color: projGrossProfit >= 0 ? '#10b981' : '#ef4444' }}>{fmt(projGrossProfit)} ({projMarginPct.toFixed(2)}%)</strong>
              </div>
            </div>

            {/* Separate Vendor Payment Reconciliation (Does not affect Profit) */}
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.82rem' }}>
              <div style={{ fontWeight: 800, fontSize: '0.9rem', color: '#10b981', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.35rem' }}>
                Vendor Payment Reconciliation (Separate from P&amp;L)
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Approved Vendor Contract Value:</span><strong>{fmt(vrecon.approved_contract_value ?? s.grand_total)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Vendor Slab Invoices Generated:</span><strong>{fmt(vrecon.vendor_invoiced_amount)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Vendor Payments Recorded:</span><strong style={{ color: '#10b981' }}>{fmt(vrecon.vendor_payments_recorded)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Vendor Outstanding (On Invoices):</span><strong style={{ color: '#ef4444' }}>{fmt(vrecon.vendor_outstanding)}</strong></div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Unbilled Contract Value:</span><strong style={{ color: '#f59e0b' }}>{fmt(vrecon.unbilled_contract_value)}</strong></div>
            </div>
          </div>
        </div>

        {labourPnl && (
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <strong style={{ fontSize: '0.94rem' }}>Labour / Contractor Costing &amp; Profit/Loss Report</strong>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Approved Revenue vs Direct Labour &amp; Contractor Actual Cost (separate from Customer Receipts)
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.45rem' }}>
                <Button
                  variant="secondary"
                  onClick={() => {
                    const rows = labourPnl.breakdowns?.tasks || [];
                    const csv = [
                      ['Task', 'Discipline', 'Planned Cost', 'Actual Hours', 'Actual Cost'].join(','),
                      ...rows.map((t: any) => [JSON.stringify(t.task_name || ''), JSON.stringify(t.discipline_name || ''), t.planned_cost || 0, t.actual_hours || 0, t.actual_cost || 0].join(',')),
                    ].join('\n');
                    const blob = new Blob([csv], { type: 'text/csv' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `labour-pnl-${q.quotation_code || quotationId}.csv`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                >
                  <Download size={13} /> Export CSV
                </Button>
                <Button variant="secondary" onClick={() => window.print()}>
                  <FileText size={13} /> Print / PDF
                </Button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', fontSize: '0.8rem' }}>
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.75rem' }}>
                <div style={{ fontWeight: 700, marginBottom: '0.35rem', color: '#4f46e5' }}>Customer Side Reconciliation</div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Invoiced:</span><strong>{fmt(labourPnl.reconciliation?.customer?.invoiced)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Received:</span><strong style={{ color: '#10b981' }}>{fmt(labourPnl.reconciliation?.customer?.received)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Outstanding:</span><strong style={{ color: '#ef4444' }}>{fmt(labourPnl.reconciliation?.customer?.outstanding)}</strong></div>
              </div>
              <div style={{ background: 'var(--bg-secondary)', borderRadius: '8px', padding: '0.75rem' }}>
                <div style={{ fontWeight: 700, marginBottom: '0.35rem', color: '#f59e0b' }}>Labour / Contractor Reconciliation</div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Total Payable:</span><strong>{fmt(labourPnl.reconciliation?.labour_contractor?.payable)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Paid:</span><strong style={{ color: '#10b981' }}>{fmt(labourPnl.reconciliation?.labour_contractor?.paid)}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Outstanding:</span><strong style={{ color: '#ef4444' }}>{fmt(labourPnl.reconciliation?.labour_contractor?.outstanding)}</strong></div>
              </div>
            </div>

            {(labourPnl.breakdowns?.labourers?.length > 0 || labourPnl.breakdowns?.tasks?.length > 0) && (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.45rem 0.5rem' }}>Worker / Contractor</th>
                      <th style={{ padding: '0.45rem 0.5rem' }}>Type</th>
                      <th style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>Hours</th>
                      <th style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>Actual Cost</th>
                      <th style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>Paid</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(labourPnl.breakdowns?.labourers || []).map((l: any) => (
                      <tr key={l.labour_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.45rem 0.5rem', fontWeight: 600 }}>{l.labour_name}</td>
                        <td style={{ padding: '0.45rem 0.5rem' }}>{l.labour_type}</td>
                        <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>{Number(l.hours || 0).toFixed(1)}h</td>
                        <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right' }}>{fmt(l.actual_cost)}</td>
                        <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', color: '#10b981' }}>{fmt(l.paid_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {pos.length > 0 && (
          <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.9rem' }}>
            <div style={{ fontWeight: 700, fontSize: '0.86rem', marginBottom: '0.5rem' }}>Project Purchase Orders ({pos.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.78rem' }}>
              {pos.map((p: any) => (
                <div key={p.po_id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.35rem 0.5rem', background: 'var(--bg-secondary)', borderRadius: '6px' }}>
                  <span><strong>{p.po_number}</strong> • {p.vendor_name || 'Vendor'}</span>
                  <span>{fmt(p.total_amount)} • <Badge variant="info">{p.status}</Badge></span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── 6. VENDOR SLAB INVOICES & PAYMENT RECEIPTS (QUOTATION-WISE) ──────────
  if (section === 'invoices' || section === 'receipts') {
    const kpiCards = [
      { label: 'Approved Quotation', val: fmt(vendorSummary.approved_quotation_amount ?? s.grand_total), color: '#4f46e5' },
      { label: 'Total Slab Amount', val: fmt(vendorSummary.total_slab_amount), color: '#6366f1' },
      { label: 'Invoices Generated', val: `${vendorSummary.total_invoices_generated || 0} (${fmt(vendorSummary.total_invoiced_amount)})`, color: '#0ea5e9' },
      { label: 'Vendor Paid', val: fmt(vendorSummary.total_vendor_paid), color: '#10b981' },
      { label: 'Outstanding', val: fmt(vendorSummary.total_outstanding), color: '#ef4444' },
      { label: 'Slabs Status', val: `${vendorSummary.paid_slabs_count || 0} Paid · ${vendorSummary.partial_slabs_count || 0} Partial · ${vendorSummary.pending_slabs_count || 0} Pending`, color: 'var(--text-primary)' },
    ];

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {/* Summary KPI Strip */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: '0.65rem' }}>
          {kpiCards.map((k) => (
            <div key={k.label} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.75rem 0.85rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{k.label}</div>
              <div style={{ fontSize: '0.9rem', fontWeight: 800, color: k.color, marginTop: '0.2rem' }}>{k.val}</div>
            </div>
          ))}
        </div>

        {/* Slab-Wise Vendor Invoices Table */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <strong style={{ fontSize: '0.92rem' }}>Quotation Payment Slabs — Vendor Invoices &amp; Receipts ({q.quotation_code})</strong>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Vendor / Contractor: {vendorBilling?.quotation?.vendor_name || q.customer_name || 'Vendor'}</div>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: '0.55rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  className="form-input"
                  placeholder="Search slab or invoice..."
                  value={slabSearch}
                  onChange={(e) => { setSlabSearch(e.target.value); setSlabPage(1); }}
                  style={{ paddingLeft: '1.8rem', fontSize: '0.78rem', width: '185px' }}
                />
              </div>
              <select
                className="form-select"
                value={slabStatusFilter}
                onChange={(e) => { setSlabStatusFilter(e.target.value); setSlabPage(1); }}
                style={{ fontSize: '0.78rem', width: '135px' }}
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="partially_paid">Partially Paid</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
              </select>
              <Button variant="secondary" onClick={handleExportSlabsCsv}><Download size={13} /> Export CSV</Button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'var(--bg-secondary)' }}>
                  <th style={{ padding: '0.5rem 0.6rem' }}>Slab</th>
                  <th style={{ padding: '0.5rem 0.6rem' }}>Milestone</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>%</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>Slab Amount</th>
                  <th style={{ padding: '0.5rem 0.6rem' }}>Invoice #</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>Invoiced</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>Outstanding</th>
                  <th style={{ padding: '0.5rem 0.6rem' }}>Status</th>
                  <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedSlabs.length === 0 ? (
                  <tr><td colSpan={10} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>No payment slabs found for this quotation.</td></tr>
                ) : (
                  pagedSlabs.map((sl: any) => {
                    const inv = sl.invoice;
                    const badgeVar = sl.status === 'paid' ? 'success' : sl.status === 'partially_paid' ? 'warning' : sl.status === 'overdue' ? 'danger' : 'neutral';
                    return (
                      <tr key={sl.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.5rem 0.6rem', fontWeight: 700 }}>{sl.slab_number}</td>
                        <td style={{ padding: '0.5rem 0.6rem', fontWeight: 600 }}>{sl.slab_name}</td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>{Number(sl.percentage || 0).toFixed(2)}%</td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontWeight: 700 }}>{fmt(sl.slab_amount)}</td>
                        <td style={{ padding: '0.5rem 0.6rem' }}>{inv ? <strong>{inv.invoice_number}</strong> : <span style={{ color: 'var(--text-muted)' }}>—</span>}</td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>{fmt(sl.invoiced_amount)}</td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmt(sl.paid_amount)}</td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', color: sl.outstanding_amount > 0.01 ? '#ef4444' : 'var(--text-muted)', fontWeight: 700 }}>{fmt(sl.outstanding_amount)}</td>
                        <td style={{ padding: '0.5rem 0.6rem' }}><Badge variant={badgeVar}>{sl.status.replace('_', ' ')}</Badge></td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {!inv ? (
                              canCreateVendorInvoice ? (
                                <Button
                                  variant="primary"
                                  onClick={() => {
                                    setGenInvoiceSlab(sl);
                                    loadTemplatesIfNeeded();
                                    setInvForm({
                                      invoice_date: new Date().toISOString().slice(0, 10),
                                      due_date: sl.due_date || '',
                                      tax_percentage: '',
                                      invoice_template_id: invoiceTemplates[0]?.template_id ? String(invoiceTemplates[0].template_id) : '',
                                      survey_template_id: '',
                                      notes: '',
                                    });
                                  }}
                                >
                                  Generate Invoice
                                </Button>
                              ) : (
                                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>View only</span>
                              )
                            ) : (
                              <>
                                <Button
                                  variant="secondary"
                                  onClick={() => {
                                    loadTemplatesIfNeeded();
                                    const initTpl = inv.invoice_template_id ? String(inv.invoice_template_id) : '';
                                    const initSrv = inv.survey_template_id ? String(inv.survey_template_id) : '';
                                    setPreviewInv(inv);
                                    setPreviewTplId(initTpl);
                                    setPreviewSrvTplId(initSrv);
                                    loadVendorInvoicePreviewPdf(inv.vendor_invoice_id, initTpl, initSrv);
                                  }}
                                >
                                  <Download size={12} /> Invoice PDF
                                </Button>
                                {Number(inv.balance_amount || 0) > 0.01 && canRecordVendorPayment && (
                                  <Button
                                    variant="primary"
                                    onClick={() => {
                                      setPayInvoiceTarget({ invoice: inv, slab: sl });
                                      setPayForm({
                                        amount: String(Number(inv.balance_amount || 0).toFixed(2)),
                                        tax_percentage: String(inv.tax_percentage ?? 5),
                                        payment_date: new Date().toISOString().slice(0, 10),
                                        payment_mode: 'Bank Transfer',
                                        reference_number: '',
                                        template_id: invoiceTemplates[0] ? String(invoiceTemplates[0].template_id) : '',
                                        remarks: '',
                                      });
                                    }}
                                  >
                                    <Wallet size={12} /> Record Payment
                                  </Button>
                                )}
                                {sl.payments_count > 0 && (
                                  <Button variant="secondary" onClick={() => setHistorySlab(sl)}>
                                    <Receipt size={12} /> History ({sl.payments_count})
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {totalSlabPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem', alignItems: 'center', fontSize: '0.76rem' }}>
              <Button variant="secondary" disabled={slabPage <= 1} onClick={() => setSlabPage((p) => p - 1)}>Prev</Button>
              <span>Page {slabPage} of {totalSlabPages}</span>
              <Button variant="secondary" disabled={slabPage >= totalSlabPages} onClick={() => setSlabPage((p) => p + 1)}>Next</Button>
            </div>
          )}
        </div>

        {/* Vendor Payment Receipts History Table */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <strong style={{ fontSize: '0.9rem' }}>Vendor Payment Receipts History ({vendorPayments.length})</strong>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', minWidth: '760px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'var(--bg-secondary)' }}>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Receipt #</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Date</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Invoice #</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Slab</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Method</th>
                  <th style={{ padding: '0.45rem 0.6rem' }}>Reference</th>
                  <th style={{ padding: '0.45rem 0.6rem', textAlign: 'right' }}>Amount Paid</th>
                  <th style={{ padding: '0.45rem 0.6rem', textAlign: 'right' }}>Invoice Balance</th>
                  <th style={{ padding: '0.45rem 0.6rem', textAlign: 'right' }}>Receipt PDF</th>
                </tr>
              </thead>
              <tbody>
                {vendorPayments.length === 0 ? (
                  <tr><td colSpan={9} style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)' }}>No vendor payments recorded for this quotation yet.</td></tr>
                ) : (
                  vendorPayments.map((vp: any) => (
                    <tr key={vp.payment_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '0.45rem 0.6rem', fontWeight: 700 }}>{vp.receipt_number || `VRCP-${vp.payment_id}`}</td>
                      <td style={{ padding: '0.45rem 0.6rem' }}>{vp.payment_date ? String(vp.payment_date).slice(0, 10) : '-'}</td>
                      <td style={{ padding: '0.45rem 0.6rem', fontWeight: 600 }}>{vp.invoice_number}</td>
                      <td style={{ padding: '0.45rem 0.6rem' }}>{vp.slab_name || '-'}</td>
                      <td style={{ padding: '0.45rem 0.6rem' }}>{vp.payment_mode || 'Bank Transfer'}</td>
                      <td style={{ padding: '0.45rem 0.6rem' }}>{vp.reference_number || '-'}</td>
                      <td style={{ padding: '0.45rem 0.6rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmt(vp.amount)}</td>
                      <td style={{ padding: '0.45rem 0.6rem', textAlign: 'right' }}>{fmt(vp.invoice_balance)}</td>
                      <td style={{ padding: '0.45rem 0.6rem', textAlign: 'right' }}>
                        <Button
                          variant="secondary"
                          onClick={() => downloadWithAuth(`/quotations/vendor-payments/${vp.payment_id}/receipt-pdf`, { filename: `Vendor-Receipt-${vp.receipt_number || vp.payment_id}.pdf`, openInNewTab: true })}
                        >
                          <Download size={12} /> Receipt PDF
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Generate Vendor Slab Invoice Modal */}
        <Modal isOpen={!!genInvoiceSlab} onClose={() => setGenInvoiceSlab(null)} title={`Generate Vendor Invoice — ${genInvoiceSlab?.slab_name || ''}`} size="sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!genInvoiceSlab) return;
              setGeneratingInv(true);
              try {
                const res = await apiRequest(`/quotations/${quotationId}/slabs/${genInvoiceSlab.id}/vendor-invoice`, {
                  method: 'POST',
                  body: JSON.stringify({
                    invoice_date: invForm.invoice_date,
                    due_date: invForm.due_date || null,
                    tax_percentage: invForm.tax_percentage !== '' ? Number(invForm.tax_percentage) : null,
                    invoice_template_id: invForm.invoice_template_id ? Number(invForm.invoice_template_id) : null,
                    survey_template_id: invForm.survey_template_id ? Number(invForm.survey_template_id) : null,
                    notes: invForm.notes || null,
                  }),
                });
                if (res.success) {
                  showSuccess('Vendor slab invoice generated');
                  setGenInvoiceSlab(null);
                  await loadFinancials();
                } else {
                  showError(res.message || 'Failed to generate invoice');
                }
              } finally {
                setGeneratingInv(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
          >
            <div style={{ fontSize: '0.8rem', background: 'var(--bg-secondary)', padding: '0.6rem 0.75rem', borderRadius: '6px' }}>
              <div><strong>Milestone:</strong> {genInvoiceSlab?.slab_name} ({genInvoiceSlab?.percentage}%)</div>
              <div><strong>Slab Amount:</strong> {fmt(genInvoiceSlab?.slab_amount)}</div>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Invoice Date *</label>
              <input className="form-input" type="date" required value={invForm.invoice_date} onChange={(e) => setInvForm({ ...invForm, invoice_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Due Date</label>
              <input className="form-input" type="date" value={invForm.due_date} onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Tax % (Optional Override)</label>
              <input className="form-input" type="number" step="0.01" min="0" max="100" placeholder="Uses quotation tax ratio if blank" value={invForm.tax_percentage} onChange={(e) => setInvForm({ ...invForm, tax_percentage: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Invoice Template Format</label>
              <select className="form-select" value={invForm.invoice_template_id} onChange={(e) => setInvForm({ ...invForm, invoice_template_id: e.target.value })}>
                <option value="">-- Default Invoice Format --</option>
                {invoiceTemplates.map((t: any) => (
                  <option key={t.template_id} value={String(t.template_id)}>{t.template_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Site Survey Template (Optional)</label>
              <select className="form-select" value={invForm.survey_template_id} onChange={(e) => setInvForm({ ...invForm, survey_template_id: e.target.value })}>
                <option value="">-- None / No Survey Template --</option>
                {surveyTemplates.map((st: any) => (
                  <option key={st.template_id} value={String(st.template_id)}>{st.template_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Notes</label>
              <input className="form-input" value={invForm.notes} onChange={(e) => setInvForm({ ...invForm, notes: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button type="button" variant="secondary" onClick={() => setGenInvoiceSlab(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={generatingInv}>{generatingInv ? 'Generating...' : 'Generate Invoice'}</Button>
            </div>
          </form>
        </Modal>

        {/* Record Vendor Payment & Generate Receipt Modal */}
        <Modal isOpen={!!payInvoiceTarget} onClose={() => setPayInvoiceTarget(null)} title={`Record Vendor Payment — ${payInvoiceTarget?.invoice?.invoice_number || ''}`} size="sm">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!payInvoiceTarget) return;
              setPaying(true);
              try {
                const res = await apiRequest(`/quotations/vendor-invoices/${payInvoiceTarget.invoice.vendor_invoice_id}/payments`, {
                  method: 'POST',
                  body: JSON.stringify({
                    amount: Number(payForm.amount),
                    payment_date: payForm.payment_date,
                    payment_mode: payForm.payment_mode,
                    reference_number: payForm.reference_number || null,
                    remarks: payForm.remarks || null,
                  }),
                });
                if (res.success) {
                  showSuccess(`Payment recorded & Receipt ${res.data?.receipt_number || ''} generated`);
                  setPayInvoiceTarget(null);
                  await loadFinancials();
                } else {
                  showError(res.message || 'Payment failed');
                }
              } finally {
                setPaying(false);
              }
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
          >
            <div style={{ fontSize: '0.78rem', background: 'var(--bg-secondary)', padding: '0.6rem 0.75rem', borderRadius: '6px' }}>
              <div><strong>Slab:</strong> {payInvoiceTarget?.slab?.slab_name}</div>
              <div><strong>Remaining Balance:</strong> {fmt(payInvoiceTarget?.invoice?.balance_amount)}</div>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Amount Paid ({currencySymbol}) *</label>
              <input className="form-input" type="number" step="0.01" min="0.01" max={Number(payInvoiceTarget?.invoice?.balance_amount || 0)} required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Payment Date *</label>
              <input className="form-input" type="date" required value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Payment Method *</label>
              <select className="form-select" value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Cheque">Cheque</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Transaction / Reference #</label>
              <input className="form-input" value={payForm.reference_number} onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Tax % (Compulsory) *</label>
              <input className="form-input" type="number" step="0.01" min="0" required value={payForm.tax_percentage} onChange={(e) => setPayForm({ ...payForm, tax_percentage: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Country-Wise Receipt Template *</label>
              <select className="form-select" required value={payForm.template_id} onChange={(e) => setPayForm({ ...payForm, template_id: e.target.value })}>
                <option value="">-- Select Receipt Template (Compulsory) --</option>
                {invoiceTemplates.map((t: any) => (
                  <option key={t.template_id} value={t.template_id}>{t.template_name} ({t.design_style})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Notes / Remarks</label>
              <input className="form-input" value={payForm.remarks} onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button type="button" variant="secondary" onClick={() => setPayInvoiceTarget(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={paying}>{paying ? 'Recording...' : 'Record Payment & Generate Receipt'}</Button>
            </div>
          </form>
        </Modal>

        {/* Slab Payment History Modal */}
        <Modal isOpen={!!historySlab} onClose={() => setHistorySlab(null)} title={`Payment History — ${historySlab?.slab_name || ''}`} size="md">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {vendorPayments
              .filter((vp: any) => Number(vp.slab_id || vp.vendor_invoice_id) === Number(historySlab?.id) || Number(vp.vendor_invoice_id) === Number(historySlab?.invoice?.vendor_invoice_id))
              .map((vp: any) => (
                <div key={vp.payment_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.55rem 0.75rem', background: 'var(--bg-secondary)', borderRadius: '6px', fontSize: '0.8rem' }}>
                  <div>
                    <div><strong>{vp.receipt_number}</strong> • {String(vp.payment_date || '').slice(0, 10)}</div>
                    <div style={{ color: 'var(--text-secondary)' }}>{vp.payment_mode} {vp.reference_number ? `(${vp.reference_number})` : ''}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ color: '#10b981' }}>{fmt(vp.amount)}</strong>
                    <Button variant="secondary" onClick={() => downloadWithAuth(`/quotations/vendor-payments/${vp.payment_id}/receipt-pdf`, { filename: `Vendor-Receipt-${vp.receipt_number}.pdf`, openInNewTab: true })}>
                      <Download size={12} /> PDF
                    </Button>
                  </div>
                </div>
              ))}
          </div>
        </Modal>

        {/* Vendor Invoice PDF Format Preview & Download Modal */}
        <Modal isOpen={!!previewInv} onClose={() => setPreviewInv(null)} title={`Vendor Invoice PDF — ${previewInv?.invoice_number || ''}`} size="xl">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', flex: 1 }}>
                <div style={{ minWidth: '200px', flex: 1 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600 }}>Invoice Template</label>
                  <select
                    className="form-select"
                    value={previewTplId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPreviewTplId(val);
                      if (previewInv) loadVendorInvoicePreviewPdf(previewInv.vendor_invoice_id, val, previewSrvTplId);
                    }}
                  >
                    <option value="">Default Invoice Format</option>
                    {invoiceTemplates.map((t: any) => (
                      <option key={t.template_id} value={String(t.template_id)}>{t.template_name}</option>
                    ))}
                  </select>
                </div>
                <div style={{ minWidth: '200px', flex: 1 }}>
                  <label style={{ fontSize: '0.74rem', fontWeight: 600 }}>Survey Template</label>
                  <select
                    className="form-select"
                    value={previewSrvTplId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPreviewSrvTplId(val);
                      if (previewInv) loadVendorInvoicePreviewPdf(previewInv.vendor_invoice_id, previewTplId, val);
                    }}
                  >
                    <option value="">None</option>
                    {surveyTemplates.map((st: any) => (
                      <option key={st.template_id} value={String(st.template_id)}>{st.template_name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <Button
                variant="primary"
                onClick={() => {
                  if (!previewInv) return;
                  const qs = new URLSearchParams();
                  if (previewTplId) qs.set('template_id', previewTplId);
                  if (previewSrvTplId) qs.set('survey_template_id', previewSrvTplId);
                  const qStr = qs.toString() ? `?${qs.toString()}` : '';
                  downloadWithAuth(`/quotations/vendor-invoices/${previewInv.vendor_invoice_id}/pdf${qStr}`, {
                    filename: `Vendor-Invoice-${previewInv.invoice_number}.pdf`,
                  });
                }}
              >
                <Download size={13} /> Download PDF
              </Button>
            </div>
            {previewPdfLoading ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Rendering Invoice PDF...</div>
            ) : previewPdfUrl ? (
              <iframe title="Vendor Invoice PDF Preview" src={previewPdfUrl} style={{ width: '100%', height: '65vh', border: '1px solid var(--border-color)', borderRadius: '8px', background: '#fff' }} />
            ) : null}
          </div>
        </Modal>
      </div>
    );
  }

  // ── 7. SITE SURVEYS (QUOTATION-SCOPED) ───────────────────────────────────
  if (section === 'surveys') {
    return (
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.9rem' }}>Site Surveys for {q.quotation_code} ({surveys.length})</strong>
          <Button variant="primary" onClick={() => onSelectWorkspaceTab('site-surveys')}><Camera size={14} /> Create / Manage Site Surveys</Button>
        </div>
        {surveys.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No site surveys linked to this quotation yet.</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.65rem' }}>
            {surveys.map((sv: any) => (
              <div key={sv.survey_id} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.75rem', background: 'var(--bg-secondary)', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong>{sv.survey_code}</strong>
                  <Badge variant={sv.status === 'verified' ? 'success' : 'warning'}>{sv.status} {sv.certified_percent != null ? `(${sv.certified_percent}%)` : ''}</Badge>
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>Inspector: {sv.conducted_by_name || 'Staff'} • Date: {sv.survey_date ? String(sv.survey_date).slice(0, 10) : '-'}</div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.25rem' }}>
                  <Button variant="secondary" onClick={() => downloadWithAuth(`/site-surveys/${sv.survey_id}/pdf`, { filename: `Survey-${sv.survey_code}.pdf`, openInNewTab: true })}>
                    <Download size={12} /> Survey PDF
                  </Button>
                  <Button variant="secondary" onClick={() => onSelectSubSection('invoices')}>Go to Invoices</Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
      Select a section above to view quotation execution details.
    </div>
  );
};
