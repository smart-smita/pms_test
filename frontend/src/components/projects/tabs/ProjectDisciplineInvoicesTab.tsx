import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  FileText, DollarSign, CheckCircle2, Clock, AlertCircle, Download,
  Plus, RefreshCw, Eye, Calendar, Layers, ArrowUpRight, Check,
  CreditCard, Building2, ShieldCheck, Sparkles, X, ChevronRight, FileSpreadsheet,
  Camera, Mail, Send
} from 'lucide-react';
import { apiRequest } from '../../../services/api';
import { showSuccess, showError, showWarning } from '../../../utils/toast';
import { Badge } from '../../common/Badge';
import { Button } from '../../common/Button';
import { Modal } from '../../common/Modal';
import { DemandReceiptModal } from '../../demands/DemandReceiptModal';
import { DemandSurveyModal } from '../../demands/DemandSurveyModal';
import { DemandEmailModal } from '../../demands/DemandEmailModal';

interface PaymentSlab {
  id: number;
  project_id?: number;
  quotation_id?: number;
  slab_name?: string;
  name?: string;
  description?: string;
  milestone_name?: string;
  percentage: number;
  calculated_amount?: number;
  amount?: number;
  fixed_amount?: number;
  status: 'pending' | 'billed' | 'partially_paid' | 'paid';
  invoice_id?: number | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
  invoice_date?: string | null;
  invoice_total?: number | null;
}

interface InvoiceItem {
  item_id: number;
  description: string;
  quantity: number;
  unit?: string;
  rate: number;
  amount: number;
  module_type?: string;
}

interface Invoice {
  invoice_id: number;
  invoice_number: string;
  project_id: number;
  project_name?: string;
  project_code?: string;
  customer_id?: number;
  customer_name?: string;
  customer_code?: string;
  customer_address?: string;
  slab_id?: number | null;
  slab_name?: string;
  milestone_name?: string;
  currency_code?: string;
  currency_symbol?: string;
  invoice_date: string;
  due_date: string;
  subtotal_amount: number;
  cgst_amount?: number;
  sgst_amount?: number;
  igst_amount?: number;
  tax_amount: number;
  total_amount: number;
  paid_amount?: number;
  outstanding_amount?: number;
  status: 'draft' | 'pending_approval' | 'approved' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';
  items?: InvoiceItem[];
}

interface ReceiptVoucher {
  receipt_id: number;
  receipt_number: string;
  receipt_date: string;
  project_id: number;
  customer_name?: string;
  payment_mode: string;
  instrument_reference?: string;
  bank_name?: string;
  total_amount_received: number;
  total_allocated: number;
  unallocated_balance: number;
  clearance_status: string;
  remarks?: string;
}

interface Props {
  projectId: number;
  onNavigate?: (page: string) => void;
}

