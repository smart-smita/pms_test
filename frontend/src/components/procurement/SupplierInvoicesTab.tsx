import React, { useState, useEffect, useCallback } from 'react';
import {
  FileText,
  Plus,
  Search,
  Filter,
  RefreshCw,
  Download,
  Mail,
  Send,
  Eye,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Building2,
  Calendar,
  DollarSign,
  Printer,
  Trash2,
  Check,
  RotateCcw,
  Clock,
  ArrowRight
} from 'lucide-react';
import { apiRequest, API_BASE_URL } from '../../services/api';
import { DataTable, Column } from '../common/DataTable';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { FormInput } from '../forms/FormInput';
import { FormSelect } from '../forms/FormSelect';
import { SearchableSelect } from '../forms/SearchableSelect';
import { showSuccess, showError } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmationContext';

interface SupplierInvoicesTabProps {
  vendors: any[];
  projects: any[];
}

export const SupplierInvoicesTab: React.FC<SupplierInvoicesTabProps> = ({ vendors, projects }) => {
  const { hasPermission, token: contextToken } = useAuth();
  const { confirm, promptModal } = useConfirm();

  // Invoices List State
  const [invoices, setInvoices] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Purchase Orders List for creation
  const [purchaseOrders, setPurchaseOrders] = useState<any[]>([]);
  const [loadingPos, setLoadingPos] = useState(false);

  // Invoice Creation Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCalculating, setIsCalculating] = useState(false);

  // Selected Vendor Profile in Form
  const [selectedVendorProfile, setSelectedVendorProfile] = useState<any | null>(null);
  const [availableWbsList, setAvailableWbsList] = useState<any[]>([]);

  // Supplier Payment Modal State
  const [paymentTarget, setPaymentTarget] = useState<any | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<any[]>([]);
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    payment_date: new Date().toISOString().split('T')[0],
    payment_mode: 'Bank Transfer',
    reference_number: '',
    remarks: '',
  });

  // Invoice Form State
  const [formState, setFormState] = useState<{
    vendor_id: string;
    vendor_name: string;
    vendor_gst_number: string;
    po_id: string;
    po_number: string;
    project_id: string;
    project_name: string;
    wbs_id: string;
    wbs_name: string;
    project_taxes?: Array<{
      tax_id: number;
      tax_name: string;
      tax_code: string;
      tax_type: string;
      tax_percentage: number;
    }>;
    project_total_tax_percentage?: number;
    invoice_number: string;
    reference_number: string;
    invoice_date: string;
    due_date: string;
    payment_terms: string;
    currency: string;
    tax_type: 'AUTO' | 'CGST_SGST' | 'IGST' | 'VAT' | 'SALES_TAX' | 'EXEMPT';
    other_charges: number;
    notes: string;
    terms_conditions: string;
    items: Array<{
      material_id?: number | null;
      material_code?: string;
      material_name: string;
      hsn_sac_code?: string;
      description?: string;
      quantity: number;
      unit?: string;
      rate: number;
      discount_amount?: number;
      tax_percentage?: number;
      taxable_amount?: number;
      tax_amount?: number;
      cgst_amount?: number;
      sgst_amount?: number;
      igst_amount?: number;
      total_amount?: number;
    }>;
    calculation: any | null;
  }>({
    vendor_id: '',
    vendor_name: '',
    vendor_gst_number: '',
    po_id: '',
    po_number: '',
    project_id: '',
    project_name: '',
    wbs_id: '',
    wbs_name: '',
    project_taxes: [],
    project_total_tax_percentage: 18,
    invoice_number: '',
    reference_number: '',
    invoice_date: new Date().toISOString().slice(0, 10),
    due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    payment_terms: 'Net 30 Days',
    currency: 'INR',
    tax_type: 'AUTO',
    other_charges: 0,
    notes: '',
    terms_conditions: '1. Subject to Mumbai Jurisdiction. 2. Payments must quote invoice and PO numbers.',
    items: [],
    calculation: null,
  });

  // Invoice Details & Preview Modal State
  const [selectedInvoice, setSelectedInvoice] = useState<any | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [detailActiveTab, setDetailActiveTab] = useState<'details' | 'preview' | 'emails'>('details');
  const [emailHistory, setEmailHistory] = useState<any[]>([]);
  const [isLoadingEmails, setIsLoadingEmails] = useState(false);

  // Send Email Modal State
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailInvoiceTarget, setEmailInvoiceTarget] = useState<any | null>(null);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<number | null>(null);

  const getAuthToken = () => {
    return contextToken || localStorage.getItem('access_token') || localStorage.getItem('token') || '';
  };

  const getCurrencySymbol = (inv?: any) => {
    return inv?.currency_symbol || inv?.currency || '₹';
  };

  const getTaxableAmount = (inv?: any) => {
    if (!inv) return 0;
    const taxable = parseFloat(inv.taxable_amount);
    if (!isNaN(taxable) && taxable > 0) return taxable;
    const invAmt = parseFloat(inv.invoice_amount);
    if (!isNaN(invAmt) && invAmt > 0) return invAmt;
    const payable = parseFloat(inv.payable_amount) || 0;
    const tax = parseFloat(inv.tax_amount) || 0;
    return Math.max(0, payable - tax);
  };

  const getCgstAmount = (inv?: any) => {
    if (!inv) return 0;
    const cgst = parseFloat(inv.cgst_amount);
    if (!isNaN(cgst) && cgst > 0) return cgst;
    if (parseFloat(inv.igst_amount) > 0) return 0;
    const totalTax = parseFloat(inv.tax_amount) || 0;
    return Math.round((totalTax / 2) * 100) / 100;
  };

  const getSgstAmount = (inv?: any) => {
    if (!inv) return 0;
    const sgst = parseFloat(inv.sgst_amount);
    if (!isNaN(sgst) && sgst > 0) return sgst;
    if (parseFloat(inv.igst_amount) > 0) return 0;
    const totalTax = parseFloat(inv.tax_amount) || 0;
    return Math.round((totalTax / 2) * 100) / 100;
  };

  const handleDownloadPdf = async (invoiceId: number, invoiceNum: string) => {
    try {
      setIsDownloadingPdf(invoiceId);
      const token = getAuthToken();
      const downloadUrl = `${API_BASE_URL}/procurement/supplier-invoices/${invoiceId}/pdf${token ? `?token=${encodeURIComponent(token)}` : ''}`;
      const response = await fetch(downloadUrl, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      });

      if (!response.ok) {
        let errMsg = 'Failed to generate invoice PDF';
        try {
          const errData = await response.json();
          errMsg = errData.message || errMsg;
        } catch (_) {}
        showError(errMsg);
        return;
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const cleanNum = invoiceNum || `SINV-${invoiceId}`;
      link.download = `Supplier-Invoice-${cleanNum}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showSuccess(`Invoice PDF (${cleanNum}) downloaded successfully.`);
    } catch (err: any) {
      showError(err.message || 'Failed to download PDF');
    } finally {
      setIsDownloadingPdf(null);
    }
  };

  // Fetch Invoices
  const fetchInvoices = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (vendorFilter) params.append('vendor_id', vendorFilter);
      if (projectFilter) params.append('project_id', projectFilter);
      if (statusFilter && statusFilter !== 'all') params.append('payment_status', statusFilter);
      if (searchQuery.trim()) params.append('search', searchQuery.trim());

      const url = `/procurement/supplier-invoices?${params.toString()}`;
      const res = await apiRequest<any[]>(url);
      if (res.success && res.data) {
        setInvoices(res.data);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to fetch supplier invoices');
    } finally {
      setIsLoading(false);
    }
  }, [vendorFilter, projectFilter, statusFilter, searchQuery]);

  // Fetch Purchase Orders for Dropdown
  const fetchPurchaseOrders = useCallback(async (vendorId?: string) => {
    setLoadingPos(true);
    try {
      let url = '/procurement/purchase-orders';
      if (vendorId) {
        url += `?vendor_id=${vendorId}`;
      }
      const res = await apiRequest<any[]>(url);
      if (res.success && res.data) {
        // Only include issued, partially_received, or completed POs
        const validPos = res.data.filter((p) => p.status !== 'cancelled' && p.status !== 'draft');
        setPurchaseOrders(validPos);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load purchase orders');
    } finally {
      setLoadingPos(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  // Handle Vendor Selection in Form
  const handleVendorSelect = (vendorId: string) => {
    const v = vendors.find((item) => String(item.vendor_id) === vendorId);
    if (!v) {
      setSelectedVendorProfile(null);
      setFormState((prev) => ({
        ...prev,
        vendor_id: '',
        vendor_name: '',
        vendor_gst_number: '',
        po_id: '',
        po_number: '',
        items: [],
        calculation: null,
      }));
      return;
    }

    setSelectedVendorProfile(v);
    const termsDays = v.payment_terms_days || 30;
    const dueDate = new Date(Date.now() + termsDays * 86400000).toISOString().slice(0, 10);

    setFormState((prev) => ({
      ...prev,
      vendor_id: String(v.vendor_id),
      vendor_name: v.vendor_name,
      vendor_gst_number: v.gst_number || '',
      due_date: dueDate,
      payment_terms: `Net ${termsDays} Days`,
      po_id: '',
      po_number: '',
      items: [],
      calculation: null,
    }));

    fetchPurchaseOrders(String(v.vendor_id));
  };

  // Fetch WBS list for a project
  const fetchProjectWbsList = async (projectId: string | number) => {
    try {
      const res = await apiRequest<any[]>(`/projects/${projectId}/wbs`);
      if (res.success && res.data) {
        setAvailableWbsList(res.data);
      }
    } catch (err: any) {
      console.warn('Failed to load project WBS:', err.message);
      setAvailableWbsList([]);
    }
  };

  // Handle Project Change in Form
  const handleProjectChange = async (projectId: string) => {
    const selectedProj = projects.find((p) => String(p.project_id) === projectId);
    if (!selectedProj) {
      setFormState((prev) => ({
        ...prev,
        project_id: '',
        project_name: '',
        wbs_id: '',
        wbs_name: '',
        project_taxes: [],
        project_total_tax_percentage: 18,
      }));
      setAvailableWbsList([]);
      return;
    }

    let projectTaxes: any[] = [];
    let taxRate = 18;
    try {
      const taxRes = await apiRequest<any>(`/procurement/supplier-invoices/project-taxes/${projectId}`);
      if (taxRes.success && taxRes.data) {
        projectTaxes = taxRes.data.taxes || [];
        taxRate = Number(taxRes.data.total_tax_percentage || 18);
      }
    } catch (err: any) {
      console.warn('Failed to fetch project taxes:', err.message);
    }

    fetchProjectWbsList(projectId);

    setFormState((prev) => {
      const updatedItems = prev.items.map((it) => ({
        ...it,
        tax_percentage: taxRate,
      }));
      const next = {
        ...prev,
        project_id: projectId,
        project_name: selectedProj.project_name || '',
        project_taxes: projectTaxes,
        project_total_tax_percentage: taxRate,
        items: updatedItems,
      };
      triggerCalculation(next);
      return next;
    });
  };

  // Handle WBS Change in Form
  const handleWbsChange = (wbsId: string) => {
    const foundWbs = availableWbsList.find((w) => String(w.id || w.wbs_id) === wbsId);
    setFormState((prev) => ({
      ...prev,
      wbs_id: wbsId,
      wbs_name: foundWbs ? (foundWbs.wbs_name || foundWbs.name) : 'General',
    }));
  };

  // Handle PO Selection in Form
  const handlePoSelect = async (poId: string) => {
    if (!poId) {
      setFormState((prev) => ({
        ...prev,
        po_id: '',
        po_number: '',
        items: [],
        calculation: null,
      }));
      return;
    }

    try {
      const res = await apiRequest<any>(`/procurement/supplier-invoices/po-details/${poId}`);
      if (res.success && res.data) {
        const po = res.data;
        const projectTaxRate = Number(po.project_total_tax_percentage || 18);
        const initialItems = (po.items || []).map((it: any) => ({
          material_id: it.material_id,
          material_code: it.material_code || '',
          material_name: it.material_name,
          hsn_sac_code: it.hsn_sac_code || '',
          description: it.material_description || '',
          quantity: it.suggested_quantity || it.ordered_quantity || 1,
          unit: it.unit || 'Nos',
          rate: Number(it.unit_rate || 0),
          discount_amount: Number(it.discount_amount || 0),
          tax_percentage: Number(it.tax_percentage || projectTaxRate),
        }));

        setFormState((prev) => {
          const next = {
            ...prev,
            po_id: String(po.po_id),
            po_number: po.po_number,
            project_id: String(po.project_id),
            project_name: po.project_name || '',
            wbs_id: String(po.wbs_id || 1),
            wbs_name: po.wbs_name || 'General Procurement',
            project_taxes: po.project_taxes || [],
            project_total_tax_percentage: projectTaxRate,
            items: initialItems,
          };
          triggerCalculation(next);
          return next;
        });

        if (po.project_id) {
          fetchProjectWbsList(po.project_id);
        }
      }
    } catch (err: any) {
      showError(err.message || 'Failed to fetch PO details');
    }
  };

  // Trigger Calculation Engine on Backend
  const triggerCalculation = async (stateToCalc = formState) => {
    if (!stateToCalc.items || stateToCalc.items.length === 0) {
      setFormState((prev) => ({ ...prev, calculation: null }));
      return;
    }

    setIsCalculating(true);
    try {
      const payload = {
        vendor_gst_number: stateToCalc.vendor_gst_number,
        tax_type: stateToCalc.tax_type,
        other_charges: Number(stateToCalc.other_charges || 0),
        items: stateToCalc.items,
      };

      const res = await apiRequest<any>('/procurement/supplier-invoices/calculate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success && res.data) {
        setFormState((prev) => ({
          ...prev,
          calculation: res.data,
          items: res.data.items,
        }));
      }
    } catch (err: any) {
      console.warn('Calculation error:', err.message);
    } finally {
      setIsCalculating(false);
    }
  };

  // Add Empty Line Item
  const handleAddItem = () => {
    const defaultTax = Number(formState.project_total_tax_percentage || 18);
    const newItem = {
      material_id: null,
      material_code: '',
      material_name: '',
      hsn_sac_code: '',
      description: '',
      quantity: 1,
      unit: 'Nos',
      rate: 0,
      discount_amount: 0,
      tax_percentage: defaultTax,
    };
    const nextState = {
      ...formState,
      items: [...formState.items, newItem],
    };
    setFormState(nextState);
  };

  // Remove Line Item
  const handleRemoveItem = (index: number) => {
    const nextItems = formState.items.filter((_, i) => i !== index);
    const nextState = { ...formState, items: nextItems };
    setFormState(nextState);
    triggerCalculation(nextState);
  };

  // Update Line Item Field
  const handleItemChange = (index: number, field: string, value: any) => {
    const nextItems = [...formState.items];
    nextItems[index] = {
      ...nextItems[index],
      [field]: value,
    };
    const nextState = { ...formState, items: nextItems };
    setFormState(nextState);
  };

  // Auto Generate Invoice Number
  const handleAutoGenerateInvoiceNumber = () => {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    setFormState((prev) => ({
      ...prev,
      invoice_number: `SINV-${dateStr}-${rand}`,
    }));
  };

  // Submit Invoice Creation Form
  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formState.vendor_name) {
      showError('Please select a supplier');
      return;
    }
    if (!formState.po_id) {
      showError('Please select a purchase order');
      return;
    }
    if (!formState.invoice_date) {
      showError('Please provide invoice date');
      return;
    }
    if (formState.items.length === 0) {
      showError('At least one invoice line item is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        invoice_number: formState.invoice_number,
        reference_number: formState.reference_number,
        invoice_date: formState.invoice_date,
        due_date: formState.due_date,
        po_id: Number(formState.po_id),
        project_id: Number(formState.project_id),
        wbs_id: Number(formState.wbs_id),
        vendor_id: formState.vendor_id ? Number(formState.vendor_id) : null,
        vendor_name: formState.vendor_name,
        vendor_gst_number: formState.vendor_gst_number,
        payment_terms: formState.payment_terms,
        currency: formState.currency,
        tax_type: formState.tax_type,
        other_charges: Number(formState.other_charges || 0),
        notes: formState.notes,
        terms_conditions: formState.terms_conditions,
        items: formState.items,
      };

      const res = await apiRequest<any>('/procurement/supplier-invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        showSuccess(`Supplier Invoice #${res.data?.invoice_number || 'Generated'} created successfully!`);
        setIsCreateModalOpen(false);
        fetchInvoices();
      }
    } catch (err: any) {
      showError(err.message || 'Failed to create supplier invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Invoice Details & Email History
  const handleOpenDetails = async (invoiceId: number, initialTab: 'details' | 'preview' | 'emails' = 'details') => {
    try {
      const res = await apiRequest<any>(`/procurement/supplier-invoices/${invoiceId}`);
      if (res.success && res.data) {
        setSelectedInvoice(res.data);
        setEmailHistory(res.data.emails || []);
        setDetailActiveTab(initialTab);
        setIsDetailModalOpen(true);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load invoice details');
    }
  };

  // Open Send Email Modal
  const handleOpenEmailModal = (invoice: any) => {
    setEmailInvoiceTarget(invoice);
    setRecipientEmail(invoice.vendor_email || '');
    setEmailSubject(`Supplier Invoice – ${invoice.invoice_number} – HTCO Infrastructure & Constructions`);
    setEmailMessage(
      `Please find attached the supplier invoice document for PO #${invoice.po_number || 'N/A'}.\nProject: ${invoice.project_name || 'N/A'}\nTotal Amount: ₹${Number(invoice.payable_amount || 0).toLocaleString('en-IN')}`
    );
    setIsEmailModalOpen(true);
  };

  // Submit Send Email
  const handleSendEmail = async () => {
    if (!emailInvoiceTarget) return;
    if (!recipientEmail || !recipientEmail.includes('@')) {
      showError('Please provide a valid recipient email address');
      return;
    }

    setIsSendingEmail(true);
    try {
      const res = await apiRequest<any>(`/procurement/supplier-invoices/${emailInvoiceTarget.vendor_invoice_id}/send-email`, {
        method: 'POST',
        body: JSON.stringify({
          recipient_email: recipientEmail,
          subject: emailSubject,
          message: emailMessage,
        }),
      });

      if (res.success) {
        showSuccess(res.message || 'Invoice dispatched successfully via SMTP!');
        setIsEmailModalOpen(false);
        fetchInvoices();
        if (selectedInvoice && selectedInvoice.vendor_invoice_id === emailInvoiceTarget.vendor_invoice_id) {
          handleOpenDetails(emailInvoiceTarget.vendor_invoice_id, 'emails');
        }
      }
    } catch (err: any) {
      showError(err.message || 'Failed to send invoice email');
    } finally {
      setIsSendingEmail(false);
    }
  };

  const handleOpenPaymentModal = async (invoice: any) => {
    const payable = Number(invoice.payable_amount ?? invoice.total_amount ?? 0);
    const paid = Number(invoice.paid_amount ?? 0);
    const bal = Math.max(0, Math.round((payable - paid) * 100) / 100);
    setPaymentTarget(invoice);
    setPaymentForm({
      amount: String(bal.toFixed(2)),
      payment_date: new Date().toISOString().split('T')[0],
      payment_mode: 'Bank Transfer',
      reference_number: '',
      remarks: '',
    });
    try {
      const res = await apiRequest<any[]>(`/procurement/supplier-invoices/${invoice.vendor_invoice_id}/payments`);
      if (res.success && Array.isArray(res.data)) setPaymentHistory(res.data);
      else setPaymentHistory([]);
    } catch {
      setPaymentHistory([]);
    }
  };

  const handleRecordSupplierPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const amt = Number(paymentForm.amount || 0);
    if (!amt || amt <= 0) {
      showError('Enter a valid payment amount greater than zero');
      return;
    }
    setIsRecordingPayment(true);
    try {
      const res = await apiRequest<any>(`/procurement/supplier-invoices/${paymentTarget.vendor_invoice_id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          payment_date: paymentForm.payment_date,
          payment_mode: paymentForm.payment_mode,
          reference_number: paymentForm.reference_number || null,
          remarks: paymentForm.remarks || null,
        }),
      });
      if (res.success) {
        showSuccess(`Supplier payment ${res.data?.receipt_number || ''} recorded`);
        setPaymentTarget(null);
        fetchInvoices();
      } else {
        showError(res.message || 'Failed to record supplier payment');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to record supplier payment');
    } finally {
      setIsRecordingPayment(false);
    }
  };

  // Handle Cancel Invoice
  const handleCancelInvoice = async (invoice: any) => {
    const isConfirmed = await confirm({
      title: `Cancel Supplier Invoice #${invoice.invoice_number}`,
      message: 'Are you sure you want to cancel this supplier invoice? This action cannot be undone.',
      confirmText: 'Yes, Cancel Invoice',
      type: 'danger',
    });

    if (!isConfirmed) return;

    try {
      const res = await apiRequest<any>(`/procurement/supplier-invoices/${invoice.vendor_invoice_id}/cancel`, {
        method: 'PATCH',
        body: JSON.stringify({ reason: 'Cancelled by user request' }),
      });

      if (res.success) {
        showSuccess('Supplier invoice cancelled successfully');
        fetchInvoices();
      }
    } catch (err: any) {
      showError(err.message || 'Failed to cancel invoice');
    }
  };

  // KPI Calculations
  const totalCount = invoices.length;
  const totalAmount = invoices.reduce((acc, inv) => acc + Number(inv.payable_amount || 0), 0);
  const unpaidAmount = invoices
    .filter((inv) => inv.payment_status === 'unpaid' || inv.payment_status === 'partially_paid')
    .reduce((acc, inv) => acc + Number(inv.balance_amount || inv.payable_amount || 0), 0);
  const paidAmount = invoices.reduce((acc, inv) => acc + Number(inv.paid_amount || 0), 0);
  const emailedCount = invoices.filter((inv) => Number(inv.email_count || 0) > 0).length;

  // Table Columns
  const columns: Column<any>[] = [
    {
      header: 'Invoice # / Ref',
      accessor: (r) => r.invoice_number,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600, color: '#3b82f6' }}>{r.invoice_number}</div>
          {r.reference_number && (
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Ref: {r.reference_number}</div>
          )}
        </div>
      ),
    },
    {
      header: 'Date & Due',
      accessor: (r) => r.invoice_date,
      render: (r) => (
        <div style={{ fontSize: '0.8rem' }}>
          <div>{r.invoice_date ? new Date(r.invoice_date).toLocaleDateString('en-IN') : '-'}</div>
          {r.due_date && (
            <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
              Due: {new Date(r.due_date).toLocaleDateString('en-IN')}
            </div>
          )}
        </div>
      ),
    },
    {
      header: 'Supplier',
      accessor: (r) => r.vendor_name,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.vendor_name}</div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            {r.vendor_code ? `[${r.vendor_code}] ` : ''}
            {r.vendor_gst_number || 'Unregistered'}
          </div>
        </div>
      ),
    },
    {
      header: 'PO & Project',
      accessor: (r) => r.po_number,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 500 }}>{r.po_number || 'Direct'}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            {r.project_name ? `${r.project_name}` : 'General'}
          </div>
        </div>
      ),
    },
    {
      header: 'Taxable Amount',
      accessor: (r) => getTaxableAmount(r),
      render: (r) => (
        <div style={{ textAlign: 'right', fontWeight: 500 }}>
          {getCurrencySymbol(r)} {getTaxableAmount(r).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </div>
      ),
    },
    {
      header: 'Tax / GST',
      accessor: (r) => Number(r.tax_amount || 0),
      render: (r) => {
        const igst = Number(r.igst_amount || 0);
        return (
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontWeight: 500 }}>
              {getCurrencySymbol(r)} {Number(r.tax_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <span
              style={{
                fontSize: '0.68rem',
                padding: '0.1rem 0.35rem',
                borderRadius: '4px',
                background: igst > 0 ? 'rgba(234, 88, 12, 0.1)' : 'rgba(59, 130, 246, 0.1)',
                color: igst > 0 ? '#ea580c' : '#3b82f6',
                fontWeight: 600,
              }}
            >
              {igst > 0 ? 'IGST' : 'CGST+SGST'}
            </span>
          </div>
        );
      },
    },
    {
      header: 'Grand Total',
      accessor: (r) => Number(r.payable_amount || 0),
      render: (r) => (
        <div style={{ textAlign: 'right', fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
          {getCurrencySymbol(r)} {Number(r.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </div>
      ),
    },
    {
      header: 'Payment',
      accessor: (r) => r.payment_status,
      render: (r) => {
        const variants: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
          paid: 'success',
          partially_paid: 'warning',
          unpaid: 'danger',
          cancelled: 'info',
        };
        return <Badge variant={variants[r.payment_status] || 'info'}>{(r.payment_status || 'unpaid').toUpperCase()}</Badge>;
      },
    },
    {
      header: 'Email Dispatch',
      accessor: (r) => r.last_email_status,
      render: (r) => {
        const emailCount = Number(r.email_count || 0);
        if (emailCount === 0) {
          return (
            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              Not Dispatched
            </span>
          );
        }
        return (
          <div>
            <Badge variant={r.last_email_status === 'failed' ? 'danger' : 'success'}>
              {r.last_email_status === 'failed' ? 'Failed' : 'Sent to SMTP'}
            </Badge>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              {emailCount} {emailCount === 1 ? 'dispatch' : 'dispatches'}
            </div>
          </div>
        );
      },
    },
    {
      header: 'Actions',
      accessor: (r) => r.vendor_invoice_id,
      render: (r) => (
        <div style={{ display: 'flex', gap: '0.45rem', justifyContent: 'flex-end', alignItems: 'center' }}>
          <button
            className="action-btn view"
            title="View Details & Email History"
            onClick={() => handleOpenDetails(r.vendor_invoice_id, 'details')}
            style={{
              padding: '0.35rem 0.5rem',
              color: '#38bdf8',
              background: 'rgba(56, 189, 248, 0.15)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Eye size={15} />
          </button>
          <button
            className="action-btn preview"
            title="Preview PDF"
            onClick={() => handleOpenDetails(r.vendor_invoice_id, 'preview')}
            style={{
              padding: '0.35rem 0.5rem',
              color: '#c084fc',
              background: 'rgba(192, 132, 252, 0.15)',
              border: '1px solid rgba(192, 132, 252, 0.35)',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <FileText size={15} />
          </button>
          <button
            className="action-btn download"
            title="Download PDF"
            onClick={() => handleDownloadPdf(r.vendor_invoice_id, r.invoice_number)}
            disabled={isDownloadingPdf === r.vendor_invoice_id}
            style={{
              padding: '0.35rem 0.5rem',
              color: '#34d399',
              background: 'rgba(52, 211, 153, 0.15)',
              border: '1px solid rgba(52, 211, 153, 0.35)',
              borderRadius: '6px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: isDownloadingPdf === r.vendor_invoice_id ? 0.6 : 1,
            }}
          >
            {isDownloadingPdf === r.vendor_invoice_id ? (
              <RefreshCw size={15} className="spin" />
            ) : (
              <Download size={15} />
            )}
          </button>
          {hasPermission('vendor_invoices', 'send_email') && (
            <button
              className="action-btn email"
              title="Send / Resend Email to Supplier"
              onClick={() => handleOpenEmailModal(r)}
              style={{
                padding: '0.35rem 0.5rem',
                color: '#60a5fa',
                background: 'rgba(96, 165, 250, 0.15)',
                border: '1px solid rgba(96, 165, 250, 0.35)',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Mail size={15} />
            </button>
          )}
          {(r.payment_status === 'unpaid' || r.payment_status === 'partially_paid') && hasPermission('vendor_invoices', 'update') && (
            <button
              className="action-btn pay"
              title="Record Supplier Payment"
              onClick={() => handleOpenPaymentModal(r)}
              style={{
                padding: '0.35rem 0.5rem',
                color: '#10b981',
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.35)',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <DollarSign size={15} />
            </button>
          )}
          {r.payment_status === 'unpaid' && hasPermission('vendor_invoices', 'cancel') && (
            <button
              className="action-btn cancel"
              title="Cancel Invoice"
              onClick={() => handleCancelInvoice(r)}
              style={{
                padding: '0.35rem 0.5rem',
                color: '#f87171',
                background: 'rgba(248, 113, 113, 0.15)',
                border: '1px solid rgba(248, 113, 113, 0.35)',
                borderRadius: '6px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <XCircle size={15} />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── KPI Stats Cards ──────────────────────────────────────────────── */}
      <div className="procurement-kpi-grid">
        <div className="procurement-kpi-card">
          <div className="procurement-kpi-icon" style={{ background: 'rgba(59, 130, 246, 0.12)', color: '#3b82f6' }}>
            <FileText size={22} />
          </div>
          <div>
            <div className="procurement-kpi-value">{totalCount}</div>
            <div className="procurement-kpi-label">Total Invoices</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Valued at ₹{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        <div className="procurement-kpi-card">
          <div className="procurement-kpi-icon" style={{ background: 'rgba(239, 68, 68, 0.12)', color: '#ef4444' }}>
            <Clock size={22} />
          </div>
          <div>
            <div className="procurement-kpi-value" style={{ color: '#ef4444' }}>
              ₹{unpaidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="procurement-kpi-label">Pending Payable</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Awaiting finance clearance
            </div>
          </div>
        </div>

        <div className="procurement-kpi-card">
          <div className="procurement-kpi-icon" style={{ background: 'rgba(16, 185, 129, 0.12)', color: '#10b981' }}>
            <CheckCircle2 size={22} />
          </div>
          <div>
            <div className="procurement-kpi-value" style={{ color: '#10b981' }}>
              ₹{paidAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <div className="procurement-kpi-label">Disbursed / Paid</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Paid to vendors via AP
            </div>
          </div>
        </div>

        <div className="procurement-kpi-card">
          <div className="procurement-kpi-icon" style={{ background: 'rgba(139, 92, 246, 0.12)', color: '#8b5cf6' }}>
            <Send size={22} />
          </div>
          <div>
            <div className="procurement-kpi-value" style={{ color: '#8b5cf6' }}>{emailedCount}</div>
            <div className="procurement-kpi-label">Email Dispatches</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
              Invoices delivered via SMTP
            </div>
          </div>
        </div>
      </div>

      {/* ── Responsive Filter & Action Toolbar ─────────────────────────────── */}
      <div className="supplier-invoices-toolbar">
        <div className="supplier-filters-group">
          <div className="supplier-filter-search">
            <Search size={16} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)' }} />
            <input
              type="text"
              placeholder="Search Invoice #, Supplier, PO..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '32px', height: '38px', fontSize: '0.85rem' }}
            />
          </div>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="form-select supplier-filter-select"
          >
            <option value="">All Suppliers</option>
            {vendors.map((v) => (
              <option key={v.vendor_id} value={v.vendor_id}>
                {v.vendor_name}
              </option>
            ))}
          </select>

          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="form-select supplier-filter-select"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p.project_id} value={p.project_id}>
                {p.project_name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="form-select supplier-filter-select"
          >
            <option value="all">All Statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <Button variant="outline" size="sm" onClick={() => fetchInvoices()} title="Refresh list" style={{ height: '38px', padding: '0 0.75rem' }}>
            <RefreshCw size={15} />
          </Button>
        </div>

        {hasPermission('vendor_invoices', 'create') && (
          <div className="supplier-action-btn-group">
            <Button
              variant="primary"
              onClick={() => {
                handleAutoGenerateInvoiceNumber();
                setIsCreateModalOpen(true);
              }}
              style={{ height: '38px', whiteSpace: 'nowrap' }}
            >
              <Plus size={16} style={{ marginRight: '0.4rem' }} />
              Generate Supplier Invoice
            </Button>
          </div>
        )}
      </div>

      {/* ── Invoices Data Table (Desktop & Tablet) ───────────────────────── */}
      <div className="procurement-desktop-table">
        <DataTable
          columns={columns}
          data={invoices}
          isLoading={isLoading}
          keyExtractor={(inv, idx) => `inv-${inv.vendor_invoice_id || idx}`}
          emptyMessage="No supplier invoices found matching current filters."
        />
      </div>

      {/* ── Mobile Responsive Card View (<768px) ────────────────────────── */}
      <div className="procurement-mobile-cards">
        {isLoading ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>Loading invoices...</div>
        ) : invoices.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', background: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            No supplier invoices found matching current filters.
          </div>
        ) : (
          invoices.map((inv, idx) => (
            <div key={`inv-card-${inv.vendor_invoice_id || idx}`} className="procurement-card-item">
              <div className="procurement-card-header">
                <div>
                  <div style={{ fontWeight: 700, color: '#3b82f6', fontSize: '0.95rem' }}>{inv.invoice_number}</div>
                  {inv.reference_number && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Ref: {inv.reference_number}</div>
                  )}
                </div>
                <Badge
                  variant={
                    inv.payment_status === 'paid'
                      ? 'success'
                      : inv.payment_status === 'partially_paid'
                      ? 'warning'
                      : inv.payment_status === 'cancelled'
                      ? 'danger'
                      : 'secondary'
                  }
                >
                  {(inv.payment_status || 'unpaid').toUpperCase()}
                </Badge>
              </div>

              <div style={{ fontSize: '0.82rem', marginBottom: '0.5rem' }}>
                <div style={{ fontWeight: 600 }}>{inv.vendor_name}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  PO: {inv.po_number || 'Direct'} • {inv.project_name || 'General Project'}
                </div>
              </div>

              <div className="procurement-card-metrics-grid">
                <div className="procurement-card-metric-col">
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Date & Due</span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 500 }}>
                    {inv.invoice_date ? new Date(inv.invoice_date).toLocaleDateString('en-IN') : '-'}
                  </span>
                </div>
                <div className="procurement-card-metric-col" style={{ textAlign: 'right' }}>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Grand Total</span>
                  <span style={{ fontSize: '0.92rem', fontWeight: 800, color: '#3b82f6' }}>
                    {getCurrencySymbol(inv)} {Number(inv.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              <div className="supplier-card-actions">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleOpenDetails(inv.vendor_invoice_id, 'details')}
                  title="View Details"
                >
                  <Eye size={14} style={{ marginRight: '0.3rem' }} /> View
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleDownloadPdf(inv.vendor_invoice_id, inv.invoice_number)}
                  disabled={isDownloadingPdf === inv.vendor_invoice_id}
                  title="Download PDF"
                >
                  {isDownloadingPdf === inv.vendor_invoice_id ? (
                    <RefreshCw size={14} className="spin" />
                  ) : (
                    <>
                      <Download size={14} style={{ marginRight: '0.3rem' }} /> PDF
                    </>
                  )}
                </Button>
                {hasPermission('vendor_invoices', 'send_email') && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenEmailModal(inv)}
                    title="Send Email"
                    style={{ color: '#3b82f6' }}
                  >
                    <Mail size={14} style={{ marginRight: '0.3rem' }} /> Email
                  </Button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── MODAL 1: Generate Supplier Invoice ──────────────────────────── */}
      <Modal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        title="Generate Supplier Tax Invoice & Billing Advice"
        size="xl"
      >
        <form onSubmit={handleSubmitInvoice} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Section 1: Supplier & PO Selection */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#3b82f6', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Building2 size={16} /> 1. Supplier & Purchase Order Selection
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>Supplier / Vendor *</label>
                <SearchableSelect
                  options={vendors.map((v) => ({
                    value: String(v.vendor_id),
                    label: `${v.vendor_name} (${v.vendor_code || 'VEND'})`,
                  }))}
                  value={formState.vendor_id}
                  onChange={handleVendorSelect}
                  placeholder="Select Supplier..."
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>Purchase Order Ref *</label>
                <div style={{ opacity: !formState.vendor_id || loadingPos ? 0.6 : 1, pointerEvents: !formState.vendor_id || loadingPos ? 'none' : 'auto' }}>
                  <SearchableSelect
                    options={purchaseOrders.map((p) => ({
                      value: String(p.po_id),
                      label: `${p.po_number} (Dated: ${p.po_date ? new Date(p.po_date).toLocaleDateString('en-IN') : 'N/A'}) - ₹${Number(p.total_amount || 0).toLocaleString('en-IN')}`,
                    }))}
                    value={formState.po_id}
                    onChange={handlePoSelect}
                    placeholder={loadingPos ? 'Loading POs...' : (formState.vendor_id ? 'Select Purchase Order...' : 'Select Supplier First')}
                  />
                </div>
              </div>
            </div>

            {/* Selected Supplier Details Summary */}
            {selectedVendorProfile && (
              <div style={{ marginTop: '0.85rem', padding: '0.75rem', background: 'var(--bg-primary)', borderRadius: '6px', fontSize: '0.78rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.5rem' }}>
                <div><strong>GSTIN:</strong> {selectedVendorProfile.gst_number || 'Unregistered'}</div>
                <div><strong>Contact:</strong> {selectedVendorProfile.contact_person || 'N/A'} ({selectedVendorProfile.phone || 'N/A'})</div>
                <div><strong>Email:</strong> {selectedVendorProfile.email || 'N/A'}</div>
                <div><strong>Linked PO:</strong> {formState.po_number || 'Direct Invoice'}</div>
              </div>
            )}

            {/* Project & WBS Selection */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', marginTop: '0.85rem' }}>
              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>Project Allocation *</label>
                <SearchableSelect
                  options={projects.map((p) => ({
                    value: String(p.project_id),
                    label: `${p.project_name} (${p.project_code || 'PRJ'})`,
                  }))}
                  value={formState.project_id}
                  onChange={handleProjectChange}
                  placeholder="Select Project..."
                />
              </div>

              <div>
                <label className="form-label" style={{ fontWeight: 600 }}>Project WBS / Discipline *</label>
                <SearchableSelect
                  options={availableWbsList.map((w) => ({
                    value: String(w.id || w.wbs_id),
                    label: `${w.wbs_name || w.name} (${w.wbs_code || 'WBS'})`,
                  }))}
                  value={formState.wbs_id}
                  onChange={handleWbsChange}
                  placeholder={availableWbsList.length > 0 ? "Select WBS..." : (formState.project_id ? "General WBS" : "Select Project First...")}
                />
              </div>
            </div>

            {/* Applicable Project Taxes Banner */}
            {formState.project_taxes && formState.project_taxes.length > 0 ? (
              <div style={{ marginTop: '0.85rem', padding: '0.65rem 0.85rem', background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.35)', borderRadius: '6px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#10b981' }}>
                  <CheckCircle2 size={16} />
                  <span><strong>Project Selected Taxes:</strong> {formState.project_taxes.map((t) => `${t.tax_name} (${t.tax_percentage}%)`).join(' + ')}</span>
                </div>
                <div style={{ background: '#10b981', color: '#ffffff', padding: '0.2rem 0.55rem', borderRadius: '4px', fontWeight: 700, fontSize: '0.78rem' }}>
                  Total Tax Rate: {formState.project_total_tax_percentage}% (Applied to Line Items)
                </div>
              </div>
            ) : formState.project_id ? (
              <div style={{ marginTop: '0.85rem', padding: '0.55rem 0.85rem', background: 'rgba(99, 102, 241, 0.1)', border: '1px solid rgba(99, 102, 241, 0.25)', borderRadius: '6px', fontSize: '0.8rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Check size={14} style={{ color: '#6366f1' }} />
                <span>Standard GST 18% applied (No custom master taxes configured on selected project)</span>
              </div>
            ) : null}
          </div>

          {/* Section 2: Invoice Metadata */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#3b82f6', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <FileText size={16} /> 2. Invoice Details & Tax Rules
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
              <div>
                <label className="form-label">Invoice Number *</label>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <input
                    type="text"
                    className="form-input"
                    value={formState.invoice_number}
                    onChange={(e) => setFormState({ ...formState, invoice_number: e.target.value })}
                    required
                  />
                  <Button type="button" variant="outline" size="sm" onClick={handleAutoGenerateInvoiceNumber} title="Auto Generate">
                    Auto
                  </Button>
                </div>
              </div>

              <div>
                <label className="form-label">Invoice Date *</label>
                <input
                  type="date"
                  className="form-input"
                  value={formState.invoice_date}
                  onChange={(e) => setFormState({ ...formState, invoice_date: e.target.value })}
                  required
                />
              </div>

              <div>
                <label className="form-label">Payment Due Date</label>
                <input
                  type="date"
                  className="form-input"
                  value={formState.due_date}
                  onChange={(e) => setFormState({ ...formState, due_date: e.target.value })}
                />
              </div>

              <div>
                <label className="form-label">Reference / Bill #</label>
                <input
                  type="text"
                  placeholder="e.g. VEN/2026/089"
                  className="form-input"
                  value={formState.reference_number}
                  onChange={(e) => setFormState({ ...formState, reference_number: e.target.value })}
                />
              </div>

              <div>
                <label className="form-label">Tax Regime</label>
                <select
                  className="form-select"
                  value={formState.tax_type}
                  onChange={(e) => {
                    const next = { ...formState, tax_type: e.target.value as any };
                    setFormState(next);
                    triggerCalculation(next);
                  }}
                >
                  <option value="AUTO">Auto Detect (By Jurisdiction / State)</option>
                  <option value="CGST_SGST">India Intra-State (CGST + SGST)</option>
                  <option value="IGST">India Inter-State (IGST)</option>
                  <option value="VAT">International VAT (UAE / UK / EU / Saudi)</option>
                  <option value="SALES_TAX">State / Provincial Sales Tax (USA / Canada)</option>
                  <option value="EXEMPT">Exempt / Zero-Rated / SEZ</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 3: Material Line Items */}
          <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#3b82f6', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <DollarSign size={16} /> 3. Material & Itemized Line Entries
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleAddItem}>
                <Plus size={14} style={{ marginRight: '0.3rem' }} /> Add Item
              </Button>
            </div>

            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
              <table style={{ width: '100%', minWidth: '780px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '8px' }}>#</th>
                    <th style={{ padding: '8px' }}>Material / Description *</th>
                    <th style={{ padding: '8px', width: '90px' }}>HSN/SAC</th>
                    <th style={{ padding: '8px', width: '80px' }}>Qty *</th>
                    <th style={{ padding: '8px', width: '70px' }}>Unit</th>
                    <th style={{ padding: '8px', width: '100px' }}>Rate (₹) *</th>
                    <th style={{ padding: '8px', width: '85px' }}>Discount (₹)</th>
                    <th style={{ padding: '8px', width: '80px' }}>GST %</th>
                    <th style={{ padding: '8px', width: '100px', textAlign: 'right' }}>Total (₹)</th>
                    <th style={{ padding: '8px', width: '40px' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {formState.items.map((item, idx) => {
                    const gross = Number(item.quantity || 0) * Number(item.rate || 0);
                    const disc = Number(item.discount_amount || 0);
                    const taxable = Math.max(0, gross - disc);
                    const gst = (taxable * Number(item.tax_percentage || 0)) / 100;
                    const lineTotal = taxable + gst;

                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '6px 8px' }}>{idx + 1}</td>
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="text"
                            placeholder="Material name..."
                            className="form-input"
                            value={item.material_name}
                            onChange={(e) => handleItemChange(idx, 'material_name', e.target.value)}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                            required
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="text"
                            placeholder="HSN"
                            className="form-input"
                            value={item.hsn_sac_code || ''}
                            onChange={(e) => handleItemChange(idx, 'hsn_sac_code', e.target.value)}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="number"
                            step="any"
                            min="0.01"
                            className="form-input"
                            value={item.quantity}
                            onChange={(e) => {
                              handleItemChange(idx, 'quantity', parseFloat(e.target.value) || 0);
                              triggerCalculation();
                            }}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                            required
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="text"
                            className="form-input"
                            value={item.unit || 'Nos'}
                            onChange={(e) => handleItemChange(idx, 'unit', e.target.value)}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            className="form-input"
                            value={item.rate}
                            onChange={(e) => {
                              handleItemChange(idx, 'rate', parseFloat(e.target.value) || 0);
                              triggerCalculation();
                            }}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                            required
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            className="form-input"
                            value={item.discount_amount || 0}
                            onChange={(e) => {
                              handleItemChange(idx, 'discount_amount', parseFloat(e.target.value) || 0);
                              triggerCalculation();
                            }}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                          />
                        </td>
                        <td style={{ padding: '6px 8px' }}>
                          <select
                            className="form-select"
                            value={item.tax_percentage || 18}
                            onChange={(e) => {
                              handleItemChange(idx, 'tax_percentage', parseFloat(e.target.value) || 0);
                              triggerCalculation();
                            }}
                            style={{ height: '32px', fontSize: '0.8rem' }}
                          >
                            <option value="0">0%</option>
                            <option value="5">5%</option>
                            <option value="12">12%</option>
                            <option value="18">18%</option>
                            <option value="28">28%</option>
                          </select>
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 600 }}>
                          ₹{lineTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                          {formState.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer' }}
                              title="Delete row"
                            >
                              <Trash2 size={15} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Section 4: Calculations & Summary */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.5rem' }}>Notes & Instructions</div>
              <textarea
                rows={3}
                placeholder="Optional supplier invoice notes / delivery notes..."
                className="form-input"
                value={formState.notes}
                onChange={(e) => setFormState({ ...formState, notes: e.target.value })}
                style={{ fontSize: '0.8rem' }}
              />

              {formState.calculation && (
                <div style={{ marginTop: '0.85rem', padding: '0.75rem', background: 'var(--bg-primary)', borderRadius: '6px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  <strong>Amount in Words:</strong> {formState.calculation.amount_in_words}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal:</span>
                <span style={{ fontWeight: 600 }}>{(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.subtotal_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ef4444' }}>
                <span>Discount:</span>
                <span>- {(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.discount_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>Taxable Amount:</span>
                <span>{(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>

              {Number(formState.calculation?.igst_amount || 0) > 0 ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#ea580c' }}>
                  <span>IGST (Inter-State):</span>
                  <span>{(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.igst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#3b82f6' }}>
                    <span>CGST (Central):</span>
                    <span>{(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.cgst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#3b82f6' }}>
                    <span>SGST (State):</span>
                    <span>{(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.sgst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span>Other Freight / Charges:</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="form-input"
                  style={{ width: '100px', height: '28px', textAlign: 'right', fontSize: '0.85rem' }}
                  value={formState.other_charges}
                  onChange={(e) => {
                    const next = { ...formState, other_charges: parseFloat(e.target.value) || 0 };
                    setFormState(next);
                    triggerCalculation(next);
                  }}
                />
              </div>

              <div style={{ height: '1px', background: 'var(--border-color)', margin: '0.35rem 0' }} />

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.05rem', fontWeight: 800, color: '#3b82f6' }}>
                <span>Grand Total:</span>
                <span>{(formState as any).currency_symbol || '₹'} {Number(formState.calculation?.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="outline" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting || isCalculating}>
              {isSubmitting ? 'Generating Invoice...' : 'Generate Invoice'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── MODAL 2: View Details & PDF Preview & Email History ───────────── */}
      {selectedInvoice && (
        <Modal
          isOpen={isDetailModalOpen}
          onClose={() => setIsDetailModalOpen(false)}
          title={`Supplier Invoice #${selectedInvoice.invoice_number}`}
          size="xl"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {/* Tab navigation inside modal */}
            <div className="procurement-tabs-track" style={{ border: 'none', background: 'var(--bg-secondary)', padding: '0.25rem 0.35rem' }}>
              <button
                className={`procurement-tab-btn ${detailActiveTab === 'details' ? 'active' : ''}`}
                onClick={() => setDetailActiveTab('details')}
              >
                Invoice Overview
              </button>
              <button
                className={`procurement-tab-btn ${detailActiveTab === 'preview' ? 'active' : ''}`}
                onClick={() => setDetailActiveTab('preview')}
              >
                PDF Document Preview
              </button>
              <button
                className={`procurement-tab-btn ${detailActiveTab === 'emails' ? 'active' : ''}`}
                onClick={() => setDetailActiveTab('emails')}
              >
                <span>Email Dispatch History</span>
                {emailHistory.length > 0 && <span className="procurement-tab-badge">{emailHistory.length}</span>}
              </button>
            </div>

            {/* TAB 1: Invoice Overview */}
            {detailActiveTab === 'details' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem', background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem', color: '#3b82f6', fontSize: '0.85rem' }}>SUPPLIER PROFILE</h4>
                    <div><strong>{selectedInvoice.vendor_name}</strong> ({selectedInvoice.vendor_code || 'VEND'})</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>GSTIN: {selectedInvoice.vendor_gst_number || 'Unregistered'}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Email: {selectedInvoice.vendor_email || 'N/A'} | Tel: {selectedInvoice.vendor_phone || 'N/A'}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Address: {selectedInvoice.vendor_address || 'On file'}</div>
                  </div>
                  <div>
                    <h4 style={{ margin: '0 0 0.5rem', color: '#3b82f6', fontSize: '0.85rem' }}>PURCHASE ORDER & PROJECT</h4>
                    <div><strong>PO:</strong> {selectedInvoice.po_number || 'N/A'} (Dated: {selectedInvoice.po_date ? new Date(selectedInvoice.po_date).toLocaleDateString('en-IN') : 'N/A'})</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Project: {selectedInvoice.project_name || 'N/A'} [{selectedInvoice.project_code || 'PRJ'}]</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>WBS: {selectedInvoice.wbs_name || 'General Procurement'}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Payment Terms: {selectedInvoice.payment_terms || 'Net 30 Days'}</div>
                  </div>
                </div>

                <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', WebkitOverflowScrolling: 'touch' }}>
                  <table style={{ width: '100%', minWidth: '650px', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                        <th style={{ padding: '8px' }}>#</th>
                        <th style={{ padding: '8px' }}>Material</th>
                        <th style={{ padding: '8px' }}>HSN</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Qty</th>
                        <th style={{ padding: '8px' }}>Unit</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Rate (₹)</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Taxable (₹)</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>GST</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Total (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedInvoice.items && selectedInvoice.items.length > 0) ? (
                        selectedInvoice.items.map((it: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '8px' }}>{idx + 1}</td>
                            <td style={{ padding: '8px' }}>
                              <div style={{ fontWeight: 600 }}>{it.material_name}</div>
                              {it.material_code && <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>[{it.material_code}]</span>}
                            </td>
                            <td style={{ padding: '8px' }}>{it.hsn_sac_code || '-'}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>{Number(it.quantity || 0).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '8px' }}>{it.unit || 'Nos'}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>{getCurrencySymbol(selectedInvoice)} {Number(it.rate || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>{getCurrencySymbol(selectedInvoice)} {Number(it.taxable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>{Number(it.tax_percentage || 0)}% ({getCurrencySymbol(selectedInvoice)} {Number(it.tax_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })})</td>
                            <td style={{ padding: '8px', textAlign: 'right', fontWeight: 600 }}>{getCurrencySymbol(selectedInvoice)} {Number(it.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={9} style={{ padding: '16px', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--bg-secondary)' }}>
                            Material deliveries billed as per PO #{selectedInvoice.po_number || 'N/A'}{selectedInvoice.grn_number ? ` (GRN #${selectedInvoice.grn_number})` : ''}. Total billed: {getCurrencySymbol(selectedInvoice)} {Number(selectedInvoice.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Taxable Total:</span>
                      <span style={{ fontWeight: 600 }}>
                        {getCurrencySymbol(selectedInvoice)} {getTaxableAmount(selectedInvoice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    {Number(selectedInvoice.igst_amount || 0) > 0 ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>IGST:</span>
                        <span>{getCurrencySymbol(selectedInvoice)} {Number(selectedInvoice.igst_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                    ) : (
                      <>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>CGST:</span>
                          <span>{getCurrencySymbol(selectedInvoice)} {getCgstAmount(selectedInvoice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>SGST:</span>
                          <span>{getCurrencySymbol(selectedInvoice)} {getSgstAmount(selectedInvoice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                        </div>
                      </>
                    )}
                    <div style={{ height: '1px', background: 'var(--border-color)' }} />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem', fontWeight: 800, color: '#3b82f6' }}>
                      <span>Payable Grand Total:</span>
                      <span>{getCurrencySymbol(selectedInvoice)} {Number(selectedInvoice.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: PDF Preview */}
            {detailActiveTab === 'preview' && (
              <div style={{ height: 'min(580px, 68vh)', width: '100%', borderRadius: '6px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                <iframe
                  src={`${API_BASE_URL}/procurement/supplier-invoices/${selectedInvoice.vendor_invoice_id}/preview?token=${encodeURIComponent(getAuthToken())}`}
                  style={{ width: '100%', height: '100%', border: 'none' }}
                  title="Supplier Invoice PDF Preview"
                />
              </div>
            )}

            {/* TAB 3: Email History */}
            {detailActiveTab === 'emails' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>Email Dispatches for Invoice #{selectedInvoice.invoice_number}</div>
                  <Button variant="outline" size="sm" onClick={() => handleOpenEmailModal(selectedInvoice)}>
                    <Mail size={14} style={{ marginRight: '0.35rem' }} /> Dispatch New Email
                  </Button>
                </div>

                {emailHistory.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', borderRadius: '6px' }}>
                    No email dispatches recorded for this invoice yet.
                  </div>
                ) : (
                  <div style={{ border: '1px solid var(--border-color)', borderRadius: '6px', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
                    <table style={{ width: '100%', minWidth: '550px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left' }}>
                          <th style={{ padding: '8px' }}>Dispatched At</th>
                          <th style={{ padding: '8px' }}>Recipient</th>
                          <th style={{ padding: '8px' }}>Subject</th>
                          <th style={{ padding: '8px' }}>Status</th>
                          <th style={{ padding: '8px' }}>Sent By</th>
                          <th style={{ padding: '8px', textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {emailHistory.map((em: any) => (
                          <tr key={em.email_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '8px' }}>{em.sent_at ? new Date(em.sent_at).toLocaleString('en-IN') : '-'}</td>
                            <td style={{ padding: '8px', fontWeight: 600 }}>{em.recipient_email}</td>
                            <td style={{ padding: '8px', maxWidth: '240px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{em.subject}</td>
                            <td style={{ padding: '8px' }}>
                              <Badge variant={em.delivery_status === 'failed' ? 'danger' : 'success'}>
                                {em.delivery_status === 'failed' ? 'Failed' : 'Accepted by SMTP'}
                              </Badge>
                              {em.failure_reason && (
                                <div style={{ fontSize: '0.7rem', color: '#ef4444', marginTop: '2px' }}>{em.failure_reason}</div>
                              )}
                            </td>
                            <td style={{ padding: '8px' }}>{em.sender_name || 'System Admin'}</td>
                            <td style={{ padding: '8px', textAlign: 'right' }}>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleOpenEmailModal(selectedInvoice)}
                                title="Resend email"
                              >
                                <RotateCcw size={13} style={{ marginRight: '0.25rem' }} /> Resend
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Modal Actions Footer */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <Button
                  variant="outline"
                  onClick={() => handleDownloadPdf(selectedInvoice.vendor_invoice_id, selectedInvoice.invoice_number)}
                  disabled={isDownloadingPdf === selectedInvoice.vendor_invoice_id}
                >
                  {isDownloadingPdf === selectedInvoice.vendor_invoice_id ? (
                    <>
                      <RefreshCw size={15} className="spin" style={{ marginRight: '0.35rem' }} /> Downloading...
                    </>
                  ) : (
                    <>
                      <Download size={15} style={{ marginRight: '0.35rem' }} /> Download PDF
                    </>
                  )}
                </Button>
                <Button variant="outline" onClick={() => handleOpenEmailModal(selectedInvoice)}>
                  <Mail size={15} style={{ marginRight: '0.35rem' }} /> Send via Email
                </Button>
              </div>

              <Button variant="secondary" onClick={() => setIsDetailModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* ── MODAL 3: Send Invoice Through Email ───────────────────────────── */}
      {emailInvoiceTarget && (
        <Modal
          isOpen={isEmailModalOpen}
          onClose={() => setIsEmailModalOpen(false)}
          title={`Send Invoice #${emailInvoiceTarget.invoice_number} via Email`}
          size="md"
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', fontSize: '0.82rem' }}>
              <div><strong>Supplier:</strong> {emailInvoiceTarget.vendor_name}</div>
              <div><strong>PO Reference:</strong> {emailInvoiceTarget.po_number || 'N/A'}</div>
              <div><strong>Total Amount:</strong> ₹{Number(emailInvoiceTarget.payable_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
            </div>

            <div>
              <label className="form-label" style={{ fontWeight: 600 }}>Recipient Email Address *</label>
              <input
                type="email"
                className="form-input"
                placeholder="supplier@vendor.com"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                required
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Fetched from supplier master record. You can edit this address before dispatch.
              </span>
            </div>

            <div>
              <label className="form-label" style={{ fontWeight: 600 }}>Email Subject *</label>
              <input
                type="text"
                className="form-input"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="form-label">Message / Cover Note (Optional)</label>
              <textarea
                rows={3}
                className="form-input"
                value={emailMessage}
                onChange={(e) => setEmailMessage(e.target.value)}
              />
            </div>

            <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(59, 130, 246, 0.08)', borderRadius: '6px', border: '1px solid rgba(59, 130, 246, 0.2)', display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.8rem' }}>
              <FileText size={18} color="#3b82f6" />
              <div>
                <strong>Attachment:</strong> Supplier-Invoice-{emailInvoiceTarget.invoice_number}.pdf
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Official signed PDF billing voucher generated automatically.</div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <Button variant="outline" onClick={() => setIsEmailModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" onClick={handleSendEmail} disabled={isSendingEmail}>
                {isSendingEmail ? (
                  <>
                    <RefreshCw size={15} className="spin" style={{ marginRight: '0.4rem' }} /> Dispatching...
                  </>
                ) : (
                  <>
                    <Send size={15} style={{ marginRight: '0.4rem' }} /> Send Invoice Email
                  </>
                )}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {paymentTarget && (
        <Modal
          isOpen={Boolean(paymentTarget)}
          onClose={() => setPaymentTarget(null)}
          title={`Record Supplier Payment — ${paymentTarget.invoice_number}`}
          size="md"
        >
          <form onSubmit={handleRecordSupplierPayment} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', padding: '0.65rem', background: 'var(--bg-secondary)', borderRadius: '8px', fontSize: '0.8rem' }}>
              <div><div style={{ color: 'var(--text-muted)' }}>Payable</div><strong>{Number(paymentTarget.payable_amount ?? paymentTarget.total_amount ?? 0).toFixed(2)}</strong></div>
              <div><div style={{ color: 'var(--text-muted)' }}>Paid</div><strong style={{ color: '#10b981' }}>{Number(paymentTarget.paid_amount || 0).toFixed(2)}</strong></div>
              <div><div style={{ color: 'var(--text-muted)' }}>Balance</div><strong style={{ color: '#ef4444' }}>{Math.max(0, Number(paymentTarget.payable_amount ?? paymentTarget.total_amount ?? 0) - Number(paymentTarget.paid_amount || 0)).toFixed(2)}</strong></div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <div>
                <label className="form-label">Amount *</label>
                <input type="number" step="0.01" min="0.01" required className="form-input" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
              </div>
              <div>
                <label className="form-label">Payment Date *</label>
                <input type="date" required className="form-input" value={paymentForm.payment_date} onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })} />
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <div>
                <label className="form-label">Payment Mode</label>
                <select className="form-input" value={paymentForm.payment_mode} onChange={(e) => setPaymentForm({ ...paymentForm, payment_mode: e.target.value })}>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cheque">Cheque</option>
                  <option value="Cash">Cash</option>
                  <option value="UPI / Online">UPI / Online</option>
                </select>
              </div>
              <div>
                <label className="form-label">Reference / UTR #</label>
                <input type="text" className="form-input" value={paymentForm.reference_number} onChange={(e) => setPaymentForm({ ...paymentForm, reference_number: e.target.value })} placeholder="UTR / Chq #" />
              </div>
            </div>
            <div>
              <label className="form-label">Remarks</label>
              <input type="text" className="form-input" value={paymentForm.remarks} onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })} placeholder="Payment notes..." />
            </div>
            {paymentHistory.length > 0 && (
              <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem' }}>
                <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: '0.35rem' }}>Recorded Supplier Payments ({paymentHistory.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: '140px', overflowY: 'auto' }}>
                  {paymentHistory.map((p: any) => (
                    <div key={p.payment_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', padding: '0.35rem 0.5rem', background: 'var(--bg-secondary)', borderRadius: '6px' }}>
                      <span><strong>{p.receipt_number || `#${p.payment_id}`}</strong> • {String(p.payment_date || '').slice(0, 10)} • {p.payment_mode}</span>
                      <strong style={{ color: '#10b981' }}>{Number(p.amount || 0).toFixed(2)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <Button type="button" variant="secondary" onClick={() => setPaymentTarget(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={isRecordingPayment}>{isRecordingPayment ? 'Saving...' : 'Record Payment'}</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
