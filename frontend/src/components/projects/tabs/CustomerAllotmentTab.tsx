import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { apiRequest } from '../../../services/api';
import { downloadWithAuth } from '../../../utils/authenticatedDownload';
import { DataTable, Column } from '../../common/DataTable';
import { Modal } from '../../common/Modal';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { SearchableSelect, SearchableOption } from '../../common/SearchableSelect';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { ConfirmDeleteModal } from '../../common/ConfirmDeleteModal';
import { showSuccess, showError } from '../../../utils/toast';
import { CustomerAllocationWorkspaceModal } from './CustomerAllocationWorkspaceModal';
import { MultiCustomerCompletedWorkModal } from '../../invoices/MultiCustomerCompletedWorkModal';
import {
  Building2, Users, ArrowRightLeft, UserPlus, Trash2, Plus, Download,
  Edit, Eye, XCircle, Search, Layers, BarChart3, Send
} from 'lucide-react';

interface CustomerAllotmentTabProps {
  projectId: number;
  project?: any;
  project360Data?: any;
  onNavigate?: (page: string) => void;
  onRefreshProject?: () => void;
}

export const CustomerAllotmentTab: React.FC<CustomerAllotmentTabProps> = ({
  projectId,
  project,
  onNavigate,
  onRefreshProject,
}) => {
  const [data, setData] = useState<any>(null);
  const [directCustomers, setDirectCustomers] = useState<any[]>([]);
  const [singleSlabsData, setSingleSlabsData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Master dropdown options
  const [categories, setCategories] = useState<any[]>([]);
  const [units, setUnits] = useState<any[]>([]);
  const [customersList, setCustomersList] = useState<any[]>([]);
  const [taxesList, setTaxesList] = useState<any[]>([]);

  // Filters & view state
  const [activeView, setActiveView] = useState<'allocations' | 'customers'>('allocations');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Modals
  const [isAllocModalOpen, setIsAllocModalOpen] = useState(false);
  const [editingAlloc, setEditingAlloc] = useState<any>(null);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [editingAgreement, setEditingAgreement] = useState<any>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState<any>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [allocToDelete, setAllocToDelete] = useState<any>(null);
  const [workspacePcId, setWorkspacePcId] = useState<number | null>(null);
  const [isBatchInvoicingOpen, setIsBatchInvoicingOpen] = useState(false);
  const [isAddDirectCustOpen, setIsAddDirectCustOpen] = useState(false);
  const [directCustForm, setDirectCustForm] = useState({
    customer_id: '',
    unit_number: '',
    agreement_value: '',
    catchup_mode: 'immediate_lump_sum' as 'immediate_lump_sum' | 'scheduled_installments',
    generate_catchup_demand: true,
  });

  // Forms
  const [allocForm, setAllocForm] = useState({
    allocation_code: '',
    allocation_name: '',
    category_id: '',
    unit_id: '',
    unit_symbol: 'Unit',
    quantity_or_size: '1',
    base_rate: '0',
    base_value: '0',
    notes: '',
  });

  const [batchForm, setBatchForm] = useState({
    prefix: 'UNIT-',
    start_num: '101',
    count: '5',
    category_id: '',
    unit_id: '',
    quantity_or_size: '1',
    base_rate: '0',
  });

  const [assignForm, setAssignForm] = useState({
    allocation_id: '',
    customer_id: '',
    status: 'active',
    booking_date: new Date().toISOString().slice(0, 10),
    agreement_date: '',
    base_amount: '0',
    discount_amount: '0',
    tax_id: '',
    tax_percentage: '0',
    ownership_percentage: '100',
    remarks: '',
    co_applicant_name: '',
    co_applicant_relationship: 'Co-Owner',
    co_applicant_contact: '',
  });

  const [transferForm, setTransferForm] = useState({
    new_customer_id: '',
    transfer_reason: '',
    new_agreement_value: '',
  });

  const [cancelReason, setCancelReason] = useState('');

  const fetchConsolidated = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set('status', statusFilter);
      if (categoryFilter) qs.set('category_id', categoryFilter);
      if (searchQuery.trim()) qs.set('search', searchQuery.trim());
      const [res, custRes, slabsRes] = await Promise.all([
        apiRequest<any>(`/projects/${projectId}/consolidated-financials${qs.toString() ? `?${qs.toString()}` : ''}`),
        apiRequest<any[]>(`/projects/${projectId}/customer-slabs/customers`).catch(() => ({ success: false, data: [] })),
        apiRequest<any>(`/projects/${projectId}/customer-slabs`).catch(() => ({ success: false, data: null })),
      ]);
      if (res.success && res.data) {
        setData(res.data);
      } else {
        showError(res.message || 'Failed to load allocations & customer agreements');
      }
      setDirectCustomers(custRes.success && Array.isArray(custRes.data) ? custRes.data : []);
      setSingleSlabsData(slabsRes.success ? slabsRes.data : null);
    } catch (e: any) {
      showError(e.message);
    } finally {
      setLoading(false);
    }
  }, [projectId, statusFilter, categoryFilter, searchQuery]);

  const fetchMasters = useCallback(async () => {
    const [catRes, unitRes, custRes, taxRes] = await Promise.all([
      apiRequest<any[]>('/masters/allocation-categories'),
      apiRequest<any[]>('/masters/units'),
      apiRequest<any[]>('/customers'),
      apiRequest<any[]>('/masters/taxes'),
    ]);
    if (catRes.success && catRes.data) setCategories(catRes.data);
    if (unitRes.success && unitRes.data) setUnits(unitRes.data);
    if (custRes.success && custRes.data) setCustomersList(custRes.data);
    if (taxRes.success && taxRes.data) setTaxesList(taxRes.data);
  }, []);

  useEffect(() => {
    fetchMasters();
  }, [fetchMasters]);

  useEffect(() => {
    fetchConsolidated();
  }, [fetchConsolidated]);

  const cur = data?.project?.currency_code || data?.consolidated_financials?.currency_code || 'AED';
  const fmt = (n: any) => `${cur} ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const selectedCustomer = useMemo(
    () => customersList.find((c) => String(c.customer_id) === String(assignForm.customer_id)),
    [customersList, assignForm.customer_id]
  );
  const activeCurrencyCode = (selectedCustomer?.currency_code || cur || 'AED').toUpperCase();

  const isTaxMatchingCurrency = useCallback((t: any, currCode: string) => {
    const code = (currCode || 'AED').toUpperCase();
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
  }, []);

  const displayedTaxes = useMemo(() => {
    const seen = new Set<string>();
    const uniqueTaxes = taxesList.filter((t) => {
      const key = `${(t.tax_name || '').trim().toLowerCase()}_${t.tax_percentage}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const filtered = uniqueTaxes.filter((t) => isTaxMatchingCurrency(t, activeCurrencyCode));
    return filtered.length > 0 ? filtered : uniqueTaxes;
  }, [taxesList, activeCurrencyCode, isTaxMatchingCurrency]);

  const getDefaultTaxForCurrency = useCallback((currCode: string, list: any[]) => {
    const code = (currCode || 'AED').toUpperCase();
    const matches = list.filter((t) => isTaxMatchingCurrency(t, code));
    if (code === 'AED') {
      return matches.find((t) => Number(t.tax_percentage) === 5) || matches[0] || null;
    }
    if (code === 'INR') {
      return matches.find((t) => Number(t.tax_percentage) === 18) || matches[0] || null;
    }
    if (code === 'SAR') {
      return matches.find((t) => Number(t.tax_percentage) === 15) || matches[0] || null;
    }
    if (code === 'GBP') {
      return matches.find((t) => Number(t.tax_percentage) === 20) || matches[0] || null;
    }
    if (code === 'USD') {
      return matches.find((t) => (t.tax_name || '').toUpperCase().includes('SALES')) || matches[0] || null;
    }
    return matches[0] || null;
  }, [isTaxMatchingCurrency]);

  const customerOptions: SearchableOption[] = useMemo(
    () =>
      customersList.map((c) => ({
        value: String(c.customer_id),
        label: `${c.customer_name} (${c.customer_code})`,
        subLabel: c.email || c.contact_number || '',
      })),
    [customersList]
  );

  const availableAllocations = useMemo(
    () => (data?.allocations || []).filter((a: any) => a.status === 'available'),
    [data]
  );

  const allocationStatusVariant = (s: string) => {
    if (s === 'available') return 'success';
    if (s === 'allocated' || s === 'active' || s === 'booked') return 'info';
    if (s === 'reserved' || s === 'agreement_pending') return 'warning';
    if (s === 'transferred') return 'secondary';
    return 'danger';
  };

  // Live Agreement Calculation inside Assign/Edit Agreement Modal
  const assignTaxable = Math.max(0, (Number(assignForm.base_amount) || 0) - (Number(assignForm.discount_amount) || 0));
  const assignTaxAmt = Math.round(((assignTaxable * (Number(assignForm.tax_percentage) || 0)) / 100) * 100) / 100;
  const assignAgreementTotal = Math.round((assignTaxable + assignTaxAmt) * 100) / 100;

  const openAddAllocation = () => {
    setEditingAlloc(null);
    setAllocForm({
      allocation_code: '',
      allocation_name: '',
      category_id: categories[0]?.id ? String(categories[0].id) : '',
      unit_id: categories[0]?.default_unit_id ? String(categories[0].default_unit_id) : (units[0]?.unit_id ? String(units[0].unit_id) : ''),
      unit_symbol: categories[0]?.unit_symbol || units[0]?.symbol || 'Unit',
      quantity_or_size: '1',
      base_rate: '0',
      base_value: '0',
      notes: '',
    });
    setIsAllocModalOpen(true);
  };

  const openEditAllocation = (row: any) => {
    setEditingAlloc(row);
    setAllocForm({
      allocation_code: row.allocation_code || '',
      allocation_name: row.allocation_name || '',
      category_id: row.category_id ? String(row.category_id) : '',
      unit_id: row.unit_id ? String(row.unit_id) : '',
      unit_symbol: row.display_unit_symbol || row.unit_symbol || 'Unit',
      quantity_or_size: String(row.quantity_or_size ?? 1),
      base_rate: String(row.base_rate ?? 0),
      base_value: String(row.base_value ?? 0),
      notes: row.notes || '',
    });
    setIsAllocModalOpen(true);
  };

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocForm.allocation_code.trim() || !allocForm.allocation_name.trim()) {
      showError('Allocation Code and Name are required');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        allocation_code: allocForm.allocation_code.trim(),
        allocation_name: allocForm.allocation_name.trim(),
        category_id: allocForm.category_id ? Number(allocForm.category_id) : null,
        unit_id: allocForm.unit_id ? Number(allocForm.unit_id) : null,
        unit_symbol: allocForm.unit_symbol || 'Unit',
        quantity_or_size: Number(allocForm.quantity_or_size) || 1,
        base_rate: Number(allocForm.base_rate) || 0,
        base_value: Number(allocForm.base_value) || 0,
        notes: allocForm.notes || null,
      };
      const res = editingAlloc
        ? await apiRequest(`/projects/${projectId}/allocations/${editingAlloc.id}`, { method: 'PUT', body: JSON.stringify(payload) })
        : await apiRequest(`/projects/${projectId}/allocations`, { method: 'POST', body: JSON.stringify(payload) });

      if (res.success) {
        showSuccess(editingAlloc ? 'Allocation updated' : 'Allocation created');
        setIsAllocModalOpen(false);
        await fetchConsolidated();
        onRefreshProject?.();
      } else {
        showError(res.message || 'Failed to save allocation');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBatchCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const count = Math.min(100, Math.max(1, Number(batchForm.count) || 1));
    const startNum = Number(batchForm.start_num) || 1;
    const cat = categories.find((c) => String(c.id) === batchForm.category_id);
    const unit = units.find((u) => String(u.unit_id) === batchForm.unit_id);
    const qty = Number(batchForm.quantity_or_size) || 1;
    const rate = Number(batchForm.base_rate) || 0;

    const items = Array.from({ length: count }, (_, idx) => {
      const num = startNum + idx;
      const code = `${batchForm.prefix}${num}`;
      return {
        allocation_code: code,
        allocation_name: `${cat?.category_name || 'Allocation'} ${code}`,
        category_id: batchForm.category_id ? Number(batchForm.category_id) : null,
        unit_id: batchForm.unit_id ? Number(batchForm.unit_id) : null,
        unit_symbol: unit?.symbol || 'Unit',
        quantity_or_size: qty,
        base_rate: rate,
        base_value: Math.round(qty * rate * 100) / 100,
      };
    });

    setSubmitting(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/allocations`, {
        method: 'POST',
        body: JSON.stringify({ items }),
      });
      if (res.success) {
        showSuccess(`${items.length} allocations generated cleanly`);
        setIsBatchModalOpen(false);
        await fetchConsolidated();
        onRefreshProject?.();
      } else {
        showError(res.message || 'Batch generation failed');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const openAssignCustomerModal = (alloc?: any) => {
    setEditingAgreement(null);
    const baseVal = Number(alloc?.base_value || 0);
    const defTax = getDefaultTaxForCurrency(cur, taxesList);
    setAssignForm({
      allocation_id: alloc?.id ? String(alloc.id) : (availableAllocations[0]?.id ? String(availableAllocations[0].id) : ''),
      customer_id: '',
      status: 'active',
      booking_date: new Date().toISOString().slice(0, 10),
      agreement_date: '',
      base_amount: String(baseVal),
      discount_amount: '0',
      tax_id: defTax ? String(defTax.tax_id) : '',
      tax_percentage: defTax ? String(defTax.tax_percentage) : '0',
      ownership_percentage: '100',
      remarks: '',
      co_applicant_name: '',
      co_applicant_relationship: 'Co-Owner',
      co_applicant_contact: '',
    });
    setIsAssignModalOpen(true);
  };

  const openEditAgreementModal = (pc: any) => {
    setEditingAgreement(pc);
    setAssignForm({
      allocation_id: pc.allocation_id ? String(pc.allocation_id) : '',
      customer_id: String(pc.customer_id),
      status: pc.status || 'active',
      booking_date: pc.booking_date ? String(pc.booking_date).split('T')[0] : '',
      agreement_date: pc.agreement_date ? String(pc.agreement_date).split('T')[0] : '',
      base_amount: String(pc.base_amount ?? pc.agreement_value ?? 0),
      discount_amount: String(pc.discount_amount ?? 0),
      tax_id: pc.tax_id ? String(pc.tax_id) : '',
      tax_percentage: String(pc.tax_percentage ?? 0),
      ownership_percentage: String(pc.ownership_percentage ?? 100),
      remarks: pc.remarks || '',
      co_applicant_name: '',
      co_applicant_relationship: 'Co-Owner',
      co_applicant_contact: '',
    });
    setIsAssignModalOpen(true);
  };

  const handleSaveAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAgreement && (!assignForm.allocation_id || !assignForm.customer_id)) {
      showError('Select both an Available Allocation and a Customer');
      return;
    }
    setSubmitting(true);
    try {
      if (editingAgreement) {
        const res = await apiRequest(`/projects/${projectId}/customers/${editingAgreement.id}/agreement`, {
          method: 'PUT',
          body: JSON.stringify({
            status: assignForm.status,
            booking_date: assignForm.booking_date || null,
            agreement_date: assignForm.agreement_date || null,
            base_amount: Number(assignForm.base_amount) || 0,
            discount_amount: Number(assignForm.discount_amount) || 0,
            tax_id: assignForm.tax_id ? Number(assignForm.tax_id) : null,
            tax_percentage: Number(assignForm.tax_percentage) || 0,
            tax_amount: assignTaxAmt,
            agreement_value: assignAgreementTotal,
            ownership_percentage: Number(assignForm.ownership_percentage) || 100,
            remarks: assignForm.remarks || null,
          }),
        });
        if (res.success) {
          showSuccess('Customer agreement updated');
          setIsAssignModalOpen(false);
          await fetchConsolidated();
          onRefreshProject?.();
        } else {
          showError(res.message || 'Failed to update agreement');
        }
      } else {
        const coApps = assignForm.co_applicant_name.trim()
          ? [{ co_applicant_name: assignForm.co_applicant_name.trim(), relationship: assignForm.co_applicant_relationship, contact_number: assignForm.co_applicant_contact }]
          : [];
        const res = await apiRequest(`/projects/${projectId}/customers/allocate`, {
          method: 'POST',
          body: JSON.stringify({
            allocation_id: Number(assignForm.allocation_id),
            customer_id: Number(assignForm.customer_id),
            status: assignForm.status,
            booking_date: assignForm.booking_date || null,
            agreement_date: assignForm.agreement_date || null,
            base_amount: Number(assignForm.base_amount) || 0,
            discount_amount: Number(assignForm.discount_amount) || 0,
            tax_id: assignForm.tax_id ? Number(assignForm.tax_id) : null,
            tax_percentage: Number(assignForm.tax_percentage) || 0,
            tax_amount: assignTaxAmt,
            agreement_value: assignAgreementTotal,
            ownership_percentage: Number(assignForm.ownership_percentage) || 100,
            remarks: assignForm.remarks || null,
            co_applicants: coApps,
          }),
        });
        if (res.success) {
          showSuccess('Customer assigned to allocation cleanly');
          setIsAssignModalOpen(false);
          setActiveView('customers');
          await fetchConsolidated();
          onRefreshProject?.();
        } else {
          showError(res.message || 'Failed to assign customer');
        }
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || !transferForm.new_customer_id || !transferForm.transfer_reason.trim()) {
      showError('Select new transferee customer and enter a mandatory transfer reason');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/customers/${transferTarget.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          new_customer_id: Number(transferForm.new_customer_id),
          transfer_reason: transferForm.transfer_reason.trim(),
          new_agreement_value: transferForm.new_agreement_value ? Number(transferForm.new_agreement_value) : undefined,
        }),
      });
      if (res.success) {
        showSuccess('Allocation transferred seamlessly with full audit split');
        setIsTransferModalOpen(false);
        setTransferTarget(null);
        await fetchConsolidated();
        onRefreshProject?.();
      } else {
        showError(res.message || 'Transfer failed');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelAgreement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !cancelReason.trim()) {
      showError('Cancellation reason is required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/customers/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      if (res.success) {
        showSuccess('Customer agreement cancelled & allocation released');
        setIsCancelModalOpen(false);
        setCancelTarget(null);
        setCancelReason('');
        await fetchConsolidated();
        onRefreshProject?.();
      } else {
        showError(res.message || 'Cancellation blocked');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDeleteAlloc = async () => {
    if (!allocToDelete) return;
    setSubmitting(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/allocations/${allocToDelete.id}`, { method: 'DELETE' });
      if (res.success) {
        showSuccess('Allocation removed');
        setAllocToDelete(null);
        await fetchConsolidated();
      } else {
        showError(res.message || 'Cannot delete allocation');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const allocColumns: Column<any>[] = [
    {
      header: 'Code',
      accessor: (r) => <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#6366f1' }}>{r.allocation_code}</span>,
      sortKey: 'allocation_code',
    },
    {
      header: 'Allocation Item / Deliverable',
      accessor: (r) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.allocation_name}</div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{r.category_name || r.category_label || 'General'}</div>
        </div>
      ),
      sortKey: 'allocation_name',
    },
    {
      header: 'Quantity / Size',
      accessor: (r) => `${Number(r.quantity_or_size || 0).toLocaleString()} ${r.display_unit_symbol || r.unit_symbol || 'Unit'}`,
    },
    {
      header: 'Base Value',
      accessor: (r) => <span style={{ fontWeight: 600 }}>{fmt(r.base_value)}</span>,
      sortKey: 'base_value',
    },
    {
      header: 'Status',
      accessor: (r) => <Badge variant={allocationStatusVariant(r.status)}>{r.status}</Badge>,
      sortKey: 'status',
    },
    {
      header: 'Assigned Customer',
      accessor: (r) =>
        r.customer_name ? (
          <div>
            <div style={{ fontWeight: 600 }}>{r.customer_name}</div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>Agreed: {fmt(r.agreed_total_amount)}</div>
          </div>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>Unassigned</span>
        ),
    },
  ];

  const customerColumns: Column<any>[] = [
    {
      header: 'Allocation',
      accessor: (r) => (
        <div>
          <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#6366f1' }}>{r.allocation_code || r.unit_number}</span>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{r.allocation_name || r.category_name}</div>
        </div>
      ),
      sortKey: 'allocation_code',
    },
    {
      header: 'Customer',
      accessor: (r) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{r.customer_name}</div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{r.customer_code} • {r.customer_contact || r.customer_email || ''}</div>
        </div>
      ),
      sortKey: 'customer_name',
    },
    {
      header: 'Agreed Total',
      accessor: (r) => <span style={{ fontWeight: 700 }}>{fmt(r.agreement_value)}</span>,
      sortKey: 'agreement_value',
    },
    {
      header: 'Net Invoiced',
      accessor: (r) => <span style={{ color: '#3b82f6', fontWeight: 600 }}>{fmt(r.total_invoiced)}</span>,
    },
    {
      header: 'Paid',
      accessor: (r) => <span style={{ color: '#10b981', fontWeight: 600 }}>{fmt(r.total_paid)}</span>,
    },
    {
      header: 'Outstanding',
      accessor: (r) => <span style={{ color: Number(r.outstanding_balance) > 0 ? '#ef4444' : '#10b981', fontWeight: 700 }}>{fmt(r.outstanding_balance)}</span>,
    },
    {
      header: 'Status',
      accessor: (r) => <Badge variant={allocationStatusVariant(r.status)}>{r.status}</Badge>,
    },
  ];

  const invSum = data?.inventory_summary || {};
  const fin = data?.consolidated_financials || {};
  const execCost = data?.execution_costs || {};
  const isMultipleMode = (project?.customer_management_type || data?.project?.customer_management_type) === 'multiple_customers';

  const handleSaveDirectCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!directCustForm.customer_id) return showError('Please select a customer');
    if (!Number(directCustForm.agreement_value) || Number(directCustForm.agreement_value) <= 0) {
      return showError('Please enter a valid dynamic agreement amount');
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/customer-slabs/customers`, {
        method: 'POST',
        body: JSON.stringify({
          customer_id: Number(directCustForm.customer_id),
          unit_number: directCustForm.unit_number.trim() || undefined,
          agreement_value: Number(directCustForm.agreement_value),
          catchup_mode: directCustForm.catchup_mode,
          generate_catchup_demand: directCustForm.generate_catchup_demand,
        }),
      });
      if (res.success) {
        showSuccess('Customer added to project with dynamic agreement amount');
        setIsAddDirectCustOpen(false);
        setDirectCustForm({ customer_id: '', unit_number: '', agreement_value: '', catchup_mode: 'immediate_lump_sum', generate_catchup_demand: true });
        await fetchConsolidated();
        onRefreshProject?.();
      } else {
        showError(res.message || 'Failed to add project customer');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!isMultipleMode) {
    const singleCust = directCustomers[0] || null;
    const slabs = singleSlabsData?.slabs || [];
    const totalAgreed = Number(singleCust?.agreement_value || data?.project?.budget_amount || project?.budget_amount || 0);
    const totalInvoiced = Number(singleCust?.invoiced_amount || 0);
    const totalPaid = Number(singleCust?.received_amount || 0);
    const outstanding = Math.max(totalAgreed - totalPaid, 0);

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Users size={20} color="#10b981" /> Project Customer (Single Customer — Slab-Wise Payment Only)
            </h2>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Single customer projects bill strictly through milestone payment slabs configured in Customer Payment Terms.
            </p>
          </div>
          <Badge variant="success">Slab-Wise Payment Only</Badge>
        </div>

        {loading ? (
          <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center' }}><LoadingSpinner /></div>
        ) : !singleCust ? (
          <div className="glass-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No customer linked to this project yet. Edit the project to assign a customer.
          </div>
        ) : (
          <>
            <div className="glass-card" style={{ padding: '1.15rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Customer</div>
                <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: '0.2rem' }}>{singleCust.customer_name}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{singleCust.customer_code || ''} {singleCust.country_name ? `• ${singleCust.country_name}` : ''}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Contract / Slab Total</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#6366f1', marginTop: '0.2rem' }}>{fmt(totalAgreed)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Invoiced</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.2rem' }}>{fmt(totalInvoiced)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Paid</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#10b981', marginTop: '0.2rem' }}>{fmt(totalPaid)}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Remaining Balance</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 800, color: outstanding > 0 ? '#ef4444' : '#10b981', marginTop: '0.2rem' }}>{fmt(outstanding)}</div>
              </div>
            </div>

            <div className="glass-card" style={{ padding: '1.15rem' }}>
              <h3 style={{ margin: '0 0 0.75rem 0', fontSize: '1rem', fontWeight: 700 }}>Customer Slab-Wise Payment Schedule</h3>
              {slabs.length === 0 ? (
                <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                  No payment slabs configured yet. Go to <strong>2. Customer Payment Terms</strong> to configure slabs.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                        <th style={{ padding: '0.5rem' }}>Slab</th>
                        <th style={{ padding: '0.5rem', textAlign: 'right' }}>%</th>
                        <th style={{ padding: '0.5rem', textAlign: 'right' }}>Slab Amount</th>
                        <th style={{ padding: '0.5rem', textAlign: 'right' }}>Paid</th>
                        <th style={{ padding: '0.5rem' }}>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slabs.map((s: any) => (
                        <tr key={s.slab_id || s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.5rem', fontWeight: 600 }}>{s.slab_name}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right' }}>{Number(s.percentage || 0)}%</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 600 }}>{fmt(s.computed_amount || s.amount || 0)}</td>
                          <td style={{ padding: '0.5rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{fmt(s.paid_amount || 0)}</td>
                          <td style={{ padding: '0.5rem' }}>
                            <Badge variant={s.computed_status === 'Paid' ? 'success' : s.computed_status === 'Invoiced' || s.computed_status === 'Demanded' ? 'info' : 'warning'}>
                              {s.computed_status || 'Pending'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header & Main Actions */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={20} color="#6366f1" /> Allocations & Multi-Customer Agreements
          </h2>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Manage project deliverables, assign customers, issue customer-wise quotations & milestones, and track consolidated vs shared project financials.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button
            variant="secondary"
            onClick={() => downloadWithAuth(`/projects/${projectId}/consolidated-financials/excel`, { filename: `Consolidated-Financials-${projectId}.xls` })}
          >
            <Download size={14} /> Consolidated Excel
          </Button>
          <Button variant="secondary" onClick={() => setIsBatchModalOpen(true)}>
            <Layers size={14} /> Batch Generate
          </Button>
          <Button variant="secondary" onClick={openAddAllocation}>
            <Plus size={14} /> Add Allocation
          </Button>
          <Button variant="secondary" onClick={() => setIsAddDirectCustOpen(true)}>
            <UserPlus size={14} /> + Add Customer (Dynamic Amount)
          </Button>
          <Button variant="secondary" onClick={() => openAssignCustomerModal()} disabled={availableAllocations.length === 0}>
            <UserPlus size={14} /> Assign to Unit
          </Button>
          <Button
            variant="primary"
            style={{ background: '#059669', borderColor: '#059669' }}
            onClick={() => setIsBatchInvoicingOpen(true)}
            disabled={(data?.allocations || []).filter((a: any) => a.project_customer_id).length === 0}
            title="Generate customer-wise invoices for completed work according to unit configuration (BHK) or equal split"
          >
            <Send size={14} /> ⚡ Bill Completed Work to All Customers
          </Button>
        </div>
      </div>

      {/* Consolidated Dashboard Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.85rem' }}>
        <div className="glass-card" style={{ padding: '0.9rem 1rem' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Allocation Inventory</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.15rem' }}>
            {invSum.occupied_total || 0} / {invSum.total_allocations || 0} Assigned
          </div>
          <div style={{ fontSize: '0.73rem', color: '#10b981', marginTop: '0.15rem' }}>
            Available: {invSum.available || 0} • Occupancy: {invSum.occupancy_percentage || 0}%
          </div>
        </div>

        <div className="glass-card" style={{ padding: '0.9rem 1rem' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Consolidated Agreed Value</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#6366f1', marginTop: '0.15rem' }}>{fmt(fin.consolidated_agreed_amount)}</div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
            Unbilled: {fmt(fin.consolidated_unbilled_amount)}
          </div>
        </div>

        <div className="glass-card" style={{ padding: '0.9rem 1rem' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Consolidated Invoiced</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#3b82f6', marginTop: '0.15rem' }}>{fmt(fin.consolidated_invoiced_amount)}</div>
          <div style={{ fontSize: '0.73rem', color: '#10b981', marginTop: '0.15rem' }}>
            Collected: {fmt(fin.consolidated_paid_amount)} ({fin.collection_rate_percentage || 0}%)
          </div>
        </div>

        <div className="glass-card" style={{ padding: '0.9rem 1rem' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Customer Receivables</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: Number(fin.consolidated_outstanding_balance) > 0 ? '#ef4444' : '#10b981', marginTop: '0.15rem' }}>
            {fmt(fin.consolidated_outstanding_balance)}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>Across active & historical accounts</div>
        </div>

        <div className="glass-card" style={{ padding: '0.9rem 1rem' }}>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <BarChart3 size={13} color="#f59e0b" /> Shared Execution Costs
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#f59e0b', marginTop: '0.15rem' }}>{fmt(execCost.total_execution_cost)}</div>
          <div style={{ fontSize: '0.73rem', color: Number(execCost.net_projected_margin) >= 0 ? '#10b981' : '#ef4444', marginTop: '0.15rem' }}>
            Projected Margin: {fmt(execCost.net_projected_margin)}
          </div>
        </div>
      </div>

      {/* Filters & View Switcher */}
      <div className="glass-card" style={{ padding: '0.8rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <button
            type="button"
            onClick={() => setActiveView('allocations')}
            style={{
              padding: '0.5rem 0.9rem',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.84rem',
              background: activeView === 'allocations' ? '#4f46e5' : 'var(--bg-secondary)',
              color: activeView === 'allocations' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            <Layers size={14} style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
            Allocations Inventory ({(data?.allocations || []).length})
          </button>
          <button
            type="button"
            onClick={() => setActiveView('customers')}
            style={{
              padding: '0.5rem 0.9rem',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.84rem',
              background: activeView === 'customers' ? '#4f46e5' : 'var(--bg-secondary)',
              color: activeView === 'customers' ? '#fff' : 'var(--text-secondary)',
            }}
          >
            <Users size={14} style={{ verticalAlign: 'middle', marginRight: '0.35rem' }} />
            Customer Agreements ({(data?.customers || []).length})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="form-input"
              style={{ paddingLeft: '2rem', minWidth: '200px' }}
              placeholder="Search code or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select className="form-input" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{c.category_name}</option>
            ))}
          </select>
          <select className="form-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Statuses</option>
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="booked">Booked</option>
            <option value="agreement_pending">Agreement Pending</option>
            <option value="allocated">Allocated</option>
            <option value="active">Active Agreement</option>
            <option value="transferred">Transferred</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Direct Project Customers (Dynamic Agreements) */}
      {directCustomers.length > 0 && (
        <div className="glass-card" style={{ padding: '1rem 1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Users size={17} color="#6366f1" /> Project Customers &amp; Dynamic Agreements ({directCustomers.length})
            </h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.5rem' }}>Customer</th>
                  <th style={{ padding: '0.5rem' }}>Unit / Scope</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Dynamic Agreement</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Invoiced</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Remaining</th>
                  <th style={{ padding: '0.5rem' }}>Catch-Up</th>
                  <th style={{ padding: '0.5rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {directCustomers.map((dc: any) => {
                  const agreed = Number(dc.agreement_value || 0);
                  const paid = Number(dc.received_amount || 0);
                  const rem = Math.max(agreed - paid, 0);
                  return (
                    <tr key={dc.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '0.5rem' }}>
                        <div style={{ fontWeight: 600 }}>{dc.customer_name}</div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{dc.customer_code || ''}</div>
                      </td>
                      <td style={{ padding: '0.5rem' }}>{dc.unit_number || 'General Scope'}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 700 }}>{fmt(agreed)}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', color: '#3b82f6', fontWeight: 600 }}>{fmt(dc.invoiced_amount || 0)}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{fmt(paid)}</td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', color: rem > 0 ? '#ef4444' : '#10b981', fontWeight: 700 }}>{fmt(rem)}</td>
                      <td style={{ padding: '0.5rem', fontSize: '0.76rem' }}>
                        {Number(dc.completed_catchup_amount || 0) > 0 ? fmt(dc.completed_catchup_amount) : '-'}
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'right' }}>
                        {typeof dc.id === 'number' && (
                          <Button variant="secondary" style={{ padding: '0.28rem 0.55rem', fontSize: '0.75rem' }} onClick={() => setWorkspacePcId(dc.id)}>
                            <Eye size={13} /> Workspace
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Main Content Table */}
      <div className="glass-card">
        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <LoadingSpinner />
          </div>
        ) : activeView === 'allocations' ? (
          <DataTable
            columns={allocColumns}
            data={data?.allocations || []}
            searchPlaceholder="Filter allocations..."
            actions={(row) => (
              <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center' }}>
                {row.status === 'available' ? (
                  <>
                    <Button variant="primary" onClick={() => openAssignCustomerModal(row)} style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem' }}>
                      <UserPlus size={13} /> Assign
                    </Button>
                    <Button variant="secondary" onClick={() => openEditAllocation(row)} style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem' }}>
                      <Edit size={13} />
                    </Button>
                    <Button variant="secondary" onClick={() => setAllocToDelete(row)} style={{ padding: '0.3rem 0.6rem', fontSize: '0.76rem', color: '#ef4444' }}>
                      <Trash2 size={13} />
                    </Button>
                  </>
                ) : (
                  row.project_customer_id && (
                    <Button variant="primary" onClick={() => setWorkspacePcId(row.project_customer_id)} style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}>
                      <Eye size={13} /> Open Workspace
                    </Button>
                  )
                )}
              </div>
            )}
          />
        ) : (
          <DataTable
            columns={customerColumns}
            data={data?.customers || []}
            searchPlaceholder="Filter customer agreements..."
            actions={(row) => {
              const isLive = !['cancelled', 'transferred'].includes(row.status);
              return (
                <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <Button variant="primary" onClick={() => setWorkspacePcId(row.id)} style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem' }}>
                    <Eye size={13} /> Workspace
                  </Button>
                  {isLive && (
                    <>
                      <Button variant="secondary" onClick={() => openEditAgreementModal(row)} style={{ padding: '0.3rem 0.55rem', fontSize: '0.76rem' }} title="Edit Agreement">
                        <Edit size={13} />
                      </Button>
                      <Button variant="secondary" onClick={() => { setTransferTarget(row); setTransferForm({ new_customer_id: '', transfer_reason: '', new_agreement_value: '' }); setIsTransferModalOpen(true); }} style={{ padding: '0.3rem 0.55rem', fontSize: '0.76rem' }} title="Transfer Allocation">
                        <ArrowRightLeft size={13} />
                      </Button>
                      <Button variant="secondary" onClick={() => { setCancelTarget(row); setCancelReason(''); setIsCancelModalOpen(true); }} style={{ padding: '0.3rem 0.55rem', fontSize: '0.76rem', color: '#ef4444' }} title="Cancel Agreement">
                        <XCircle size={13} />
                      </Button>
                    </>
                  )}
                </div>
              );
            }}
          />
        )}
      </div>

      {/* Add / Edit Single Allocation Modal */}
      <Modal isOpen={isAllocModalOpen} onClose={() => setIsAllocModalOpen(false)} title={editingAlloc ? `Edit Allocation (${editingAlloc.allocation_code})` : 'Create Project Allocation'}>
        <form onSubmit={handleSaveAllocation} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Allocation Code *</label>
              <input className="form-input" required value={allocForm.allocation_code} onChange={(e) => setAllocForm({ ...allocForm, allocation_code: e.target.value })} placeholder="e.g. UNIT-101, PLOT-12, PKG-A" />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Allocation Name / Title *</label>
              <input className="form-input" required value={allocForm.allocation_name} onChange={(e) => setAllocForm({ ...allocForm, allocation_name: e.target.value })} placeholder="e.g. Commercial Bay A, 2 BHK Type A" />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Category</label>
              <select
                className="form-input"
                value={allocForm.category_id}
                onChange={(e) => {
                  const cat = categories.find((c) => String(c.id) === e.target.value);
                  setAllocForm({
                    ...allocForm,
                    category_id: e.target.value,
                    unit_id: cat?.default_unit_id ? String(cat.default_unit_id) : allocForm.unit_id,
                    unit_symbol: cat?.unit_symbol || allocForm.unit_symbol,
                  });
                }}
              >
                <option value="">Select Category (Optional)</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Measurement Unit</label>
              <select
                className="form-input"
                value={allocForm.unit_id}
                onChange={(e) => {
                  const u = units.find((x) => String(x.unit_id) === e.target.value);
                  setAllocForm({ ...allocForm, unit_id: e.target.value, unit_symbol: u?.symbol || u?.unit_code || 'Unit' });
                }}
              >
                <option value="">Unit</option>
                {units.map((u) => <option key={u.unit_id} value={u.unit_id}>{u.unit_name} ({u.symbol || u.unit_code})</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Quantity / Area / Size</label>
              <input
                type="number"
                step="0.01"
                className="form-input"
                value={allocForm.quantity_or_size}
                onChange={(e) => {
                  const q = e.target.value;
                  const val = Math.round((Number(q) || 0) * (Number(allocForm.base_rate) || 0) * 100) / 100;
                  setAllocForm({ ...allocForm, quantity_or_size: q, base_value: String(val) });
                }}
              />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Base Rate ({cur})</label>
              <input
                type="number"
                step="0.01"
                className="form-input"
                value={allocForm.base_rate}
                onChange={(e) => {
                  const r = e.target.value;
                  const val = Math.round((Number(allocForm.quantity_or_size) || 0) * (Number(r) || 0) * 100) / 100;
                  setAllocForm({ ...allocForm, base_rate: r, base_value: String(val) });
                }}
              />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Base Deliverable Value ({cur})</label>
              <input type="number" step="0.01" className="form-input" value={allocForm.base_value} onChange={(e) => setAllocForm({ ...allocForm, base_value: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsAllocModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>Save Allocation</Button>
          </div>
        </form>
      </Modal>

      {/* Batch Generate Allocations Modal */}
      <Modal isOpen={isBatchModalOpen} onClose={() => setIsBatchModalOpen(false)} title="Batch Generate Allocations">
        <form onSubmit={handleBatchCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Code Prefix *</label>
              <input className="form-input" required value={batchForm.prefix} onChange={(e) => setBatchForm({ ...batchForm, prefix: e.target.value })} placeholder="e.g. PLOT-, UNIT-, PKG-" />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Starting Number</label>
              <input type="number" className="form-input" value={batchForm.start_num} onChange={(e) => setBatchForm({ ...batchForm, start_num: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Count (1–100)</label>
              <input type="number" min="1" max="100" className="form-input" value={batchForm.count} onChange={(e) => setBatchForm({ ...batchForm, count: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Category</label>
              <select className="form-input" value={batchForm.category_id} onChange={(e) => setBatchForm({ ...batchForm, category_id: e.target.value })}>
                <option value="">Select Category</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.category_name}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Default Quantity / Size</label>
              <input type="number" step="0.01" className="form-input" value={batchForm.quantity_or_size} onChange={(e) => setBatchForm({ ...batchForm, quantity_or_size: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Default Rate ({cur})</label>
              <input type="number" step="0.01" className="form-input" value={batchForm.base_rate} onChange={(e) => setBatchForm({ ...batchForm, base_rate: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsBatchModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>Generate Items</Button>
          </div>
        </form>
      </Modal>

      {/* Assign Customer / Edit Agreement Modal */}
      <Modal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={editingAgreement ? `Edit Agreement — ${editingAgreement.allocation_code}` : 'Assign Customer to Allocation'}
      >
        <form onSubmit={handleSaveAssignment} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {!editingAgreement && (
            <>
              <div>
                <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Available Allocation *</label>
                <select
                  className="form-input"
                  required
                  value={assignForm.allocation_id}
                  onChange={(e) => {
                    const al = availableAllocations.find((a: any) => String(a.id) === e.target.value);
                    setAssignForm({
                      ...assignForm,
                      allocation_id: e.target.value,
                      base_amount: al ? String(al.base_value || 0) : assignForm.base_amount,
                    });
                  }}
                >
                  <option value="">Select Allocation...</option>
                  {availableAllocations.map((a: any) => (
                    <option key={a.id} value={a.id}>{a.allocation_code} — {a.allocation_name} ({fmt(a.base_value)})</option>
                  ))}
                </select>
              </div>
              <SearchableSelect
                label="Customer *"
                placeholder="Search customer..."
                options={customerOptions}
                value={assignForm.customer_id}
                onChange={(v) => {
                  const custId = String(v);
                  const selCust = customersList.find((c) => String(c.customer_id) === custId);
                  const effCur = (selCust?.currency_code || cur || 'AED').toUpperCase();
                  const defTax = getDefaultTaxForCurrency(effCur, taxesList);
                  setAssignForm((prev) => ({
                    ...prev,
                    customer_id: custId,
                    tax_id: defTax ? String(defTax.tax_id) : prev.tax_id,
                    tax_percentage: defTax ? String(defTax.tax_percentage) : prev.tax_percentage,
                  }));
                }}
                required
              />
            </>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Agreement Status</label>
              <select className="form-input" value={assignForm.status} onChange={(e) => setAssignForm({ ...assignForm, status: e.target.value })}>
                <option value="reserved">Reserved</option>
                <option value="booked">Booked</option>
                <option value="agreement_pending">Agreement Pending</option>
                <option value="active">Active / Allocated</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Booking Date</label>
              <input type="date" className="form-input" value={assignForm.booking_date} onChange={(e) => setAssignForm({ ...assignForm, booking_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Base Agreed Value ({cur})</label>
              <input type="number" step="0.01" className="form-input" value={assignForm.base_amount} onChange={(e) => setAssignForm({ ...assignForm, base_amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Discount ({cur})</label>
              <input type="number" step="0.01" className="form-input" value={assignForm.discount_amount} onChange={(e) => setAssignForm({ ...assignForm, discount_amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Applicable Tax ({activeCurrencyCode})</label>
              <select
                className="form-input"
                value={assignForm.tax_id}
                onChange={(e) => {
                  const tx = displayedTaxes.find((t) => String(t.tax_id) === e.target.value) || taxesList.find((t) => String(t.tax_id) === e.target.value);
                  setAssignForm({
                    ...assignForm,
                    tax_id: e.target.value,
                    tax_percentage: tx ? String(tx.tax_percentage || 0) : '0',
                  });
                }}
              >
                <option value="">No Tax (0%)</option>
                {displayedTaxes.map((t) => (
                  <option key={t.tax_id} value={t.tax_id}>
                    {t.tax_name} ({t.tax_percentage}%)
                  </option>
                ))}
                {assignForm.tax_id && !displayedTaxes.some((t) => String(t.tax_id) === String(assignForm.tax_id)) && (
                  (() => {
                    const oldTax = taxesList.find((t) => String(t.tax_id) === String(assignForm.tax_id));
                    return oldTax ? (
                      <option key={oldTax.tax_id} value={oldTax.tax_id}>
                        {oldTax.tax_name} ({oldTax.tax_percentage}%)
                      </option>
                    ) : null;
                  })()
                )}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Computed Agreed Total</label>
              <div style={{ padding: '0.55rem 0.75rem', borderRadius: '6px', background: 'rgba(79,70,229,0.12)', fontWeight: 800, color: '#4f46e5' }}>
                {fmt(assignAgreementTotal)}
              </div>
            </div>
          </div>

          {!editingAgreement && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border-color)' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Optional Co-Buyer Name</label>
                <input className="form-input" value={assignForm.co_applicant_name} onChange={(e) => setAssignForm({ ...assignForm, co_applicant_name: e.target.value })} placeholder="Joint owner (optional)" />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Co-Buyer Phone</label>
                <input className="form-input" value={assignForm.co_applicant_contact} onChange={(e) => setAssignForm({ ...assignForm, co_applicant_contact: e.target.value })} placeholder="Contact number" />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsAssignModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>{editingAgreement ? 'Save Changes' : 'Confirm Assignment'}</Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Modal */}
      <Modal isOpen={isTransferModalOpen} onClose={() => setIsTransferModalOpen(false)} title={`Transfer Allocation — ${transferTarget?.allocation_code || ''}`}>
        <form onSubmit={handleTransfer} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ fontSize: '0.82rem', background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            Current Owner: <strong>{transferTarget?.customer_name}</strong> • Historical invoices & receipts remain immutably attached to outgoing customer; remaining unbilled milestones are reset cleanly for the transferee.
          </div>
          <SearchableSelect
            label="Transferee Customer *"
            placeholder="Select new customer..."
            options={customerOptions.filter((c) => c.value !== String(transferTarget?.customer_id))}
            value={transferForm.new_customer_id}
            onChange={(v) => setTransferForm({ ...transferForm, new_customer_id: String(v) })}
            required
          />
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Transferee Agreed Value ({cur}) — Optional</label>
            <input type="number" step="0.01" className="form-input" value={transferForm.new_agreement_value} onChange={(e) => setTransferForm({ ...transferForm, new_agreement_value: e.target.value })} placeholder="Defaults to remaining unbilled value" />
          </div>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Mandatory Transfer Reason *</label>
            <textarea className="form-input" rows={2} required value={transferForm.transfer_reason} onChange={(e) => setTransferForm({ ...transferForm, transfer_reason: e.target.value })} placeholder="Audit trail reason for transferring this allocation..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsTransferModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>Confirm Transfer</Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Agreement Modal */}
      <Modal isOpen={isCancelModalOpen} onClose={() => setIsCancelModalOpen(false)} title={`Cancel Agreement — ${cancelTarget?.allocation_code || ''}`}>
        <form onSubmit={handleCancelAgreement} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Cancelling will release allocation <strong>{cancelTarget?.allocation_code}</strong> back to <strong>Available</strong> (blocked if unreversed invoices or receipts still exist).
          </div>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Mandatory Cancellation Reason *</label>
            <textarea className="form-input" rows={2} required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="State reason for audit trail..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCancelModalOpen(false)}>Back</Button>
            <Button type="submit" variant="primary" disabled={submitting}>Cancel Agreement</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Available Allocation Confirm */}
      <ConfirmDeleteModal
        isOpen={!!allocToDelete}
        onClose={() => setAllocToDelete(null)}
        onConfirm={confirmDeleteAlloc}
        title="Delete Project Allocation"
        recordName={`allocation ${allocToDelete?.allocation_code || ''}`}
        isLoading={submitting}
      />

      {/* Full Customer Workspace Drilldown Modal */}
      <CustomerAllocationWorkspaceModal
        isOpen={!!workspacePcId}
        onClose={() => setWorkspacePcId(null)}
        projectId={projectId}
        projectCustomerId={workspacePcId}
        currencySymbol={cur}
        onNavigate={onNavigate}
        onRefreshParent={() => {
          fetchConsolidated();
          onRefreshProject?.();
        }}
      />

      {/* Multi-Customer Completed Work Batch Invoicing Modal */}
      <MultiCustomerCompletedWorkModal
        isOpen={isBatchInvoicingOpen}
        onClose={() => setIsBatchInvoicingOpen(false)}
        projectId={Number(projectId)}
        projectName={data?.project?.project_name}
        currency={cur}
        onSuccess={() => {
          fetchConsolidated();
          onRefreshProject?.();
        }}
      />

      {/* Add Direct Project Customer (Dynamic Amount) Modal */}
      <Modal
        isOpen={isAddDirectCustOpen}
        onClose={() => setIsAddDirectCustOpen(false)}
        title="Add Project Customer (Dynamic Amount & Details)"
      >
        <form onSubmit={handleSaveDirectCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <SearchableSelect
            label="Customer *"
            placeholder="Search and select customer..."
            options={customerOptions}
            value={directCustForm.customer_id}
            onChange={(v) => setDirectCustForm((prev) => ({ ...prev, customer_id: String(v) }))}
            required
          />
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Unit / Scope / Lot Details</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Villa 04, Phase 1, Floor 2"
              value={directCustForm.unit_number}
              onChange={(e) => setDirectCustForm((prev) => ({ ...prev, unit_number: e.target.value }))}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Dynamic Agreement Amount ({cur}) *</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              className="form-input"
              placeholder="Enter customer-specific amount"
              value={directCustForm.agreement_value}
              onChange={(e) => setDirectCustForm((prev) => ({ ...prev, agreement_value: e.target.value }))}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Catch-Up Billing Mode (for Completed Terms)</label>
            <select
              className="form-input"
              value={directCustForm.catchup_mode}
              onChange={(e) => setDirectCustForm((prev) => ({ ...prev, catchup_mode: e.target.value as any }))}
            >
              <option value="immediate_lump_sum">Immediate Lump Sum Catch-Up Demand</option>
              <option value="scheduled_installments">Scheduled Installments</option>
            </select>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsAddDirectCustOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Adding...' : 'Add Customer'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
