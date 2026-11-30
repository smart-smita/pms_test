import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  DollarSign,
  CheckCircle,
  Clock,
  AlertCircle,
  Download,
  Plus,
  RefreshCw,
  Search,
  Filter,
  Eye,
  Calendar,
  Layers,
  TrendingUp,
  XCircle,
  CreditCard,
  Building,
  CheckSquare,
  Square,
  BarChart2,
  FileSpreadsheet,
  ArrowUpRight,
  ShieldAlert,
  Send,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { downloadWithAuth } from '../utils/authenticatedDownload';
import { showSuccess, showError } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import { SearchableSelect } from '../components/common/SearchableSelect';
import { MultiCustomerCompletedWorkModal } from '../components/invoices/MultiCustomerCompletedWorkModal';

interface DisciplineInvoice {
  invoice_id: number;
  invoice_number: string;
  project_id: number;
  project_name: string;
  project_code?: string;
  customer_id: number;
  customer_name: string;
  slab_id?: number | null;
  slab_name?: string;
  milestone_name?: string;
  invoice_date: string;
  due_date: string;
  subtotal_amount: number;
  tax_amount: number;
  total_amount: number;
  paid_amount?: number;
  outstanding_amount?: number;
  status: 'draft' | 'pending_approval' | 'approved' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';
  cancellation_reason?: string;
  credit_note_reason?: string;
  module_type?: string;
  billing_period?: string;
  created_at?: string;
  items?: any[];
}

interface PaymentSlab {
  id: number;
  project_id?: number;
  quotation_id?: number;
  name?: string;
  slab_name?: string;
  description?: string;
  percentage: number;
  amount: number;
  status: 'pending' | 'invoiced' | 'partially_paid' | 'paid';
  invoice_id?: number | null;
  invoice_number?: string | null;
  invoice_status?: string | null;
}

interface DisciplineReceipt {
  receipt_id: number;
  receipt_number: string;
  receipt_date: string;
  project_id: number;
  project_name: string;
  customer_id?: number;
  customer_name: string;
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
  initialTab?: 'dashboard' | 'invoices' | 'generate_slabs' | 'monthly' | 'yearly' | 'receipts' | 'outstanding' | 'reports';
  projectId?: number;
}

