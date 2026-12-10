import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/api';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { showSuccess, showError } from '../../../utils/toast';
import { CheckCircle2, Sliders, Plus, Trash2, UserPlus, DollarSign, Users } from 'lucide-react';
import { Modal } from '../../common/Modal';

interface WorkspaceSlabsTabProps {
  projectId: number;
  quotationId?: number;
  currencySymbol?: string;
  onRefreshParent: () => void;
  onSelectTab: (tab: string) => void;
}

export const WorkspaceSlabsTab: React.FC<WorkspaceSlabsTabProps> = ({
  projectId,
  quotationId,
  currencySymbol = 'AED',
  onRefreshParent,
  onSelectTab,
}) => {
  const [customers, setCustomers] = useState<any[]>([]);
  const [masterCustomers, setMasterCustomers] = useState<any[]>([]);
  const [masterVendors, setMasterVendors] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [slabData, setSlabData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Edit Customer Slabs Modal (100% total)
  const [showEditModal, setShowEditModal] = useState(false);
  const [draftSlabs, setDraftSlabs] = useState<Array<{ slab_name: string; percentage: number; trigger_type: string }>>([]);

  // Add Customer / Vendor-as-Customer with Mandatory Catch-Up Modal
  const [showAddCustModal, setShowAddCustModal] = useState(false);
  const [custForm, setCustForm] = useState({
    source_type: 'customer' as 'customer' | 'vendor',
    customer_id: '',
    vendor_id: '',
    party_role: 'customer' as 'customer' | 'builder' | 'contractor' | 'vendor_customer',
    agreement_value: '',
    unit_number: '',
    catchup_mode: 'immediate_lump_sum' as 'immediate_lump_sum' | 'scheduled_installments',
  });

  // Add Customer Extra Payment with Mandatory Reason & Distribution Modal
  const [showExtraModal, setShowExtraModal] = useState(false);
  const [extraForm, setExtraForm] = useState({
    extra_reason: '',
    amount: '',
    split_mode: 'agreement_ratio' as 'agreement_ratio' | 'equal',
    selected_customer_ids: [] as number[],
  });

  const fmt = (v: any) =>
    `${currencySymbol} ${Number(v || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const loadAll = async () => {
    setLoading(true);
    try {
      const qs = selectedCustomerId ? `?customer_id=${selectedCustomerId}` : '';
      const slabsEndpoint = quotationId
        ? `/quotations/${quotationId}/slabs/status${qs}`
        : `/projects/${projectId}/customer-slabs${qs}`;
      const [slabRes, custRes, allCustRes, allVendRes] = await Promise.all([
        apiRequest<any>(slabsEndpoint),
        apiRequest<any[]>(`/projects/${projectId}/customer-slabs/customers`).catch(() => ({ success: false, data: [] })),
        apiRequest<any[]>('/customers').catch(() => ({ success: false, data: [] })),
        apiRequest<any[]>('/vendors').catch(() => ({ success: false, data: [] })),
      ]);

      if (slabRes.success && slabRes.data) setSlabData(slabRes.data);
      if (custRes.success && Array.isArray(custRes.data)) setCustomers(custRes.data);

      const projCountryId = slabRes.data?.project_country_id;
      if (allCustRes.success && Array.isArray(allCustRes.data)) {
        const filtered = projCountryId
          ? allCustRes.data.filter((c: any) => !c.country_id || Number(c.country_id) === Number(projCountryId))
          : allCustRes.data;
        setMasterCustomers(filtered);
      }
      if (allVendRes.success && Array.isArray(allVendRes.data)) {
        setMasterVendors(allVendRes.data);
      }
    } catch {
      showError('Failed to load customer payment terms');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [projectId, selectedCustomerId]);

  const slabs = slabData?.slabs || [];
  const metrics = slabData?.metrics || { reported_percent: 0, certified_percent: 0 };
  const hasBilledSlabs = slabs.some((s: any) => Boolean(s.demand || s.invoice || s.is_invoiced));
  const draftTotalPct = Number(draftSlabs.reduce((s, x) => s + Number(x.percentage || 0), 0).toFixed(2));
  const completedTermsPct = Number(
    slabs
      .filter((s: any) => s.is_eligible || s.computed_status === 'Demanded' || s.computed_status === 'Invoiced' || s.computed_status === 'Paid')
      .reduce((acc: number, s: any) => acc + Number(s.percentage || 0), 0)
      .toFixed(2)
  );
  const previewCatchupAmt = custForm.agreement_value
    ? (Number(custForm.agreement_value) * completedTermsPct) / 100
    : 0;

  const openEditSlabs = () => {
    if (slabs.length > 0) {
      setDraftSlabs(
        slabs.map((s: any) => ({
          slab_name: s.slab_name || '',
          percentage: Number(s.percentage || 0),
          trigger_type: s.trigger_type || 'completion_percent',
        }))
      );
    } else {
      setDraftSlabs([
        { slab_name: 'Booking / Stage 1 (30%)', percentage: 30, trigger_type: 'completion_percent' },
        { slab_name: 'Stage 2 (20%)', percentage: 20, trigger_type: 'completion_percent' },
        { slab_name: 'Stage 3 (20%)', percentage: 20, trigger_type: 'completion_percent' },
        { slab_name: 'Stage 4 (20%)', percentage: 20, trigger_type: 'completion_percent' },
        { slab_name: 'Handover / Final (10%)', percentage: 10, trigger_type: 'completion_percent' },
      ]);
    }
    setShowEditModal(true);
  };

  const handleSaveSlabs = async () => {
    if (Math.abs(draftTotalPct - 100) > 0.01) {
      showError(`Customer payment terms must total exactly 100% (currently ${draftTotalPct}%)`);
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/customer-slabs`, {
        method: 'PUT',
        body: JSON.stringify({ slabs: draftSlabs }),
      });
      if (res.success) {
        showSuccess('Customer project payment terms saved (100%)');
        setShowEditModal(false);
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to save customer slabs');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleRaiseDemand = async (slabId: number, withoutSurvey = false) => {
    setBusy(true);
    try {
      const res = await apiRequest(`/projects/${projectId}/customer-slabs/demand`, {
        method: 'POST',
        body: JSON.stringify({
          slab_id: slabId,
          customer_id: selectedCustomerId ? Number(selectedCustomerId) : undefined,
          without_survey: withoutSurvey,
        }),
      });
      if (res.success) {
        showSuccess('Customer demand raised for payment term');
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to raise demand');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (custForm.source_type === 'customer' && !custForm.customer_id) return showError('Select a customer');
    if (custForm.source_type === 'vendor' && !custForm.vendor_id) return showError('Select a vendor / contractor');
    if (Number(custForm.agreement_value || 0) <= 0) return showError('Agreement value must be greater than 0');

    setBusy(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/customer-slabs/customers`, {
        method: 'POST',
        body: JSON.stringify({
          customer_id: custForm.source_type === 'customer' ? Number(custForm.customer_id) : undefined,
          vendor_id: custForm.source_type === 'vendor' ? Number(custForm.vendor_id) : undefined,
          party_role: custForm.source_type === 'vendor' ? 'vendor_customer' : custForm.party_role,
          agreement_value: Number(custForm.agreement_value),
          unit_number: custForm.unit_number || undefined,
          catchup_mode: custForm.catchup_mode,
        }),
      });
      if (res.success) {
        const cu = res.data?.completed_catchup_amount || 0;
        showSuccess(cu > 0 ? `Customer added! Mandatory Catch-Up: ${fmt(cu)}` : 'Customer added to project');
        setShowAddCustModal(false);
        setCustForm({ source_type: 'customer', customer_id: '', vendor_id: '', party_role: 'customer', agreement_value: '', unit_number: '', catchup_mode: 'immediate_lump_sum' });
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to add customer');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreateExtraPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraForm.extra_reason.trim()) return showError('Reason is mandatory');
    if (Number(extraForm.amount || 0) <= 0) return showError('Amount must be greater than 0');
    setBusy(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/customer-extra-payment`, {
        method: 'POST',
        body: JSON.stringify({
          extra_reason: extraForm.extra_reason.trim(),
          amount: Number(extraForm.amount),
          split_mode: extraForm.split_mode,
          customer_ids: extraForm.selected_customer_ids.length > 0 ? extraForm.selected_customer_ids : undefined,
        }),
      });
      if (res.success) {
        showSuccess(`Created ${res.data?.created_count || 1} customer extra payment demand(s)`);
        setShowExtraModal(false);
        setExtraForm({ extra_reason: '', amount: '', split_mode: 'agreement_ratio', selected_customer_ids: [] });
        await loadAll();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to create extra payment');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Header & Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', background: 'var(--bg-card)', padding: '0.9rem 1rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#4f46e5', textTransform: 'uppercase' }}>Customer-Side Payment Terms (100%)</div>
            <div style={{ fontSize: '0.82rem', display: 'flex', gap: '0.85rem', marginTop: '0.2rem' }}>
              <span>Base Value: <strong>{fmt(slabData?.base_total || 0)}</strong></span>
              <span>Vendor Reported: <strong>{metrics.reported_percent}%</strong></span>
              <span style={{ color: '#4f46e5' }}>Certified Survey: <strong>{metrics.certified_percent}%</strong></span>
            </div>
          </div>
          {customers.length > 0 && (
            <select className="form-input" value={selectedCustomerId} onChange={(e) => setSelectedCustomerId(e.target.value)} style={{ width: '250px' }}>
              <option value="">All / Project Level ({customers.length} Customers)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.customer_id}>{c.customer_name} {c.unit_number ? `(${c.unit_number})` : ''} — {fmt(c.agreement_value)}</option>
              ))}
            </select>
          )}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => setShowAddCustModal(true)} disabled={busy}>
            <UserPlus size={14} /> Add Customer / Vendor
          </Button>
          <Button variant="secondary" onClick={() => setShowExtraModal(true)} disabled={busy}>
            <DollarSign size={14} /> Extra Customer Payment
          </Button>
          <Button
            variant="primary"
            onClick={openEditSlabs}
            disabled={busy || hasBilledSlabs}
            title={hasBilledSlabs ? 'Customer terms locked after demands/invoices exist' : 'Configure 100% project payment terms'}
          >
            <Sliders size={14} /> {hasBilledSlabs ? 'Terms Locked (Billed)' : 'Configure Terms (100%)'}
          </Button>
        </div>
      </div>

      {/* Green Milestone Completion Alert Banner */}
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
              <Button variant="primary" onClick={() => handleRaiseDemand(eligibleSlabs[0].id)} disabled={busy}>
                <CheckCircle2 size={14} /> Raise Next Demand
              </Button>
            </div>
          );
        }
        const reportedReady = slabs.filter((s: any) => !s.demand && !s.invoice && Number(metrics.reported_percent || 0) >= Number(s.cumulative_percent || 0));
        if (reportedReady.length > 0) {
          return (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', padding: '0.8rem 1rem', borderRadius: '10px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid #10b981', fontSize: '0.82rem' }}>
              <CheckCircle2 size={18} color="#059669" style={{ flexShrink: 0 }} />
              <div>
                <strong style={{ color: '#059669' }}>Work Progress Reached {reportedReady.length} Payment Term(s):</strong>{' '}
                Reported work is <strong>{metrics.reported_percent}%</strong> ({reportedReady.map((s: any) => `${s.slab_name} @ ${s.cumulative_percent}%`).join(' • ')}). Verify Site Survey to unlock demand generation.
              </div>
            </div>
          );
        }
        return null;
      })()}

      {/* Customer Payment Terms Table */}
      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading customer payment terms...</div>
      ) : slabs.length === 0 ? (
        <div style={{ padding: '2rem', textAlign: 'center', background: 'var(--bg-card)', borderRadius: '10px', border: '1px dashed var(--border-color)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{ color: 'var(--text-muted)' }}>No customer-side project payment terms configured yet (e.g., 30%, 20%, 20%, 20%, 10%).</div>
          <Button variant="primary" onClick={openEditSlabs}><Sliders size={14} /> Setup Default 100% Customer Terms</Button>
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '10px', background: 'var(--bg-card)' }}>
          <table style={{ width: '100%', minWidth: '880px', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)', background: 'var(--bg-secondary)' }}>
                <th style={{ padding: '0.6rem' }}>#</th>
                <th style={{ padding: '0.6rem' }}>Payment Term / Slab</th>
                <th style={{ padding: '0.6rem', textAlign: 'right' }}>%</th>
                <th style={{ padding: '0.6rem', textAlign: 'right' }}>Cumulative %</th>
                <th style={{ padding: '0.6rem', textAlign: 'right' }}>Customer Amount</th>
                <th style={{ padding: '0.6rem', textAlign: 'right' }}>Paid</th>
                <th style={{ padding: '0.6rem' }}>Status</th>
                <th style={{ padding: '0.6rem' }}>Eligibility Note</th>
                <th style={{ padding: '0.6rem', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {slabs.map((s: any) => {
                const isGreenHighlight = s.is_eligible || (!s.demand && !s.invoice && Number(metrics.reported_percent || 0) >= Number(s.cumulative_percent || 0));
                return (
                <tr
                  key={s.id}
                  style={{
                    borderBottom: '1px solid var(--border-color)',
                    background: s.is_eligible ? 'rgba(16, 185, 129, 0.12)' : isGreenHighlight ? 'rgba(16, 185, 129, 0.06)' : undefined,
                    borderLeft: isGreenHighlight ? '4px solid #10b981' : undefined,
                  }}
                >
                  <td style={{ padding: '0.55rem' }}>{s.index}</td>
                  <td style={{ padding: '0.55rem', fontWeight: 700 }}>
                    {s.slab_name}
                    {s.is_eligible && <span style={{ marginLeft: '0.45rem', padding: '0.1rem 0.45rem', borderRadius: '999px', fontSize: '0.68rem', background: '#10b981', color: '#fff', fontWeight: 700 }}>PAYMENT READY</span>}
                  </td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', color: '#4f46e5', fontWeight: 700 }}>{Number(s.percentage || 0)}%</td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 600 }}>{s.cumulative_percent}%</td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{fmt(s.computed_amount)}</td>
                  <td style={{ padding: '0.55rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmt(s.paid_amount)}</td>
                  <td style={{ padding: '0.55rem' }}>
                    <Badge variant={s.computed_status === 'Paid' || s.computed_status === 'Eligible' ? 'success' : s.computed_status === 'Invoiced' ? 'info' : 'secondary'}>
                      {s.computed_status}
                    </Badge>
                  </td>
                  <td style={{ padding: '0.55rem', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{s.eligibility_reason}</td>
                  <td style={{ padding: '0.55rem', textAlign: 'right' }}>
                    {s.is_eligible ? (
                      <Button variant="primary" onClick={() => handleRaiseDemand(s.id, false)} disabled={busy}>
                        <CheckCircle2 size={13} /> Raise Demand
                      </Button>
                    ) : s.is_eligible_without_survey ? (
                      <Button variant="secondary" onClick={() => handleRaiseDemand(s.id, true)} disabled={busy} title="Generate Demand Receipt using reported work % without waiting for Site Survey">
                        <CheckCircle2 size={13} /> Demand (No Survey)
                      </Button>
                    ) : s.demand || s.invoice ? (
                      <Button variant="secondary" onClick={() => onSelectTab('billing-pipeline')}>
                        Open Invoicing
                      </Button>
                    ) : (
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Locked</span>
                    )}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Multi-Customer & Catch-Up Summary */}
      {customers.length > 0 && (
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
          <div style={{ padding: '0.75rem 1rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={15} color="#4f46e5" />
            <strong style={{ fontSize: '0.88rem' }}>Project Customers &amp; Mandatory Catch-Up Status ({customers.length})</strong>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '0.55rem 0.75rem' }}>Customer / Party</th>
                  <th style={{ padding: '0.55rem 0.6rem' }}>Role / Country</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Agreement Value</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Catch-Up Required</th>
                  <th style={{ padding: '0.55rem 0.6rem' }}>Catch-Up Mode</th>
                  <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Invoiced</th>
                  <th style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>Received</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.55rem 0.75rem', fontWeight: 700 }}>{c.customer_name} {c.unit_number ? `(${c.unit_number})` : ''}</td>
                    <td style={{ padding: '0.55rem 0.6rem', textTransform: 'capitalize' }}>{c.party_role || 'customer'} {c.country_name ? `• ${c.country_name}` : ''}</td>
                    <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>{fmt(c.agreement_value)}</td>
                    <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right', color: Number(c.completed_catchup_amount || 0) > 0 ? '#d97706' : 'var(--text-muted)', fontWeight: 700 }}>
                      {fmt(c.completed_catchup_amount || 0)}
                    </td>
                    <td style={{ padding: '0.55rem 0.6rem' }}>
                      <Badge variant="info">{c.catchup_mode === 'scheduled_installments' ? 'Scheduled' : 'Immediate Lump Sum'}</Badge>
                    </td>
                    <td style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>{fmt(c.invoiced_amount)}</td>
                    <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', color: '#10b981', fontWeight: 700 }}>{fmt(c.received_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Configure Customer Payment Terms Modal */}
      <Modal isOpen={showEditModal} onClose={() => setShowEditModal(false)} title="Configure Customer Project Payment Terms (100%)" size="lg">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Configure customer-side payment terms for this project (e.g., 30%, 20%, 20%, 20%, 10%). Total must equal <strong>100%</strong>.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {draftSlabs.map((row, idx) => (
              <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 170px 36px', gap: '0.5rem', alignItems: 'center' }}>
                <input
                  className="form-input"
                  value={row.slab_name}
                  onChange={(e) => {
                    const next = [...draftSlabs];
                    next[idx] = { ...next[idx], slab_name: e.target.value };
                    setDraftSlabs(next);
                  }}
                />
                <input
                  className="form-input"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={row.percentage}
                  onChange={(e) => {
                    const next = [...draftSlabs];
                    next[idx] = { ...next[idx], percentage: Number(e.target.value) };
                    setDraftSlabs(next);
                  }}
                />
                <select
                  className="form-input"
                  value={row.trigger_type}
                  onChange={(e) => {
                    const next = [...draftSlabs];
                    next[idx] = { ...next[idx], trigger_type: e.target.value };
                    setDraftSlabs(next);
                  }}
                >
                  <option value="completion_percent">Completion %</option>
                  <option value="on_acceptance">On Acceptance</option>
                  <option value="custom_date">Custom Date</option>
                </select>
                <button
                  type="button"
                  onClick={() => setDraftSlabs(draftSlabs.filter((_, i) => i !== idx))}
                  disabled={draftSlabs.length <= 1}
                  style={{ padding: '0.45rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: '#ef4444', cursor: 'pointer' }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)' }}>
            <Button variant="secondary" onClick={() => setDraftSlabs([...draftSlabs, { slab_name: `Stage ${draftSlabs.length + 1}`, percentage: 0, trigger_type: 'completion_percent' }])}>
              <Plus size={14} /> Add Term
            </Button>
            <div style={{ fontSize: '0.88rem', fontWeight: 700, color: Math.abs(draftTotalPct - 100) <= 0.01 ? '#16a34a' : '#dc2626' }}>
              Total: {draftTotalPct}% {Math.abs(draftTotalPct - 100) <= 0.01 ? '✓' : '(Must be 100%)'}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setShowEditModal(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveSlabs} disabled={busy || Math.abs(draftTotalPct - 100) > 0.01}>Save Customer Terms</Button>
          </div>
        </div>
      </Modal>

      {/* Add Customer / Vendor-as-Customer Modal (with Mandatory Catch-Up) */}
      <Modal isOpen={showAddCustModal} onClose={() => setShowAddCustModal(false)} title="Add Customer or Vendor/Builder as Customer" size="md">
        <form onSubmit={handleAddCustomer} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button type="button" variant={custForm.source_type === 'customer' ? 'primary' : 'secondary'} onClick={() => setCustForm({ ...custForm, source_type: 'customer' })}>
              From Customer Master (Country)
            </Button>
            <Button type="button" variant={custForm.source_type === 'vendor' ? 'primary' : 'secondary'} onClick={() => setCustForm({ ...custForm, source_type: 'vendor' })}>
              Add Vendor / Builder / Contractor
            </Button>
          </div>

          {custForm.source_type === 'customer' ? (
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Select Customer *</label>
              <select className="form-input" required value={custForm.customer_id} onChange={(e) => setCustForm({ ...custForm, customer_id: e.target.value })}>
                <option value="">-- Select Customer --</option>
                {masterCustomers.map((c) => (
                  <option key={c.customer_id} value={c.customer_id}>{c.customer_name} ({c.customer_code})</option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Select Vendor / Builder / Contractor *</label>
              <select className="form-input" required value={custForm.vendor_id} onChange={(e) => setCustForm({ ...custForm, vendor_id: e.target.value })}>
                <option value="">-- Select Vendor --</option>
                {masterVendors.map((v) => (
                  <option key={v.vendor_id} value={v.vendor_id}>{v.vendor_name} ({v.vendor_code})</option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Agreement Value ({currencySymbol}) *</label>
              <input className="form-input" type="number" min="0.01" step="0.01" required value={custForm.agreement_value} onChange={(e) => setCustForm({ ...custForm, agreement_value: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Unit / Allocation Ref</label>
              <input className="form-input" placeholder="e.g., Villa A-12" value={custForm.unit_number} onChange={(e) => setCustForm({ ...custForm, unit_number: e.target.value })} />
            </div>
          </div>

          {completedTermsPct > 0 && (
            <div style={{ padding: '0.7rem', borderRadius: '8px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', fontSize: '0.8rem' }}>
              <strong>Mandatory Catch-Up Alert:</strong> {completedTermsPct}% of payment terms are already completed/eligible.
              {previewCatchupAmt > 0 && <span> Compulsory Catch-Up Payable: <strong>{fmt(previewCatchupAmt)}</strong></span>}
              <div style={{ marginTop: '0.45rem' }}>
                <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>How should the builder/contractor collect Catch-Up?</label>
                <select className="form-input" value={custForm.catchup_mode} onChange={(e) => setCustForm({ ...custForm, catchup_mode: e.target.value as any })}>
                  <option value="immediate_lump_sum">Immediate Single Catch-Up Demand ({fmt(previewCatchupAmt)})</option>
                  <option value="scheduled_installments">Scheduled / Custom Installments</option>
                </select>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setShowAddCustModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>Add to Project</Button>
          </div>
        </form>
      </Modal>

      {/* Customer Extra Payment Modal (with Mandatory Reason & Distribution) */}
      <Modal isOpen={showExtraModal} onClose={() => setShowExtraModal(false)} title="Customer Extra Payment (With Mandatory Reason)" size="md">
        <form onSubmit={handleCreateExtraPayment} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Reason for Extra Payment *</label>
            <textarea className="form-input" rows={2} required placeholder="e.g., Additional boundary wall / client upgrade" value={extraForm.extra_reason} onChange={(e) => setExtraForm({ ...extraForm, extra_reason: e.target.value })} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Total Extra Amount ({currencySymbol}) *</label>
              <input className="form-input" type="number" min="0.01" step="0.01" required value={extraForm.amount} onChange={(e) => setExtraForm({ ...extraForm, amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Distribution Across Customers</label>
              <select className="form-input" value={extraForm.split_mode} onChange={(e) => setExtraForm({ ...extraForm, split_mode: e.target.value as any })}>
                <option value="agreement_ratio">By Agreement Ratio</option>
                <option value="equal">Equal Split</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setShowExtraModal(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>Create Extra Payment Demand(s)</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
