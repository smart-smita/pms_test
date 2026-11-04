import React, { useState, useEffect } from 'react';
import { apiRequest, API_BASE_URL } from '../../../services/api';
import { DataTable } from '../../common/DataTable';
import { Modal } from '../../common/Modal';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { SearchableSelect, SearchableOption } from '../../common/SearchableSelect';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { ConfirmDeleteModal } from '../../common/ConfirmDeleteModal';
import { showSuccess, showError } from '../../../utils/toast';
import { 
  Building2, Users, FileText, ArrowRightLeft, UserPlus, 
  Trash2, Plus, Calendar, Download, AlertCircle, CheckCircle2 
} from 'lucide-react';

interface CoApplicant {
  id: number;
  project_customer_id: number;
  co_applicant_name: string;
  pan_number?: string | null;
  aadhar_number?: string | null;
  contact_number?: string | null;
  email?: string | null;
  relationship?: string | null;
}

interface ProjectCustomer {
  id: number;
  project_id: number;
  customer_id: number;
  customer_name: string;
  customer_code: string;
  email: string | null;
  contact_number: string | null;
  unit_number: string | null;
  allocated_area_sqft: number;
  ownership_percentage: number;
  split_rule: string;
  agreement_value: number;
  is_primary_billing_contact: boolean;
  status: 'active' | 'transferred' | 'cancelled';
  co_applicants?: CoApplicant[];
}

interface MilestoneSchedule {
  schedule_id: number;
  milestone_name: string;
  milestone_percentage: number;
  demand_percentage: number;
  base_milestone_amount: number;
  gst_rate_percent: number;
  gst_amount: number;
  total_demanded_amount: number;
  due_date: string;
  billing_status: 'pending' | 'ready_to_bill' | 'billed' | 'paid';
  triggered_date?: string | null;
}

interface CustomerOption {
  customer_id: number;
  customer_name: string;
  customer_code: string;
  email?: string;
  contact_number?: string;
}

interface CustomerAllotmentTabProps {
  projectId: number;
  onNavigate?: (page: string) => void;
}