export const ProjectDisciplineInvoicesTab: React.FC<Props> = ({ projectId, onNavigate }) => {
  const [slabs, setSlabs] = useState<PaymentSlab[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [receipts, setReceipts] = useState<ReceiptVoucher[]>([]);
  const [demands, setDemands] = useState<any[]>([]);
  const [projectInfo, setProjectInfo] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAutoProcessing, setIsAutoProcessing] = useState(false);

  // Modals state
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptTargetInvoice, setReceiptTargetInvoice] = useState<Invoice | null>(null);

  // Demand Modals state
  const [isReceiptDemandModalOpen, setIsReceiptDemandModalOpen] = useState(false);
  const [isSurveyDemandModalOpen, setIsSurveyDemandModalOpen] = useState(false);
  const [isEmailDemandModalOpen, setIsEmailDemandModalOpen] = useState(false);
  const [selectedDemandForEmail, setSelectedDemandForEmail] = useState<any | null>(null);

  // Receipt form state
  const [receiptForm, setReceiptForm] = useState({
    amount: '',
    receipt_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'NEFT/RTGS',
    instrument_reference: '',
    bank_name: 'HDFC Bank',
    remarks: '',
  });
  const [isSubmittingReceipt, setIsSubmittingReceipt] = useState(false);

  // Active currency resolution
  const currencySymbol = projectInfo?.currency_symbol || 
    (projectInfo?.currency_code ? projectInfo.currency_code : null) || 
    (invoices[0]?.currency_symbol || invoices[0]?.currency_code) || 
    'AED';
  const currencyCode = projectInfo?.currency_code || invoices[0]?.currency_code || 'AED';

  // Format currency helper
  const formatCurrency = (val: number | string | undefined | null) => {
    const num = Number(val || 0);
    return `${currencySymbol} ${num.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  // 1. Fetch All Slabs, Invoices, Receipts, Demands & Project Info
  const fetchData = useCallback(async (shouldAutoProcess = true) => {
    if (!projectId) return;
    setIsLoading(true);
    try {
      const [slabRes, invRes, rcpRes, projRes, dmdRes] = await Promise.all([
        apiRequest<PaymentSlab[]>(`/invoices/projects/${projectId}/slabs`),
        apiRequest<Invoice[]>(`/invoices?project_id=${projectId}`),
        apiRequest<ReceiptVoucher[]>(`/receipts?project_id=${projectId}`),
        apiRequest<any>(`/projects/${projectId}`),
        apiRequest<any[]>(`/demands?project_id=${projectId}`),
      ]);

      const fetchedSlabs = (slabRes.success && slabRes.data) ? slabRes.data : [];
      const fetchedInvoices = (invRes.success && invRes.data) ? invRes.data : [];
      const fetchedReceipts = (rcpRes.success && rcpRes.data) ? rcpRes.data : [];
      const fetchedDemands = (dmdRes.success && dmdRes.data) ? dmdRes.data : [];

      setSlabs(fetchedSlabs);
      setInvoices(fetchedInvoices);
      setReceipts(fetchedReceipts);
      setDemands(fetchedDemands);
      if (projRes.success && projRes.data) setProjectInfo(projRes.data);

      // Automated Milestone Invoicing Check:
      // If there are unbilled slabs, automatically process and generate invoices without requiring manual steps
      const unbilledSlabs = fetchedSlabs.filter((s) => !s.invoice_id || s.status === 'pending');
      if (shouldAutoProcess && unbilledSlabs.length > 0 && !isAutoProcessing) {
        setIsAutoProcessing(true);
        try {
          const genRes = await apiRequest('/invoices/generate', {
            method: 'POST',
            body: JSON.stringify({
              type: 'slab',
              project_id: projectId,
              module_type: 'discipline',
              slab_ids: unbilledSlabs.map((s) => s.id),
            }),
          });
          if (genRes.success) {
            showSuccess(`All ${unbilledSlabs.length} discipline milestone slab invoice(s) processed automatically.`);
            // Refetch without auto-processing loop
            const [slabRefresh, invRefresh] = await Promise.all([
              apiRequest<PaymentSlab[]>(`/invoices/projects/${projectId}/slabs`),
              apiRequest<Invoice[]>(`/invoices?project_id=${projectId}`),
            ]);
            if (slabRefresh.success && slabRefresh.data) setSlabs(slabRefresh.data);
            if (invRefresh.success && invRefresh.data) setInvoices(invRefresh.data);
          }
        } catch (_autoErr) {
          // Non-fatal or idempotent
        } finally {
          setIsAutoProcessing(false);
        }
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load project billing details');
    } finally {
      setIsLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  // Financial Metrics Computation
  const metrics = useMemo(() => {
    const contractValue = Number(projectInfo?.budget_amount || 0);
    const activeInvoices = invoices.filter((i) => i.status !== 'cancelled');
    const totalInvoiced = activeInvoices.reduce((sum, i) => sum + Number(i.total_amount || 0), 0);
    const totalReceived = receipts
      .filter((r) => r.clearance_status === 'cleared')
      .reduce((sum, r) => sum + Number(r.total_amount_received || 0), 0);
    const totalOutstanding = Math.max(0, totalInvoiced - totalReceived);
    const overdueCount = activeInvoices.filter((i) => {
      if (i.status === 'paid') return false;
      if (!i.due_date) return false;
      return new Date(i.due_date) < new Date();
    }).length;

    const billedPercent = contractValue > 0 ? Math.min(100, Math.round((totalInvoiced / contractValue) * 100)) : 0;

    return {
      contractValue,
      totalInvoiced,
      totalReceived,
      totalOutstanding,
      overdueCount,
      billedPercent,
      activeInvoiceCount: activeInvoices.length,
    };
  }, [projectInfo, invoices, receipts]);

  // View invoice details modal handler
  const handleOpenViewModal = async (inv: Invoice) => {
    setSelectedInvoice(inv);
    setIsViewModalOpen(true);
    // Fetch full invoice detail with items
    try {
      const res = await apiRequest<Invoice>(`/invoices/${inv.invoice_id}`);
      if (res.success && res.data) {
        setSelectedInvoice(res.data);
      }
    } catch (_err) {}
  };

  // Export consolidated ledger to CSV
  const handleExportCsv = () => {
    const pCode = projectInfo?.project_code || `PRJ-${projectId}`;
    const pName = projectInfo?.project_name || 'Project';
    const cName = projectInfo?.customer_name || 'Customer';

    // Build ledger entries
    const rows: { date: string; type: string; ref: string; particulars: string; debit: number; credit: number; balance: number; status: string }[] = [];
    let running = 0;

    // Invoices (Debits)
    invoices.forEach((inv) => {
      rows.push({
        date: inv.invoice_date || '',
        type: 'INVOICE',
        ref: inv.invoice_number,
        particulars: inv.slab_name || inv.milestone_name || 'Milestone Invoice',
        debit: Number(inv.total_amount || 0),
        credit: 0,
        balance: 0,
        status: inv.status,
      });
    });

    // Receipts (Credits)
    receipts.forEach((rcp) => {
      rows.push({
        date: rcp.receipt_date || '',
        type: 'RECEIPT',
        ref: rcp.receipt_number,
        particulars: `${rcp.payment_mode || 'Bank'} ${rcp.instrument_reference ? `(Ref: ${rcp.instrument_reference})` : ''}`,
        debit: 0,
        credit: Number(rcp.total_amount_received || 0),
        balance: 0,
        status: rcp.clearance_status,
      });
    });

    rows.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    rows.forEach((r) => {
      running += r.debit - r.credit;
      r.balance = running;
    });

    const csvLines = [
      `"PROJECT BILLING & PAYMENT LEDGER REPORT"`,
      `"Project:","${pName} (${pCode})"`,
      `"Customer:","${cName}"`,
      `"Export Date:","${new Date().toLocaleDateString('en-IN')}"`,
      `"Contract Value:","${metrics.contractValue}"`,
      `"Total Invoiced:","${metrics.totalInvoiced}"`,
      `"Total Received:","${metrics.totalReceived}"`,
      `"Net Outstanding:","${metrics.totalOutstanding}"`,
      ``,
      `"Date","Transaction Type","Reference / Voucher #","Particulars","Debit / Invoiced (${currencyCode})","Credit / Paid (${currencyCode})","Running Balance (${currencyCode})","Status"`,
      ...rows.map((r) =>
        `"${r.date}","${r.type}","${r.ref}","${(r.particulars || '').replace(/"/g, '""')}","${r.debit.toFixed(2)}","${r.credit.toFixed(2)}","${r.balance.toFixed(2)}","${r.status}"`
      ),
    ];

    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${pCode}-Billing-Ledger-Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showSuccess('Billing & Collection ledger CSV exported successfully');
  };

  // Open Record Payment Modal
  const handleOpenReceiptModal = (inv?: Invoice) => {
    if (inv) {
      setReceiptTargetInvoice(inv);
      const remaining = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
      setReceiptForm({
        amount: remaining > 0 ? String(remaining) : String(inv.total_amount || 0),
        receipt_date: new Date().toISOString().slice(0, 10),
        payment_mode: 'NEFT/RTGS',
        instrument_reference: '',
        bank_name: 'HDFC Bank',
        remarks: `Payment towards ${inv.invoice_number}`,
      });
    } else {
      setReceiptTargetInvoice(null);
      setReceiptForm({
        amount: metrics.totalOutstanding > 0 ? String(metrics.totalOutstanding) : '',
        receipt_date: new Date().toISOString().slice(0, 10),
        payment_mode: 'NEFT/RTGS',
        instrument_reference: '',
        bank_name: 'HDFC Bank',
        remarks: 'Payment on account',
      });
    }
    setIsReceiptModalOpen(true);
  };

  // Submit Receipt Voucher
  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(receiptForm.amount);
    if (isNaN(amt) || amt <= 0) {
      showError('Please enter a valid payment amount');
      return;
    }

    setIsSubmittingReceipt(true);
    try {
      const res = await apiRequest('/receipts', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          invoice_id: receiptTargetInvoice?.invoice_id,
          slab_id: receiptTargetInvoice?.slab_id,
          allocation_method: receiptTargetInvoice ? 'direct_invoice' : 'fifo',
          total_amount_received: amt,
          receipt_date: receiptForm.receipt_date,
          payment_mode: receiptForm.payment_mode,
          instrument_reference: receiptForm.instrument_reference,
          bank_name: receiptForm.bank_name,
          remarks: receiptForm.remarks,
        }),
      });

      if (res.success) {
        showSuccess(
          receiptTargetInvoice
            ? `Payment of ${currencySymbol} ${amt.toLocaleString('en-IN')} credited directly to ${receiptTargetInvoice.invoice_number} successfully!`
            : 'Payment receipt recorded and allocated to project invoices successfully'
        );
        setIsReceiptModalOpen(false);
        fetchData(false);
      } else {
        showError(res.message || 'Failed to record receipt');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to record receipt');
    } finally {
      setIsSubmittingReceipt(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%', minWidth: 0, paddingBottom: '2.5rem' }}>
      
      {/* ── TOP HEADER & ACTIONS BAR ── */}
      <div
        className="glass-card"
        style={{
          padding: '1.25rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          borderRadius: '12px',
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.05) 0%, rgba(99, 102, 241, 0.02) 100%)',
          border: '1px solid rgba(99, 102, 241, 0.2)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                background: '#4f46e5',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)',
              }}
            >
              <FileText size={20} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.3rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.02em' }}>
                Discipline Invoices & Milestone Billing
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {projectInfo ? `${projectInfo.project_name} (${projectInfo.project_code})` : 'Project Invoices'}
                </span>
                <span style={{ color: 'var(--border-color)' }}>•</span>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    color: '#10b981',
                    background: 'rgba(16, 185, 129, 0.1)',
                    padding: '0.15rem 0.5rem',
                    borderRadius: '12px',
                  }}
                >
                  <Sparkles size={11} /> Automatic Milestone Invoicing Active
                </span>
              </div>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <a
            href={`/api/v1/invoices/projects/${projectId}/statement-pdf`}
            target="_blank"
            rel="noopener noreferrer"
            title="Download Consolidated Statement of Account (PDF)"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '8px',
              border: '1px solid #4f46e5',
              background: 'rgba(79, 70, 229, 0.08)',
              color: '#4f46e5',
              fontSize: '0.82rem',
              fontWeight: 700,
              textDecoration: 'none',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <Download size={14} />
            <span>Statement (PDF)</span>
          </a>

          <button
            type="button"
            onClick={handleExportCsv}
            title="Export Invoices & Receipts Ledger to CSV"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.9rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <FileSpreadsheet size={14} color="#10b981" />
            <span>Export (CSV)</span>
          </button>

          <button
            type="button"
            onClick={() => fetchData(true)}
            disabled={isLoading || isAutoProcessing}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.85rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <RefreshCw size={14} className={isLoading || isAutoProcessing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setIsReceiptDemandModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '8px',
              border: '1px solid #2563eb',
              background: 'rgba(37, 99, 235, 0.08)',
              color: '#2563eb',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <Plus size={14} />
            <span>Demand Note (Option 1)</span>
          </button>

          <button
            type="button"
            onClick={() => setIsSurveyDemandModalOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 0.95rem',
              borderRadius: '8px',
              border: 'none',
              background: '#4f46e5',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(79, 70, 229, 0.3)',
              transition: 'all 0.15s ease',
            }}
          >
            <Camera size={14} />
            <span>Demand with Survey (Option 2)</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenReceiptModal()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              border: 'none',
              background: '#10b981',
              color: '#ffffff',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(16, 185, 129, 0.3)',
              transition: 'all 0.15s ease',
            }}
          >
            <Plus size={15} />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* ── 1. FINANCIAL SUMMARY OVERVIEW CARDS ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        {/* Contract Budget */}
        <div className="glass-card" style={{ padding: '1.1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Contract Value
            </span>
            <Building2 size={16} color="#6366f1" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', letterSpacing: '-0.02em' }}>
            {formatCurrency(metrics.contractValue)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
            Total Turnkey Budget Allocation
          </div>
        </div>

        {/* Total Invoiced */}
        <div className="glass-card" style={{ padding: '1.1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Total Invoiced
            </span>
            <FileText size={16} color="#3b82f6" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#3b82f6', letterSpacing: '-0.02em' }}>
            {formatCurrency(metrics.totalInvoiced)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
            {metrics.activeInvoiceCount} Active Bills ({metrics.billedPercent}% of Contract)
          </div>
        </div>

        {/* Cash Collected / Received */}
        <div className="glass-card" style={{ padding: '1.1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Cash Received
            </span>
            <CheckCircle2 size={16} color="#10b981" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#10b981', letterSpacing: '-0.02em' }}>
            {formatCurrency(metrics.totalReceived)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
            {receipts.length} Payment Receipts Cleared
          </div>
        </div>

        {/* Outstanding Receivables */}
        <div className="glass-card" style={{ padding: '1.1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', marginBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Net Outstanding
            </span>
            <DollarSign size={16} color="#f59e0b" />
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: metrics.totalOutstanding > 0 ? '#ef4444' : '#10b981', letterSpacing: '-0.02em' }}>
            {formatCurrency(metrics.totalOutstanding)}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
            {metrics.overdueCount > 0 ? (
              <span style={{ color: '#ef4444', fontWeight: 600 }}>{metrics.overdueCount} Overdue Bills</span>
            ) : (
              <span>All bills within credit term</span>
            )}
          </div>
        </div>
      </div>

      {/* ── REPORTS & STATEMENTS DOWNLOAD BAR ── */}
      <div
        className="glass-card"
        style={{
          padding: '1rem 1.25rem',
          borderRadius: '10px',
          background: 'var(--bg-secondary)',
          border: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FileSpreadsheet size={16} color="#6366f1" />
            <span>Download Project Billing Reports & Financial Statements</span>
          </div>
          <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
            All project financial reports, running ledger, and tax invoice statements consolidated on this single page.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <a
            href={`/api/v1/invoices/projects/${projectId}/statement-pdf`}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '6px',
              border: '1px solid #4f46e5',
              background: '#4f46e5',
              color: '#ffffff',
              fontSize: '0.78rem',
              fontWeight: 700,
              textDecoration: 'none',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)',
            }}
          >
            <Download size={13} />
            <span>Statement of Account (PDF)</span>
          </a>

          <button
            type="button"
            onClick={handleExportCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.45rem 0.85rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-primary)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <FileSpreadsheet size={13} color="#10b981" />
            <span>Export Full Ledger (CSV)</span>
          </button>
        </div>
      </div>

      {/* ── 1. TURNKEY PAYMENT MILESTONES & AUTO-INVOICING PROGRESS ── */}
      <div className="glass-card" style={{ padding: '1.25rem 1.5rem', borderRadius: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Layers size={18} color="#6366f1" />
              Turnkey Payment Milestones & Auto-Invoicing Progress
            </h3>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Discipline payment schedule configured during quotation. All slabs automatically generated into official invoices.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Total Slabs: <strong>{slabs.length}</strong>
            </span>
          </div>
        </div>

        {slabs.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            No milestone slabs configured for this project. Slabs establish automatically when quotations are approved.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.85rem' }}>
            {slabs.map((slab, idx) => {
              const isBilled = !!slab.invoice_id || slab.status === 'billed' || slab.status === 'paid' || slab.status === 'partially_paid';
              const amt = Number(slab.calculated_amount || slab.amount || slab.fixed_amount || 0);

              return (
                <div
                  key={slab.id || idx}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '8px',
                    border: isBilled ? '1px solid rgba(16, 185, 129, 0.3)' : '1px solid var(--border-color)',
                    background: isBilled ? 'rgba(16, 185, 129, 0.03)' : 'var(--bg-secondary)',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '0.65rem',
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.25rem' }}>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-primary)' }}>
                        {slab.slab_name || `Milestone ${idx + 1}`}
                      </div>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.45rem',
                          borderRadius: '10px',
                          background: 'rgba(99, 102, 241, 0.12)',
                          color: '#4f46e5',
                        }}
                      >
                        {slab.percentage}% Slabs
                      </span>
                    </div>

                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.35 }}>
                      {slab.description || slab.milestone_name || 'Upon execution and trade signoff'}
                    </div>
                  </div>

                  <div style={{ paddingTop: '0.5rem', borderTop: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                      {formatCurrency(amt)}
                    </div>
                    {isBilled ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          color: '#10b981',
                        }}
                      >
                        <Check size={12} strokeWidth={3} />
                        {slab.invoice_number || 'Auto-Invoiced'}
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                        Processing...
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── 3. INVOICES REGISTER (COMPLETE BILLING RECORDS TABLE) ── */}
      <div className="glass-card" style={{ padding: '1.25rem 1.5rem', borderRadius: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FileText size={18} color="#4f46e5" />
              Customer Invoices Register ({invoices.length} Bills)
            </h3>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Official tax invoices issued under this project. View full itemized specs, taxes, and download formal PDF.
            </p>
          </div>
        </div>

        {invoices.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <FileText size={32} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
            <div style={{ fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-primary)' }}>No Invoices Generated Yet</div>
            <p style={{ fontSize: '0.78rem', marginTop: '0.25rem' }}>
              Milestone invoices generate automatically when the discipline quotation is approved.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Invoice #</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Milestone / Scope</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Date & Due</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Subtotal</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Tax Amount</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Total ({currencySymbol})</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Balance</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => {
                  const paid = Number(inv.paid_amount || 0);
                  const total = Number(inv.total_amount || 0);
                  const balance = Math.max(0, total - paid);
                  const isPaid = inv.status === 'paid' || (balance <= 0 && total > 0);

                  return (
                    <tr
                      key={inv.invoice_id}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                        transition: 'background 0.15s ease',
                      }}
                      className="hover-bg"
                    >
                      {/* Invoice Number */}
                      <td style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>
                        <button
                          type="button"
                          onClick={() => handleOpenViewModal(inv)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#4f46e5',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: 0,
                            textAlign: 'left',
                            fontSize: '0.84rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                          }}
                        >
                          <span>{inv.invoice_number}</span>
                          <ChevronRight size={13} />
                        </button>
                      </td>

                      {/* Milestone / Scope */}
                      <td style={{ padding: '0.75rem 0.85rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {inv.slab_name || inv.milestone_name || 'Turnkey Work Package'}
                        </div>
                      </td>

                      {/* Dates */}
                      <td style={{ padding: '0.75rem 0.85rem', color: 'var(--text-secondary)' }}>
                        <div>{inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString('en-IN') : '-'}</div>
                        <div style={{ fontSize: '0.72rem', color: inv.due_date && new Date(inv.due_date) < new Date() && !isPaid ? '#ef4444' : 'var(--text-secondary)' }}>
                          Due: {inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-IN') : '-'}
                        </div>
                      </td>

                      {/* Subtotal */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {formatCurrency(inv.subtotal_amount)}
                      </td>

                      {/* Tax */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                        {formatCurrency(inv.tax_amount)}
                      </td>

                      {/* Total */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {formatCurrency(inv.total_amount)}
                      </td>

                      {/* Paid */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>
                        {formatCurrency(paid)}
                      </td>

                      {/* Balance */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', fontWeight: 800, color: balance > 0 ? '#ef4444' : '#10b981' }}>
                        {formatCurrency(balance)}
                      </td>

                      {/* Status */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '12px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            textTransform: 'capitalize',
                            background:
                              isPaid ? 'rgba(16, 185, 129, 0.12)' :
                              inv.status === 'partially_paid' ? 'rgba(245, 158, 11, 0.12)' :
                              inv.status === 'cancelled' ? 'rgba(239, 68, 68, 0.12)' :
                              'rgba(79, 70, 229, 0.12)',
                            color:
                              isPaid ? '#10b981' :
                              inv.status === 'partially_paid' ? '#f59e0b' :
                              inv.status === 'cancelled' ? '#ef4444' :
                              '#4f46e5',
                          }}
                        >
                          {isPaid ? 'Paid' : (inv.status || 'Approved')}
                        </span>
                      </td>

                      {/* Action Buttons */}
                      <td style={{ padding: '0.75rem 0.85rem', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenViewModal(inv)}
                            title="View Full Invoice Details"
                            style={{
                              padding: '0.35rem 0.5rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-card)',
                              color: 'var(--text-primary)',
                              cursor: 'pointer',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                            }}
                          >
                            <Eye size={13} /> Details
                          </button>

                          <a
                            href={`/api/v1/invoices/${inv.invoice_id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Download Invoice PDF"
                            style={{
                              padding: '0.35rem 0.5rem',
                              borderRadius: '6px',
                              border: '1px solid var(--border-color)',
                              background: 'var(--bg-card)',
                              color: '#3b82f6',
                              textDecoration: 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                            }}
                          >
                            <Download size={13} /> PDF
                          </a>

                          {!isPaid && (
                            <button
                              type="button"
                              onClick={() => handleOpenReceiptModal(inv)}
                              title="Record Receipt Against Invoice"
                              style={{
                                padding: '0.35rem 0.55rem',
                                borderRadius: '6px',
                                border: 'none',
                                background: '#10b981',
                                color: '#ffffff',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                fontSize: '0.74rem',
                                fontWeight: 700,
                              }}
                            >
                              <CreditCard size={13} /> Pay
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 4. RECEIPTS & PAYMENT ALLOCATIONS REGISTER ── */}
      <div className="glass-card" style={{ padding: '1.25rem 1.5rem', borderRadius: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <CreditCard size={18} color="#10b981" />
              Receipts & Payment Allocations ({receipts.length} Vouchers)
            </h3>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Customer payments recorded and allocated against project invoices. Download official receipt vouchers.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleOpenReceiptModal()}
            style={{
              padding: '0.45rem 0.85rem',
              borderRadius: '6px',
              border: 'none',
              background: '#10b981',
              color: '#ffffff',
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <Plus size={14} /> New Receipt Voucher
          </button>
        </div>

        {receipts.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
            No customer receipts recorded for this project yet. Use "Record Payment" to post received cheques or bank transfers.
          </div>
        ) : (
          <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Receipt #</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Date</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Payment Mode</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Ref / Instrument #</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700 }}>Bank</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Amount Received</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'right' }}>Allocated</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'center' }}>Clearance</th>
                  <th style={{ padding: '0.75rem 0.85rem', fontWeight: 700, textAlign: 'center' }}>Voucher</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((rcp) => (
                  <tr key={rcp.receipt_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.75rem 0.85rem', fontWeight: 700, color: '#10b981' }}>
                      {rcp.receipt_number}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', color: 'var(--text-secondary)' }}>
                      {rcp.receipt_date ? new Date(rcp.receipt_date).toLocaleDateString('en-IN') : '-'}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', fontWeight: 600 }}>
                      {rcp.payment_mode}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', color: 'var(--text-secondary)' }}>
                      {rcp.instrument_reference || '-'}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', color: 'var(--text-secondary)' }}>
                      {rcp.bank_name || '-'}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {formatCurrency(rcp.total_amount_received)}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', fontWeight: 600, color: '#3b82f6' }}>
                      {formatCurrency(rcp.total_allocated)}
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '0.15rem 0.45rem',
                          borderRadius: '10px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          textTransform: 'capitalize',
                          background: rcp.clearance_status === 'cleared' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                          color: rcp.clearance_status === 'cleared' ? '#10b981' : '#f59e0b',
                        }}
                      >
                        {rcp.clearance_status || 'Cleared'}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 0.85rem', textAlign: 'center' }}>
                      <a
                        href={`/api/v1/invoices/receipt-vouchers/${rcp.receipt_id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          padding: '0.3rem 0.5rem',
                          borderRadius: '6px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-card)',
                          color: '#3b82f6',
                          textDecoration: 'none',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.2rem',
                          fontSize: '0.72rem',
                          fontWeight: 600,
                        }}
                      >
                        <Download size={12} /> Voucher
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── 4. DISCIPLINE DEMANDS & CERTIFIED SITE SURVEY REPORTS ── */}
      <div className="glass-card" style={{ padding: '1.25rem 1.5rem', borderRadius: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
          <div>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <FileSpreadsheet size={18} color="#2563eb" />
              Discipline Demands & Certified Site Survey Reports ({demands.length} Demands)
            </h3>
            <p style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Option 1: Payment Demand Note with Unit Breakdown (Paid, Now Pay, Pending). Option 2: Completed Work with Photographic Survey Reports.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setIsReceiptDemandModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.8rem',
                borderRadius: '6px',
                border: '1px solid #2563eb',
                background: 'rgba(37, 99, 235, 0.08)',
                color: '#2563eb',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Plus size={13} />
              <span>+ Generate Demand Receipt (Option 1)</span>
            </button>

            <button
              type="button"
              onClick={() => setIsSurveyDemandModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.8rem',
                borderRadius: '6px',
                border: 'none',
                background: '#4f46e5',
                color: '#ffffff',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Camera size={13} />
              <span>+ Demand with Site Survey (Option 2)</span>
            </button>
          </div>
        </div>

        {demands.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <FileSpreadsheet size={28} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
            <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>No Demands Created Yet for this Project</div>
            <p style={{ fontSize: '0.75rem', margin: '0.25rem 0 0.85rem' }}>
              Create an installment Demand Receipt Note (Option 1) or record completed work with photographic survey report (Option 2).
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Demand #</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Type</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Unit / Scope Details</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Grand Total</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right', color: '#2563eb' }}>Now Pay (Due)</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right', color: '#b91c1c' }}>Pending</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {demands.map((d) => (
                  <tr key={d.demand_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {d.demand_number}
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 400 }}>
                        {d.created_at ? new Date(d.created_at).toLocaleDateString('en-IN') : ''}
                      </div>
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>
                      {d.demand_type === 'receipt_demand' ? (
                        <span style={{ fontSize: '0.72rem', background: '#eff6ff', color: '#2563eb', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <FileText size={11} /> Note (Opt 1)
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.72rem', background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Camera size={11} /> Survey (Opt 2)
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem' }}>
                      {d.unit_number ? (
                        <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {d.unit_number} (Floor: {d.floor_number || '-'}, {d.carpet_area_sqft || '-'} sq.ft)
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-primary)' }}>
                          {d.work_description || `${d.items?.length || 0} scope items`}
                        </div>
                      )}
                      {d.report_number && (
                        <div style={{ fontSize: '0.7rem', color: '#6366f1' }}>
                          Report: {d.report_number}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>
                      {formatCurrency(d.grand_total)}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', color: '#0f766e', fontWeight: 600 }}>
                      {formatCurrency(d.previously_paid_amount)}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 800, color: '#1d4ed8' }}>
                      {formatCurrency(d.now_pay_amount)}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 600, color: '#b91c1c' }}>
                      {formatCurrency(d.pending_balance_amount)}
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'center' }}>
                      <span
                        style={{
                          padding: '0.15rem 0.45rem',
                          borderRadius: '8px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          background: d.status === 'paid' ? 'rgba(16, 185, 129, 0.12)' : (d.status === 'invoiced' ? 'rgba(59, 130, 246, 0.12)' : 'rgba(100, 116, 139, 0.12)'),
                          color: d.status === 'paid' ? '#10b981' : (d.status === 'invoiced' ? '#2563eb' : '#64748b'),
                          textTransform: 'capitalize',
                        }}
                      >
                        {d.status?.replace('_', ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                        
                        <a
                          href={`/api/v1/demands/${d.demand_id}/pdf?token=${encodeURIComponent(localStorage.getItem('token') || '')}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline"
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                          title="Download Demand Note / Receipt PDF"
                        >
                          <Download size={11} color="#2563eb" /> Demand PDF
                        </a>

                        {d.survey_id && (
                          <a
                            href={`/api/v1/demands/${d.demand_id}/survey-pdf?token=${encodeURIComponent(localStorage.getItem('token') || '')}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-outline"
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                            title="Download Photographic Site Survey Report PDF"
                          >
                            <Camera size={11} color="#6366f1" /> Survey PDF
                          </a>
                        )}

                        {!d.invoice_id && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await apiRequest<any>(`/demands/${d.demand_id}/generate-invoice`, { method: 'POST' });
                                if (res.success) {
                                  showSuccess('Invoice auto-generated for demand');
                                  fetchData(false);
                                }
                              } catch (err: any) {
                                showError(err.message || 'Failed to generate invoice');
                              }
                            }}
                            className="btn btn-outline"
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem', color: '#10b981', borderColor: '#10b981' }}
                            title="Generate Customer Tax Invoice"
                          >
                            <FileText size={11} /> Auto-Invoice
                          </button>
                        )}

                        {d.invoice_id && (
                          <a
                            href={`/api/v1/invoices/${d.invoice_id}/pdf`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-outline"
                            style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                            title={`Download Invoice #${d.invoice_number} PDF`}
                          >
                            <FileText size={11} color="#10b981" /> Inv PDF
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedDemandForEmail(d);
                            setIsEmailDemandModalOpen(true);
                          }}
                          className="btn btn-outline"
                          style={{ padding: '0.25rem 0.5rem', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                          title="Dispatch Email with attached Demand, Survey & Invoice"
                        >
                          <Mail size={11} color="#f59e0b" /> Email
                        </button>

                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── MODAL 1: VIEW INVOICE FULL DETAILS ── */}
      {isViewModalOpen && selectedInvoice && (
        <Modal
          isOpen={isViewModalOpen}
          onClose={() => setIsViewModalOpen(false)}
          title={`Invoice Details: ${selectedInvoice.invoice_number}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {/* Header Summary */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                gap: '0.75rem',
                padding: '0.9rem',
                borderRadius: '8px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                fontSize: '0.8rem',
              }}
            >
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Customer:</span>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                  {selectedInvoice.customer_name || projectInfo?.customer_name || 'Customer'}
                </div>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Invoice Date:</span>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                  {selectedInvoice.invoice_date ? new Date(selectedInvoice.invoice_date).toLocaleDateString('en-IN') : '-'}
                </div>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Due Date:</span>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                  {selectedInvoice.due_date ? new Date(selectedInvoice.due_date).toLocaleDateString('en-IN') : '-'}
                </div>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Status:</span>
                <div style={{ marginTop: '0.15rem' }}>
                  <span
                    style={{
                      padding: '0.15rem 0.5rem',
                      borderRadius: '10px',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: 'rgba(79, 70, 229, 0.12)',
                      color: '#4f46e5',
                      textTransform: 'capitalize',
                    }}
                  >
                    {selectedInvoice.status}
                  </span>
                </div>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Billing Frequency:</span>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.15rem', textTransform: 'capitalize' }}>
                  {(selectedInvoice as any).billing_frequency ? String((selectedInvoice as any).billing_frequency).replace('_', ' ') : (selectedInvoice.slab_id ? 'Milestone' : 'Standard')}
                </div>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Billing Period / Slab:</span>
                <div style={{ fontWeight: 700, color: '#0284c7', marginTop: '0.15rem' }}>
                  {(selectedInvoice as any).slab_name || (selectedInvoice as any).billing_period || (selectedInvoice as any).billing_month || '-'}
                </div>
              </div>
            </div>

            {/* Line Items Table */}
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Itemized Work & Milestone Scope Breakdown
              </div>
              <div style={{ border: '1px solid var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>#</th>
                      <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Description</th>
                      <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Qty</th>
                      <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Rate ({currencySymbol})</th>
                      <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Amount ({currencySymbol})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedInvoice.items && selectedInvoice.items.length > 0 ? (
                      selectedInvoice.items.map((it, idx) => (
                        <tr key={it.item_id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-secondary)' }}>{idx + 1}</td>
                          <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>{it.description}</td>
                          <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>{it.quantity}</td>
                          <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>{formatCurrency(it.rate)}</td>
                          <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>{formatCurrency(it.amount)}</td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td style={{ padding: '0.6rem 0.75rem', color: 'var(--text-secondary)' }}>1</td>
                        <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {selectedInvoice.slab_name || selectedInvoice.milestone_name || 'Turnkey Discipline Milestone Slab'}
                        </td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>1</td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>{formatCurrency(selectedInvoice.subtotal_amount)}</td>
                        <td style={{ padding: '0.6rem 0.75rem', textAlign: 'right', fontWeight: 700 }}>{formatCurrency(selectedInvoice.subtotal_amount)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Totals & Tax Calculation Breakdown */}
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <div style={{ width: '300px', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.82rem' }}>
                {Number((selectedInvoice as any).discount_amount || 0) > 0 ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>Gross Amount:</span>
                      <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        {formatCurrency((selectedInvoice as any).gross_amount || selectedInvoice.subtotal_amount)}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ef4444' }}>
                      <span>Less: Discount ({Number((selectedInvoice as any).discount_percentage || 0) > 0 ? `${(selectedInvoice as any).discount_percentage}%` : 'Fixed'}):</span>
                      <span style={{ fontWeight: 600 }}>- {formatCurrency((selectedInvoice as any).discount_amount)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', borderTop: '1px dashed var(--border-color)', paddingTop: '0.25rem' }}>
                      <span style={{ fontWeight: 700 }}>Taxable Subtotal:</span>
                      <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                        {formatCurrency((selectedInvoice as any).taxable_amount || selectedInvoice.subtotal_amount)}
                      </span>
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>Discipline Subtotal:</span>
                    <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatCurrency(selectedInvoice.subtotal_amount)}</span>
                  </div>
                )}

                {selectedInvoice.cgst_amount !== undefined && Number(selectedInvoice.cgst_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>CGST:</span>
                    <span>{formatCurrency(selectedInvoice.cgst_amount)}</span>
                  </div>
                )}
                {selectedInvoice.sgst_amount !== undefined && Number(selectedInvoice.sgst_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>SGST:</span>
                    <span>{formatCurrency(selectedInvoice.sgst_amount)}</span>
                  </div>
                )}
                {selectedInvoice.igst_amount !== undefined && Number(selectedInvoice.igst_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>IGST:</span>
                    <span>{formatCurrency(selectedInvoice.igst_amount)}</span>
                  </div>
                )}
                {(selectedInvoice as any).foreign_tax_amount !== undefined && Number((selectedInvoice as any).foreign_tax_amount) > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                    <span>{(selectedInvoice as any).tax_name || 'Applicable Tax'}:</span>
                    <span>{formatCurrency((selectedInvoice as any).foreign_tax_amount)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                  <span>Total Tax:</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{formatCurrency(selectedInvoice.tax_amount)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '2px solid var(--border-color)', paddingTop: '0.4rem', fontWeight: 800, fontSize: '1rem', color: 'var(--text-primary)' }}>
                  <span>Grand Total:</span>
                  <span style={{ color: '#4f46e5' }}>{formatCurrency(selectedInvoice.total_amount)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#10b981', fontWeight: 600 }}>
                  <span>Paid Amount:</span>
                  <span>{formatCurrency(selectedInvoice.paid_amount || 0)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ef4444', fontWeight: 800 }}>
                  <span>Balance Due:</span>
                  <span>{formatCurrency(Math.max(0, Number(selectedInvoice.total_amount || 0) - Number(selectedInvoice.paid_amount || 0)))}</span>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
              <Button variant="secondary" onClick={() => setIsViewModalOpen(false)}>
                Close
              </Button>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <a
                  href={`/api/v1/invoices/${selectedInvoice.invoice_id}/pdf?token=${encodeURIComponent(localStorage.getItem('token') || '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    padding: '0.5rem 0.85rem',
                    borderRadius: '6px',
                    textDecoration: 'none',
                    fontWeight: 600,
                    fontSize: '0.82rem',
                  }}
                >
                  <Download size={14} /> Download PDF
                </a>
                <Button
                  variant="primary"
                  onClick={() => {
                    setIsViewModalOpen(false);
                    handleOpenReceiptModal(selectedInvoice);
                  }}
                >
                  <CreditCard size={14} /> Record Payment
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ── MODAL 2: RECORD PAYMENT / RECEIPT ── */}
      {isReceiptModalOpen && (
        <Modal
          isOpen={isReceiptModalOpen}
          onClose={() => setIsReceiptModalOpen(false)}
          title={receiptTargetInvoice ? `Record Payment: ${receiptTargetInvoice.invoice_number}` : 'Record Project Payment Receipt'}
        >
          <form onSubmit={handleSaveReceipt} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Target Invoice & Slab Selector */}
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                Credit Payment Towards *
              </label>
              <select
                className="form-input"
                style={{ width: '100%', fontWeight: 600 }}
                value={receiptTargetInvoice ? String(receiptTargetInvoice.invoice_id) : 'all'}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'all') {
                    setReceiptTargetInvoice(null);
                    setReceiptForm({
                      ...receiptForm,
                      amount: metrics.totalOutstanding > 0 ? String(metrics.totalOutstanding) : '',
                      remarks: 'Payment on account',
                    });
                  } else {
                    const found = invoices.find((inv) => String(inv.invoice_id) === val);
                    if (found) {
                      setReceiptTargetInvoice(found);
                      const rem = Math.max(0, Number(found.total_amount || 0) - Number(found.paid_amount || 0));
                      setReceiptForm({
                        ...receiptForm,
                        amount: rem > 0 ? String(rem) : String(found.total_amount || 0),
                        remarks: `Payment towards ${found.invoice_number}`,
                      });
                    }
                  }
                }}
              >
                <option value="all">⚡ Auto-allocate (FIFO across oldest unpaid slabs)</option>
                {invoices.map((inv) => {
                  const rem = Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0));
                  return (
                    <option key={inv.invoice_id} value={String(inv.invoice_id)}>
                      🎯 {inv.invoice_number} — {inv.slab_name || 'Direct Invoice'} (Due: {formatCurrency(rem)})
                    </option>
                  );
                })}
              </select>
            </div>

            {receiptTargetInvoice && (
              <div
                style={{
                  padding: '0.75rem',
                  borderRadius: '6px',
                  background: 'rgba(79, 70, 229, 0.05)',
                  border: '1px solid rgba(79, 70, 229, 0.2)',
                  fontSize: '0.82rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Target Invoice:</span>
                  <strong style={{ color: '#4f46e5' }}>{receiptTargetInvoice.invoice_number}</strong>
                </div>
                {receiptTargetInvoice.slab_name && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.2rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Target Milestone Slab:</span>
                    <strong style={{ color: 'var(--text-primary)' }}>{receiptTargetInvoice.slab_name}</strong>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.25rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Outstanding Balance:</span>
                  <strong style={{ color: '#ef4444' }}>
                    {formatCurrency(Math.max(0, Number(receiptTargetInvoice.total_amount || 0) - Number(receiptTargetInvoice.paid_amount || 0)))}
                  </strong>
                </div>
                <div style={{ marginTop: '0.4rem', fontSize: '0.74rem', color: '#10b981', fontWeight: 600 }}>
                  ✓ Direct Allocation: Payment will be credited strictly to this milestone slab and will not affect other slabs.
                </div>
              </div>
            )}

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                Payment Amount Received ({currencySymbol}) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={receiptForm.amount}
                onChange={(e) => setReceiptForm({ ...receiptForm, amount: e.target.value })}
                className="form-input"
                placeholder="0.00"
                style={{ width: '100%', fontSize: '0.95rem', fontWeight: 700 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Receipt Date *
                </label>
                <input
                  type="date"
                  required
                  value={receiptForm.receipt_date}
                  onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                  className="form-input"
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Payment Mode *
                </label>
                <select
                  value={receiptForm.payment_mode}
                  onChange={(e) => setReceiptForm({ ...receiptForm, payment_mode: e.target.value })}
                  className="form-input"
                  style={{ width: '100%' }}
                >
                  <option value="NEFT/RTGS">NEFT / RTGS</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Bank Transfer">Bank Transfer (IMPS)</option>
                  <option value="UPI">UPI</option>
                  <option value="Cash">Cash</option>
                </select>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Instrument / UTR Reference
                </label>
                <input
                  type="text"
                  value={receiptForm.instrument_reference}
                  onChange={(e) => setReceiptForm({ ...receiptForm, instrument_reference: e.target.value })}
                  className="form-input"
                  placeholder="e.g. UTR928472918"
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Bank Name
                </label>
                <input
                  type="text"
                  value={receiptForm.bank_name}
                  onChange={(e) => setReceiptForm({ ...receiptForm, bank_name: e.target.value })}
                  className="form-input"
                  placeholder="e.g. HDFC Bank / ICICI"
                  style={{ width: '100%' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                Remarks / Notes
              </label>
              <input
                type="text"
                value={receiptForm.remarks}
                onChange={(e) => setReceiptForm({ ...receiptForm, remarks: e.target.value })}
                className="form-input"
                placeholder="Optional notes or remarks"
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
              <Button variant="secondary" type="button" onClick={() => setIsReceiptModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingReceipt}>
                {isSubmittingReceipt ? 'Recording...' : 'Save & Allocate Receipt'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* ── DEMAND MODALS ── */}
      {isReceiptDemandModalOpen && (
        <DemandReceiptModal
          isOpen={isReceiptDemandModalOpen}
          onClose={() => setIsReceiptDemandModalOpen(false)}
          projectId={projectId}
          customerId={projectInfo?.customer_id || 1}
          projectName={projectInfo?.project_name || 'Project'}
          customerName={projectInfo?.client_name || projectInfo?.customer_name || 'Client'}
          currencySymbol={currencySymbol}
          onSuccess={() => fetchData(false)}
        />
      )}

      {isSurveyDemandModalOpen && (
        <DemandSurveyModal
          isOpen={isSurveyDemandModalOpen}
          onClose={() => setIsSurveyDemandModalOpen(false)}
          projectId={projectId}
          customerId={projectInfo?.customer_id || 1}
          projectName={projectInfo?.project_name || 'Project'}
          customerName={projectInfo?.client_name || projectInfo?.customer_name || 'Client'}
          currencySymbol={currencySymbol}
          taxPercentage={projectInfo?.tax_percentage !== undefined ? Number(projectInfo.tax_percentage) : undefined}
          taxName={projectInfo?.tax_name || projectInfo?.tax_type || 'VAT'}
          onSuccess={() => fetchData(false)}
        />
      )}

      {isEmailDemandModalOpen && selectedDemandForEmail && (
        <DemandEmailModal
          isOpen={isEmailDemandModalOpen}
          onClose={() => setIsEmailDemandModalOpen(false)}
          demand={selectedDemandForEmail}
          onSuccess={() => fetchData(false)}
        />
      )}

    </div>
  );
};

