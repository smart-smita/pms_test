import React, { useEffect, useState } from 'react';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { apiRequest } from '../services/api';
import {
  ArrowLeft,
  Edit,
  Download,
  CheckCircle2,
  XCircle,
  FolderKanban,
  Building2,
  HardHat,
  Package,
  Layers,
  Paperclip,
  FileText,
  DollarSign,
  Calendar,
  Clock,
  User,
  MapPin,
  FileSpreadsheet,
  Printer,
  ChevronRight,
  Briefcase,
  Mail,
} from 'lucide-react';
import { QuotationEmailModal } from '../components/quotations/QuotationEmailModal';
import { showSuccess, showError } from '../utils/toast';
import { useAuth } from '../context/AuthContext';

interface QuotationViewProps {
  quotationId: number;
  onBack: () => void;
  onNavigate?: (page: string) => void;
}

export const QuotationView: React.FC<QuotationViewProps> = ({ quotationId, onBack, onNavigate }) => {
  const { user } = useAuth();
  const isAdminOrManager =
    user?.role_name === 'Admin' || user?.role_name === 'Super Admin' || user?.role_name === 'Manager';

  const [quotation, setQuotation] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  // Reject Modal State
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [expandedSlabIdx, setExpandedSlabIdx] = useState<Record<number, boolean>>({});
  const [expandedDiscIdx, setExpandedDiscIdx] = useState<Record<number, boolean>>({});

  const fetchQuotation = async () => {
    setIsLoading(true);
    const res = await apiRequest<any>(`/quotations/${quotationId}`);
    if (res.success && res.data) {
      setQuotation(res.data);
    } else {
      showError(res.message || 'Failed to load quotation');
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchQuotation();
  }, [quotationId]);

  const handleApprove = async () => {
    setIsUpdatingStatus(true);
    const res = await apiRequest(`/quotations/${quotationId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'approved' }),
    });
    setIsUpdatingStatus(false);

    if (res.success) {
      showSuccess('Quotation approved successfully!');
      fetchQuotation();
    } else {
      showError(res.message || 'Failed to approve quotation');
    }
  };

  const handleReject = async () => {
    if (!rejectionReason.trim()) {
      showError('Please provide a reason for rejection');
      return;
    }

    setIsUpdatingStatus(true);
    const res = await apiRequest(`/quotations/${quotationId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'rejected', rejection_reason: rejectionReason.trim() }),
    });
    setIsUpdatingStatus(false);

    if (res.success) {
      showSuccess('Quotation marked as rejected');
      setIsRejectModalOpen(false);
      fetchQuotation();
    } else {
      showError(res.message || 'Failed to update status');
    }
  };

  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isPrintPdfOpen, setIsPrintPdfOpen] = useState(false);
  const [printPdfUrl, setPrintPdfUrl] = useState('');
  const [printPdfLoading, setPrintPdfLoading] = useState(false);
  const [formatTemplates, setFormatTemplates] = useState<any[]>([]);
  const [selectedPrintTplId, setSelectedPrintTplId] = useState<string>('');
  const printIframeRef = React.useRef<HTMLIFrameElement | null>(null);

  const loadPrintPdf = async (tplId?: string) => {
    if (!quotationId) return;
    setPrintPdfLoading(true);
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token') || '';
      const baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';
      const qs = tplId ? `?template_id=${tplId}` : '';
      const response = await fetch(`${baseUrl}/quotations/${quotationId}/pdf${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to load PDF design');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      setPrintPdfUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return url;
      });
    } catch (_err) {
      showError('Failed to render PDF design for printing');
    } finally {
      setPrintPdfLoading(false);
    }
  };

  const handlePrint = async () => {
    setIsPrintPdfOpen(true);
    if (formatTemplates.length === 0) {
      apiRequest<any[]>('/quotation-format-templates').then((r) => {
        if (r.success && Array.isArray(r.data)) setFormatTemplates(r.data);
      }).catch(() => {});
    }
    const initTpl = selectedPrintTplId || (quotation?.format_template_id ? String(quotation.format_template_id) : '');
    if (initTpl && !selectedPrintTplId) setSelectedPrintTplId(initTpl);
    await loadPrintPdf(initTpl || undefined);
  };

  const handleDownloadPdf = async () => {
    if (!quotation) return;
    setIsExportingPdf(true);
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token') || '';
      const response = await fetch(`/api/v1/quotations/${quotationId}/pdf`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!response.ok) {
        throw new Error('PDF service returned ' + response.status);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${quotation.quotation_code || 'Quotation'}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showSuccess('Quotation PDF downloaded successfully');
    } catch (err) {
      console.warn('[handleDownloadPdf] Falling back to browser print:', err);
      window.print();
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportCsv = () => {
    if (!quotation) return;

    const formatCell = (val: any) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows: (string | number)[][] = [
      ['Quotation Code', quotation.quotation_code || ''],
      ['Customer / Vendor', quotation.customer_name || ''],
      ['Contact Person', quotation.contact_person || ''],
      ['Project', quotation.project_name || 'New Project'],
      ['Project Type', quotation.project_type_name || 'General'],
      ['Quotation Date', quotation.quotation_date ? String(quotation.quotation_date).split('T')[0] : ''],
      ['Currency', quotation.currency_code || 'AED'],
      ['Net Subtotal', quotation.subtotal_amount || 0],
      ['Discount', quotation.discount_amount || 0],
      ['Tax Amount', quotation.tax_amount || 0],
      ['Grand Total', quotation.total_amount || 0],
      [''],
      ['--- Discipline Line Items ---'],
      ['Discipline / Task', 'Type', 'Description', 'Quantity / Hours', 'Unit', 'Rate', 'Amount'],
    ];

    (quotation.disciplines || []).forEach((d: any) => {
      const descParts: string[] = [];
      if (d.labour_name || (d.labours && d.labours.length > 0)) {
        const lName = d.labour_name || (d.labours || []).map((l: any) => l.labour_name).join(', ');
        descParts.push(`Labour: ${lName}`);
      }
      if (d.material_name || (d.materials && d.materials.length > 0)) {
        const mName = d.material_name || (d.materials || []).map((m: any) => m.material_name).join(', ');
        descParts.push(`Material: ${mName}`);
      }
      if (descParts.length === 0 && d.description) {
        descParts.push(d.description);
      }

      let qty = d.quantity;
      let rate = d.rate;
      if (d.wbs_type === 'material') {
        qty = d.material_quantity != null ? d.material_quantity : d.quantity || 1;
        rate = d.material_rate != null ? d.material_rate : d.rate || 0;
      } else if (d.wbs_type === 'labour') {
        qty = d.labour_hours != null ? d.labour_hours : d.quantity || 1;
        rate = d.labour_rate != null ? d.labour_rate : d.rate || 0;
      }

      rows.push([
        d.discipline_name || '',
        d.wbs_type || '',
        descParts.join(' | ') || d.discipline_name || '',
        qty,
        d.unit || (d.wbs_type === 'material' ? 'Nos' : 'hours'),
        rate,
        d.amount || 0,
      ]);
    });

    if ((quotation.payment_slabs || quotation.slabs || []).length > 0) {
      const slabsList = quotation.payment_slabs || quotation.slabs || [];
      rows.push(['']);
      rows.push(['--- Payment Slabs & Milestones ---']);
      rows.push(['#', 'Slab Name', 'Percentage (%)', 'Cumulative (%)', 'Trigger', '', 'Amount']);
      let cumPct = 0;
      slabsList.forEach((s: any, idx: number) => {
        const pct = Number(s.percentage || 0);
        cumPct = Math.round((cumPct + pct) * 100) / 100;
        rows.push([
          idx + 1,
          s.slab_name || `Slab ${idx + 1}`,
          `${pct}%`,
          `${s.cumulative_percent ?? cumPct}%`,
          s.trigger_type || 'completion_percent',
          '',
          s.calculated_amount ?? s.fixed_amount ?? 0,
        ]);
      });
    }

    if ((quotation.taxes || []).length > 0) {
      rows.push(['']);
      rows.push(['--- Tax Breakdown ---']);
      rows.push(['Tax Name', 'Percentage (%)', '', '', '', 'Amount']);
      quotation.taxes.forEach((tx: any) => {
        rows.push([
          tx.tax_name || 'Tax',
          `${tx.tax_percentage || 0}%`,
          '',
          '',
          '',
          tx.calculated_amount || tx.tax_amount || 0,
        ]);
      });
    }

    if ((quotation.terms_snapshots || []).length > 0) {
      rows.push(['']);
      rows.push(['--- Terms & Conditions ---']);
      rows.push(['#', 'Title', 'Description']);
      quotation.terms_snapshots.forEach((t: any, idx: number) => {
        rows.push([idx + 1, t.title || '', t.description || '']);
      });
    }

    const csvContent = '\uFEFF' + rows.map((e) => e.map(formatCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const encodedUri = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `${quotation.quotation_code || 'quotation'}_export.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(encodedUri);
  };

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '60vh',
          gap: '1rem',
          color: 'var(--text-secondary)',
        }}
      >
        <div className="spinner" />
        <p>Loading quotation details...</p>
      </div>
    );
  }

  if (!quotation) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)' }}>Quotation not found.</p>
        <Button variant="primary" onClick={onBack} style={{ marginTop: '1rem' }}>
          Back to Quotations
        </Button>
      </div>
    );
  }

  const currencySymbol = quotation.currency_symbol || quotation.symbol || '₹';

  return (
    <div style={{ paddingBottom: '4rem' }}>
      {/* ── TOP HEADER / ACTIONS BAR ──────────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <Button
            variant="secondary"
            onClick={onBack}
            className="no-print"
            style={{
              padding: '0.45rem 0.8rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <ArrowLeft size={16} /> Back
          </Button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <h1 className="page-title" style={{ margin: 0 }}>
                {quotation.quotation_code}
              </h1>
              <Badge
                variant={
                  quotation.status === 'approved'
                    ? 'success'
                    : quotation.status === 'rejected'
                    ? 'danger'
                    : quotation.status === 'pending_approval'
                    ? 'warning'
                    : 'neutral'
                }
              >
                {quotation.status?.replace('_', ' ').toUpperCase()}
              </Badge>
              {quotation.quotation_type === 'labour' && (
                <Badge variant="warning">👷 LABOUR QUOTATION</Badge>
              )}
              {quotation.quotation_type === 'materials' && (
                <Badge variant="info">📦 MATERIALS QUOTATION</Badge>
              )}
              {quotation.quotation_type === 'discipline' && (
                <>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.2rem 0.55rem', borderRadius: '4px', background: '#4338ca', color: '#ffffff' }}>
                    📐 DISCIPLINE QUOTATION
                  </span>
                  {quotation.format_template_name && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.55rem', borderRadius: '4px', background: 'rgba(99, 102, 241, 0.12)', color: 'var(--accent-primary)', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                      Format: {quotation.format_template_name}
                    </span>
                  )}
                  {quotation.discipline_item_template_name && (
                    <span style={{ fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.55rem', borderRadius: '4px', background: 'rgba(16, 185, 129, 0.12)', color: '#059669', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                      Catalog: {quotation.discipline_item_template_name}
                    </span>
                  )}
                </>
              )}
            </div>
            <p className="page-subtitle" style={{ color: 'var(--text-muted)', marginTop: '0.2rem' }}>
              Created for {quotation.customer_name} • {quotation.project_name || 'New Project'}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="no-print" style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <Button
            variant="secondary"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            title="Download Official PDF"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Download size={15} /> {isExportingPdf ? 'Exporting...' : 'PDF'}
          </Button>
          <Button
            variant="secondary"
            onClick={handlePrint}
            title="Print Quotation / Save as PDF"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Printer size={15} /> Print
          </Button>
          <Button
            variant="secondary"
            onClick={handleExportCsv}
            title="Export CSV / Excel"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <FileSpreadsheet size={15} /> Export
          </Button>

          <Button
            variant="secondary"
            onClick={() => setIsEmailModalOpen(true)}
            title="Dispatch Quotation to Client via Email"
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#2563eb', borderColor: 'rgba(37, 99, 235, 0.3)' }}
          >
            <Mail size={15} /> Send Email
          </Button>

          {quotation.status === 'approved' && onNavigate && (
            <Button
              variant="primary"
              onClick={async () => {
                try {
                  const pRes = await apiRequest<any[]>(`/planning?quotation_id=${quotationId}`);
                  if (pRes.success && pRes.data && pRes.data.length > 0) {
                    onNavigate(`planning/workspace/${pRes.data[0].id}/overview`);
                  } else {
                    onNavigate('planning/workspace');
                  }
                } catch (e) {
                  onNavigate('planning/workspace');
                }
              }}
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Layers size={15} /> Open Planning Workspace
            </Button>
          )}

          {isAdminOrManager && quotation.status !== 'approved' && (
            <Button
              variant="secondary"
              onClick={() => (onNavigate ? onNavigate(`quotations/edit/${quotationId}`) : onBack())}
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <Edit size={15} /> Edit
            </Button>
          )}

          {isAdminOrManager && quotation.status !== 'approved' && (
            <>
              <Button
                variant="primary"
                onClick={handleApprove}
                disabled={isUpdatingStatus}
                style={{
                  background: 'var(--success)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <CheckCircle2 size={15} /> Approve
              </Button>
              <Button
                variant="secondary"
                onClick={() => setIsRejectModalOpen(true)}
                disabled={isUpdatingStatus}
                style={{
                  color: 'var(--danger)',
                  borderColor: 'rgba(239, 68, 68, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                }}
              >
                <XCircle size={15} /> Reject
              </Button>
            </>
          )}
        </div>
      </div>

      {/* ── RESPONSIVE GRID LAYOUT ───────────────────────────────────── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 340px',
          gap: '1.5rem',
          alignItems: 'start',
        }}
        className="quotation-view-layout"
      >
        {/* ── LEFT COLUMN ────────────────────────────────────────────── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Key Information Banner */}
          <div
            className="glass-card"
            style={{
              padding: '1.25rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '1rem',
            }}
          >
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Customer / Client
              </div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                {quotation.customer_name}
              </div>
              {quotation.contact_person && (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Contact: {quotation.contact_person}
                </div>
              )}
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Project
              </div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                {quotation.project_name || 'New Project'}
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Type: {quotation.project_type_name || 'General'}
              </div>
              {((quotation as any).allocation_code || (quotation as any).allocation_name) && (
                <div style={{ marginTop: '0.35rem' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '0.15rem 0.5rem',
                      borderRadius: '999px',
                      background: 'rgba(99, 102, 241, 0.12)',
                      color: 'var(--accent-primary)',
                      border: '1px solid rgba(99, 102, 241, 0.25)',
                    }}
                  >
                    Allocation: {(quotation as any).allocation_code || ''}
                    {(quotation as any).allocation_name ? ` — ${(quotation as any).allocation_name}` : ''}
                  </span>
                </div>
              )}
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Dates
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-primary)', marginTop: '0.2rem' }}>
                Date: {quotation.quotation_date ? quotation.quotation_date.split('T')[0] : 'N/A'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Currency
              </div>
              <div style={{ fontWeight: 600, fontSize: '0.95rem', color: 'var(--accent-primary)', marginTop: '0.2rem' }}>
                {quotation.currency_name || quotation.currency_code || 'INR'} ({currencySymbol})
              </div>
            </div>
          </div>

          {/* Scope Description */}
          {quotation.description && (
            <div className="glass-card" style={{ padding: '1.25rem' }}>
              <div
                style={{
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  marginBottom: '0.5rem',
                }}
              >
                Scope Description / Notes
              </div>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {quotation.description}
              </p>
            </div>
          )}

          {/* Combined WBS Line Items */}
          <div className="glass-card" style={{ padding: '1.25rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '1rem',
                paddingBottom: '0.5rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                <HardHat size={18} color="var(--warning)" />
                <span>Discipline Tasks & Breakdown ({(quotation.disciplines || []).length} items)</span>
              </div>
            </div>

            {(quotation.disciplines || []).length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                No Discipline tasks recorded.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {quotation.disciplines.map((d: any, idx: number) => {
                  const hasLabours = Array.isArray(d.labours) && d.labours.length > 0;
                  const hasMaterials = Array.isArray(d.materials) && d.materials.length > 0;
                  const hasContractors = Array.isArray(d.contractors) && d.contractors.length > 0;
                  const hasEquipment = Array.isArray(d.equipment) && d.equipment.length > 0;
                  const hasOther = Array.isArray(d.other_expenses) && d.other_expenses.length > 0;

                  const labourSubtotal = hasLabours
                    ? d.labours.reduce((acc: number, l: any) => acc + Number(l.amount || 0), 0)
                    : (d.wbs_type === 'labour' || !d.wbs_type ? Number(d.amount || 0) : 0);

                  const materialSubtotal = hasMaterials
                    ? d.materials.reduce((acc: number, m: any) => acc + Number(m.amount || 0), 0)
                    : (d.wbs_type === 'material' ? Number(d.amount || 0) : 0);

                  const totalDiscAmount = Number(d.amount || 0) > 0
                    ? Number(d.amount || 0)
                    : (labourSubtotal + materialSubtotal);

                  return (
                    <div
                      key={d.quotation_discipline_id || idx}
                      style={{
                        background: 'var(--border-color)',
                        border: '1px solid var(--border-color)',
                        borderRadius: 'var(--radius-md)',
                        padding: '1rem 1.15rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.75rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span
                            style={{
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              padding: '0.15rem 0.45rem',
                              borderRadius: '4px',
                              background: 'rgba(99, 102, 241, 0.15)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            #{idx + 1}
                          </span>
                          <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                            {d.discipline_name}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                          {hasLabours && (
                            <Badge variant="warning">
                              <HardHat size={11} style={{ marginRight: '0.2rem' }} />
                              Labour ({d.labours.length})
                            </Badge>
                          )}
                          {hasMaterials && (
                            <Badge variant="info">
                              <Package size={11} style={{ marginRight: '0.2rem' }} />
                              Material ({d.materials.length})
                            </Badge>
                          )}
                          {hasContractors && (
                            <Badge variant="neutral">
                              <Briefcase size={11} style={{ marginRight: '0.2rem' }} />
                              Contractor ({d.contractors.length})
                            </Badge>
                          )}
                          {!hasLabours && !hasMaterials && (
                            <Badge variant={d.wbs_type === 'material' ? 'info' : 'warning'}>
                              {d.wbs_type === 'material' ? <Package size={11} style={{ marginRight: '0.2rem' }} /> : <HardHat size={11} style={{ marginRight: '0.2rem' }} />}
                              {d.wbs_type?.toUpperCase() || 'LABOUR'}
                            </Badge>
                          )}
                          <span style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '1rem', marginLeft: '0.35rem' }}>
                            {currencySymbol} {totalDiscAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      {/* 1. Labour Items Table */}
                      {hasLabours ? (
                        <div style={{ marginTop: '0.6rem', background: 'var(--bg-secondary)', borderRadius: '6px', padding: '0.65rem 0.85rem', border: '1px solid var(--border-color)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#f59e0b', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <HardHat size={13} /> Labour Breakdown
                            </span>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                              Subtotal: <strong style={{ color: 'var(--text-primary)' }}>{currencySymbol} {labourSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                            </span>
                          </div>
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Labour / Role</th>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Type</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Hours</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Rate ({currencySymbol})</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Amount ({currencySymbol})</th>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Notes</th>
                                </tr>
                              </thead>
                              <tbody>
                                {d.labours.map((l: any, lIdx: number) => (
                                  <tr key={l.id || lIdx} style={{ borderBottom: lIdx === d.labours.length - 1 ? 'none' : '1px dashed var(--border-color)' }}>
                                    <td style={{ padding: '0.4rem 0.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>{l.labour_name || l.role || 'General Labour'}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', color: 'var(--text-secondary)' }}>{l.labour_type || 'Direct'}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)' }}>{Number(l.hours || 0).toLocaleString()} hrs</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>{Number(l.rate || 0).toFixed(2)}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>{Number(l.amount || (Number(l.hours || 0) * Number(l.rate || 0))).toFixed(2)}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}>{l.notes || '-'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}

                      {/* 2. Material Items Table */}
                      {hasMaterials ? (
                        <div style={{ marginTop: '0.6rem', background: 'var(--bg-secondary)', borderRadius: '6px', padding: '0.65rem 0.85rem', border: '1px solid var(--border-color)' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#06b6d4', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                              <Package size={13} /> Material Breakdown
                            </span>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                              Subtotal: <strong style={{ color: 'var(--text-primary)' }}>{currencySymbol} {materialSubtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                            </span>
                          </div>
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Material Name</th>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Unit</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Quantity</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Rate ({currencySymbol})</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Amount ({currencySymbol})</th>
                                </tr>
                              </thead>
                              <tbody>
                                {d.materials.map((m: any, mIdx: number) => (
                                  <tr key={m.id || mIdx} style={{ borderBottom: mIdx === d.materials.length - 1 ? 'none' : '1px dashed var(--border-color)' }}>
                                    <td style={{ padding: '0.4rem 0.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>{m.material_name || 'Material Item'}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', color: 'var(--text-secondary)' }}>{m.unit || 'Nos'}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)' }}>{Number(m.quantity || 0).toLocaleString()}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>{Number(m.rate || 0).toFixed(2)}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>{Number(m.amount || (Number(m.quantity || 0) * Number(m.rate || 0))).toFixed(2)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}

                      {/* 3. Contractor Items Table */}
                      {hasContractors ? (
                        <div style={{ marginTop: '0.6rem', background: 'var(--bg-secondary)', borderRadius: '6px', padding: '0.65rem 0.85rem', border: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', color: '#8b5cf6', marginBottom: '0.45rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            <Briefcase size={13} /> Contractor Breakdown
                          </div>
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', fontSize: '0.8rem', borderCollapse: 'collapse' }}>
                              <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Contractor</th>
                                  <th style={{ padding: '0.35rem 0.5rem' }}>Scope / Description</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Qty</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Rate ({currencySymbol})</th>
                                  <th style={{ padding: '0.35rem 0.5rem', textAlign: 'right' }}>Amount ({currencySymbol})</th>
                                </tr>
                              </thead>
                              <tbody>
                                {d.contractors.map((c: any, cIdx: number) => (
                                  <tr key={c.id || cIdx} style={{ borderBottom: cIdx === d.contractors.length - 1 ? 'none' : '1px dashed var(--border-color)' }}>
                                    <td style={{ padding: '0.4rem 0.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>{c.contractor_name || 'Contractor'}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', color: 'var(--text-secondary)' }}>{c.work_description || '-'}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', color: 'var(--text-primary)' }}>{Number(c.quantity || 1).toLocaleString()}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>{Number(c.rate || 0).toFixed(2)}</td>
                                    <td style={{ padding: '0.4rem 0.5rem', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>{Number(c.amount || 0).toFixed(2)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      ) : null}

                      {/* 4. Fallback for single item line if neither detailed labour nor detailed material was added */}
                      {!hasLabours && !hasMaterials && !hasContractors && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '1.25rem',
                            fontSize: '0.8rem',
                            color: 'var(--text-muted)',
                            marginTop: '0.5rem',
                            paddingTop: '0.5rem',
                            borderTop: '1px dashed var(--border-color)',
                          }}
                        >
                          {quotation.quotation_type === 'discipline' || d.wbs_type === 'discipline' ? (
                            <>
                              <span>Item: <strong style={{ color: 'var(--text-primary)' }}>{d.item_name || d.discipline_name}</strong></span>
                              {d.description && (
                                <span
                                  style={{ cursor: 'pointer' }}
                                  onClick={() => setExpandedDiscIdx(p => ({ ...p, [idx]: !p[idx] }))}
                                  title="Click to expand/collapse full description"
                                >
                                  Specs:{' '}
                                  <strong
                                    style={{
                                      color: 'var(--text-secondary)',
                                      whiteSpace: expandedDiscIdx[idx] ? 'pre-wrap' : 'normal',
                                      background: expandedDiscIdx[idx] ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                      padding: expandedDiscIdx[idx] ? '0.2rem 0.45rem' : '0',
                                      borderRadius: '4px',
                                      display: expandedDiscIdx[idx] ? 'inline-block' : 'inline',
                                    }}
                                  >
                                    {d.description}
                                  </strong>
                                </span>
                              )}
                              <span>Quantity: <strong style={{ color: 'var(--text-primary)' }}>{d.quantity || 1} {d.unit || 'Nos'}</strong></span>
                              <span>Rate: <strong style={{ color: 'var(--text-primary)' }}>{currencySymbol} {Number(d.rate || 0).toFixed(2)}</strong></span>
                              <span>Amount: <strong style={{ color: 'var(--accent-primary)' }}>{currencySymbol} {Number(d.amount || 0).toFixed(2)}</strong></span>
                            </>
                          ) : d.wbs_type === 'material' ? (
                            <>
                              <span>Item: <strong style={{ color: 'var(--text-primary)' }}>{d.material_name || d.discipline_name}</strong></span>
                              <span>Quantity: <strong style={{ color: 'var(--text-primary)' }}>{d.material_quantity || d.quantity || 1} {d.material_unit || d.unit || 'Nos'}</strong></span>
                              <span>Rate: <strong style={{ color: 'var(--text-primary)' }}>{currencySymbol} {Number(d.material_rate || d.rate || 0).toFixed(2)}</strong></span>
                            </>
                          ) : (
                            <>
                              <span>Labour: <strong style={{ color: 'var(--text-primary)' }}>{d.labour_name || d.discipline_name}</strong></span>
                              <span>Role: <strong style={{ color: 'var(--text-primary)' }}>{d.labour_type || 'Standard'}</strong></span>
                              <span>Hours: <strong style={{ color: 'var(--text-primary)' }}>{d.labour_hours || d.quantity || 0} hrs</strong></span>
                              <span>Rate: <strong style={{ color: 'var(--text-primary)' }}>{currencySymbol} {Number(d.labour_rate || d.rate || 0).toFixed(2)}/hr</strong></span>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Payment Slabs & Milestones Schedule */}
          {(quotation.payment_slabs || []).length > 0 && (
            <div className="glass-card" style={{ padding: '1.25rem' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '1rem',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  marginBottom: '1rem',
                  paddingBottom: '0.5rem',
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <Calendar size={18} color="#4338ca" />
                <span>Payment Slabs & Milestones Schedule ({quotation.payment_slabs.length} stages)</span>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', fontSize: '0.82rem', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '0.4rem 0.5rem', width: '30px' }}>#</th>
                      <th style={{ padding: '0.4rem 0.5rem' }}>Milestone / Slab Name</th>
                      <th style={{ padding: '0.4rem 0.5rem' }}>Trigger Stage</th>
                      <th style={{ padding: '0.4rem 0.5rem', textAlign: 'right' }}>% Share</th>
                      <th style={{ padding: '0.4rem 0.5rem', textAlign: 'right' }}>Main Amount ({currencySymbol})</th>
                      <th style={{ padding: '0.4rem 0.5rem', textAlign: 'right' }}>Tax / Disc ({currencySymbol})</th>
                      <th style={{ padding: '0.4rem 0.5rem', textAlign: 'right' }}>Total Amount ({currencySymbol})</th>
                      <th style={{ padding: '0.4rem 0.5rem', textAlign: 'center' }}>Billing Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotation.payment_slabs.map((s: any, idx: number) => {
                      const pct = Number(s.percentage || 0);
                      const baseAmt = s.base_amount != null 
                        ? Number(s.base_amount) 
                        : (Number(quotation.subtotal_amount || 0) * pct) / 100;
                      const totalAmt = Number(s.calculated_amount || s.fixed_amount || 0);
                      const netAdj = s.tax_amount != null 
                        ? (Number(s.tax_amount || 0) - Number(s.discount_amount || 0)) 
                        : (totalAmt - baseAmt);

                      return (
                        <tr key={s.id || idx} style={{ borderBottom: idx === quotation.payment_slabs.length - 1 ? 'none' : '1px dashed var(--border-color)' }}>
                          <td style={{ padding: '0.45rem 0.5rem', color: 'var(--text-muted)' }}>{idx + 1}</td>
                          <td style={{ padding: '0.45rem 0.5rem', fontWeight: 600, color: 'var(--text-primary)' }}>{s.slab_name}</td>
                          <td
                            style={{
                              padding: '0.45rem 0.5rem',
                              color: 'var(--text-secondary)',
                              cursor: 'pointer',
                            }}
                            onClick={() => setExpandedSlabIdx(p => ({ ...p, [idx]: !p[idx] }))}
                            title="Click to expand/collapse full description"
                          >
                            <div
                              style={{
                                whiteSpace: expandedSlabIdx[idx] ? 'pre-wrap' : 'normal',
                                background: expandedSlabIdx[idx] ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                padding: expandedSlabIdx[idx] ? '0.35rem 0.5rem' : '0',
                                borderRadius: expandedSlabIdx[idx] ? '4px' : '0',
                                lineHeight: '1.4',
                                transition: 'all 0.2s ease',
                              }}
                            >
                              {s.description || s.milestone_name || 'Stage milestone'}
                            </div>
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 600, color: '#4338ca' }}>
                            {s.percentage != null ? `${Number(s.percentage).toFixed(1)}%` : '-'}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                            {currencySymbol} {baseAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', color: netAdj >= 0 ? 'var(--text-secondary)' : 'var(--danger)', fontSize: '0.78rem' }}>
                            {netAdj >= 0 ? `+${currencySymbol} ` : `-${currencySymbol} `}{Math.abs(netAdj).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                            {currencySymbol} {totalAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.45rem 0.5rem', textAlign: 'center' }}>
                            <Badge variant={s.status === 'paid' ? 'success' : s.status === 'billed' ? 'info' : 'neutral'}>
                              {(s.status || 'pending').toUpperCase()}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Terms & Conditions (Only shown if terms are available) */}
          {(quotation.terms_snapshots || []).length > 0 && (
            <div className="glass-card" style={{ padding: '1.25rem' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  fontSize: '1rem',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  marginBottom: '1rem',
                  paddingBottom: '0.5rem',
                  borderBottom: '1px solid var(--border-color)',
                }}
              >
                <FileText size={18} color="var(--accent-primary)" />
                <span>Terms & Conditions ({quotation.terms_snapshots.length} clauses)</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {quotation.terms_snapshots.map((term: any, idx: number) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.75rem 1rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--border-color)',
                      border: '1px solid var(--border-color)',
                    }}
                  >
                    <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                      {idx + 1}. {term.title}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {term.description}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Supporting Documents */}
          <div className="glass-card" style={{ padding: '1.25rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '1rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                marginBottom: '1rem',
                paddingBottom: '0.5rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <Paperclip size={18} color="var(--teal)" />
              <span>Supporting Documents ({(quotation.documents || []).length})</span>
            </div>

            {(quotation.documents || []).length === 0 ? (
              <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No attachments uploaded for this quotation.
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '0.75rem',
                }}
              >
                {quotation.documents.map((doc: any) => (
                  <div
                    key={doc.document_id}
                    style={{
                      padding: '0.75rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--border-color)',
                      border: '1px solid var(--border-color)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
                        {doc.file_name}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {doc.file_size ? `${(doc.file_size / 1024).toFixed(1)} KB` : 'Attached'}
                      </div>
                    </div>
                    {doc.file_path && (
                      <a
                        href={doc.file_path}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          padding: '0.3rem 0.5rem',
                          background: 'rgba(99, 102, 241, 0.15)',
                          color: 'var(--accent-primary)',
                          borderRadius: '4px',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          fontSize: '0.75rem',
                        }}
                      >
                        <Download size={12} /> View
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ── RIGHT COLUMN: FINANCIAL SUMMARY ─────────────────────────── */}
        <div style={{ position: 'sticky', top: '1.5rem' }}>
          <div className="glass-card" style={{ padding: '1.25rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '1rem',
                fontWeight: 600,
                color: 'var(--text-primary)',
                marginBottom: '1rem',
                paddingBottom: '0.5rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <DollarSign size={18} color="var(--success)" />
              <span>Financial Overview</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.88rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Net Subtotal:</span>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  {currencySymbol} {Number(quotation.subtotal_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              {Number(quotation.discount_amount || 0) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--danger)' }}>
                  <span>Discount:</span>
                  <span style={{ fontWeight: 600 }}>
                    - {currencySymbol} {Number(quotation.discount_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              {/* Taxes */}
              {(quotation.taxes || []).map((t: any, i: number) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  <span>{t.tax_name} ({t.tax_percentage}%):</span>
                  <span>
                    {currencySymbol} {Number(t.calculated_amount || t.tax_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              ))}

              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Total Tax Amount:</span>
                <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                  {currencySymbol} {Number(quotation.tax_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>

              {/* Grand Total */}
              <div
                style={{
                  marginTop: '0.75rem',
                  paddingTop: '0.85rem',
                  borderTop: '2px solid var(--accent-primary)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Grand Total
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--accent-primary)' }}>
                    {quotation.currency_code || 'INR'}
                  </div>
                </div>
                <div
                  style={{
                    fontSize: '1.3rem',
                    fontWeight: 700,
                    color: 'var(--accent-primary)',
                  }}
                >
                  {currencySymbol} {Number(quotation.total_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reject Modal */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => setIsRejectModalOpen(false)}
        title="Reject Quotation"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Please specify the reason for rejecting quotation <strong>{quotation.quotation_code}</strong>:
          </p>
          <textarea
            className="form-input"
            rows={3}
            placeholder="e.g. Budget constraints, scope changes, competitor selected..."
            value={rejectionReason}
            onChange={(e) => setRejectionReason(e.target.value)}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <Button variant="secondary" onClick={() => setIsRejectModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleReject}
              disabled={isUpdatingStatus}
              style={{ background: 'var(--danger)' }}
            >
              Confirm Rejection
            </Button>
          </div>
        </div>
      </Modal>

      {/* Quotation Email Modal */}
      <QuotationEmailModal
        isOpen={isEmailModalOpen}
        onClose={() => setIsEmailModalOpen(false)}
        quotation={quotation}
        onSuccess={() => fetchQuotation()}
      />

      {/* Print PDF Design Modal */}
      <Modal
        isOpen={isPrintPdfOpen}
        onClose={() => {
          if (printPdfUrl) window.URL.revokeObjectURL(printPdfUrl);
          setPrintPdfUrl('');
          setIsPrintPdfOpen(false);
        }}
        title={`Print Quotation PDF Design — ${quotation.quotation_code || ''}`}
        size="xl"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>PDF Design Format:</label>
              <select
                className="form-input"
                style={{ width: '250px' }}
                value={selectedPrintTplId}
                onChange={(e) => {
                  setSelectedPrintTplId(e.target.value);
                  loadPrintPdf(e.target.value || undefined);
                }}
              >
                <option value="">Default / Assigned Format</option>
                {formatTemplates.map((t) => (
                  <option key={t.id} value={String(t.id)}>{t.template_name}</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <Button variant="secondary" onClick={handleDownloadPdf} disabled={isExportingPdf}>
                <Download size={14} /> Download PDF
              </Button>
              <Button
                variant="primary"
                disabled={!printPdfUrl || printPdfLoading}
                onClick={() => {
                  if (printIframeRef.current?.contentWindow) {
                    printIframeRef.current.contentWindow.focus();
                    printIframeRef.current.contentWindow.print();
                  }
                }}
              >
                <Printer size={14} /> Print PDF Design
              </Button>
            </div>
          </div>
          {printPdfLoading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Generating formatted PDF design...</div>
          ) : printPdfUrl ? (
            <iframe
              ref={printIframeRef}
              title="Quotation Print PDF Design"
              src={printPdfUrl}
              style={{ width: '100%', height: '650px', border: '1px solid var(--border-color)', borderRadius: '8px', background: '#f8fafc' }}
            />
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Unable to preview PDF. Use Download PDF above.</div>
          )}
        </div>
      </Modal>
    </div>
  );
};
