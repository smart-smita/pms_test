import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/api';
import { downloadWithAuth } from '../../../utils/authenticatedDownload';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { Modal } from '../../common/Modal';
import { showSuccess, showError } from '../../../utils/toast';
import {
  FileText,
  Camera,
  Wallet,
  Plus,
  CheckCircle2,
  Download,
  Sparkles,
  AlertCircle,
  AlertTriangle,
  Mail,
} from 'lucide-react';
import { DemandEmailModal } from '../../demands/DemandEmailModal';
import { InvoiceLivePreviewModal } from '../../invoices/InvoiceLivePreviewModal';

interface WorkspaceBillingPipelineTabProps {
  projectId: number;
  quotationId?: number;
  currencySymbol?: string;
  customerManagementType?: 'single_customer' | 'multiple_customers';
  onRefreshParent: () => void;
  onSelectTab: (tab: string) => void;
}

export const WorkspaceBillingPipelineTab: React.FC<WorkspaceBillingPipelineTabProps> = ({
  projectId,
  quotationId: propQuotationId,
  currencySymbol = 'AED',
  customerManagementType,
  onRefreshParent,
  onSelectTab,
}) => {
  const [demands, setDemands] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [invoiceTemplates, setInvoiceTemplates] = useState<any[]>([]);
  const [receiptTemplates, setReceiptTemplates] = useState<any[]>([]);
  const [surveyTemplates, setSurveyTemplates] = useState<any[]>([]);
  const [quotationsSummary, setQuotationsSummary] = useState<any>(null);
  const [quotations, setQuotations] = useState<any[]>([]);
  const [pendingQuotations, setPendingQuotations] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);

  const [selectedQuotationId, setSelectedQuotationId] = useState<string>('customer_project');
  const [demandSurveyMode, setDemandSurveyMode] = useState<'with_survey' | 'without_survey'>('with_survey');
  const [billingFrequency, setBillingFrequency] = useState<'milestone' | 'monthly' | 'yearly'>('milestone');
  const [billingPeriod, setBillingPeriod] = useState<string>(new Date().toISOString().slice(0, 7));
  const [emailDemand, setEmailDemand] = useState<any>(null);
  const [livePreviewInvoiceId, setLivePreviewInvoiceId] = useState<number | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [slabData, setSlabData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Verify Survey Modal
  const [verifySurvey, setVerifySurvey] = useState<any>(null);
  const [certifiedPct, setCertifiedPct] = useState('40');

  // Create Invoice with Template Modal
  const [invoiceDemand, setInvoiceDemand] = useState<any>(null);
  const [selectedInvTplId, setSelectedInvTplId] = useState<string>('');
  const [selectedSrvTplId, setSelectedSrvTplId] = useState<string>('');
  const [selectedSrvTplIds, setSelectedSrvTplIds] = useState<number[]>([]);
  const [withSurveyPdf, setWithSurveyPdf] = useState(true);

  // Live Preview Modal before PDF Download
  const [previewDoc, setPreviewDoc] = useState<{ title: string; endpoint: string; filename: string; blobUrl: string; loading: boolean } | null>(null);

  // Extra Invoice Modal
  const [isExtraInvOpen, setIsExtraInvOpen] = useState(false);
  const [extraInvForm, setExtraInvForm] = useState({
    quotation_id: '',
    amount: '',
    extra_reason: '',
    invoice_template_id: '',
  });

  // Add Extra Quotation / Payment with Reason Modal
  const [isExtraQuoteOpen, setIsExtraQuoteOpen] = useState(false);
  const [extraQuoteForm, setExtraQuoteForm] = useState({
    parent_quotation_id: '',
    extra_reason: '',
    subtotal_amount: '',
    tax_percentage: '5',
    slab_name: '',
  });

  // Inline Record Receipt / Payment Modal
  const [receiptTarget, setReceiptTarget] = useState<any>(null);
  const [receiptForm, setReceiptForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    amount: '',
    payment_method: 'Bank Transfer',
    reference_number: '',
    template_id: '',
  });

  const fmt = (v: any) =>
    `${currencySymbol} ${Number(v || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const loadSlabs = async (qId: string, custId: string, approvedList?: any[]) => {
    try {
      const qs = custId ? `?customer_id=${custId}` : '';
      if (qId === 'customer_project') {
        const res = await apiRequest<any>(`/projects/${projectId}/customer-slabs${qs}`);
        if (res.success && res.data) {
          const tagged = (res.data.slabs || []).map((s: any) => ({
            ...s,
            quotation_id: 0,
            quotation_code: 'PROJECT TERMS',
            is_extra: false,
            extra_reason: null,
          }));
          setSlabData({ ...res.data, slabs: tagged });
        }
      } else if (qId === 'all') {
        const res = await apiRequest<any>(`/projects/${projectId}/slabs/status${qs}`);
        if (res.success && res.data) setSlabData(res.data);
      } else {
        const res = await apiRequest<any>(`/quotations/${qId}/slabs/status${qs}`);
        if (res.success && res.data) {
          const list = approvedList || quotations;
          const qObj = list.find((q) => String(q.quotation_id) === qId);
          const tagged = (res.data.slabs || []).map((s: any) => ({
            ...s,
            quotation_id: Number(qId),
            quotation_code: qObj?.quotation_code || `QT-${qId}`,
            is_extra: Boolean(qObj?.is_extra),
            extra_reason: qObj?.extra_reason || null,
          }));
          setSlabData({ ...res.data, slabs: tagged });
        }
      }
    } catch {
      setSlabData(null);
    }
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const custSlabsPre = await apiRequest<any>(`/projects/${projectId}/customer-slabs`).catch(() => ({ success: false, data: null }));
      const projCountryId = custSlabsPre.data?.project_country_id;
      const countryQs = projCountryId ? `&country_id=${projCountryId}` : '';

      const [dRes, invRes, sRes, itRes, rtRes, stRes, qRes, aRes] = await Promise.all([
        apiRequest<any[]>(`/demands?project_id=${projectId}`),
        apiRequest<any[]>(`/invoices?project_id=${projectId}`).catch(() => ({ success: false, data: [] })),
        apiRequest<any[]>(`/site-surveys?project_id=${projectId}`),
        apiRequest<any[]>(`/invoice-templates?is_active=true&document_type=invoice${countryQs}`),
        apiRequest<any[]>(`/receipt-templates?is_active=true&receipt_type=customer_receipt${countryQs}`).catch(() => ({ success: false, data: [] })),
        apiRequest<any[]>(`/site-survey-templates?is_active=true${countryQs}`),
        apiRequest<any>(`/projects/${projectId}/quotations/summary`),
        apiRequest<any[]>(`/projects/${projectId}/customer-slabs/customers`).catch(() => ({ success: false, data: [] })),
      ]);

      if (dRes.success && Array.isArray(dRes.data)) {
        setDemands(propQuotationId ? dRes.data.filter((d: any) => !d.quotation_id || Number(d.quotation_id) === Number(propQuotationId)) : dRes.data);
      }
      if (invRes.success && Array.isArray(invRes.data)) {
        setInvoices(propQuotationId ? invRes.data.filter((i: any) => !i.quotation_id || Number(i.quotation_id) === Number(propQuotationId)) : invRes.data);
      }
      if (sRes.success && Array.isArray(sRes.data)) {
        setSurveys(propQuotationId ? sRes.data.filter((s: any) => !s.quotation_id || Number(s.quotation_id) === Number(propQuotationId)) : sRes.data);
      }

      if (itRes.success && Array.isArray(itRes.data)) {
        setInvoiceTemplates(itRes.data);
        if (itRes.data[0] && !selectedInvTplId) setSelectedInvTplId(String(itRes.data[0].template_id));
      }
      if (rtRes.success && Array.isArray(rtRes.data)) {
        setReceiptTemplates(rtRes.data);
      }
      if (stRes.success && Array.isArray(stRes.data)) {
        setSurveyTemplates(stRes.data);
        if (stRes.data[0] && !selectedSrvTplId) setSelectedSrvTplId(String(stRes.data[0].template_id));
        if (stRes.data[0] && selectedSrvTplIds.length === 0) setSelectedSrvTplIds([Number(stRes.data[0].template_id)]);
      }
      if (qRes.success && qRes.data) {
        setQuotationsSummary(qRes.data);
        const approvedList = qRes.data.approved_quotations || (qRes.data.quotations || []).filter((q: any) => q.status === 'approved');
        const pendingList = qRes.data.pending_quotations || (qRes.data.quotations || []).filter((q: any) => q.status !== 'approved');
        setQuotations(approvedList);
        setPendingQuotations(pendingList);
        if (approvedList[0] && !extraQuoteForm.parent_quotation_id) {
          setExtraQuoteForm((f) => ({ ...f, parent_quotation_id: String(approvedList[0].quotation_id) }));
        }
        const activeQ = propQuotationId
          ? String(propQuotationId)
          : (selectedQuotationId === 'customer_project' || selectedQuotationId === 'all' || approvedList.some((q: any) => String(q.quotation_id) === selectedQuotationId)
            ? selectedQuotationId
            : 'customer_project');
        if (activeQ !== selectedQuotationId) setSelectedQuotationId(activeQ);
        await loadSlabs(activeQ, selectedCustomerId, approvedList);
      }
      if (aRes.success && Array.isArray(aRes.data)) {
        setCustomers(aRes.data.filter((a: any) => a.customer_id));
      }
    } finally {
      setLoading(false);
    }
  };

  const isSingleCustomer =
    customerManagementType === 'single_customer' ||
    (customerManagementType !== 'multiple_customers' && customers.some((c: any) => c.is_single_project_customer));

  useEffect(() => {
    if (isSingleCustomer && billingFrequency !== 'milestone') {
      setBillingFrequency('milestone');
    }
  }, [isSingleCustomer, billingFrequency]);

  useEffect(() => {
    loadAll();
  }, [projectId]);

  useEffect(() => {
    loadSlabs(selectedQuotationId, selectedCustomerId);
  }, [selectedQuotationId, selectedCustomerId]);

  const handleRaiseDemand = async (quotationId: number, slabId: number, forceWithoutSurvey?: boolean) => {
    setBusy(true);
    try {
      const withoutSurvey = forceWithoutSurvey ?? (demandSurveyMode === 'without_survey');
      const isCustomerProject = !quotationId || selectedQuotationId === 'customer_project';
      const res = isCustomerProject
        ? await apiRequest(`/projects/${projectId}/customer-slabs/demand`, {
            method: 'POST',
            body: JSON.stringify({
              slab_id: slabId,
              customer_id: selectedCustomerId ? Number(selectedCustomerId) : undefined,
              billing_frequency: billingFrequency,
              billing_period: billingFrequency !== 'milestone' ? billingPeriod : undefined,
              without_survey: withoutSurvey,
            }),
          })
        : await apiRequest('/demands/from-slab', {
            method: 'POST',
            body: JSON.stringify({
              quotation_id: quotationId,
              slab_id: slabId,
              customer_id: selectedCustomerId ? Number(selectedCustomerId) : undefined,
              without_survey: withoutSurvey,
            }),
          });
      if (res.success) {
        showSuccess('Demand raised for payment term');
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to raise demand');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGenerateAllEligible = async () => {
    setBusy(true);
    try {
      if (selectedQuotationId === 'customer_project') {
        const withoutSurvey = demandSurveyMode === 'without_survey';
        const eligibleList = (slabData?.slabs || []).filter((s: any) => withoutSurvey ? (s.is_eligible || s.is_eligible_without_survey) : s.is_eligible);
        let cnt = 0;
        for (const s of eligibleList) {
          const r = await apiRequest(`/projects/${projectId}/customer-slabs/demand`, {
            method: 'POST',
            body: JSON.stringify({
              slab_id: s.id,
              customer_id: selectedCustomerId ? Number(selectedCustomerId) : undefined,
              billing_frequency: billingFrequency,
              billing_period: billingFrequency !== 'milestone' ? billingPeriod : undefined,
              without_survey: withoutSurvey,
            }),
          });
          if (r.success) cnt++;
        }
        showSuccess(`Generated ${cnt} eligible customer demand(s)`);
        await loadAll();
        onRefreshParent();
        return;
      }
      const res = await apiRequest<any>('/demands/generate-eligible', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          quotation_id: selectedQuotationId === 'all' ? 0 : Number(selectedQuotationId),
          customer_id: selectedCustomerId ? Number(selectedCustomerId) : undefined,
        }),
      });
      if (res.success) {
        showSuccess(`Generated ${res.data?.generated_count || 0} eligible demand(s)`);
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateExtraQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    const parentId = Number(extraQuoteForm.parent_quotation_id || quotations[0]?.quotation_id || 0);
    if (!parentId) return showError('Select an approved parent quotation first');
    if (!extraQuoteForm.extra_reason.trim()) return showError('Reason is mandatory for extra payment / quotation');
    if (Number(extraQuoteForm.subtotal_amount || 0) <= 0) return showError('Enter a valid amount greater than 0');

    setBusy(true);
    try {
      const res = await apiRequest<any>(`/quotations/${parentId}/extra`, {
        method: 'POST',
        body: JSON.stringify({
          extra_reason: extraQuoteForm.extra_reason.trim(),
          subtotal_amount: Number(extraQuoteForm.subtotal_amount),
          tax_percentage: Number(extraQuoteForm.tax_percentage || 0),
          slab_name: extraQuoteForm.slab_name.trim() || undefined,
        }),
      });
      if (res.success) {
        showSuccess('Extra quotation & payment slab added');
        setIsExtraQuoteOpen(false);
        setExtraQuoteForm((f) => ({ ...f, extra_reason: '', subtotal_amount: '', slab_name: '' }));
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to create extra quotation');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifySurvey) return;
    const res = await apiRequest(`/site-surveys/${verifySurvey.survey_id}/verify`, {
      method: 'POST',
      body: JSON.stringify({ certified_percent: Number(certifiedPct) }),
    });
    if (res.success) {
      showSuccess(`Site survey verified at ${certifiedPct}%`);
      setVerifySurvey(null);
      await loadAll();
      onRefreshParent();
    } else {
      showError(res.message || 'Verification failed');
    }
  };

  const openLivePreview = async (title: string, endpoint: string, filename: string) => {
    setPreviewDoc({ title, endpoint, filename, blobUrl: '', loading: true });
    try {
      const token = localStorage.getItem('token') || localStorage.getItem('access_token') || '';
      const baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';
      const resp = await fetch(`${baseUrl}${endpoint}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        setPreviewDoc({ title, endpoint, filename, blobUrl: url, loading: false });
      } else {
        setPreviewDoc((p) => p ? { ...p, loading: false } : null);
        showError('Preview failed to load');
      }
    } catch {
      setPreviewDoc((p) => p ? { ...p, loading: false } : null);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceDemand) return;
    if (invoiceTemplates.length > 0 && !selectedInvTplId) {
      return showError('Please select a country-wise Invoice Template');
    }
    if (surveyTemplates.length > 0 && selectedSrvTplIds.length === 0) {
      return showError('Please select at least one Site Survey Template');
    }
    const res = await apiRequest(`/demands/${invoiceDemand.demand_id}/invoice`, {
      method: 'POST',
      body: JSON.stringify({
        invoice_template_id: selectedInvTplId ? Number(selectedInvTplId) : undefined,
        survey_template_id: selectedSrvTplIds[0] || (selectedSrvTplId ? Number(selectedSrvTplId) : undefined),
        survey_template_ids: selectedSrvTplIds,
        with_survey: withSurveyPdf,
      }),
    });
    if (res.success) {
      showSuccess('Invoice created with selected country & survey templates');
      setInvoiceDemand(null);
      await loadAll();
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to create invoice');
    }
  };

  const handleCreateExtraInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (invoiceTemplates.length > 0 && !extraInvForm.invoice_template_id) {
      return showError('Please select a compulsory Master Invoice Template');
    }
    const res = await apiRequest('/invoices/extra', {
      method: 'POST',
      body: JSON.stringify({
        quotation_id: Number(extraInvForm.quotation_id || selectedQuotationId),
        amount: Number(extraInvForm.amount),
        extra_reason: extraInvForm.extra_reason,
        invoice_template_id: extraInvForm.invoice_template_id ? Number(extraInvForm.invoice_template_id) : undefined,
      }),
    });
    if (res.success) {
      showSuccess('Extra Work Invoice created');
      setIsExtraInvOpen(false);
      setExtraInvForm({ quotation_id: '', amount: '', extra_reason: '', invoice_template_id: '' });
      await loadAll();
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to create extra invoice');
    }
  };

  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptTarget?.invoice_id) return;
    if (invoiceTemplates.length > 0 && !receiptForm.template_id && !selectedInvTplId) {
      return showError('Please select a compulsory Receipt / Invoice Template');
    }
    const res = await apiRequest(`/invoices/${receiptTarget.invoice_id}/payments`, {
      method: 'POST',
      body: JSON.stringify({
        payment_date: receiptForm.payment_date,
        amount: Number(receiptForm.amount),
        payment_method: receiptForm.payment_method,
        reference_number: receiptForm.reference_number || null,
        template_id: receiptForm.template_id ? Number(receiptForm.template_id) : (selectedInvTplId ? Number(selectedInvTplId) : undefined),
      }),
    });
    if (res.success) {
      showSuccess('Receipt payment recorded & receipt generated');
      setReceiptTarget(null);
      await loadAll();
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to record receipt');
    }
  };

  const handleCreatePendingDemand = async (invoiceId: number) => {
    setBusy(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/invoices/${invoiceId}/pending-demand`, {
        method: 'POST',
      });
      if (res.success) {
        showSuccess(`Pending balance demand ${res.data?.demand_number || ''} created`);
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to generate pending demand');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleExportPaymentsCsv = () => {
    const headers = ['Demand #', 'Invoice #', 'Customer', 'Type', 'Total', 'Paid', 'Pending', 'Status'];
    const rows = demands.map((d) => {
      const linkedInv = d.invoice_id ? invoices.find((i) => Number(i.invoice_id) === Number(d.invoice_id)) : null;
      const tot = Number(linkedInv?.total_amount ?? d.grand_total ?? 0);
      const paid = Number(linkedInv?.paid_amount ?? 0);
      const unpaid = Math.max(0, tot - paid);
      return [
        d.demand_number || '',
        d.invoice_number || '',
        (d.customer_name || '').replace(/,/g, ' '),
        d.is_extra ? `Extra: ${(d.extra_reason || '').replace(/,/g, ' ')}` : (d.demand_type || ''),
        tot.toFixed(2),
        paid.toFixed(2),
        unpaid.toFixed(2),
        linkedInv ? (paid >= tot - 0.01 ? 'Paid' : paid > 0 ? 'Partial' : 'Invoiced') : d.status,
      ].join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Project-${projectId}-Customer-Payments-Report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading single-page billing pipeline...</div>;
  }

  // Compute unified Total / Paid / Pending Counts & Amounts
  const activeInvoices = invoices.filter((i) => i.status !== 'cancelled' && !i.is_credit_note);
  const totalContract = Number(quotationsSummary?.totals?.combined_total || 0);
  const totalInvoiced = activeInvoices.reduce((s, i) => s + Number(i.total_amount || 0), 0);
  const totalPaid = activeInvoices.reduce((s, i) => s + Number(i.paid_amount || 0), 0);
  const totalPending = Math.max(0, totalInvoiced - totalPaid);
  const unbilledRemaining = Math.max(0, totalContract - totalInvoiced);
  const paidCount = activeInvoices.filter((i) => Number(i.paid_amount || 0) >= Number(i.total_amount || 0) && Number(i.total_amount || 0) > 0).length;
  const unpaidCount = Math.max(0, activeInvoices.length - paidCount);

  const metrics = slabData?.metrics || quotationsSummary?.metrics || { reported_percent: 0, certified_percent: 0 };
  const slabs = slabData?.slabs || [];
  const eligibleCount = slabs.filter((s: any) => s.is_eligible).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* TOP KPI SUMMARY BAR (Total, Paid, Pending Amounts & Counts) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.7rem' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.8rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Contract Total ({quotations.length} Quotes)</div>
          <div style={{ fontWeight: 800, fontSize: '1.02rem', color: 'var(--text-primary)', marginTop: '0.2rem' }}>{fmt(totalContract)}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.8rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Invoiced ({activeInvoices.length} Invoices)</div>
          <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#3b82f6', marginTop: '0.2rem' }}>{fmt(totalInvoiced)}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.8rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Paid / Collected ({paidCount} Paid)</div>
          <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#10b981', marginTop: '0.2rem' }}>{fmt(totalPaid)}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.8rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Pending / Unpaid ({unpaidCount} Open)</div>
          <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#ef4444', marginTop: '0.2rem' }}>{fmt(totalPending)}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.8rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Unbilled Remaining</div>
          <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#f59e0b', marginTop: '0.2rem' }}>{fmt(unbilledRemaining)}</div>
        </div>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.8rem' }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Certified / Reported %</div>
          <div style={{ fontWeight: 800, fontSize: '1.02rem', color: '#4f46e5', marginTop: '0.2rem' }}>{metrics.certified_percent}% / {metrics.reported_percent}%</div>
        </div>
      </div>

      {/* UNIFIED CONTROLS BAR: Customer-Side Billing Frequency + Customer + Reports */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem', background: 'var(--bg-card)', padding: '0.85rem 1rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="form-input"
            value={isSingleCustomer ? 'milestone' : billingFrequency}
            onChange={(e) => setBillingFrequency(e.target.value as any)}
            disabled={isSingleCustomer}
            style={{ width: '235px' }}
            title={isSingleCustomer ? 'Single Customer projects use Slab-Wise Payment Only' : 'Select Customer Billing Mode'}
          >
            <option value="milestone">Milestone / Slab-Wise (100%)</option>
            {!isSingleCustomer && <option value="monthly">Monthly Billing (Optional)</option>}
            {!isSingleCustomer && <option value="yearly">Yearly / One-Time Billing</option>}
          </select>
          {!isSingleCustomer && billingFrequency !== 'milestone' && (
            <input
              className="form-input"
              type={billingFrequency === 'monthly' ? 'month' : 'number'}
              value={billingFrequency === 'monthly' ? billingPeriod.slice(0, 7) : billingPeriod.slice(0, 4)}
              onChange={(e) => setBillingPeriod(e.target.value)}
              style={{ width: '145px' }}
              placeholder={billingFrequency === 'yearly' ? 'Year (e.g. 2026)' : ''}
            />
          )}
          {customers.length > 0 && (
            isSingleCustomer && customers[0]?.is_single_project_customer ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.4rem 0.75rem', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', fontSize: '0.82rem', fontWeight: 600 }}>
                <span>Customer: {customers[0].customer_name}</span>
                <Badge variant="success">Slab-Wise Only</Badge>
              </div>
            ) : (
              <select
                className="form-input"
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                style={{ width: '240px' }}
              >
                <option value="">All / Project Level (Single)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.customer_id}>
                    {c.customer_name} {c.unit_number ? `(${c.unit_number})` : ''} — {fmt(c.agreement_value)}
                  </option>
                ))}
              </select>
            )
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className="form-input"
            value={demandSurveyMode}
            onChange={(e) => setDemandSurveyMode(e.target.value as 'with_survey' | 'without_survey')}
            style={{ fontSize: '0.78rem', padding: '0.35rem 0.6rem', maxWidth: '250px', fontWeight: 600 }}
            title="Choose whether demand generation requires a verified Site Survey or uses Reported Work %"
          >
            <option value="with_survey">With Site Survey (Certified %)</option>
            <option value="without_survey">Without Site Survey (Reported %)</option>
          </select>
          {eligibleCount > 0 && (
            <Button variant="primary" onClick={handleGenerateAllEligible} disabled={busy}>
              <Sparkles size={14} /> Generate All Eligible ({eligibleCount})
            </Button>
          )}
          <Button variant="secondary" onClick={() => onSelectTab('site-surveys')}>
            <Camera size={14} /> + New Site Survey
          </Button>
          <Button variant="secondary" onClick={() => downloadWithAuth(`/invoices/projects/${projectId}/statement-pdf`, { filename: `Customer-Statement-Project-${projectId}.pdf` })}>
            <Download size={14} /> Customer Statement PDF
          </Button>
          <Button variant="secondary" onClick={() => downloadWithAuth(`/reports/project-profit-loss/pdf?project_id=${projectId}`, { filename: `Project-${projectId}-PnL-Report.pdf` })}>
            <Download size={14} /> P&amp;L Report PDF
          </Button>
          <Button variant="secondary" onClick={handleExportPaymentsCsv}>
            <Download size={14} /> Export CSV
          </Button>
        </div>
      </div>

      {/* GREEN MILESTONE PAYMENT ALERT BANNER */}
      {(() => {
        const eligibleSlabs = slabs.filter((s: any) => s.is_eligible);
        const totalPct = eligibleSlabs.reduce((acc: number, s: any) => acc + Number(s.percentage || 0), 0);
        const totalAmt = eligibleSlabs.reduce((acc: number, s: any) => acc + Number(s.computed_amount || 0), 0);
        if (eligibleSlabs.length > 0) {
          return (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', padding: '0.85rem 1.05rem', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.12)', border: '1.5px solid #10b981', color: 'var(--text-primary)' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
                <CheckCircle2 size={20} color="#059669" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                <div style={{ fontSize: '0.84rem' }}>
                  <strong style={{ color: '#059669' }}>
                    {eligibleSlabs.length === 1
                      ? `Milestone Payment Ready (${totalPct.toFixed(0)}% Completed):`
                      : `${eligibleSlabs.length} Payment Terms Ready (${totalPct.toFixed(0)}% Unpaid Completed Work):`}
                  </strong>{' '}
                  Certified completion is <strong>{metrics.certified_percent}%</strong>. Ready to collect <strong>{fmt(totalAmt)}</strong> for:{' '}
                  <span>{eligibleSlabs.map((s: any) => `${s.slab_name} (${Number(s.percentage)}%)`).join(' • ')}</span>
                </div>
              </div>
              <Button variant="primary" onClick={handleGenerateAllEligible} disabled={busy}>
                <Sparkles size={14} /> Raise All Eligible ({eligibleSlabs.length})
              </Button>
            </div>
          );
        }
        return null;
      })()}

      {/* STEP 1: PAYMENT SLABS SCHEDULE (30%, 20%, ... — SINGLE & MULTI CUSTOMER) */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.88rem' }}>Step 1: Payment Slabs Schedule & Completion Eligibility</strong>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
            Certified Completion: <strong style={{ color: '#4f46e5' }}>{metrics.certified_percent}%</strong>
          </span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: '820px', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '0.55rem 0.75rem' }}>Quotation</th>
                <th style={{ padding: '0.55rem 0.75rem' }}>#</th>
                <th style={{ padding: '0.55rem 0.75rem' }}>Slab Name</th>
                <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Slab %</th>
                <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Cumulative %</th>
                <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Slab Amount</th>
                <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Paid</th>
                <th style={{ padding: '0.55rem 0.75rem' }}>Status</th>
                <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {slabs.length === 0 ? (
                <tr><td colSpan={9} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>No payment slabs configured for approved quotations.</td></tr>
              ) : (
                slabs.map((s: any) => {
                  const isGreenHighlight = s.is_eligible || (!s.demand && !s.invoice && Number(metrics.reported_percent || 0) >= Number(s.cumulative_percent || 0));
                  return (
                  <tr
                    key={`${s.quotation_id}-${s.id}`}
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      background: s.is_eligible ? 'rgba(16, 185, 129, 0.12)' : isGreenHighlight ? 'rgba(16, 185, 129, 0.06)' : undefined,
                      borderLeft: isGreenHighlight ? '4px solid #10b981' : undefined,
                    }}
                  >
                    <td style={{ padding: '0.55rem 0.75rem' }}>
                      <div style={{ fontWeight: 700 }}>{s.quotation_code}</div>
                      {s.is_extra ? (
                        <div style={{ fontSize: '0.68rem', color: '#d97706', fontWeight: 600 }}>
                          EXTRA{s.extra_reason ? `: ${s.extra_reason}` : ''}
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Original</div>
                      )}
                    </td>
                    <td style={{ padding: '0.55rem 0.75rem', fontWeight: 700 }}>{s.index}</td>
                    <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>{s.slab_name}</td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: '#4f46e5', fontWeight: 700 }}>{Number(s.percentage).toFixed(1)}%</td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{Number(s.cumulative_percent).toFixed(1)}%</td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>{fmt(s.computed_amount)}</td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmt(s.paid_amount)}</td>
                    <td style={{ padding: '0.55rem 0.75rem' }}>
                      <Badge variant={s.computed_status === 'Paid' ? 'success' : s.computed_status === 'Eligible' ? 'warning' : s.computed_status === 'Overdue' ? 'danger' : 'info'}>
                        {s.computed_status}
                      </Badge>
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>{s.eligibility_reason}</div>
                    </td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>
                      {s.is_eligible ? (
                        <Button variant="primary" onClick={() => handleRaiseDemand(s.quotation_id, s.id, false)} disabled={busy}>
                          Raise Demand
                        </Button>
                      ) : demandSurveyMode === 'without_survey' && s.is_eligible_without_survey ? (
                        <Button variant="primary" onClick={() => handleRaiseDemand(s.quotation_id, s.id, true)} disabled={busy}>
                          Raise Demand (No Survey)
                        </Button>
                      ) : demandSurveyMode === 'with_survey' && s.is_eligible_without_survey && !s.demand && !s.invoice ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            if (surveys.length > 0) {
                              setVerifySurvey(surveys[0]);
                              setCertifiedPct(String(Math.max(Number(metrics.reported_percent || 0), Number(s.cumulative_percent || 0))));
                            } else {
                              onSelectTab('site-surveys');
                            }
                          }}
                          disabled={busy}
                          title="Verify Site Survey completion % to unlock demand generation"
                        >
                          <CheckCircle2 size={12} /> Verify Survey
                        </Button>
                      ) : s.invoice ? (
                        <span style={{ color: '#10b981', fontSize: '0.76rem', fontWeight: 600 }}><CheckCircle2 size={13} style={{ verticalAlign: 'middle' }} /> {s.invoice.invoice_number}</span>
                      ) : s.demand ? (
                        <span style={{ color: '#4f46e5', fontSize: '0.76rem', fontWeight: 600 }}>{s.demand.demand_number}</span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}><AlertCircle size={12} style={{ verticalAlign: 'middle' }} /> Pending %</span>
                      )}
                    </td>
                  </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* STEP 2: SITE SURVEYS VERIFICATION */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.9rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.6rem' }}>
          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Step 2: Site Surveys & Certified Completion % ({surveys.length})</div>
          {surveyTemplates.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Survey Template *:</span>
              <select
                className="form-input"
                value={selectedSrvTplId}
                onChange={(e) => setSelectedSrvTplId(e.target.value)}
                style={{ fontSize: '0.76rem', padding: '0.28rem 0.5rem', maxWidth: '240px' }}
              >
                {surveyTemplates.map((st: any) => (
                  <option key={st.template_id} value={String(st.template_id)}>
                    {st.template_name}{st.is_default ? ' (Default)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
        {surveys.length === 0 ? (
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>No site surveys recorded yet. Click "+ New Site Survey" above to add inspection photos & verify %.</div>
        ) : (
          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {surveys.map((s) => (
              <div key={s.survey_id} style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.65rem 0.85rem', minWidth: '240px', background: 'var(--bg-secondary)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{s.survey_code}</strong>
                  <Badge variant={s.status === 'verified' ? 'success' : 'warning'}>{s.status} {s.certified_percent != null ? `(${s.certified_percent}%)` : ''}</Badge>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Date: {s.survey_date ? String(s.survey_date).slice(0, 10) : '-'}</div>
                <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.25rem' }}>
                  <Button variant="primary" onClick={() => { setVerifySurvey(s); setCertifiedPct(String(s.certified_percent || 40)); }}>
                    <CheckCircle2 size={12} /> Verify %
                  </Button>
                  <Button variant="secondary" onClick={() => downloadWithAuth(`/site-surveys/${s.survey_id}/pdf${selectedSrvTplId ? `?template_id=${selectedSrvTplId}` : ''}`, { filename: `Survey-${s.survey_code}.pdf`, openInNewTab: true })}>
                    <Download size={12} /> PDF
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* STEP 3: DEMANDS -> INVOICES -> RECEIPTS TABLE (PAID & UNPAID COSTING) */}
      <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px', background: 'var(--bg-card)' }}>
        <div style={{ padding: '0.75rem 1rem', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', fontWeight: 700, fontSize: '0.88rem' }}>
          Step 3: Demands, Invoices & Receipts ({demands.length} Demands • {activeInvoices.length} Invoices)
        </div>
        <table style={{ width: '100%', minWidth: '900px', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'var(--bg-secondary)' }}>
              <th style={{ padding: '0.6rem' }}>Demand / Invoice #</th>
              <th style={{ padding: '0.6rem' }}>Customer</th>
              <th style={{ padding: '0.6rem' }}>Type / Reason</th>
              <th style={{ padding: '0.6rem', textAlign: 'right' }}>Total</th>
              <th style={{ padding: '0.6rem', textAlign: 'right' }}>Paid</th>
              <th style={{ padding: '0.6rem', textAlign: 'right' }}>Unpaid</th>
              <th style={{ padding: '0.6rem' }}>Status</th>
              <th style={{ padding: '0.6rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {demands
              .filter((d) => !selectedCustomerId || Number(d.customer_id) === Number(selectedCustomerId))
              .map((d) => {
              const linkedInv = d.invoice_id ? activeInvoices.find((i) => Number(i.invoice_id) === Number(d.invoice_id)) : null;
              const tot = Number(linkedInv?.total_amount ?? d.grand_total ?? 0);
              const paid = Number(linkedInv?.paid_amount ?? 0);
              const unpaid = Math.max(0, tot - paid);
              const isPaid = linkedInv && paid >= tot - 0.01 && tot > 0;
              return (
                <tr key={d.demand_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.55rem' }}>
                    <div style={{ fontWeight: 700 }}>{d.demand_number}</div>
                    {d.invoice_number && <div style={{ fontSize: '0.74rem', color: '#4f46e5', fontWeight: 600 }}>{d.invoice_number}</div>}
                  </td>
                  <td style={{ padding: '0.55rem' }}>{d.customer_name}</td>
                  <td style={{ padding: '0.55rem' }}>
                    {d.is_extra ? <Badge variant="warning">Extra Work</Badge> : d.demand_type}
                    {d.extra_reason ? <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{d.extra_reason}</div> : null}
                  </td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{fmt(tot)}</td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmt(paid)}</td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', color: unpaid > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: 700 }}>{fmt(unpaid)}</td>
                  <td style={{ padding: '0.55rem' }}>
                    <Badge variant={isPaid ? 'success' : linkedInv ? 'info' : 'warning'}>
                      {isPaid ? 'Paid' : linkedInv ? (paid > 0 ? 'Partial' : 'Invoiced') : d.status}
                    </Badge>
                  </td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        if (d.invoice_id) {
                          setLivePreviewInvoiceId(Number(d.invoice_id));
                        } else {
                          openLivePreview(
                            `Preview Demand (${d.demand_number})`,
                            `/demands/${d.demand_id}/pdf`,
                            `Demand-${d.demand_number}.pdf`
                          );
                        }
                      }}
                    >
                      <FileText size={12} /> Preview
                    </Button>
                    <Button variant="secondary" onClick={() => downloadWithAuth(d.invoice_id ? `/invoices/${d.invoice_id}/pdf` : `/demands/${d.demand_id}/pdf`, { filename: d.invoice_id ? `Invoice-${d.invoice_number}.pdf` : `Demand-${d.demand_number}.pdf` })}>
                      <Download size={12} /> {d.invoice_id ? 'Invoice PDF' : 'Demand PDF'}
                    </Button>
                    {d.survey_id && (
                      <Button variant="secondary" onClick={() => openLivePreview(`Preview Site Survey (${d.demand_number})`, `/demands/${d.demand_id}/survey-pdf`, `Survey-${d.demand_number}.pdf`)}>
                        <Camera size={12} /> Survey Preview/PDF
                      </Button>
                    )}
                    {!d.invoice_id && d.status !== 'cancelled' && (
                      <Button variant="primary" onClick={() => setInvoiceDemand(d)}>
                        Create Invoice
                      </Button>
                    )}
                    <Button variant="secondary" onClick={() => setEmailDemand(d)} title="Send Demand Receipt, Site Survey & Invoice to Customer">
                      <Mail size={12} /> Send to Customer
                    </Button>
                    {d.invoice_id && paid > 0 && (
                      <Button
                        variant="secondary"
                        onClick={() => openLivePreview(
                          `Payment Receipt (${d.invoice_number})`,
                          `/invoices/${d.invoice_id}/pdf?receipt=1`,
                          `Payment-Receipt-${d.invoice_number}.pdf`
                        )}
                        title="Preview / Download Payment Receipt PDF"
                      >
                        <Download size={12} /> Receipt PDF
                      </Button>
                    )}
                    {d.invoice_id && unpaid > 0.01 && (
                      <>
                        <Button
                          variant="primary"
                          onClick={() => {
                            setReceiptTarget({ invoice_id: d.invoice_id, invoice_number: d.invoice_number, unpaid });
                            setReceiptForm({
                              payment_date: new Date().toISOString().slice(0, 10),
                              amount: String(unpaid.toFixed(2)),
                              payment_method: 'Bank Transfer',
                              reference_number: '',
                              template_id: selectedInvTplId || '',
                            });
                          }}
                        >
                          <Wallet size={12} /> Record Receipt
                        </Button>
                        {paid > 0 && (
                          <Button
                            variant="secondary"
                            onClick={() => handleCreatePendingDemand(d.invoice_id)}
                            disabled={busy}
                            title="Generate a new demand for the remaining unpaid balance"
                          >
                            Pending Demand ({fmt(unpaid)})
                          </Button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Verify Site Survey Modal */}
      <Modal isOpen={!!verifySurvey} onClose={() => setVerifySurvey(null)} size="sm" title={`Verify Survey: ${verifySurvey?.survey_code || ''}`}>
        <form onSubmit={handleVerifySurvey} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Certified Completion (%) *</label>
            <input type="number" step="0.01" min="0" max="100" required className="form-input" value={certifiedPct} onChange={(e) => setCertifiedPct(e.target.value)} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setVerifySurvey(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Verify & Certify</Button>
          </div>
        </form>
      </Modal>

      {/* Create Invoice with Country-Wise & Multi-Survey Template Selection Modal */}
      <Modal isOpen={!!invoiceDemand} onClose={() => setInvoiceDemand(null)} size="md" title={`Create Invoice from ${invoiceDemand?.demand_number || ''}`}>
        <form onSubmit={handleCreateInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select Country-Wise Invoice Template *</label>
            <select className="form-input" required={invoiceTemplates.length > 0} value={selectedInvTplId} onChange={(e) => setSelectedInvTplId(e.target.value)}>
              {invoiceTemplates.map((t) => (
                <option key={t.template_id} value={t.template_id}>{t.template_name} ({t.design_style})</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select Site Survey Template(s) * (Single or Multiple)</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '140px', overflowY: 'auto', padding: '0.5rem', border: '1px solid var(--border-color)', borderRadius: '8px', background: 'var(--bg-secondary)' }}>
              {surveyTemplates.length === 0 ? (
                <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>No survey templates configured</span>
              ) : (
                surveyTemplates.map((t) => {
                  const tid = Number(t.template_id);
                  const checked = selectedSrvTplIds.includes(tid);
                  return (
                    <label key={tid} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) setSelectedSrvTplIds([...selectedSrvTplIds, tid]);
                          else setSelectedSrvTplIds(selectedSrvTplIds.filter((id) => id !== tid));
                        }}
                      />
                      <span>{t.template_name} ({t.design_style})</span>
                    </label>
                  );
                })
              )}
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
            <input type="checkbox" checked={withSurveyPdf} onChange={(e) => setWithSurveyPdf(e.target.checked)} />
            Attach Site Survey Report to Invoice PDF
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setInvoiceDemand(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Generate Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Live Preview Modal before Multi-Format PDF Download */}
      <Modal
        isOpen={!!previewDoc}
        onClose={() => {
          if (previewDoc?.blobUrl) URL.revokeObjectURL(previewDoc.blobUrl);
          setPreviewDoc(null);
        }}
        title={previewDoc?.title || 'Document Preview'}
        size="xl"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            {previewDoc && (
              <Button
                variant="primary"
                onClick={() => downloadWithAuth(previewDoc.endpoint, { filename: previewDoc.filename })}
              >
                <Download size={14} /> Download PDF
              </Button>
            )}
          </div>
          {previewDoc?.loading ? (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading PDF preview...</div>
          ) : previewDoc?.blobUrl ? (
            <iframe title="Live PDF Preview" src={previewDoc.blobUrl} style={{ width: '100%', height: '620px', border: '1px solid var(--border-color)', borderRadius: '8px' }} />
          ) : (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Preview unavailable; use Download PDF above.</div>
          )}
        </div>
      </Modal>

      {/* Inline Record Receipt Modal */}
      <Modal isOpen={!!receiptTarget} onClose={() => setReceiptTarget(null)} size="sm" title={`Record Receipt: ${receiptTarget?.invoice_number || ''}`}>
        <form onSubmit={handleRecordReceipt} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Amount ({currencySymbol}) *</label>
            <input type="number" step="0.01" min="0.01" required className="form-input" value={receiptForm.amount} onChange={(e) => setReceiptForm({ ...receiptForm, amount: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Payment Date *</label>
            <input type="date" required className="form-input" value={receiptForm.payment_date} onChange={(e) => setReceiptForm({ ...receiptForm, payment_date: e.target.value })} />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Receipt Design Template (Country-Wise Master) *</label>
            <select className="form-input" required value={receiptForm.template_id} onChange={(e) => setReceiptForm({ ...receiptForm, template_id: e.target.value })}>
              <option value="">-- Select Receipt Template (Compulsory) --</option>
              {(receiptTemplates.length > 0 ? receiptTemplates : invoiceTemplates).map((t) => (
                <option key={t.template_id} value={t.template_id}>{t.template_name} ({t.design_style})</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Payment Method</label>
            <select className="form-input" value={receiptForm.payment_method} onChange={(e) => setReceiptForm({ ...receiptForm, payment_method: e.target.value })}>
              <option value="Bank Transfer">Bank Transfer / NEFT / RTGS</option>
              <option value="Cheque">Cheque</option>
              <option value="Cash">Cash</option>
              <option value="Card">Card / Online</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reference / UTR No.</label>
            <input className="form-input" value={receiptForm.reference_number} onChange={(e) => setReceiptForm({ ...receiptForm, reference_number: e.target.value })} placeholder="Transaction reference" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setReceiptTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Receipt</Button>
          </div>
        </form>
      </Modal>

      {/* Extra Work Invoice Modal */}
      <Modal isOpen={isExtraInvOpen} onClose={() => setIsExtraInvOpen(false)} size="md" title="Create Extra Work Payment Invoice (With Reason)">
        <form onSubmit={handleCreateExtraInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Quotation *</label>
            <select className="form-input" required value={extraInvForm.quotation_id} onChange={(e) => setExtraInvForm({ ...extraInvForm, quotation_id: e.target.value })}>
              <option value="">-- Select Quotation --</option>
              {quotations.map((q) => (
                <option key={q.quotation_id} value={q.quotation_id}>{q.is_extra ? `Extra: ${q.quotation_code}` : `Original: ${q.quotation_code}`}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Extra Payment Reason *</label>
            <textarea className="form-input" required rows={2} value={extraInvForm.extra_reason} onChange={(e) => setExtraInvForm({ ...extraInvForm, extra_reason: e.target.value })} placeholder="Mandatory reason printed on extra invoice" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Amount ({currencySymbol}) *</label>
              <input type="number" step="0.01" min="0.01" required className="form-input" value={extraInvForm.amount} onChange={(e) => setExtraInvForm({ ...extraInvForm, amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Master Invoice Template *</label>
              <select className="form-input" required value={extraInvForm.invoice_template_id} onChange={(e) => setExtraInvForm({ ...extraInvForm, invoice_template_id: e.target.value })}>
                <option value="">-- Select Master Template (Compulsory) --</option>
                {invoiceTemplates.map((t) => (
                  <option key={t.template_id} value={t.template_id}>{t.template_name}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsExtraInvOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Extra Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* Add Extra Quotation / Payment Slab Modal */}
      <Modal
        isOpen={isExtraQuoteOpen}
        onClose={() => setIsExtraQuoteOpen(false)}
        title="Add Extra Quotation / Payment Slab (With Reason)"
        size="md"
      >
        <form onSubmit={handleCreateExtraQuotation} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Parent Approved Quotation *</label>
            <select
              className="form-input"
              value={extraQuoteForm.parent_quotation_id}
              onChange={(e) => setExtraQuoteForm({ ...extraQuoteForm, parent_quotation_id: e.target.value })}
              required
            >
              {quotations.map((q) => (
                <option key={q.quotation_id} value={q.quotation_id}>
                  {q.quotation_code} ({fmt(q.total_amount)})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Reason for Extra Payment / Variation *</label>
            <textarea
              className="form-input"
              rows={2}
              placeholder="e.g., Additional scope / client variation"
              value={extraQuoteForm.extra_reason}
              onChange={(e) => setExtraQuoteForm({ ...extraQuoteForm, extra_reason: e.target.value })}
              required
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Subtotal Amount ({currencySymbol}) *</label>
              <input
                className="form-input"
                type="number"
                min="0.01"
                step="0.01"
                value={extraQuoteForm.subtotal_amount}
                onChange={(e) => setExtraQuoteForm({ ...extraQuoteForm, subtotal_amount: e.target.value })}
                required
              />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Tax %</label>
              <input
                className="form-input"
                type="number"
                min="0"
                step="0.01"
                value={extraQuoteForm.tax_percentage}
                onChange={(e) => setExtraQuoteForm({ ...extraQuoteForm, tax_percentage: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Slab Label (Optional)</label>
            <input
              className="form-input"
              placeholder="e.g., Extra Work Variation #1 (100%)"
              value={extraQuoteForm.slab_name}
              onChange={(e) => setExtraQuoteForm({ ...extraQuoteForm, slab_name: e.target.value })}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsExtraQuoteOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>Create Extra Quotation &amp; Slab</Button>
          </div>
        </form>
      </Modal>
      <DemandEmailModal
        isOpen={!!emailDemand}
        onClose={() => setEmailDemand(null)}
        demand={emailDemand}
        onSuccess={loadAll}
      />
      {livePreviewInvoiceId && (
        <InvoiceLivePreviewModal
          isOpen={Boolean(livePreviewInvoiceId)}
          onClose={() => setLivePreviewInvoiceId(null)}
          invoiceId={livePreviewInvoiceId}
          templateId={selectedInvTplId ? Number(selectedInvTplId) : undefined}
        />
      )}
    </div>
  );
};