export const DisciplineInvoices: React.FC<Props> = ({ initialTab = 'dashboard', projectId }) => {
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState<'dashboard' | 'invoices' | 'generate_slabs' | 'monthly' | 'yearly' | 'receipts' | 'outstanding' | 'reports'>(initialTab);
  const [loading, setLoading] = useState(false);

  // Core Data
  const [invoices, setInvoices] = useState<DisciplineInvoice[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [receipts, setReceipts] = useState<DisciplineReceipt[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId ? String(projectId) : '');

  // Filter States
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [customerFilter, setCustomerFilter] = useState('ALL');

  // Modals
  const [selectedInvoice, setSelectedInvoice] = useState<DisciplineInvoice | null>(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBatchInvoicingOpen, setIsBatchInvoicingOpen] = useState(false);

  // Payment Form State
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'BANK_TRANSFER',
    reference_number: '',
    bank_name: '',
    remarks: '',
  });

  // Slab Generation State
  const [projectSlabs, setProjectSlabs] = useState<PaymentSlab[]>([]);
  const [selectedSlabIds, setSelectedSlabIds] = useState<number[]>([]);
  const [slabDueDate, setSlabDueDate] = useState(
    new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );

  // Monthly Billing Form
  const [monthlyForm, setMonthlyForm] = useState({
    project_id: projectId ? String(projectId) : '',
    month: new Date().toLocaleString('default', { month: 'short' }),
    year: String(new Date().getFullYear()),
    scope_description: 'Discipline Work Progress Execution',
    amount: '',
    due_date: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    notes: '',
  });

  // Yearly Billing Form
  const [yearlyForm, setYearlyForm] = useState({
    project_id: projectId ? String(projectId) : '',
    financial_year: `FY ${new Date().getFullYear()}-${new Date().getFullYear() + 1}`,
    scope_description: 'Annual Discipline Contracting Progress Milestone',
    amount: '',
    due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    notes: '',
  });

  // Record Receipt Form Modal
  const [isRecordReceiptOpen, setIsRecordReceiptOpen] = useState(false);
  const [receiptForm, setReceiptForm] = useState({
    project_id: projectId ? String(projectId) : '',
    total_amount_received: '',
    receipt_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'BANK_TRANSFER',
    instrument_reference: '',
    bank_name: '',
    remarks: '',
  });

  // Reports
  const [selectedReport, setSelectedReport] = useState<'summary' | 'slabs' | 'monthly' | 'yearly' | 'collections' | 'outstanding' | 'customer' | 'project'>('summary');

  // Master Taxes & Project Costing Data
  const [taxesList, setTaxesList] = useState<any[]>([]);
  const [projectCosts, setProjectCosts] = useState<any>(null);

  // Monthly Interactive Line Items & Costing State
  const [monthlyItems, setMonthlyItems] = useState<any[]>([]);
  const [monthlyTaxId, setMonthlyTaxId] = useState<string>('');
  const [monthlyDiscountMode, setMonthlyDiscountMode] = useState<'fixed' | 'percentage'>('fixed');
  const [monthlyDiscountVal, setMonthlyDiscountVal] = useState<string>('0');

  // Yearly Interactive Line Items & Costing State
  const [yearlyItems, setYearlyItems] = useState<any[]>([]);
  const [yearlyTaxId, setYearlyTaxId] = useState<string>('');
  const [yearlyDiscountMode, setYearlyDiscountMode] = useState<'fixed' | 'percentage'>('fixed');
  const [yearlyDiscountVal, setYearlyDiscountVal] = useState<string>('0');

  const activeProject = useMemo(
    () => projects.find((p) => String(p.project_id) === String(selectedProjectId)),
    [projects, selectedProjectId]
  );
  const invoiceCurrency = (activeProject?.currency_code || 'AED').toUpperCase();

  const displayedTaxes = useMemo(() => {
    const code = invoiceCurrency;
    const seen = new Set<string>();
    const uniqueTaxes = taxesList.filter((t) => {
      const key = `${(t.tax_name || '').trim().toLowerCase()}_${t.tax_percentage}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const filtered = uniqueTaxes.filter((t) => {
      const tCountry = (t.country_code || '').toUpperCase();
      const tName = (t.tax_name || '').toUpperCase();
      const tType = (t.tax_type || '').toUpperCase();

      if (code === 'AED') {
        if (tCountry && tCountry !== 'AE') return false;
        if (tType.includes('GST') || tName.includes('GST') || tName.includes('CGST') || tName.includes('SGST') || tName.includes('IGST')) return false;
        return tCountry === 'AE' || tType === 'VAT' || tName.includes('VAT') || tName.includes('UAE');
      }
      if (code === 'INR') {
        if (tCountry && tCountry !== 'IN') return false;
        if (tType === 'VAT' && !tName.includes('GST')) return false;
        return tCountry === 'IN' || ['GST', 'CGST_SGST', 'IGST'].includes(tType) || tName.includes('GST');
      }
      if (code === 'SAR' || code === 'SA') {
        if (tCountry && tCountry !== 'SA') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'SA' || tName.includes('SAUDI');
      }
      if (code === 'GBP') {
        if (tCountry && tCountry !== 'GB') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'GB' || (tType === 'VAT' && (Number(t.tax_percentage) === 20 || Number(t.tax_percentage) === 5));
      }
      if (code === 'USD') {
        if (tCountry && tCountry !== 'US') return false;
        if (tType.includes('GST')) return false;
        return tCountry === 'US' || tType === 'SALES_TAX' || tName.includes('SALES');
      }
      if (code === 'EUR') {
        if (tType.includes('GST')) return false;
        return tType === 'VAT' || tName.includes('VAT');
      }
      return true;
    });

    return filtered.length > 0 ? filtered : uniqueTaxes;
  }, [taxesList, invoiceCurrency]);

  // Load initial data
  useEffect(() => {
    fetchInitialData();
  }, [selectedProjectId]);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [projRes, custRes, invRes, rcpRes, taxRes] = await Promise.all([
        apiRequest<any[]>('/projects'),
        apiRequest<any[]>('/customers'),
        apiRequest<DisciplineInvoice[]>(
          selectedProjectId
            ? `/invoices?project_id=${selectedProjectId}&module_type=discipline`
            : `/invoices?module_type=discipline`
        ),
        apiRequest<DisciplineReceipt[]>(
          selectedProjectId
            ? `/receipts?project_id=${selectedProjectId}`
            : `/receipts`
        ),
        apiRequest<any[]>('/taxes'),
      ]);

      if (projRes.success && projRes.data) {
        // Filter projects for discipline if possible or show all
        setProjects(projRes.data);
      }
      if (custRes.success && custRes.data) {
        setCustomers(custRes.data);
      }
      if (invRes.success && invRes.data) {
        setInvoices(invRes.data);
      }
      if (rcpRes.success && rcpRes.data) {
        setReceipts(rcpRes.data);
      }
      if (taxRes.success && taxRes.data) {
        setTaxesList(taxRes.data);
      }
    } catch (e: any) {
      console.error(e);
      showError(e.message || 'Failed to load discipline invoices');
    } finally {
      setLoading(false);
    }
  };

  // Fetch project slabs whenever selected project for slab generation changes
  const fetchProjectSlabs = async (pId: string) => {
    if (!pId) {
      setProjectSlabs([]);
      return;
    }
    try {
      const res = await apiRequest<PaymentSlab[]>(`/invoices/projects/${pId}/slabs`);
      if (res.success && res.data) {
        setProjectSlabs(res.data);
        setSelectedSlabIds([]);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load payment slabs');
    }
  };

  // ── KPI Calculations ──────────────────────────────────────────────────────────
  const kpis = useMemo(() => {
    const totalCount = invoices.length;
    const activeInvoices = invoices.filter((i) => i.status !== 'cancelled');
    const generatedCount = activeInvoices.length;
    const pendingCount = invoices.filter((i) => i.status === 'pending_approval' || i.status === 'draft').length;
    const partiallyPaidCount = invoices.filter((i) => i.status === 'partially_paid').length;
    const paidCount = invoices.filter((i) => i.status === 'paid').length;
    const overdueCount = invoices.filter((i) => i.status === 'overdue' || (i.status !== 'paid' && i.status !== 'cancelled' && new Date(i.due_date) < new Date())).length;

    const totalInvoiced = activeInvoices.reduce((sum, i) => sum + Number(i.total_amount || 0), 0);
    const totalReceived = activeInvoices.reduce((sum, i) => sum + Number(i.paid_amount || 0), 0);
    const totalOutstanding = Math.max(0, totalInvoiced - totalReceived);

    return {
      totalCount,
      generatedCount,
      pendingCount,
      partiallyPaidCount,
      paidCount,
      overdueCount,
      totalInvoiced,
      totalReceived,
      totalOutstanding,
    };
  }, [invoices]);

  // ── Filtered Invoices ─────────────────────────────────────────────────────────
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        inv.invoice_number?.toLowerCase().includes(q) ||
        inv.project_name?.toLowerCase().includes(q) ||
        inv.customer_name?.toLowerCase().includes(q) ||
        (inv.slab_name && inv.slab_name.toLowerCase().includes(q));

      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && inv.status !== 'cancelled') ||
        inv.status.toUpperCase() === statusFilter.toUpperCase();

      const matchCustomer =
        customerFilter === 'ALL' || String(inv.customer_id) === customerFilter;

      return matchSearch && matchStatus && matchCustomer;
    });
  }, [invoices, searchQuery, statusFilter, customerFilter]);

  // ── Handlers ─────────────────────────────────────────────────────────────────
  const handleApproveInvoice = async (invoiceId: number) => {
    try {
      const res = await apiRequest(`/invoices/${invoiceId}/approve`, { method: 'PATCH' });
      if (res.success) {
        showSuccess('Invoice approved successfully');
        fetchInitialData();
      }
    } catch (err: any) {
      showError(err.message || 'Failed to approve invoice');
    }
  };

  const handleCancelInvoice = async () => {
    if (!selectedInvoice || !cancelReason.trim()) {
      showError('Please provide a reason for cancellation');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/invoices/${selectedInvoice.invoice_id}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      if (res.success) {
        showSuccess('Invoice cancelled successfully');
        setIsCancelModalOpen(false);
        setCancelReason('');
        setSelectedInvoice(null);
        fetchInitialData();
      }
    } catch (err: any) {
      showError(err.message || 'Failed to cancel invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const amt = parseFloat(paymentForm.amount);
    if (isNaN(amt) || amt <= 0) {
      showError('Please enter a valid payment amount');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/invoices/${selectedInvoice.invoice_id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          payment_date: paymentForm.payment_date,
          payment_method: paymentForm.payment_method,
          reference_number: paymentForm.reference_number,
          bank_name: paymentForm.bank_name,
          remarks: paymentForm.remarks,
        }),
      });

      if (res.success) {
        showSuccess(`Payment of ₹${amt.toLocaleString()} recorded successfully`);
        setIsPaymentModalOpen(false);
        setSelectedInvoice(null);
        setPaymentForm({
          amount: '',
          payment_date: new Date().toISOString().slice(0, 10),
          payment_method: 'BANK_TRANSFER',
          reference_number: '',
          bank_name: '',
          remarks: '',
        });
        fetchInitialData();
      }
    } catch (err: any) {
      showError(err.message || 'Failed to record payment');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateSlabInvoices = async (mode: 'selected' | 'all') => {
    const pId = selectedProjectId || (projects.length > 0 ? String(projects[0].project_id) : '');
    if (!pId) {
      showError('Please select a project');
      return;
    }

    let slabIdsToGenerate: number[] = [];
    if (mode === 'selected') {
      if (selectedSlabIds.length === 0) {
        showError('Please select at least one milestone slab to generate an invoice');
        return;
      }
      slabIdsToGenerate = selectedSlabIds;
    } else {
      const pendingSlabs = projectSlabs.filter((s) => !s.invoice_id || s.status === 'pending');
      if (pendingSlabs.length === 0) {
        showError('No pending unbilled slabs found for this project');
        return;
      }
      slabIdsToGenerate = pendingSlabs.map((s) => s.id);
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/invoices/generate', {
        method: 'POST',
        body: JSON.stringify({
          type: 'slab',
          project_id: Number(pId),
          slab_ids: slabIdsToGenerate,
          module_type: 'discipline',
          due_date: slabDueDate,
        }),
      });

      if (res.success) {
        showSuccess('Slab invoice(s) generated successfully!');
        fetchProjectSlabs(pId);
        fetchInitialData();
        setActiveTab('invoices');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to generate slab invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const loadProjectCostsForBilling = async (pId: string, target: 'monthly' | 'yearly') => {
    if (!pId) {
      if (target === 'monthly') setMonthlyItems([]);
      else setYearlyItems([]);
      return;
    }
    try {
      const res = await apiRequest<any>(`/invoices/project-costs/${pId}`);
      if (res.success && res.data) {
        setProjectCosts(res.data);
        const data = res.data;
        let initialItems: any[] = [];
        if (data.discipline_items && data.discipline_items.length > 0) {
          initialItems = data.discipline_items.map((di: any, idx: number) => ({
            id: `disc_${di.wbs_id || idx}_${Date.now()}`,
            wbs_id: di.wbs_id,
            discipline_name: di.wbs_name,
            task_id: null,
            task_name: '',
            description: di.description || di.wbs_name,
            quantity: Number(di.quantity || 1),
            unit: di.unit || 'Nos',
            rate: Number(di.rate || 0),
            amount: Number(di.amount || 0),
          }));
        } else if (data.slab_items && data.slab_items.length > 0) {
          initialItems = data.slab_items.map((sl: any, idx: number) => ({
            id: `slab_${sl.slab_id || idx}_${Date.now()}`,
            wbs_id: null,
            discipline_name: 'Milestone Progress',
            task_id: null,
            task_name: '',
            description: `Milestone: ${sl.slab_name}${sl.milestone_name ? ` - ${sl.milestone_name}` : ''}`,
            quantity: 1,
            unit: 'Stage',
            rate: Number(sl.amount || 0),
            amount: Number(sl.amount || 0),
          }));
        } else if (data.task_items && data.task_items.length > 0) {
          initialItems = data.task_items.map((t: any, idx: number) => ({
            id: `task_${t.task_id || idx}_${Date.now()}`,
            wbs_id: t.wbs_id,
            discipline_name: t.discipline_name || 'Discipline Task',
            task_id: t.task_id,
            task_name: t.task_name,
            description: t.description || t.task_name,
            quantity: Number(t.hours || 1),
            unit: 'Hrs',
            rate: Number(t.hourly_rate || (t.hours ? t.amount / t.hours : t.amount) || 0),
            amount: Number(t.amount || 0),
          }));
        }

        if (initialItems.length === 0) {
          initialItems = [{
            id: `manual_${Date.now()}`,
            wbs_id: null,
            discipline_name: 'General Discipline',
            task_id: null,
            task_name: '',
            description: target === 'monthly' ? 'Monthly Progress Execution' : 'Annual Progress Milestone',
            quantity: 1,
            unit: 'Nos',
            rate: 1000,
            amount: 1000,
          }];
        }

        if (target === 'monthly') {
          setMonthlyItems(initialItems);
          const totalAmt = initialItems.reduce((s, it) => s + Number(it.amount || 0), 0);
          setMonthlyForm((prev) => ({ ...prev, project_id: pId, amount: String(totalAmt) }));
        } else {
          setYearlyItems(initialItems);
          const totalAmt = initialItems.reduce((s, it) => s + Number(it.amount || 0), 0);
          setYearlyForm((prev) => ({ ...prev, project_id: pId, amount: String(totalAmt) }));
        }
      }
    } catch (err: any) {
      console.error('Failed to load project costs', err);
    }
  };

  const populatePreset = (preset: 'slabs' | 'disciplines' | 'tasks', target: 'monthly' | 'yearly') => {
    if (!projectCosts) {
      showError('No project cost breakdown loaded. Select a project first.');
      return;
    }
    let newItems: any[] = [];
    if (preset === 'slabs') {
      const slabs = projectCosts.slab_items || [];
      if (slabs.length === 0) {
        showError('No payment milestone slabs found for this project.');
        return;
      }
      newItems = slabs.map((sl: any, idx: number) => ({
        id: `slab_${sl.slab_id || idx}_${Date.now()}`,
        wbs_id: null,
        discipline_name: 'Milestone Progress',
        task_id: null,
        task_name: '',
        description: `Milestone: ${sl.slab_name}${sl.milestone_name ? ` - ${sl.milestone_name}` : ''}`,
        quantity: 1,
        unit: 'Stage',
        rate: Number(sl.amount || 0),
        amount: Number(sl.amount || 0),
      }));
    } else if (preset === 'disciplines') {
      const disciplines = projectCosts.discipline_items || [];
      if (disciplines.length === 0) {
        showError('No WBS disciplines found for this project.');
        return;
      }
      newItems = disciplines.map((di: any, idx: number) => ({
        id: `disc_${di.wbs_id || idx}_${Date.now()}`,
        wbs_id: di.wbs_id,
        discipline_name: di.wbs_name,
        task_id: null,
        task_name: '',
        description: di.description || di.wbs_name,
        quantity: Number(di.quantity || 1),
        unit: di.unit || 'Nos',
        rate: Number(di.rate || 0),
        amount: Number(di.amount || 0),
      }));
    } else if (preset === 'tasks') {
      const tasks = projectCosts.task_items || [];
      if (tasks.length === 0) {
        showError('No tasks found for this project.');
        return;
      }
      newItems = tasks.map((t: any, idx: number) => ({
        id: `task_${t.task_id || idx}_${Date.now()}`,
        wbs_id: t.wbs_id,
        discipline_name: t.discipline_name || 'Discipline Task',
        task_id: t.task_id,
        task_name: t.task_name,
        description: t.description || t.task_name,
        quantity: Number(t.hours || 1),
        unit: 'Hrs',
        rate: Number(t.hourly_rate || (t.hours ? t.amount / t.hours : t.amount) || 0),
        amount: Number(t.amount || 0),
      }));
    }

    if (target === 'monthly') {
      setMonthlyItems(newItems);
      const totalAmt = newItems.reduce((s, it) => s + Number(it.amount || 0), 0);
      setMonthlyForm((prev) => ({ ...prev, amount: String(totalAmt) }));
    } else {
      setYearlyItems(newItems);
      const totalAmt = newItems.reduce((s, it) => s + Number(it.amount || 0), 0);
      setYearlyForm((prev) => ({ ...prev, amount: String(totalAmt) }));
    }
    showSuccess(`Loaded ${newItems.length} items from ${preset}`);
  };

  const handleGenerateMonthlyInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!monthlyForm.project_id) {
      showError('Please select a project');
      return;
    }
    if (monthlyItems.length === 0) {
      showError('Please add at least one line item to generate the invoice');
      return;
    }

    const subtotal = monthlyItems.reduce((s, it) => s + Number(it.amount || 0), 0);
    const discVal = parseFloat(monthlyDiscountVal) || 0;
    const discountAmt = monthlyDiscountMode === 'percentage' ? (subtotal * discVal) / 100 : discVal;
    const taxable = Math.max(0, subtotal - discountAmt);
    const selectedTax = taxesList.find((t) => String(t.tax_id) === monthlyTaxId);
    const taxPct = selectedTax ? Number(selectedTax.tax_percentage || 0) : 0;

    setIsSubmitting(true);
    try {
      const billingPeriod = `${monthlyForm.month} ${monthlyForm.year}`;
      const res = await apiRequest('/invoices/generate', {
        method: 'POST',
        body: JSON.stringify({
          type: 'monthly',
          project_id: Number(monthlyForm.project_id),
          module_type: 'discipline',
          billing_period: billingPeriod,
          due_date: monthlyForm.due_date,
          tax_percentage: taxPct,
          tax_id: selectedTax ? Number(selectedTax.tax_id) : null,
          discount_amount: discountAmt,
          items: monthlyItems.map((it) => ({
            description: `${it.discipline_name ? `[${it.discipline_name}] ` : ''}${it.description || it.task_name || 'Discipline Work'}`,
            task_id: it.task_id || null,
            wbs_id: it.wbs_id || null,
            quantity: Number(it.quantity || 1),
            unit: it.unit || 'Nos',
            rate: Number(it.rate || 0),
            amount: Number(it.amount || 0),
            cost_amount: Number(it.amount || 0),
            item_type: 'service',
          })),
        }),
      });

      if (res.success) {
        showSuccess(`Monthly Progress Invoice for ${billingPeriod} generated!`);
        fetchInitialData();
        setActiveTab('invoices');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to generate monthly invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateYearlyInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearlyForm.project_id) {
      showError('Please select a project');
      return;
    }
    if (yearlyItems.length === 0) {
      showError('Please add at least one line item to generate the invoice');
      return;
    }

    const subtotal = yearlyItems.reduce((s, it) => s + Number(it.amount || 0), 0);
    const discVal = parseFloat(yearlyDiscountVal) || 0;
    const discountAmt = yearlyDiscountMode === 'percentage' ? (subtotal * discVal) / 100 : discVal;
    const taxable = Math.max(0, subtotal - discountAmt);
    const selectedTax = taxesList.find((t) => String(t.tax_id) === yearlyTaxId);
    const taxPct = selectedTax ? Number(selectedTax.tax_percentage || 0) : 0;

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/invoices/generate', {
        method: 'POST',
        body: JSON.stringify({
          type: 'yearly',
          project_id: Number(yearlyForm.project_id),
          module_type: 'discipline',
          billing_period: yearlyForm.financial_year,
          due_date: yearlyForm.due_date,
          tax_percentage: taxPct,
          tax_id: selectedTax ? Number(selectedTax.tax_id) : null,
          discount_amount: discountAmt,
          items: yearlyItems.map((it) => ({
            description: `${it.discipline_name ? `[${it.discipline_name}] ` : ''}${it.description || it.task_name || 'Discipline Work'}`,
            task_id: it.task_id || null,
            wbs_id: it.wbs_id || null,
            quantity: Number(it.quantity || 1),
            unit: it.unit || 'Nos',
            rate: Number(it.rate || 0),
            amount: Number(it.amount || 0),
            cost_amount: Number(it.amount || 0),
            item_type: 'service',
          })),
        }),
      });

      if (res.success) {
        showSuccess(`Yearly Invoice for ${yearlyForm.financial_year} generated!`);
        fetchInitialData();
        setActiveTab('invoices');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to generate yearly invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = parseFloat(receiptForm.total_amount_received);
    if (!receiptForm.project_id || isNaN(amt) || amt <= 0) {
      showError('Please provide a valid project and received amount');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/receipts', {
        method: 'POST',
        body: JSON.stringify({
          project_id: Number(receiptForm.project_id),
          total_amount_received: amt,
          receipt_date: receiptForm.receipt_date,
          payment_mode: receiptForm.payment_mode,
          instrument_reference: receiptForm.instrument_reference,
          bank_name: receiptForm.bank_name,
          allocation_method: 'fifo',
          remarks: receiptForm.remarks,
        }),
      });

      if (res.success) {
        showSuccess('Discipline receipt voucher recorded and allocated!');
        setIsRecordReceiptOpen(false);
        setReceiptForm({
          project_id: selectedProjectId || '',
          total_amount_received: '',
          receipt_date: new Date().toISOString().slice(0, 10),
          payment_mode: 'BANK_TRANSFER',
          instrument_reference: '',
          bank_name: '',
          remarks: '',
        });
        fetchInitialData();
      }
    } catch (err: any) {
      showError(err.message || 'Failed to record receipt');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(16, 185, 129, 0.15)', color: '#059669', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><CheckCircle size={11} /> PAID</span>;
      case 'partially_paid':
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(245, 158, 11, 0.15)', color: '#d97706', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Clock size={11} /> PARTIAL</span>;
      case 'approved':
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(59, 130, 246, 0.15)', color: '#2563eb', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><CheckSquare size={11} /> APPROVED</span>;
      case 'pending_approval':
      case 'pending':
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(139, 92, 246, 0.15)', color: '#7c3aed', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><Clock size={11} /> PENDING</span>;
      case 'overdue':
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(239, 68, 68, 0.15)', color: '#dc2626', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><AlertCircle size={11} /> OVERDUE</span>;
      case 'cancelled':
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(100, 116, 139, 0.15)', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}><XCircle size={11} /> CANCELLED</span>;
      default:
        return <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(100, 116, 139, 0.1)', color: '#64748b' }}>{status.toUpperCase()}</span>;
    }
  };

  return (
    <div style={{ padding: '1.25rem', maxWidth: '1440px', margin: '0 auto', fontFamily: 'inherit', color: 'var(--text-primary)' }}>
      {/* ── Top Header & Global Filter ────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ padding: '0.5rem', background: 'rgba(99, 102, 241, 0.12)', borderRadius: '8px', color: '#6366f1' }}>
              <Building size={22} />
            </div>
            <div>
              <h1 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0 }}>Discipline Invoices & Commercial Billing</h1>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '2px 0 0 0' }}>
                Dedicated milestone slab billing, monthly/yearly progress invoicing, receipts, and receivables management
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ minWidth: '220px' }}>
            <SearchableSelect
              options={[
                { value: '', label: 'All Discipline Projects' },
                ...projects.map((p) => ({
                  value: String(p.project_id),
                  label: `${p.project_name} (${p.project_code || `PRJ-${p.project_id}`})`,
                })),
              ]}
              value={selectedProjectId}
              onChange={(val) => {
                const sVal = String(val);
                setSelectedProjectId(sVal);
                if (sVal) fetchProjectSlabs(sVal);
              }}
              placeholder="Filter by Project"
            />
          </div>

          <button
            onClick={() => fetchInitialData()}
            className="btn"
            style={{
              padding: '0.5rem 0.75rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              cursor: 'pointer',
              fontSize: '0.82rem',
              color: 'var(--text-primary)',
            }}
            title="Refresh Invoices"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>

          <button
            onClick={() => {
              setActiveTab('generate_slabs');
              if (selectedProjectId) fetchProjectSlabs(selectedProjectId);
            }}
            className="btn btn-primary"
            style={{
              padding: '0.5rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              borderRadius: '6px',
              background: '#6366f1',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <Plus size={15} /> + Generate Slab Invoice
          </button>

          <button
            onClick={() => setIsBatchInvoicingOpen(true)}
            className="btn btn-primary"
            style={{
              padding: '0.5rem 0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              borderRadius: '6px',
              background: '#059669',
              color: '#ffffff',
              border: 'none',
              fontWeight: 600,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
            title="Bill completed scope across all customers (BHK / equal split)"
          >
            <Send size={15} /> ⚡ Multi-Customer Invoicing
          </button>
        </div>
      </div>

      {/* ── Navigation Tabs (8 Dedicated Sections) ─────────────────────────────── */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.35rem',
          borderBottom: '1px solid var(--border-color)',
          marginBottom: '1.25rem',
          paddingBottom: '0.5rem',
        }}
      >
        {[
          { key: 'dashboard', label: '1. Dashboard', icon: BarChart2 },
          { key: 'invoices', label: '2. Discipline Invoice List', icon: FileText, badge: invoices.length },
          { key: 'generate_slabs', label: '3. Generate Slab Invoices', icon: Layers },
          { key: 'monthly', label: '4. Monthly Invoices', icon: Calendar },
          { key: 'yearly', label: '5. Yearly Invoices', icon: TrendingUp },
          { key: 'receipts', label: '6. Receipt History', icon: DollarSign, badge: receipts.length },
          { key: 'outstanding', label: '7. Outstanding Payments', icon: AlertCircle, badge: kpis.overdueCount > 0 ? kpis.overdueCount : undefined },
          { key: 'reports', label: '8. Invoice Reports', icon: FileSpreadsheet },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => {
                setActiveTab(tab.key as any);
                if (tab.key === 'generate_slabs' && selectedProjectId) {
                  fetchProjectSlabs(selectedProjectId);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.65rem 0.95rem',
                border: 'none',
                background: 'transparent',
                borderBottom: isActive ? '3px solid #6366f1' : '3px solid transparent',
                color: isActive ? '#6366f1' : 'var(--text-secondary)',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.84rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
              }}
            >
              <Icon size={15} />
              {tab.label}
              {tab.badge !== undefined && (
                <span
                  style={{
                    padding: '1px 6px',
                    borderRadius: '10px',
                    fontSize: '0.68rem',
                    background: isActive ? 'rgba(99, 102, 241, 0.15)' : 'var(--bg-tertiary)',
                    color: isActive ? '#6366f1' : 'var(--text-secondary)',
                    fontWeight: 700,
                  }}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 1: DISCIPLINE INVOICE DASHBOARD (9 KPI Cards + Quick Panels)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'dashboard' && (
        <div>
          {/* 9 KPI Cards Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '0.85rem',
              marginBottom: '1.25rem',
            }}
          >
            {/* Card 1: Total Invoices */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', position: 'relative' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Invoices</span>
                <span style={{ color: '#6366f1', background: 'rgba(99, 102, 241, 0.1)', padding: '4px', borderRadius: '6px' }}><FileText size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem' }}>{kpis.totalCount}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>All-time discipline bills</span>
            </div>

            {/* Card 2: Generated / Active */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Active Invoices</span>
                <span style={{ color: '#2563eb', background: 'rgba(37, 99, 235, 0.1)', padding: '4px', borderRadius: '6px' }}><CheckSquare size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#2563eb' }}>{kpis.generatedCount}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Excludes cancelled</span>
            </div>

            {/* Card 3: Pending Approval */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Pending Invoices</span>
                <span style={{ color: '#7c3aed', background: 'rgba(124, 58, 237, 0.1)', padding: '4px', borderRadius: '6px' }}><Clock size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#7c3aed' }}>{kpis.pendingCount}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Awaiting approval / draft</span>
            </div>

            {/* Card 4: Partially Paid */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Partially Paid</span>
                <span style={{ color: '#d97706', background: 'rgba(217, 119, 6, 0.1)', padding: '4px', borderRadius: '6px' }}><CreditCard size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#d97706' }}>{kpis.partiallyPaidCount}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Partial receipts recorded</span>
            </div>

            {/* Card 5: Fully Paid */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Paid Invoices</span>
                <span style={{ color: '#059669', background: 'rgba(5, 150, 105, 0.1)', padding: '4px', borderRadius: '6px' }}><CheckCircle size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#059669' }}>{kpis.paidCount}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>100% collected</span>
            </div>

            {/* Card 6: Overdue */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Overdue Invoices</span>
                <span style={{ color: '#dc2626', background: 'rgba(220, 38, 38, 0.1)', padding: '4px', borderRadius: '6px' }}><AlertCircle size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#dc2626' }}>{kpis.overdueCount}</div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Past due payment date</span>
            </div>

            {/* Card 7: Total Invoiced Amount */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Invoiced</span>
                <span style={{ color: '#2563eb', background: 'rgba(37, 99, 235, 0.1)', padding: '4px', borderRadius: '6px' }}><DollarSign size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#2563eb' }}>
                ₹{kpis.totalInvoiced.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Gross billed value</span>
            </div>

            {/* Card 8: Total Received Amount */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Received</span>
                <span style={{ color: '#059669', background: 'rgba(5, 150, 105, 0.1)', padding: '4px', borderRadius: '6px' }}><TrendingUp size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#059669' }}>
                ₹{kpis.totalReceived.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Collections cleared</span>
            </div>

            {/* Card 9: Total Outstanding Amount */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Total Outstanding</span>
                <span style={{ color: '#e11d48', background: 'rgba(225, 29, 72, 0.1)', padding: '4px', borderRadius: '6px' }}><ShieldAlert size={16} /></span>
              </div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, marginTop: '0.4rem', color: '#e11d48' }}>
                ₹{kpis.totalOutstanding.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
              </div>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Receivables balance</span>
            </div>
          </div>

          {/* Quick Actions & Recent Activity Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1rem' }}>
            {/* Quick Actions Card */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0' }}>Quick Billing Operations</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <button
                  onClick={() => {
                    setActiveTab('generate_slabs');
                    if (selectedProjectId) fetchProjectSlabs(selectedProjectId);
                  }}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <span style={{ color: '#6366f1', display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.82rem' }}>
                    <Layers size={16} /> Slab Invoices
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Bill against quotation milestones</span>
                </button>

                <button
                  onClick={() => setActiveTab('monthly')}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <span style={{ color: '#2563eb', display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.82rem' }}>
                    <Calendar size={16} /> Monthly Progress
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Generate monthly RA bill</span>
                </button>

                <button
                  onClick={() => setIsRecordReceiptOpen(true)}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <span style={{ color: '#059669', display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.82rem' }}>
                    <DollarSign size={16} /> Record Receipt
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Record customer bank payment</span>
                </button>

                <button
                  onClick={() => setActiveTab('outstanding')}
                  style={{
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                  }}
                >
                  <span style={{ color: '#e11d48', display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.82rem' }}>
                    <AlertCircle size={16} /> Overdue Tracking
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Inspect aging receivables</span>
                </button>
              </div>
            </div>

            {/* Collection Efficiency Card */}
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0' }}>Collection Health Ratio</h3>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
                <span style={{ fontSize: '2rem', fontWeight: 800, color: kpis.totalInvoiced > 0 ? '#059669' : 'var(--text-secondary)' }}>
                  {kpis.totalInvoiced > 0 ? ((kpis.totalReceived / kpis.totalInvoiced) * 100).toFixed(1) : '0.0'}%
                </span>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>collected against total billing</span>
              </div>
              <div style={{ width: '100%', height: '8px', background: 'var(--bg-tertiary)', borderRadius: '4px', overflow: 'hidden', margin: '0.75rem 0' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${kpis.totalInvoiced > 0 ? Math.min(100, (kpis.totalReceived / kpis.totalInvoiced) * 100) : 0}%`,
                    background: '#059669',
                    borderRadius: '4px',
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                <span>Collected: ₹{kpis.totalReceived.toLocaleString('en-IN')}</span>
                <span>Outstanding: ₹{kpis.totalOutstanding.toLocaleString('en-IN')}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 2: DISCIPLINE INVOICE LIST (Responsive Register Table)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'invoices' && (
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
          {/* Filters Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '240px' }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '10px', color: 'var(--text-secondary)' }} />
                <input
                  type="text"
                  placeholder="Search Invoice #, Project, Customer, Milestone..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.45rem 0.65rem 0.45rem 2rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  padding: '0.45rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                }}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">All Active</option>
                <option value="DRAFT">Draft</option>
                <option value="PENDING_APPROVAL">Pending Approval</option>
                <option value="APPROVED">Approved</option>
                <option value="PARTIALLY_PAID">Partially Paid</option>
                <option value="PAID">Paid</option>
                <option value="OVERDUE">Overdue</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              {/* Customer Filter */}
              <select
                value={customerFilter}
                onChange={(e) => setCustomerFilter(e.target.value)}
                style={{
                  padding: '0.45rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                }}
              >
                <option value="ALL">All Customers</option>
                {customers.map((c) => (
                  <option key={c.customer_id} value={String(c.customer_id)}>
                    {c.company_name || c.customer_name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Invoices Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Invoice #</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Project & Customer</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Discipline Scope / Milestone</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Date / Due</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Total Amount</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Received</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Outstanding</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Status</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                      No discipline invoices found matching the current filters.
                    </td>
                  </tr>
                ) : (
                  filteredInvoices.map((inv) => {
                    const paid = Number(inv.paid_amount || 0);
                    const total = Number(inv.total_amount || 0);
                    const outstanding = Math.max(0, total - paid);

                    return (
                      <tr
                        key={inv.invoice_id}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          opacity: inv.status === 'cancelled' ? 0.6 : 1,
                        }}
                      >
                        <td style={{ padding: '0.65rem 0.5rem', fontWeight: 700, color: '#6366f1' }}>
                          {inv.invoice_number}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          <div style={{ fontWeight: 600 }}>{inv.project_name}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{inv.customer_name}</div>
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          <div style={{ fontWeight: 500 }}>
                            {inv.slab_name || inv.milestone_name || inv.billing_period || 'Discipline Progress Milestone'}
                          </div>
                          {inv.slab_id && (
                            <span style={{ fontSize: '0.68rem', color: '#6366f1', background: 'rgba(99, 102, 241, 0.1)', padding: '1px 5px', borderRadius: '4px' }}>
                              Slab #{inv.slab_id}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          <div>{inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString('en-IN') : '-'}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            Due: {inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-IN') : '-'}
                          </div>
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 700 }}>
                          ₹{total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', color: '#059669', fontWeight: 600 }}>
                          ₹{paid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', color: outstanding > 0 ? '#dc2626' : 'var(--text-secondary)', fontWeight: 700 }}>
                          ₹{outstanding.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          {getStatusBadge(inv.status)}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                            {/* View Modal */}
                            <button
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setIsViewModalOpen(true);
                              }}
                              className="btn"
                              style={{ padding: '4px 6px', background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}
                              title="View Invoice Details"
                            >
                              <Eye size={15} />
                            </button>

                            {/* Download PDF */}
                            <button
                              type="button"
                              onClick={() => downloadWithAuth(`/invoices/${inv.invoice_id}/pdf`, { filename: `Invoice-${inv.invoice_number || inv.invoice_id}.pdf` })}
                              className="btn"
                              style={{ padding: '4px 6px', color: '#2563eb', display: 'inline-flex', alignItems: 'center', background: 'transparent', border: 'none', cursor: 'pointer' }}
                              title="Download PDF"
                            >
                              <Download size={15} />
                            </button>

                            {/* Approve Button (if draft/pending) */}
                            {(inv.status === 'draft' || inv.status === 'pending_approval') && (
                              <button
                                onClick={() => handleApproveInvoice(inv.invoice_id)}
                                className="btn"
                                style={{ padding: '3px 6px', fontSize: '0.7rem', fontWeight: 600, background: '#6366f1', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                                title="Approve Invoice"
                              >
                                Approve
                              </button>
                            )}

                            {/* Record Payment (if not paid or cancelled) */}
                            {inv.status !== 'paid' && inv.status !== 'cancelled' && (
                              <button
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setPaymentForm((prev) => ({
                                    ...prev,
                                    amount: String(outstanding),
                                  }));
                                  setIsPaymentModalOpen(true);
                                }}
                                className="btn"
                                style={{ padding: '3px 6px', fontSize: '0.7rem', fontWeight: 600, background: '#059669', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
                                title="Record Payment"
                              >
                                Pay
                              </button>
                            )}

                            {/* Cancel Invoice */}
                            {inv.status !== 'cancelled' && inv.status !== 'paid' && (
                              <button
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setCancelReason('');
                                  setIsCancelModalOpen(true);
                                }}
                                className="btn"
                                style={{ padding: '4px 6px', background: 'transparent', border: 'none', color: '#dc2626', cursor: 'pointer' }}
                                title="Cancel Invoice"
                              >
                                <XCircle size={15} />
                              </button>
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
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 3: GENERATE SLAB INVOICES (From Approved Quotation Slabs)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'generate_slabs' && (
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.25rem 0' }}>Generate Invoices from Payment Slabs</h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                Select milestone payment slabs established in planning & quotation to issue invoices
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ minWidth: '220px' }}>
                <SearchableSelect
                  options={projects.map((p) => ({
                    value: String(p.project_id),
                    label: `${p.project_name} (${p.project_code || `PRJ-${p.project_id}`})`,
                  }))}
                  value={selectedProjectId}
                  onChange={(val) => {
                    const sVal = String(val);
                    setSelectedProjectId(sVal);
                    fetchProjectSlabs(sVal);
                  }}
                  placeholder="Select Project"
                />
              </div>

              <div>
                <input
                  type="date"
                  value={slabDueDate}
                  onChange={(e) => setSlabDueDate(e.target.value)}
                  style={{
                    padding: '0.45rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-primary)',
                    color: 'var(--text-primary)',
                    fontSize: '0.82rem',
                  }}
                  title="Due Date for Generated Invoices"
                />
              </div>

              <button
                type="button"
                onClick={() => handleGenerateSlabInvoices('selected')}
                disabled={isSubmitting || selectedSlabIds.length === 0}
                style={{
                  padding: '0.5rem 0.95rem',
                  background: selectedSlabIds.length > 0 ? '#6366f1' : 'var(--bg-tertiary)',
                  color: selectedSlabIds.length > 0 ? '#ffffff' : 'var(--text-secondary)',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  cursor: selectedSlabIds.length > 0 ? 'pointer' : 'not-allowed',
                }}
              >
                Generate Selected ({selectedSlabIds.length})
              </button>

              <button
                type="button"
                onClick={() => handleGenerateSlabInvoices('all')}
                disabled={isSubmitting}
                style={{
                  padding: '0.5rem 0.95rem',
                  background: '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '6px',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                }}
              >
                Generate All Pending Slabs
              </button>
            </div>
          </div>

          {/* Slabs Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ width: '40px', padding: '0.65rem 0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => {
                        const selectable = projectSlabs.filter((s) => !s.invoice_id).map((s) => s.id);
                        if (selectedSlabIds.length === selectable.length) {
                          setSelectedSlabIds([]);
                        } else {
                          setSelectedSlabIds(selectable);
                        }
                      }}
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#6366f1' }}
                    >
                      {selectedSlabIds.length > 0 ? <CheckSquare size={16} /> : <Square size={16} />}
                    </button>
                  </th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Slab / Milestone Name</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Scope Description</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'center' }}>% Allocation</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Amount</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Invoice Status</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Linked Invoice #</th>
                </tr>
              </thead>
              <tbody>
                {projectSlabs.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                      {selectedProjectId ? 'No payment slabs found for this project.' : 'Please select a project to view its milestone slabs.'}
                    </td>
                  </tr>
                ) : (
                  projectSlabs.map((slab) => {
                    const isAlreadyBilled = !!slab.invoice_id;
                    const isSelected = selectedSlabIds.includes(slab.id);

                    return (
                      <tr
                        key={slab.id}
                        style={{
                          borderBottom: '1px solid var(--border-color)',
                          background: isSelected ? 'rgba(99, 102, 241, 0.05)' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          <button
                            type="button"
                            disabled={isAlreadyBilled}
                            onClick={() => {
                              if (isSelected) {
                                setSelectedSlabIds(selectedSlabIds.filter((id) => id !== slab.id));
                              } else {
                                setSelectedSlabIds([...selectedSlabIds, slab.id]);
                              }
                            }}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              cursor: isAlreadyBilled ? 'not-allowed' : 'pointer',
                              color: isAlreadyBilled ? 'var(--text-secondary)' : '#6366f1',
                            }}
                          >
                            {isSelected ? <CheckSquare size={16} /> : <Square size={16} />}
                          </button>
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>
                          {slab.slab_name || slab.name || `Milestone Slab #${slab.id}`}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', color: 'var(--text-secondary)' }}>
                          {slab.description || 'Execution milestone completion'}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center', fontWeight: 700, color: '#6366f1' }}>
                          {Number(slab.percentage || 0).toFixed(1)}%
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 700 }}>
                          ₹{Number(slab.amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          {isAlreadyBilled ? (
                            <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(5, 150, 105, 0.15)', color: '#059669' }}>
                              INVOICED
                            </span>
                          ) : (
                            <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(245, 158, 11, 0.15)', color: '#d97706' }}>
                              PENDING
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', fontWeight: 600, color: '#2563eb' }}>
                          {slab.invoice_number ? (
                            <button
                              type="button"
                              onClick={() => downloadWithAuth(`/invoices/${slab.invoice_id}/pdf`, { filename: `Invoice-${slab.invoice_number}.pdf` })}
                              style={{ color: '#2563eb', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600, padding: 0 }}
                            >
                              {slab.invoice_number} ↗
                            </button>
                          ) : (
                            '-'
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
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 4: MONTHLY INVOICES (Discipline RA Bill)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'monthly' && (
        <div style={{ maxWidth: '1000px', margin: '0 auto', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Calendar size={20} color="#2563eb" />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Generate Monthly Discipline Progress Invoice
              </h3>
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Flow: Project ➔ Discipline WBS ➔ Tasks & Hours ➔ Monthly Bill
            </span>
          </div>

          <form onSubmit={handleGenerateMonthlyInvoice}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Project & Dates Header */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', background: 'var(--bg-primary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Discipline Project *</label>
                  <SearchableSelect
                    options={projects.map((p) => ({
                      value: String(p.project_id),
                      label: `${p.project_name} (${p.project_code || `PRJ-${p.project_id}`})`,
                    }))}
                    value={monthlyForm.project_id}
                    onChange={(val) => {
                      setMonthlyForm((prev) => ({ ...prev, project_id: String(val) }));
                      loadProjectCostsForBilling(String(val), 'monthly');
                    }}
                    placeholder="Select Project"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Billing Month *</label>
                  <select
                    value={monthlyForm.month}
                    onChange={(e) => setMonthlyForm({ ...monthlyForm, month: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  >
                    {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Billing Year *</label>
                  <select
                    value={monthlyForm.year}
                    onChange={(e) => setMonthlyForm({ ...monthlyForm, year: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  >
                    {[2024, 2025, 2026, 2027, 2028].map((y) => (
                      <option key={y} value={String(y)}>{y}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Due Date *</label>
                  <input
                    type="date"
                    value={monthlyForm.due_date}
                    onChange={(e) => setMonthlyForm({ ...monthlyForm, due_date: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    required
                  />
                </div>
              </div>

              {/* Presets Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', background: 'var(--bg-primary)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Presets:</span>
                  <button
                    type="button"
                    onClick={() => populatePreset('slabs', 'monthly')}
                    style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #6366f1', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    ⚡ Milestone Slabs ({projectCosts?.slab_items?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => populatePreset('disciplines', 'monthly')}
                    style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #2563eb', background: 'rgba(37, 99, 235, 0.1)', color: '#2563eb', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    📐 By Discipline Scope ({projectCosts?.discipline_items?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => populatePreset('tasks', 'monthly')}
                    style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #059669', background: 'rgba(5, 150, 105, 0.1)', color: '#059669', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    📋 By Tasks & Hours ({projectCosts?.task_items?.length || 0})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setMonthlyItems((prev) => [...prev, {
                    id: `custom_${Date.now()}`,
                    wbs_id: null,
                    discipline_name: 'Extra Scope',
                    task_id: null,
                    task_name: '',
                    description: 'Additional Discipline Progress Work',
                    quantity: 1,
                    unit: 'Nos',
                    rate: 0,
                    amount: 0,
                  }])}
                  style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <Plus size={13} /> Add Line Item
                </button>
              </div>

              {/* Responsive Items Table */}
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '0.65rem 0.75rem', width: '35px' }}>#</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '180px' }}>Discipline Scope</th>
                      <th style={{ padding: '0.65rem 0.75rem' }}>Description / Task</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '85px', textAlign: 'right' }}>Qty</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '80px' }}>Unit</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '100px', textAlign: 'right' }}>Rate (₹)</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '110px', textAlign: 'right' }}>Amount (₹)</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '45px', textAlign: 'center' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {monthlyItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                          Select a Discipline Project above or click "Add Line Item" to configure billing items.
                        </td>
                      </tr>
                    ) : (
                      monthlyItems.map((item, idx) => (
                        <tr key={item.id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-secondary)' }}>{idx + 1}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="text"
                              value={item.discipline_name || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMonthlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, discipline_name: val } : it));
                              }}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                              placeholder="Discipline Name"
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="text"
                              value={item.description || item.task_name || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMonthlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, description: val } : it));
                              }}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                              placeholder="Task Description"
                              required
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.quantity ?? 1}
                              onChange={(e) => {
                                const q = parseFloat(e.target.value) || 0;
                                setMonthlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, quantity: q, amount: Number((q * Number(it.rate || 0)).toFixed(2)) } : it));
                              }}
                              style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="text"
                              value={item.unit || 'Nos'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setMonthlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, unit: val } : it));
                              }}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.rate ?? 0}
                              onChange={(e) => {
                                const r = parseFloat(e.target.value) || 0;
                                setMonthlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, rate: r, amount: Number((Number(it.quantity || 1) * r).toFixed(2)) } : it));
                              }}
                              style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>
                            ₹{Number(item.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => setMonthlyItems((prev) => prev.filter((_, i) => i !== idx))}
                              style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.2rem' }}
                              title="Delete Item"
                            >
                              <XCircle size={15} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Summary & Tax Card */}
              {(() => {
                const subtotal = monthlyItems.reduce((s, it) => s + Number(it.amount || 0), 0);
                const discVal = parseFloat(monthlyDiscountVal) || 0;
                const discountAmt = monthlyDiscountMode === 'percentage' ? (subtotal * discVal) / 100 : discVal;
                const taxable = Math.max(0, subtotal - discountAmt);
                const selectedTax = taxesList.find((t) => String(t.tax_id) === monthlyTaxId);
                const taxPct = selectedTax ? Number(selectedTax.tax_percentage || 0) : 0;
                const taxAmt = Number(((taxable * taxPct) / 100).toFixed(2));
                const grandTotal = taxable + taxAmt;

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Applicable Taxes ({invoiceCurrency})</label>
                      <select
                        value={monthlyTaxId}
                        onChange={(e) => setMonthlyTaxId(e.target.value)}
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.82rem', marginBottom: '0.75rem' }}
                      >
                        <option value="">-- No Tax / Exempt (0%) --</option>
                        {displayedTaxes.map((t) => (
                          <option key={t.tax_id} value={String(t.tax_id)}>
                            {t.tax_name} ({Number(t.tax_percentage)}%) - {t.tax_type}
                          </option>
                        ))}
                      </select>

                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Discount</label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <select
                          value={monthlyDiscountMode}
                          onChange={(e) => setMonthlyDiscountMode(e.target.value as any)}
                          style={{ padding: '0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                        >
                          <option value="fixed">Fixed (₹)</option>
                          <option value="percentage">Percent (%)</option>
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={monthlyDiscountVal}
                          onChange={(e) => setMonthlyDiscountVal(e.target.value)}
                          style={{ flex: 1, padding: '0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                          placeholder="Discount value"
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', justifyContent: 'center', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Net Subtotal:</span>
                        <strong style={{ color: 'var(--text-primary)' }}>₹{subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                      </div>
                      {discountAmt > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--danger)' }}>
                          <span>Discount:</span>
                          <span>- ₹{discountAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Tax ({taxPct}%):</span>
                        <span style={{ color: 'var(--text-primary)' }}>+ ₹{taxAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem', marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 700, color: '#2563eb' }}>
                        <span>Grand Total:</span>
                        <span>₹{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('invoices')}
                  style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || monthlyItems.length === 0}
                  style={{ padding: '0.5rem 1.25rem', borderRadius: '6px', border: 'none', background: '#2563eb', color: '#ffffff', fontWeight: 600, cursor: isSubmitting ? 'not-allowed' : 'pointer', fontSize: '0.82rem' }}
                >
                  {isSubmitting ? 'Generating...' : 'Generate & Save Monthly Invoice'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 5: YEARLY INVOICES (Discipline Annual Progress Milestone)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'yearly' && (
        <div style={{ maxWidth: '1000px', margin: '0 auto', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <TrendingUp size={20} color="#7c3aed" />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Generate Yearly Discipline Commercial Invoice
              </h3>
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Annual Commercial Milestone & Work Consolidation
            </span>
          </div>

          <form onSubmit={handleGenerateYearlyInvoice}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem', background: 'var(--bg-primary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Discipline Project *</label>
                  <SearchableSelect
                    options={projects.map((p) => ({
                      value: String(p.project_id),
                      label: `${p.project_name} (${p.project_code || `PRJ-${p.project_id}`})`,
                    }))}
                    value={yearlyForm.project_id}
                    onChange={(val) => {
                      setYearlyForm((prev) => ({ ...prev, project_id: String(val) }));
                      loadProjectCostsForBilling(String(val), 'yearly');
                    }}
                    placeholder="Select Project"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Financial Year *</label>
                  <select
                    value={yearlyForm.financial_year}
                    onChange={(e) => setYearlyForm({ ...yearlyForm, financial_year: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  >
                    {['FY 2024-2025', 'FY 2025-2026', 'FY 2026-2027', 'FY 2027-2028'].map((fy) => (
                      <option key={fy} value={fy}>{fy}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Due Date *</label>
                  <input
                    type="date"
                    value={yearlyForm.due_date}
                    onChange={(e) => setYearlyForm({ ...yearlyForm, due_date: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    required
                  />
                </div>
              </div>

              {/* Presets Bar */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', background: 'var(--bg-primary)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Presets:</span>
                  <button
                    type="button"
                    onClick={() => populatePreset('slabs', 'yearly')}
                    style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #6366f1', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    ⚡ Milestone Slabs ({projectCosts?.slab_items?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => populatePreset('disciplines', 'yearly')}
                    style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #7c3aed', background: 'rgba(124, 58, 237, 0.1)', color: '#7c3aed', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    📐 By Discipline Scope ({projectCosts?.discipline_items?.length || 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => populatePreset('tasks', 'yearly')}
                    style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid #059669', background: 'rgba(5, 150, 105, 0.1)', color: '#059669', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    📋 By Tasks & Hours ({projectCosts?.task_items?.length || 0})
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setYearlyItems((prev) => [...prev, {
                    id: `custom_${Date.now()}`,
                    wbs_id: null,
                    discipline_name: 'Annual Scope',
                    task_id: null,
                    task_name: '',
                    description: 'Annual Contract Progress Item',
                    quantity: 1,
                    unit: 'Nos',
                    rate: 0,
                    amount: 0,
                  }])}
                  style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'transparent', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <Plus size={13} /> Add Line Item
                </button>
              </div>

              {/* Responsive Items Table */}
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '0.65rem 0.75rem', width: '35px' }}>#</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '180px' }}>Discipline Scope</th>
                      <th style={{ padding: '0.65rem 0.75rem' }}>Description / Milestone</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '85px', textAlign: 'right' }}>Qty</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '80px' }}>Unit</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '100px', textAlign: 'right' }}>Rate (₹)</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '110px', textAlign: 'right' }}>Amount (₹)</th>
                      <th style={{ padding: '0.65rem 0.75rem', width: '45px', textAlign: 'center' }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearlyItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                          Select a Discipline Project above or click "Add Line Item" to configure annual billing items.
                        </td>
                      </tr>
                    ) : (
                      yearlyItems.map((item, idx) => (
                        <tr key={item.id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-secondary)' }}>{idx + 1}</td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="text"
                              value={item.discipline_name || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setYearlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, discipline_name: val } : it));
                              }}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                              placeholder="Discipline Name"
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="text"
                              value={item.description || item.task_name || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setYearlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, description: val } : it));
                              }}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                              placeholder="Milestone Description"
                              required
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.quantity ?? 1}
                              onChange={(e) => {
                                const q = parseFloat(e.target.value) || 0;
                                setYearlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, quantity: q, amount: Number((q * Number(it.rate || 0)).toFixed(2)) } : it));
                              }}
                              style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="text"
                              value={item.unit || 'Nos'}
                              onChange={(e) => {
                                const val = e.target.value;
                                setYearlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, unit: val } : it));
                              }}
                              style={{ width: '100%', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem' }}>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              value={item.rate ?? 0}
                              onChange={(e) => {
                                const r = parseFloat(e.target.value) || 0;
                                setYearlyItems((prev) => prev.map((it, i) => i === idx ? { ...it, rate: r, amount: Number((Number(it.quantity || 1) * r).toFixed(2)) } : it));
                              }}
                              style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem', borderRadius: '4px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            />
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)' }}>
                            ₹{Number(item.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => setYearlyItems((prev) => prev.filter((_, i) => i !== idx))}
                              style={{ background: 'none', border: 'none', color: 'var(--danger)', cursor: 'pointer', padding: '0.2rem' }}
                              title="Delete Item"
                            >
                              <XCircle size={15} />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Summary & Tax Card */}
              {(() => {
                const subtotal = yearlyItems.reduce((s, it) => s + Number(it.amount || 0), 0);
                const discVal = parseFloat(yearlyDiscountVal) || 0;
                const discountAmt = yearlyDiscountMode === 'percentage' ? (subtotal * discVal) / 100 : discVal;
                const taxable = Math.max(0, subtotal - discountAmt);
                const selectedTax = taxesList.find((t) => String(t.tax_id) === yearlyTaxId);
                const taxPct = selectedTax ? Number(selectedTax.tax_percentage || 0) : 0;
                const taxAmt = Number(((taxable * taxPct) / 100).toFixed(2));
                const grandTotal = taxable + taxAmt;

                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Applicable Taxes ({invoiceCurrency})</label>
                      <select
                        value={yearlyTaxId}
                        onChange={(e) => setYearlyTaxId(e.target.value)}
                        style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.82rem', marginBottom: '0.75rem' }}
                      >
                        <option value="">-- No Tax / Exempt (0%) --</option>
                        {displayedTaxes.map((t) => (
                          <option key={t.tax_id} value={String(t.tax_id)}>
                            {t.tax_name} ({Number(t.tax_percentage)}%) - {t.tax_type}
                          </option>
                        ))}
                      </select>

                      <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>Discount</label>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <select
                          value={yearlyDiscountMode}
                          onChange={(e) => setYearlyDiscountMode(e.target.value as any)}
                          style={{ padding: '0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                        >
                          <option value="fixed">Fixed (₹)</option>
                          <option value="percentage">Percent (%)</option>
                        </select>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={yearlyDiscountVal}
                          onChange={(e) => setYearlyDiscountVal(e.target.value)}
                          style={{ flex: 1, padding: '0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem' }}
                          placeholder="Discount value"
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', justifyContent: 'center', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Net Subtotal:</span>
                        <strong style={{ color: 'var(--text-primary)' }}>₹{subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong>
                      </div>
                      {discountAmt > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', color: 'var(--danger)' }}>
                          <span>Discount:</span>
                          <span>- ₹{discountAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>Tax ({taxPct}%):</span>
                        <span style={{ color: 'var(--text-primary)' }}>+ ₹{taxAmt.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem', marginTop: '0.2rem', display: 'flex', justifyContent: 'space-between', fontSize: '1.1rem', fontWeight: 700, color: '#7c3aed' }}>
                        <span>Grand Total:</span>
                        <span>₹{grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('invoices')}
                  style={{ padding: '0.5rem 1rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || yearlyItems.length === 0}
                  style={{ padding: '0.5rem 1.25rem', borderRadius: '6px', border: 'none', background: '#7c3aed', color: '#ffffff', fontWeight: 600, cursor: isSubmitting ? 'not-allowed' : 'pointer', fontSize: '0.82rem' }}
                >
                  {isSubmitting ? 'Generating...' : 'Generate & Save Yearly Invoice'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 6: DISCIPLINE RECEIPT HISTORY (Vouchers & Allocations)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'receipts' && (
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.25rem 0' }}>Discipline Receipts & Payment Vouchers</h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                Customer receipt vouchers allocated to discipline project invoices
              </p>
            </div>

            <button
              onClick={() => setIsRecordReceiptOpen(true)}
              style={{
                padding: '0.5rem 0.85rem',
                background: '#059669',
                color: '#ffffff',
                border: 'none',
                borderRadius: '6px',
                fontWeight: 600,
                fontSize: '0.82rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <Plus size={15} /> Record Discipline Receipt
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Receipt #</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Date</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Customer & Project</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Mode / Ref</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Amount Received</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Allocated</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Balance</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Status</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'center' }}>Voucher</th>
                </tr>
              </thead>
              <tbody>
                {receipts.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                      No discipline receipts recorded yet.
                    </td>
                  </tr>
                ) : (
                  receipts.map((rcp) => (
                    <tr key={rcp.receipt_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '0.65rem 0.5rem', fontWeight: 700, color: '#059669' }}>
                        {rcp.receipt_number}
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem' }}>
                        {rcp.receipt_date ? new Date(rcp.receipt_date).toLocaleDateString('en-IN') : '-'}
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem' }}>
                        <div style={{ fontWeight: 600 }}>{rcp.project_name}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{rcp.customer_name}</div>
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem' }}>
                        <div style={{ fontWeight: 600 }}>{rcp.payment_mode}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{rcp.instrument_reference || '-'}</div>
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 700 }}>
                        ₹{Number(rcp.total_amount_received || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', color: '#059669', fontWeight: 600 }}>
                        ₹{Number(rcp.total_allocated || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', color: Number(rcp.unallocated_balance || 0) > 0 ? '#2563eb' : 'var(--text-secondary)', fontWeight: 600 }}>
                        ₹{Number(rcp.unallocated_balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.72rem', fontWeight: 600, background: 'rgba(5, 150, 105, 0.15)', color: '#059669' }}>
                          {rcp.clearance_status || 'CLEARED'}
                        </span>
                      </td>
                      <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => downloadWithAuth(`/invoices/receipt-vouchers/${rcp.receipt_id}/pdf`, { filename: `Receipt-${rcp.receipt_number || rcp.receipt_id}.pdf` })}
                          style={{
                            padding: '4px 8px',
                            background: 'rgba(5, 150, 105, 0.1)',
                            color: '#059669',
                            border: 'none',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Download size={12} /> Voucher PDF
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 7: OUTSTANDING PAYMENTS & AGING
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'outstanding' && (
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
          <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 1rem 0' }}>Outstanding Receivables & Aging Schedule</h3>

          {/* Aging Summary Badges */}
          {(() => {
            const now = new Date();
            let b0to30 = 0;
            let b31to60 = 0;
            let b61to90 = 0;
            let b90plus = 0;

            const outstandingList = invoices.filter((inv) => {
              const paid = Number(inv.paid_amount || 0);
              const total = Number(inv.total_amount || 0);
              const bal = total - paid;
              return inv.status !== 'cancelled' && bal > 0.01;
            });

            outstandingList.forEach((inv) => {
              const bal = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
              const dueDate = new Date(inv.due_date);
              const diffDays = Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 3600 * 24));

              if (diffDays <= 30) b0to30 += bal;
              else if (diffDays <= 60) b31to60 += bal;
              else if (diffDays <= 90) b61to90 += bal;
              else b90plus += bal;
            });

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '1.5rem' }}>
                <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600 }}>Current (0-30 Days)</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.25rem' }}>₹{b0to30.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
                </div>
                <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: '#d97706', fontWeight: 600 }}>31-60 Days Overdue</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.25rem', color: '#d97706' }}>₹{b31to60.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
                </div>
                <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: '#ea580c', fontWeight: 600 }}>61-90 Days Overdue</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.25rem', color: '#ea580c' }}>₹{b61to90.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
                </div>
                <div style={{ background: 'var(--bg-primary)', padding: '0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600 }}>90+ Days Critical</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '0.25rem', color: '#dc2626' }}>₹{b90plus.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
                </div>
              </div>
            );
          })()}

          {/* Overdue Invoices Register */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Invoice #</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Project & Customer</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Due Date</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'center' }}>Days Overdue</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Total Amount</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Outstanding Balance</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'center' }}>Collect Action</th>
                </tr>
              </thead>
              <tbody>
                {invoices
                  .filter((inv) => {
                    const bal = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
                    return inv.status !== 'cancelled' && bal > 0.01;
                  })
                  .map((inv) => {
                    const bal = Number(inv.total_amount || 0) - Number(inv.paid_amount || 0);
                    const dueDate = new Date(inv.due_date);
                    const now = new Date();
                    const diffDays = Math.max(0, Math.floor((now.getTime() - dueDate.getTime()) / (1000 * 3600 * 24)));

                    return (
                      <tr key={inv.invoice_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.65rem 0.5rem', fontWeight: 700, color: '#6366f1' }}>
                          {inv.invoice_number}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          <div style={{ fontWeight: 600 }}>{inv.project_name}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{inv.customer_name}</div>
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem' }}>
                          {inv.due_date ? new Date(inv.due_date).toLocaleDateString('en-IN') : '-'}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
                          <span
                            style={{
                              padding: '2px 8px',
                              borderRadius: '10px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              background: diffDays > 60 ? 'rgba(220, 38, 38, 0.15)' : diffDays > 30 ? 'rgba(217, 119, 6, 0.15)' : 'rgba(5, 150, 105, 0.15)',
                              color: diffDays > 60 ? '#dc2626' : diffDays > 30 ? '#d97706' : '#059669',
                            }}
                          >
                            {diffDays > 0 ? `${diffDays} days` : 'Current'}
                          </span>
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 600 }}>
                          ₹{Number(inv.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 800, color: '#dc2626' }}>
                          ₹{bal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>
                          <button
                            onClick={() => {
                              setSelectedInvoice(inv);
                              setPaymentForm((prev) => ({
                                ...prev,
                                amount: String(bal),
                              }));
                              setIsPaymentModalOpen(true);
                            }}
                            style={{
                              padding: '4px 10px',
                              background: '#059669',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '4px',
                              fontWeight: 600,
                              fontSize: '0.74rem',
                              cursor: 'pointer',
                            }}
                          >
                            Collect Payment
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          SECTION 8: INVOICE REPORTS (Discipline Commercial & Slabs)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'reports' && (
        <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.25rem 0' }}>Discipline Invoice & Billing Reports</h3>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
                Consolidated audit reports for billing, slabs, collections, and receivables
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <select
                value={selectedReport}
                onChange={(e) => setSelectedReport(e.target.value as any)}
                style={{
                  padding: '0.45rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.82rem',
                }}
              >
                <option value="summary">1. Discipline Invoices Summary</option>
                <option value="slabs">2. Slab-wise Invoicing Report</option>
                <option value="monthly">3. Monthly Billing Report</option>
                <option value="yearly">4. Yearly Billing Report</option>
                <option value="collections">5. Payment Collections Report</option>
                <option value="outstanding">6. Outstanding Receivables Report</option>
                <option value="customer">7. Customer-wise Invoicing</option>
                <option value="project">8. Project-wise Invoicing</option>
              </select>

              <button
                onClick={() => {
                  // Export current view to CSV
                  const headers = ['Invoice Number', 'Project', 'Customer', 'Date', 'Due Date', 'Total Amount', 'Received', 'Outstanding', 'Status'];
                  const rows = filteredInvoices.map((inv) => {
                    const paid = Number(inv.paid_amount || 0);
                    const total = Number(inv.total_amount || 0);
                    return [
                      inv.invoice_number,
                      `"${inv.project_name.replace(/"/g, '""')}"`,
                      `"${inv.customer_name.replace(/"/g, '""')}"`,
                      inv.invoice_date || '',
                      inv.due_date || '',
                      total,
                      paid,
                      Math.max(0, total - paid),
                      inv.status,
                    ].join(',');
                  });
                  const csv = [headers.join(','), ...rows].join('\n');
                  const blob = new Blob([csv], { type: 'text/csv' });
                  const url = window.URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.setAttribute('href', url);
                  a.setAttribute('download', `Discipline_Invoice_Report_${Date.now()}.csv`);
                  a.click();
                  showSuccess('Report exported to CSV');
                }}
                className="btn"
                style={{
                  padding: '0.45rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.82rem',
                }}
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>

          {/* Render Active Report Table */}
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>Metric / Entity</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'center' }}>Invoices</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Total Billed</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Total Received</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Outstanding</th>
                  <th style={{ padding: '0.65rem 0.5rem', fontWeight: 600, textAlign: 'right' }}>Collection %</th>
                </tr>
              </thead>
              <tbody>
                {/* Aggregate grouping by Customer or Project based on selectedReport */}
                {(() => {
                  const groupMap = new Map<string, { label: string; count: number; billed: number; received: number }>();

                  invoices.forEach((inv) => {
                    if (inv.status === 'cancelled') return;
                    let key = 'Discipline Overall';
                    let label = 'Discipline Overall';

                    if (selectedReport === 'customer') {
                      key = String(inv.customer_id);
                      label = inv.customer_name;
                    } else if (selectedReport === 'project') {
                      key = String(inv.project_id);
                      label = inv.project_name;
                    } else if (selectedReport === 'slabs') {
                      key = inv.slab_name || 'Non-Slab Bills';
                      label = inv.slab_name || 'Non-Slab Bills';
                    }

                    const existing = groupMap.get(key) || { label, count: 0, billed: 0, received: 0 };
                    existing.count += 1;
                    existing.billed += Number(inv.total_amount || 0);
                    existing.received += Number(inv.paid_amount || 0);
                    groupMap.set(key, existing);
                  });

                  const items = Array.from(groupMap.values());
                  if (items.length === 0) {
                    return (
                      <tr>
                        <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-secondary)' }}>
                          No report data available.
                        </td>
                      </tr>
                    );
                  }

                  return items.map((item, idx) => {
                    const out = Math.max(0, item.billed - item.received);
                    const pct = item.billed > 0 ? ((item.received / item.billed) * 100).toFixed(1) : '0.0';

                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.65rem 0.5rem', fontWeight: 600 }}>{item.label}</td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'center' }}>{item.count}</td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 600 }}>
                          ₹{item.billed.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', color: '#059669', fontWeight: 600 }}>
                          ₹{item.received.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', color: out > 0 ? '#dc2626' : 'var(--text-secondary)', fontWeight: 700 }}>
                          ₹{out.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '0.65rem 0.5rem', textAlign: 'right', fontWeight: 700, color: '#2563eb' }}>
                          {pct}%
                        </td>
                      </tr>
                    );
                  });
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL: VIEW INVOICE DETAILS
         ═══════════════════════════════════════════════════════════════════════════ */}
      {isViewModalOpen && selectedInvoice && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', maxWidth: '640px', width: '100%', maxHeight: '90vh', overflowY: 'auto', padding: '1.5rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
              <div>
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: '#6366f1' }}>
                  Invoice {selectedInvoice.invoice_number}
                </h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  Discipline Commercial Bill Detail
                </span>
              </div>
              <button
                onClick={() => setIsViewModalOpen(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}
              >
                <XCircle size={20} />
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.82rem', marginBottom: '1rem' }}>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Customer: </span>
                <span style={{ fontWeight: 600 }}>{selectedInvoice.customer_name}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Project: </span>
                <span style={{ fontWeight: 600 }}>{selectedInvoice.project_name}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Invoice Date: </span>
                <span style={{ fontWeight: 600 }}>{selectedInvoice.invoice_date}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Due Date: </span>
                <span style={{ fontWeight: 600 }}>{selectedInvoice.due_date}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Status: </span>
                {getStatusBadge(selectedInvoice.status)}
              </div>
              {selectedInvoice.slab_name && (
                <div>
                  <span style={{ color: 'var(--text-secondary)' }}>Milestone Slab: </span>
                  <span style={{ fontWeight: 600, color: '#6366f1' }}>{selectedInvoice.slab_name}</span>
                </div>
              )}
            </div>

            <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: '8px', marginBottom: '1rem', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                <span>Subtotal Amount:</span>
                <span style={{ fontWeight: 600 }}>₹{Number(selectedInvoice.subtotal_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                <span>Tax Amount (GST):</span>
                <span style={{ fontWeight: 600 }}>+ ₹{Number(selectedInvoice.tax_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem', fontWeight: 800, fontSize: '0.95rem' }}>
                <span>Grand Total:</span>
                <span style={{ color: '#2563eb' }}>₹{Number(selectedInvoice.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', color: '#059669', fontWeight: 600 }}>
                <span>Received / Paid:</span>
                <span>₹{Number(selectedInvoice.paid_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', color: '#dc2626', fontWeight: 700 }}>
                <span>Outstanding Balance:</span>
                <span>₹{Math.max(0, Number(selectedInvoice.total_amount || 0) - Number(selectedInvoice.paid_amount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => downloadWithAuth(`/invoices/${selectedInvoice.invoice_id}/pdf`, { filename: `Invoice-${selectedInvoice.invoice_number || selectedInvoice.invoice_id}.pdf` })}
                style={{
                  padding: '0.5rem 1rem',
                  border: 'none',
                  borderRadius: '6px',
                  background: '#2563eb',
                  color: '#ffffff',
                  cursor: 'pointer',
                  fontWeight: 600,
                  fontSize: '0.82rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Download size={14} /> Download PDF
              </button>
              <button
                type="button"
                onClick={() => setIsViewModalOpen(false)}
                style={{
                  padding: '0.5rem 1rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL: RECORD PAYMENT AGAINST INVOICE
         ═══════════════════════════════════════════════════════════════════════════ */}
      {isPaymentModalOpen && selectedInvoice && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: '#059669' }}>
              Record Payment: {selectedInvoice.invoice_number}
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 1rem 0' }}>
              Customer: {selectedInvoice.customer_name} | Outstanding: ₹{Math.max(0, Number(selectedInvoice.total_amount || 0) - Number(selectedInvoice.paid_amount || 0)).toLocaleString('en-IN')}
            </p>

            <form onSubmit={handleRecordPayment}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Payment Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    max={Number(selectedInvoice.total_amount || 0) - Number(selectedInvoice.paid_amount || 0) + 0.01}
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Payment Date *</label>
                    <input
                      type="date"
                      value={paymentForm.payment_date}
                      onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Payment Mode *</label>
                    <select
                      value={paymentForm.payment_method}
                      onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    >
                      <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                      <option value="CHEQUE">Cheque / DD</option>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Reference / UTR / Cheque #</label>
                  <input
                    type="text"
                    value={paymentForm.reference_number}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference_number: e.target.value })}
                    placeholder="e.g. UTR12345678"
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setIsPaymentModalOpen(false)}
                    style={{ padding: '0.45rem 0.95rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    style={{ padding: '0.45rem 1.15rem', borderRadius: '6px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 600, cursor: 'pointer', fontSize: '0.82rem' }}
                  >
                    {isSubmitting ? 'Recording...' : 'Record Payment'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL: CANCEL INVOICE (Mandatory Reason)
         ═══════════════════════════════════════════════════════════════════════════ */}
      {isCancelModalOpen && selectedInvoice && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', maxWidth: '460px', width: '100%', padding: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#dc2626', marginBottom: '0.5rem' }}>
              <ShieldAlert size={22} />
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                Cancel Invoice {selectedInvoice.invoice_number}?
              </h3>
            </div>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 1rem 0' }}>
              This will mark the invoice as cancelled and reset its payment slab status. Cancellation cannot be reversed if payments are recorded.
            </p>

            <div style={{ marginBottom: '1rem' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                Cancellation Reason *
              </label>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Explain why this invoice is being cancelled..."
                rows={3}
                style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setIsCancelModalOpen(false)}
                style={{ padding: '0.45rem 0.95rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}
              >
                Keep Invoice
              </button>
              <button
                type="button"
                disabled={isSubmitting || !cancelReason.trim()}
                onClick={handleCancelInvoice}
                style={{
                  padding: '0.45rem 1.15rem',
                  borderRadius: '6px',
                  border: 'none',
                  background: cancelReason.trim() ? '#dc2626' : 'var(--bg-tertiary)',
                  color: cancelReason.trim() ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: 600,
                  cursor: cancelReason.trim() ? 'pointer' : 'not-allowed',
                  fontSize: '0.82rem',
                }}
              >
                {isSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════════════
          MODAL: RECORD RECEIPT VOUCHER
         ═══════════════════════════════════════════════════════════════════════════ */}
      {isRecordReceiptOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '12px', maxWidth: '500px', width: '100%', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.5rem 0', color: '#059669' }}>
              Record Discipline Receipt Voucher
            </h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '0 0 1rem 0' }}>
              Record customer payment against discipline project and allocate across pending invoices
            </p>

            <form onSubmit={handleRecordReceipt}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Discipline Project *</label>
                  <SearchableSelect
                    options={projects.map((p) => ({
                      value: String(p.project_id),
                      label: `${p.project_name} (${p.project_code || `PRJ-${p.project_id}`})`,
                    }))}
                    value={receiptForm.project_id}
                    onChange={(val) => setReceiptForm({ ...receiptForm, project_id: String(val) })}
                    placeholder="Select Project"
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Amount Received (₹) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={receiptForm.total_amount_received}
                      onChange={(e) => setReceiptForm({ ...receiptForm, total_amount_received: e.target.value })}
                      placeholder="Enter amount"
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Receipt Date *</label>
                    <input
                      type="date"
                      value={receiptForm.receipt_date}
                      onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                      required
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Payment Mode *</label>
                    <select
                      value={receiptForm.payment_mode}
                      onChange={(e) => setReceiptForm({ ...receiptForm, payment_mode: e.target.value })}
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    >
                      <option value="BANK_TRANSFER">Bank Transfer (NEFT/RTGS)</option>
                      <option value="CHEQUE">Cheque / Demand Draft</option>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Bank Name</label>
                    <input
                      type="text"
                      value={receiptForm.bank_name}
                      onChange={(e) => setReceiptForm({ ...receiptForm, bank_name: e.target.value })}
                      placeholder="e.g. HDFC Bank"
                      style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.25rem' }}>Instrument / UTR / Reference #</label>
                  <input
                    type="text"
                    value={receiptForm.instrument_reference}
                    onChange={(e) => setReceiptForm({ ...receiptForm, instrument_reference: e.target.value })}
                    placeholder="e.g. UTR987654321"
                    style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', fontSize: '0.82rem' }}
                  />
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setIsRecordReceiptOpen(false)}
                    style={{ padding: '0.45rem 0.95rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-primary)', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '0.82rem' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    style={{ padding: '0.45rem 1.15rem', borderRadius: '6px', border: 'none', background: '#059669', color: '#ffffff', fontWeight: 600, cursor: 'pointer', fontSize: '0.82rem' }}
                  >
                    {isSubmitting ? 'Recording...' : 'Record & Allocate Receipt'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Multi-Customer Completed Work Batch Invoicing Modal */}
      {selectedProjectId && (
        <MultiCustomerCompletedWorkModal
          isOpen={isBatchInvoicingOpen}
          onClose={() => setIsBatchInvoicingOpen(false)}
          projectId={Number(selectedProjectId)}
          projectName={activeProject?.project_name}
          currency={invoiceCurrency}
          onSuccess={() => {
            fetchInitialData();
          }}
        />
      )}
    </div>
  );
};

export default DisciplineInvoices;