export const CustomerAllotmentTab: React.FC<CustomerAllotmentTabProps> = ({ projectId }) => {
  const [allotments, setAllotments] = useState<ProjectCustomer[]>([]);
  const [allCustomers, setAllCustomers] = useState<CustomerOption[]>([]);
  const [loading, setLoading] = useState(false);

  // Modals state
  const [isAllotModalOpen, setIsAllotModalOpen] = useState(false);
  const [isCoAppModalOpen, setIsCoAppModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isMilestonesModalOpen, setIsMilestonesModalOpen] = useState(false);
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [selectedAllotment, setSelectedAllotment] = useState<ProjectCustomer | null>(null);
  const [allotmentToDelete, setAllotmentToDelete] = useState<ProjectCustomer | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Allotment Form State
  const [allotForm, setAllotForm] = useState({
    customer_id: '',
    unit_number: '',
    allocated_area_sqft: '',
    ownership_percentage: '100',
    agreement_value: '',
    split_rule: 'percentage',
    is_primary_billing_contact: true,
    auto_generate_milestones: true,
  });

  // Co-Applicant Form State
  const [coAppForm, setCoAppForm] = useState({
    co_applicant_name: '',
    relationship: 'Co-Owner',
    contact_number: '',
    email: '',
    pan_number: '',
    aadhar_number: '',
  });

  // Transfer Form State
  const [transferForm, setTransferForm] = useState({
    new_customer_id: '',
    transfer_reason: '',
  });

  // Milestones State
  const [milestones, setMilestones] = useState<MilestoneSchedule[]>([]);
  const [loadingMilestones, setLoadingMilestones] = useState(false);

  // Statement State
  const [statementData, setStatementData] = useState<any>(null);
  const [loadingStatement, setLoadingStatement] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  useEffect(() => {
    if (projectId) {
      fetchAllotments();
      fetchCustomers();
    }
  }, [projectId]);

  const fetchAllotments = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ProjectCustomer[]>(`/projects/${projectId}/customers`);
      if (res.success && res.data) {
        setAllotments(res.data);
      }
    } catch (e: any) {
      showError(e.message || 'Failed to fetch customer allotments');
    } finally {
      setLoading(false);
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await apiRequest<CustomerOption[]>('/customers');
      if (res.success && res.data) {
        setAllCustomers(res.data);
      }
    } catch (e: any) {
      console.error('Failed to load customers for select dropdown', e);
    }
  };

  // ── Handle Allotment Creation ─────────────────────────────────────────────
  const handleCreateAllotment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allotForm.customer_id) {
      showError('Please select a customer');
      return;
    }
    if (!allotForm.unit_number.trim()) {
      showError('Unit number is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/customers`, {
        method: 'POST',
        body: JSON.stringify({
          customer_id: Number(allotForm.customer_id),
          unit_number: allotForm.unit_number.trim(),
          allocated_area_sqft: Number(allotForm.allocated_area_sqft) || 0,
          ownership_percentage: Number(allotForm.ownership_percentage) || 100,
          split_rule: allotForm.split_rule,
          agreement_value: Number(allotForm.agreement_value) || 0,
          is_primary_billing_contact: allotForm.is_primary_billing_contact,
        }),
      });

      if (res.success && res.data) {
        showSuccess('Unit allotment created successfully');
        const createdId = res.data.id;

        // Auto generate milestones if checked and AV > 0
        if (allotForm.auto_generate_milestones && Number(allotForm.agreement_value) > 0) {
          try {
            await apiRequest(`/projects/customer-allotments/${createdId}/generate-milestones`, {
              method: 'POST',
            });
            showSuccess('Standard construction-linked payment milestones generated');
          } catch (milestoneErr: any) {
            console.error('Failed to auto-generate milestones:', milestoneErr);
          }
        }

        setIsAllotModalOpen(false);
        setAllotForm({
          customer_id: '',
          unit_number: '',
          allocated_area_sqft: '',
          ownership_percentage: '100',
          agreement_value: '',
          split_rule: 'percentage',
          is_primary_billing_contact: true,
          auto_generate_milestones: true,
        });
        fetchAllotments();
      } else {
        showError(res.message || 'Failed to create unit allotment');
      }
    } catch (e: any) {
      showError(e.message || 'Server error creating allotment');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Handle Add Co-Applicant ───────────────────────────────────────────────
  const handleAddCoApplicant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAllotment) return;
    if (!coAppForm.co_applicant_name.trim()) {
      showError('Co-applicant name is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/projects/customers/${selectedAllotment.id}/co-applicants`, {
        method: 'POST',
        body: JSON.stringify(coAppForm),
      });

      if (res.success) {
        showSuccess('Co-applicant added successfully');
        setIsCoAppModalOpen(false);
        setCoAppForm({
          co_applicant_name: '',
          relationship: 'Co-Owner',
          contact_number: '',
          email: '',
          pan_number: '',
          aadhar_number: '',
        });
        fetchAllotments();
      } else {
        showError(res.message || 'Failed to add co-applicant');
      }
    } catch (e: any) {
      showError(e.message || 'Server error adding co-applicant');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Handle Transfer Allotment ─────────────────────────────────────────────
  const handleTransferAllotment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAllotment) return;
    if (!transferForm.new_customer_id) {
      showError('Please select the new transferee customer');
      return;
    }
    if (!transferForm.transfer_reason.trim()) {
      showError('Transfer reason is mandatory for audit trail');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/projects/customer-allotments/${selectedAllotment.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          new_customer_id: Number(transferForm.new_customer_id),
          transfer_reason: transferForm.transfer_reason.trim(),
        }),
      });

      if (res.success) {
        showSuccess('Unit allotment transferred successfully');
        setIsTransferModalOpen(false);
        setTransferForm({ new_customer_id: '', transfer_reason: '' });
        fetchAllotments();
      } else {
        showError(res.message || 'Failed to transfer allotment');
      }
    } catch (e: any) {
      showError(e.message || 'Server error transferring allotment');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Handle Delete Allotment ───────────────────────────────────────────────
  const handleDeleteAllotment = async () => {
    if (!allotmentToDelete) return;
    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/projects/customer-allotments/${allotmentToDelete.id}`, {
        method: 'DELETE',
      });
      if (res.success) {
        showSuccess('Allotment deleted successfully');
        setAllotmentToDelete(null);
        fetchAllotments();
      } else {
        showError(res.message || 'Cannot delete allotment');
      }
    } catch (e: any) {
      showError(e.message || 'Server error deleting allotment');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Milestones Drawer / Modal ─────────────────────────────────────────────
  const openMilestonesModal = async (allotment: ProjectCustomer) => {
    setSelectedAllotment(allotment);
    setIsMilestonesModalOpen(true);
    setLoadingMilestones(true);
    try {
      const res = await apiRequest<MilestoneSchedule[]>(`/projects/customer-allotments/${allotment.id}/schedules`);
      if (res.success && res.data) {
        setMilestones(res.data);
      } else {
        setMilestones([]);
      }
    } catch (e: any) {
      showError(e.message || 'Failed to load milestones');
      setMilestones([]);
    } finally {
      setLoadingMilestones(false);
    }
  };

  const handleGenerateMilestones = async () => {
    if (!selectedAllotment) return;
    setLoadingMilestones(true);
    try {
      const res = await apiRequest(`/projects/customer-allotments/${selectedAllotment.id}/generate-milestones`, {
        method: 'POST',
      });
      if (res.success) {
        showSuccess('Standard construction-linked milestones generated');
        // Reload milestones
        const mRes = await apiRequest<MilestoneSchedule[]>(`/projects/customer-allotments/${selectedAllotment.id}/schedules`);
        if (mRes.success && mRes.data) {
          setMilestones(mRes.data);
        }
      } else {
        showError(res.message || 'Failed to generate milestones');
      }
    } catch (e: any) {
      showError(e.message || 'Error generating milestones');
    } finally {
      setLoadingMilestones(false);
    }
  };

  // ── Statement of Account Drawer / Modal ───────────────────────────────────
  const openStatementModal = async (allotment: ProjectCustomer) => {
    setSelectedAllotment(allotment);
    setIsStatementModalOpen(true);
    setLoadingStatement(true);
    try {
      const res = await apiRequest(`/customers/allotment/${allotment.id}/statement-of-account`);
      if (res.success && res.data) {
        setStatementData(res.data);
      } else {
        setStatementData(null);
      }
    } catch (e: any) {
      showError(e.message || 'Failed to load statement of account');
      setStatementData(null);
    } finally {
      setLoadingStatement(false);
    }
  };

  const handleDownloadStatementPdf = async () => {
    if (!selectedAllotment) return;
    setIsDownloadingPdf(true);
    try {
      const token = localStorage.getItem('access_token');
      const response = await fetch(`${API_BASE_URL}/customers/allotment/${selectedAllotment.id}/statement-pdf`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error(`Failed to generate statement PDF (HTTP ${response.status})`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const cleanUnit = selectedAllotment.unit_number || `Unit-${selectedAllotment.id}`;
      link.download = `Statement-of-Account-${cleanUnit}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showSuccess('Statement of Account PDF downloaded successfully');
    } catch (e: any) {
      showError(e.message || 'Download failed');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // ── Calculations for Top Metrics ──────────────────────────────────────────
  const totalUnits = allotments.filter(a => a.status === 'active').length;
  const totalAgreementVal = allotments
    .filter(a => a.status === 'active')
    .reduce((sum, a) => sum + Number(a.agreement_value || 0), 0);
  const totalAreaSqft = allotments
    .filter(a => a.status === 'active')
    .reduce((sum, a) => sum + Number(a.allocated_area_sqft || 0), 0);

  const customerSelectOptions: SearchableOption[] = allCustomers.map(c => ({
    value: c.customer_id,
    label: `${c.customer_name} (${c.customer_code})`,
    subLabel: c.contact_number || c.email || undefined,
  }));

  const columns = [
    {
      header: 'Unit / Floor',
      accessor: (row: ProjectCustomer) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '6px',
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            fontSize: '0.85rem',
            color: '#4f46e5',
          }}>
            {row.unit_number || '—'}
          </div>
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
              Unit {row.unit_number}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              {row.allocated_area_sqft ? `${Number(row.allocated_area_sqft).toLocaleString('en-IN')} sq.ft` : 'Area unassigned'}
            </div>
          </div>
        </div>
      ),
    },
    {
      header: 'Primary Customer',
      accessor: (row: ProjectCustomer) => (
        <div>
          <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.88rem' }}>
            {row.customer_name}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            {row.contact_number || row.email || row.customer_code}
          </div>
        </div>
      ),
    },
    {
      header: 'Agreement Value (AV)',
      accessor: (row: ProjectCustomer) => (
        <div>
          <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
            ₹{Number(row.agreement_value || 0).toLocaleString('en-IN')}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
            Share: {row.ownership_percentage}%
          </div>
        </div>
      ),
    },
    {
      header: 'Co-Applicants',
      accessor: (row: ProjectCustomer) => {
        const coApps = row.co_applicants || [];
        if (coApps.length === 0) {
          return <span style={{ color: 'var(--text-tertiary)', fontSize: '0.78rem' }}>None</span>;
        }
        return (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', maxWidth: '200px' }}>
            {coApps.map((ca, idx) => (
              <span
                key={idx}
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  background: 'rgba(79, 70, 229, 0.08)',
                  color: '#4f46e5',
                  border: '1px solid rgba(79, 70, 229, 0.2)',
                  fontWeight: 500,
                }}
                title={`PAN: ${ca.pan_number || 'N/A'} | Rel: ${ca.relationship || 'N/A'}`}
              >
                {ca.co_applicant_name} ({ca.relationship || 'Co-Owner'})
              </span>
            ))}
          </div>
        );
      },
    },
    {
      header: 'Status',
      accessor: (row: ProjectCustomer) => {
        let variant: 'success' | 'warning' | 'danger' | 'info' = 'success';
        if (row.status === 'transferred') variant = 'warning';
        if (row.status === 'cancelled') variant = 'danger';
        return <Badge variant={variant}>{row.status.toUpperCase()}</Badge>;
      },
    },
    {
      header: 'Actions',
      accessor: (row: ProjectCustomer) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          {/* Milestones Button */}
          <button
            onClick={() => openMilestonesModal(row)}
            style={{
              padding: '0.35rem 0.6rem',
              borderRadius: '4px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              fontSize: '0.75rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              cursor: 'pointer',
            }}
            title="View Construction Milestones"
          >
            <Calendar size={13} color="#4f46e5" />
            <span>Milestones</span>
          </button>

          {/* Statement Button */}
          <button
            onClick={() => openStatementModal(row)}
            style={{
              padding: '0.35rem 0.6rem',
              borderRadius: '4px',
              border: '1px solid #10b981',
              background: 'rgba(16, 185, 129, 0.08)',
              color: '#059669',
              fontSize: '0.75rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              cursor: 'pointer',
            }}
            title="Customer Statement of Account & Ledger"
          >
            <FileText size={13} color="#059669" />
            <span>Statement</span>
          </button>

          {/* Add Co-Applicant Button */}
          <button
            onClick={() => {
              setSelectedAllotment(row);
              setIsCoAppModalOpen(true);
            }}
            style={{
              padding: '0.35rem 0.5rem',
              borderRadius: '4px',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-card)',
              color: 'var(--text-secondary)',
              fontSize: '0.75rem',
              cursor: 'pointer',
            }}
            title="Add Co-Applicant"
          >
            <UserPlus size={13} />
          </button>

          {/* Transfer Allotment Button */}
          {row.status === 'active' && (
            <button
              onClick={() => {
                setSelectedAllotment(row);
                setIsTransferModalOpen(true);
              }}
              style={{
                padding: '0.35rem 0.5rem',
                borderRadius: '4px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-card)',
                color: 'var(--text-secondary)',
                fontSize: '0.75rem',
                cursor: 'pointer',
              }}
              title="Transfer Unit to Another Customer"
            >
              <ArrowRightLeft size={13} />
            </button>
          )}

          {/* Delete Button */}
          <button
            onClick={() => setAllotmentToDelete(row)}
            style={{
              padding: '0.35rem 0.5rem',
              borderRadius: '4px',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              background: 'rgba(239, 68, 68, 0.05)',
              color: '#dc2626',
              fontSize: '0.75rem',
              cursor: 'pointer',
            }}
            title="Delete Allotment"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* ── Top Summary Ribbon ──────────────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1rem',
      }}>
        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          padding: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.9rem',
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '8px',
            background: 'rgba(79, 70, 229, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#4f46e5',
          }}>
            <Building2 size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Allotted Units
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {totalUnits}
            </div>
          </div>
        </div>

        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          padding: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.9rem',
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '8px',
            background: 'rgba(16, 185, 129, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#10b981',
          }}>
            <FileText size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Total Agreement Value (AV)
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              ₹{totalAgreementVal.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <div style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '8px',
          padding: '1rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.9rem',
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '8px',
            background: 'rgba(245, 158, 11, 0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#f59e0b',
          }}>
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
              Allocated Area
            </div>
            <div style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              {totalAreaSqft.toLocaleString('en-IN')} <span style={{ fontSize: '0.85rem', fontWeight: 400 }}>sq.ft</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Table Action Header ─────────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem',
      }}>
        <div>
          <h2 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            Customer Unit Allotments & Milestones
          </h2>
          <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0.15rem 0 0 0' }}>
            Manage unit bookings, agreement values, co-applicants, demand milestones, and statements of account.
          </p>
        </div>

        <Button
          variant="primary"
          onClick={() => setIsAllotModalOpen(true)}
          style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
        >
          <Plus size={16} />
          <span>Allot Unit / Customer</span>
        </Button>
      </div>

      {/* ── Allotments DataTable ────────────────────────────────────────────── */}
      <div style={{ background: 'var(--bg-card)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
        {loading ? (
          <div style={{ padding: '3rem', display: 'flex', justifyContent: 'center' }}>
            <LoadingSpinner />
          </div>
        ) : allotments.length === 0 ? (
          <div style={{ padding: '3.5rem 1rem', textAlign: 'center' }}>
            <Building2 size={40} style={{ color: 'var(--text-tertiary)', margin: '0 auto 0.75rem auto' }} />
            <div style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)' }}>
              No Unit Allotments Yet
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: '420px', margin: '0.4rem auto 1.25rem auto' }}>
              Assign apartments, plots, or commercial units in this project to customers to track construction-linked billing milestones and statement of account.
            </p>
            <Button variant="primary" onClick={() => setIsAllotModalOpen(true)}>
              + Allot First Unit
            </Button>
          </div>
        ) : (
          <DataTable
            columns={columns}
            data={allotments}
            keyField="id"
          />
        )}
      </div>

      {/* ── Modal: Allot Unit to Customer ──────────────────────────────────── */}
      <Modal
        isOpen={isAllotModalOpen}
        onClose={() => setIsAllotModalOpen(false)}
        title="Allot Project Unit to Customer"
      >
        <form onSubmit={handleCreateAllotment} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
              Select Customer <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <SearchableSelect
              options={customerSelectOptions}
              value={allotForm.customer_id}
              onChange={(val) => setAllotForm({ ...allotForm, customer_id: String(val) })}
              placeholder="Search customer by name or code..."
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Unit / Flat No. <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="text"
                value={allotForm.unit_number}
                onChange={(e) => setAllotForm({ ...allotForm, unit_number: e.target.value })}
                placeholder="e.g. 703, Villa 12, Office A"
                required
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Allocated Area (Sq. Ft.)
              </label>
              <input
                type="number"
                step="any"
                value={allotForm.allocated_area_sqft}
                onChange={(e) => setAllotForm({ ...allotForm, allocated_area_sqft: e.target.value })}
                placeholder="e.g. 1250"
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Agreement Value (AV in ₹) <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <input
                type="number"
                step="any"
                value={allotForm.agreement_value}
                onChange={(e) => setAllotForm({ ...allotForm, agreement_value: e.target.value })}
                placeholder="e.g. 9854007"
                required
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Ownership Percentage (%)
              </label>
              <input
                type="number"
                min="1"
                max="100"
                value={allotForm.ownership_percentage}
                onChange={(e) => setAllotForm({ ...allotForm, ownership_percentage: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>
          </div>

          <div style={{
            background: 'var(--bg-secondary)',
            padding: '0.75rem 1rem',
            borderRadius: '6px',
            border: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.5rem',
          }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.83rem', color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={allotForm.is_primary_billing_contact}
                onChange={(e) => setAllotForm({ ...allotForm, is_primary_billing_contact: e.target.checked })}
              />
              <span>Set as primary billing contact for demand notes</span>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.83rem', color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={allotForm.auto_generate_milestones}
                onChange={(e) => setAllotForm({ ...allotForm, auto_generate_milestones: e.target.checked })}
              />
              <span style={{ fontWeight: 600, color: '#4f46e5' }}>
                Auto-generate standard construction-linked payment milestones (Booking 10%, Plinth 15%, Slabs 50%, Finishing 20%, Possession 5%)
              </span>
            </label>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setIsAllotModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Allotting...' : 'Confirm Allotment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Add Co-Applicant ────────────────────────────────────────── */}
      <Modal
        isOpen={isCoAppModalOpen}
        onClose={() => setIsCoAppModalOpen(false)}
        title={`Add Co-Applicant — Unit ${selectedAllotment?.unit_number || ''}`}
      >
        <form onSubmit={handleAddCoApplicant} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
              Co-Applicant Full Name <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              value={coAppForm.co_applicant_name}
              onChange={(e) => setCoAppForm({ ...coAppForm, co_applicant_name: e.target.value })}
              placeholder="e.g. Mrs. Sunita Suraj Kakade"
              required
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Relationship
              </label>
              <input
                type="text"
                value={coAppForm.relationship}
                onChange={(e) => setCoAppForm({ ...coAppForm, relationship: e.target.value })}
                placeholder="Spouse / Co-Owner / Son / Partner"
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Contact Number
              </label>
              <input
                type="text"
                value={coAppForm.contact_number}
                onChange={(e) => setCoAppForm({ ...coAppForm, contact_number: e.target.value })}
                placeholder="+91 9876543210"
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                PAN Number
              </label>
              <input
                type="text"
                value={coAppForm.pan_number}
                onChange={(e) => setCoAppForm({ ...coAppForm, pan_number: e.target.value.toUpperCase() })}
                placeholder="ABCDE1234F"
                maxLength={10}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                Aadhar Number
              </label>
              <input
                type="text"
                value={coAppForm.aadhar_number}
                onChange={(e) => setCoAppForm({ ...coAppForm, aadhar_number: e.target.value })}
                placeholder="12-digit UID"
                maxLength={12}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '0.85rem',
                }}
              />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
              Email Address
            </label>
            <input
              type="email"
              value={coAppForm.email}
              onChange={(e) => setCoAppForm({ ...coAppForm, email: e.target.value })}
              placeholder="coapplicant@example.com"
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setIsCoAppModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Add Co-Applicant'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Modal: Transfer Allotment ──────────────────────────────────────── */}
      <Modal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        title={`Transfer Unit ${selectedAllotment?.unit_number || ''} to Another Customer`}
      >
        <form onSubmit={handleTransferAllotment} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{
            background: 'var(--bg-secondary)',
            padding: '0.85rem',
            borderRadius: '6px',
            border: '1px solid var(--border-color)',
            fontSize: '0.82rem',
            lineHeight: 1.5,
          }}>
            <div><strong>Current Customer:</strong> {selectedAllotment?.customer_name} ({selectedAllotment?.customer_code})</div>
            <div><strong>Unit No:</strong> {selectedAllotment?.unit_number} | <strong>AV:</strong> ₹{Number(selectedAllotment?.agreement_value || 0).toLocaleString('en-IN')}</div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
              New Transferee Customer <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <SearchableSelect
              options={customerSelectOptions.filter(o => String(o.value) !== String(selectedAllotment?.customer_id))}
              value={transferForm.new_customer_id}
              onChange={(val) => setTransferForm({ ...transferForm, new_customer_id: String(val) })}
              placeholder="Search transferee customer..."
              required
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
              Transfer Reason & Legal Reference <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <textarea
              rows={3}
              value={transferForm.transfer_reason}
              onChange={(e) => setTransferForm({ ...transferForm, transfer_reason: e.target.value })}
              placeholder="e.g. Resale assignment deed registered on DD/MM/YYYY, NOC issued by builder..."
              required
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
                resize: 'vertical',
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setIsTransferModalOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Transferring...' : 'Execute Transfer'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* ── Modal / Drawer: Construction Milestones ───────────────────────── */}
      <Modal
        isOpen={isMilestonesModalOpen}
        onClose={() => setIsMilestonesModalOpen(false)}
        title={`Payment Milestones — Unit ${selectedAllotment?.unit_number} (${selectedAllotment?.customer_name})`}
        size="xl"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-secondary)',
            padding: '0.75rem 1rem',
            borderRadius: '6px',
            border: '1px solid var(--border-color)',
          }}>
            <div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Agreement Value</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                ₹{Number(selectedAllotment?.agreement_value || 0).toLocaleString('en-IN')}
              </div>
            </div>

            {milestones.length === 0 && !loadingMilestones && (
              <Button
                variant="primary"
                onClick={handleGenerateMilestones}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}
              >
                <Plus size={14} />
                <span>Generate Standard 10-Milestone Schedule</span>
              </Button>
            )}
          </div>

          {loadingMilestones ? (
            <div style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}>
              <LoadingSpinner />
            </div>
          ) : milestones.length === 0 ? (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center', border: '1px dashed var(--border-color)', borderRadius: '6px' }}>
              <AlertCircle size={32} style={{ color: 'var(--text-tertiary)', margin: '0 auto 0.5rem auto' }} />
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>No Payment Milestones Configured</div>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', maxWidth: '400px', margin: '0.25rem auto 1rem auto' }}>
                Generate the standard construction-linked milestone schedule based on this unit's agreement value.
              </p>
              <Button variant="primary" onClick={handleGenerateMilestones}>
                Generate Standard Milestones
              </Button>
            </div>
          ) : (
            <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                    <th style={{ padding: '0.6rem 0.75rem' }}>#</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Milestone Name</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>%</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Base (AV)</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>GST ({milestones[0]?.gst_rate_percent || 8}%)</th>
                    <th style={{ padding: '0.6rem 0.75rem', textAlign: 'right' }}>Total Demanded</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Due Date</th>
                    <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {milestones.map((m, idx) => {
                    let badgeVariant: 'success' | 'warning' | 'info' | 'neutral' = 'neutral';
                    if (m.billing_status === 'paid') badgeVariant = 'success';
                    else if (m.billing_status === 'billed') badgeVariant = 'info';
                    else if (m.billing_status === 'ready_to_bill') badgeVariant = 'warning';

                    return (
                      <tr key={m.schedule_id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>{idx + 1}</td>
                        <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                          {m.milestone_name}
                        </td>
                        <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>
                          {m.milestone_percentage}%
                        </td>
                        <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 500 }}>
                          ₹{Number(m.base_milestone_amount).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                          ₹{Number(m.gst_amount).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>
                          ₹{Number(m.total_demanded_amount).toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '0.55rem 0.75rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                          {m.due_date ? new Date(m.due_date).toLocaleDateString('en-IN') : 'On Call'}
                        </td>
                        <td style={{ padding: '0.55rem 0.75rem' }}>
                          <Badge variant={badgeVariant}>{m.billing_status.toUpperCase()}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setIsMilestonesModalOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── Modal: Statement of Account & Ledger ───────────────────────────── */}
      <Modal
        isOpen={isStatementModalOpen}
        onClose={() => setIsStatementModalOpen(false)}
        title={`Customer Statement of Account — Unit ${selectedAllotment?.unit_number} (${selectedAllotment?.customer_name})`}
        size="2xl"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {loadingStatement ? (
            <div style={{ padding: '3rem', display: 'flex', justifyContent: 'center' }}>
              <LoadingSpinner />
            </div>
          ) : !statementData ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              No statement data found.
            </div>
          ) : (
            <>
              {/* Summary KPIs */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
                gap: '0.75rem',
              }}>
                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Agreement Value</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    ₹{Number(statementData.summary.total_agreement_value).toLocaleString('en-IN')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Total Billed / Demanded</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#4f46e5' }}>
                    ₹{Number(statementData.summary.total_billed).toLocaleString('en-IN')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Realised Towards AV</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#059669' }}>
                    ₹{Number(statementData.summary.total_towards_av_received).toLocaleString('en-IN')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>GST Paid (5%/8%/12%)</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#059669' }}>
                    ₹{Number(statementData.summary.total_towards_gst_received).toLocaleString('en-IN')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>TDS 194-IA Credits</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#d97706' }}>
                    ₹{Number(statementData.summary.total_tds_credit_received).toLocaleString('en-IN')}
                  </div>
                </div>

                <div style={{ background: 'var(--bg-secondary)', padding: '0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Outstanding Balance</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: Number(statementData.summary.balance_outstanding) > 0 ? '#dc2626' : '#059669' }}>
                    ₹{Number(statementData.summary.balance_outstanding).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {/* Invoices Demanded Table */}
              <div>
                <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                  Demand Tax Invoices (ODN)
                </h4>
                {statementData.invoices.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.5rem 0' }}>No demand invoices issued yet.</div>
                ) : (
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Invoice / ODN No.</th>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Date</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Subtotal</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>GST Tax</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Total Demanded</th>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statementData.invoices.map((inv: any) => (
                          <tr key={inv.invoice_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '0.5rem 0.65rem', fontWeight: 600, color: 'var(--text-primary)' }}>{inv.invoice_number}</td>
                            <td style={{ padding: '0.5rem 0.65rem', color: 'var(--text-secondary)' }}>{new Date(inv.invoice_date).toLocaleDateString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>₹{Number(inv.subtotal_amount).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', color: 'var(--text-secondary)' }}>₹{Number(inv.tax_amount).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary)' }}>₹{Number(inv.total_amount).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem' }}><Badge variant={inv.status === 'paid' ? 'success' : 'info'}>{inv.status.toUpperCase()}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Receipts Realised Table */}
              <div>
                <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: '0.5rem', color: 'var(--text-primary)' }}>
                  Receipt Vouchers & Realised Payments
                </h4>
                {statementData.receipts.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.5rem 0' }}>No customer payments realised yet.</div>
                ) : (
                  <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Receipt Voucher</th>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Date</th>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Mode & Reference</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Towards AV</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Towards GST</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Total Received</th>
                          <th style={{ padding: '0.5rem 0.65rem' }}>Clearance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {statementData.receipts.map((r: any) => (
                          <tr key={r.receipt_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '0.5rem 0.65rem', fontWeight: 600, color: 'var(--text-primary)' }}>{r.receipt_number}</td>
                            <td style={{ padding: '0.5rem 0.65rem', color: 'var(--text-secondary)' }}>{new Date(r.receipt_date).toLocaleDateString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem' }}>
                              <span style={{ fontWeight: 500 }}>{r.payment_mode?.toUpperCase()}</span>
                              {r.instrument_reference && <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'block' }}>Ref: {r.instrument_reference}</span>}
                            </td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', color: '#059669', fontWeight: 600 }}>₹{Number(r.amount_towards_av).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', color: '#059669' }}>₹{Number(r.amount_towards_gst).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', fontWeight: 700, color: '#059669' }}>₹{Number(r.total_amount_received).toLocaleString('en-IN')}</td>
                            <td style={{ padding: '0.5rem 0.65rem' }}><Badge variant="success">{r.clearance_status?.toUpperCase() || 'REALISED'}</Badge></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Action Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                <Button
                  variant="primary"
                  onClick={handleDownloadStatementPdf}
                  disabled={isDownloadingPdf}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                >
                  <Download size={15} />
                  <span>{isDownloadingPdf ? 'Generating PDF...' : 'Download Statement PDF'}</span>
                </Button>

                <Button variant="secondary" onClick={() => setIsStatementModalOpen(false)}>
                  Close
                </Button>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* ── Confirm Delete Modal ───────────────────────────────────────────── */}
      <ConfirmDeleteModal
        isOpen={!!allotmentToDelete}
        onClose={() => setAllotmentToDelete(null)}
        onConfirm={handleDeleteAllotment}
        title="Delete Unit Allotment"
        recordName={`Unit ${allotmentToDelete?.unit_number || ''} (${allotmentToDelete?.customer_name || ''})`}
        isLoading={isSubmitting}
      />
    </div>
  );
};
