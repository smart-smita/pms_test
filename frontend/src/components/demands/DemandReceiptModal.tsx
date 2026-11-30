import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { apiRequest } from '../../services/api';
import { showSuccess, showError } from '../../utils/toast';
import { FileText, Building2, Calculator, DollarSign, CheckCircle2 } from 'lucide-react';

interface DemandReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: number;
  customerId: number;
  quotationId?: number;
  projectName?: string;
  customerName?: string;
  currencySymbol?: string;
  onSuccess: (demand: any) => void;
}

export const DemandReceiptModal: React.FC<DemandReceiptModalProps> = ({
  isOpen,
  onClose,
  projectId,
  customerId,
  quotationId = 1,
  projectName = 'Project',
  customerName = 'Customer',
  currencySymbol = 'INR',
  onSuccess,
}) => {
  const [isMultiCustomer, setIsMultiCustomer] = useState(false);
  const [projectAllocations, setProjectAllocations] = useState<any[]>([]);
  const [selectedAllocationId, setSelectedAllocationId] = useState('');
  const [selectedProjectCustomerId, setSelectedProjectCustomerId] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number>(customerId);
  const [selectedQuotationId, setSelectedQuotationId] = useState<number>(quotationId);
  const [activeCustomerName, setActiveCustomerName] = useState<string>(customerName);

  const [unitNumber, setUnitNumber] = useState('');
  const [floorNumber, setFloorNumber] = useState('');
  const [unitType, setUnitType] = useState('');
  const [carpetArea, setCarpetArea] = useState('');

  // Commercial amounts
  const [basicValue, setBasicValue] = useState('0');
  const [otherCharges, setOtherCharges] = useState('0');
  const [stampDuty, setStampDuty] = useState('0');
  const [registrationFee, setRegistrationFee] = useState('0');
  const [gstTax, setGstTax] = useState('0');
  const [previouslyPaid, setPreviouslyPaid] = useState('0');
  const [nowPayAmount, setNowPayAmount] = useState('0');
  const [remarks, setRemarks] = useState('Milestone Demand Note');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen || !projectId) return;
    setSelectedCustomerId(customerId);
    setSelectedQuotationId(quotationId);
    setActiveCustomerName(customerName);

    apiRequest<any>(`/projects/${projectId}`)
      .then((res) => {
        if (res.success && res.data && res.data.customer_management_type === 'multiple_customers') {
          setIsMultiCustomer(true);
          apiRequest<any[]>(`/projects/${projectId}/allocations`).then((aRes) => {
            if (aRes.success && Array.isArray(aRes.data)) {
              const assigned = aRes.data.filter((a: any) => a.project_customer_id && a.customer_id);
              setProjectAllocations(assigned);
              if (assigned.length > 0) {
                const first = assigned[0];
                setSelectedAllocationId(String(first.id));
                setSelectedProjectCustomerId(String(first.project_customer_id));
                setSelectedCustomerId(Number(first.customer_id));
                if (first.quotation_id) setSelectedQuotationId(Number(first.quotation_id));
                setActiveCustomerName(first.customer_name || customerName);
                setUnitNumber(first.allocation_code || '');
                setUnitType(first.category_label || '');
                setCarpetArea(first.quantity_or_size ? String(first.quantity_or_size) : '');
                if (first.agreed_amount) setBasicValue(String(first.agreed_amount));
              }
            }
          }).catch(() => setProjectAllocations([]));
        } else {
          setIsMultiCustomer(false);
          setProjectAllocations([]);
          setSelectedAllocationId('');
          setSelectedProjectCustomerId('');
        }
      })
      .catch(() => {});
  }, [isOpen, projectId, customerId, quotationId, customerName]);

  // Derived calculations
  const numBasic = parseFloat(basicValue) || 0;
  const numOther = parseFloat(otherCharges) || 0;
  const agreementValue = numBasic + numOther;
  const numStamp = parseFloat(stampDuty) || 0;
  const numReg = parseFloat(registrationFee) || 0;
  const numGst = parseFloat(gstTax) || 0;
  const totalTax = numStamp + numReg + numGst;
  const grandTotal = agreementValue + totalTax;

  const numPrevPaid = parseFloat(previouslyPaid) || 0;
  const numNowPay = parseFloat(nowPayAmount) || 0;
  const pendingBalance = Math.max(0, grandTotal - numPrevPaid - numNowPay);

  const formatCurr = (v: number) =>
    `${currencySymbol} ${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (numNowPay <= 0) {
      showError('Please specify a valid Now Pay Amount for this demand');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest<any>('/demands/receipt', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          customer_id: isMultiCustomer && selectedCustomerId ? selectedCustomerId : customerId,
          quotation_id: isMultiCustomer && selectedQuotationId ? selectedQuotationId : quotationId,
          project_customer_id: isMultiCustomer && selectedProjectCustomerId ? Number(selectedProjectCustomerId) : undefined,
          allocation_id: isMultiCustomer && selectedAllocationId ? Number(selectedAllocationId) : undefined,
          unit_number: unitNumber,
          floor_number: floorNumber,
          unit_type: unitType,
          carpet_area_sqft: parseFloat(carpetArea) || 0,
          basic_value: numBasic,
          other_charges: numOther,
          agreement_value: agreementValue,
          stamp_duty: numStamp,
          registration_fee: numReg,
          gst_tax_amount: numGst,
          total_tax_amount: totalTax,
          grand_total: grandTotal,
          previously_paid_amount: numPrevPaid,
          now_pay_amount: numNowPay,
          pending_balance_amount: pendingBalance,
          remarks,
        }),
      });

      if (res.success && res.data) {
        showSuccess(`Demand Note #${res.data.demand_number} created successfully!`);
        onSuccess(res.data);
        onClose();
      } else {
        showError(res.message || 'Failed to create demand receipt note');
      }
    } catch (err: any) {
      showError(err.message || 'Network error creating demand note');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Option 1: Generate Demand Receipt / Note (Unit Commercial Breakdown)" size="xl">
      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        
        {/* Banner */}
        <div style={{ background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.08) 0%, rgba(59, 130, 246, 0.04) 100%)', border: '1px solid rgba(59, 130, 246, 0.25)', borderRadius: '8px', padding: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Building2 size={18} color="#2563eb" />
              {projectName}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              Customer: <strong>{activeCustomerName}</strong>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 600, background: '#eff6ff', padding: '0.25rem 0.6rem', borderRadius: '6px' }}>
              Format: Commercial & Milestone Demand Note
            </span>
          </div>
          {isMultiCustomer && (
            <div style={{ width: '100%', paddingTop: '0.65rem', borderTop: '1px dashed rgba(59, 130, 246, 0.25)' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-primary)', display: 'block', marginBottom: '0.3rem' }}>
                Select Customer / Allocation Agreement *
              </label>
              <select
                className="form-input"
                style={{ width: '100%', fontSize: '0.84rem' }}
                value={selectedAllocationId}
                onChange={(e) => {
                  const aid = e.target.value;
                  setSelectedAllocationId(aid);
                  const found = projectAllocations.find((a) => String(a.id) === aid);
                  if (found) {
                    setSelectedProjectCustomerId(String(found.project_customer_id || ''));
                    setSelectedCustomerId(Number(found.customer_id));
                    setSelectedQuotationId(Number(found.quotation_id || quotationId || 1));
                    setActiveCustomerName(found.customer_name || customerName);
                    setUnitNumber(found.allocation_code || '');
                    setUnitType(found.category_label || '');
                    setCarpetArea(found.quantity_or_size ? String(found.quantity_or_size) : '');
                    if (found.agreed_amount) setBasicValue(String(found.agreed_amount));
                  }
                }}
              >
                <option value="">-- Select Allocation --</option>
                {projectAllocations.map((a) => (
                  <option key={a.id} value={String(a.id)}>
                    {a.allocation_code} — {a.allocation_name} ({a.customer_name})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* 1. Deliverable / Allocation Specifications */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem', background: 'var(--bg-secondary)' }}>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Building2 size={16} /> Deliverable / Unit Specifications (Optional)
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.85rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Allocation / Ref Code</label>
              <input type="text" value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} className="form-input" placeholder="e.g. A-101 / PKG-1" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Level / Phase</label>
              <input type="text" value={floorNumber} onChange={(e) => setFloorNumber(e.target.value)} className="form-input" placeholder="Optional" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Category / Type</label>
              <input type="text" value={unitType} onChange={(e) => setUnitType(e.target.value)} className="form-input" placeholder="Optional" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Size / Quantity</label>
              <input type="number" step="0.01" value={carpetArea} onChange={(e) => setCarpetArea(e.target.value)} className="form-input" placeholder="Optional" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
          </div>
        </div>

        {/* 2. Commercial Pricing & Tax Breakdown Table */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
          <div style={{ background: '#2563eb', padding: '0.6rem 0.85rem', color: '#fff', fontWeight: 700, fontSize: '0.88rem' }}>
            Commercial Breakdown ({currencySymbol})
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <tbody>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.55rem 0.85rem', color: 'var(--text-secondary)' }}>Basic Value</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right', width: '220px' }}>
                  <input type="number" step="0.01" value={basicValue} onChange={(e) => setBasicValue(e.target.value)} className="form-input" style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem', fontWeight: 600 }} />
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.55rem 0.85rem', color: 'var(--text-secondary)' }}>Common Development, MSEB & Infra Charges</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right' }}>
                  <input type="number" step="0.01" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)} className="form-input" style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem' }} />
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(37, 99, 235, 0.06)' }}>
                <td style={{ padding: '0.55rem 0.85rem', fontWeight: 700, color: '#1e40af' }}>Agreement Value (AV Including Infra & Other Charges)</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right', fontWeight: 700, color: '#1e40af' }}>{formatCurr(agreementValue)}</td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.55rem 0.85rem', color: 'var(--text-secondary)' }}>Stamp Duty</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right' }}>
                  <input type="number" step="0.01" value={stampDuty} onChange={(e) => setStampDuty(e.target.value)} className="form-input" style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem' }} />
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.55rem 0.85rem', color: 'var(--text-secondary)' }}>Registration Charges</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right' }}>
                  <input type="number" step="0.01" value={registrationFee} onChange={(e) => setRegistrationFee(e.target.value)} className="form-input" style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem' }} />
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.55rem 0.85rem', color: 'var(--text-secondary)' }}>GST Amount</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right' }}>
                  <input type="number" step="0.01" value={gstTax} onChange={(e) => setGstTax(e.target.value)} className="form-input" style={{ width: '100%', textAlign: 'right', padding: '0.35rem 0.5rem' }} />
                </td>
              </tr>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'rgba(245, 158, 11, 0.08)' }}>
                <td style={{ padding: '0.55rem 0.85rem', fontWeight: 700, color: '#b45309' }}>Total Tax Amount</td>
                <td style={{ padding: '0.55rem 0.85rem', textAlign: 'right', fontWeight: 700, color: '#b45309' }}>{formatCurr(totalTax)}</td>
              </tr>
              <tr style={{ background: '#1e3a8a', color: '#fff' }}>
                <td style={{ padding: '0.75rem 0.85rem', fontWeight: 800, fontSize: '0.95rem' }}>GRAND TOTAL VALUE</td>
                <td style={{ padding: '0.75rem 0.85rem', textAlign: 'right', fontWeight: 800, fontSize: '1.05rem' }}>{formatCurr(grandTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* 3. Demand Financial Breakdown (Paid / Now Pay / Pending) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
          
          {/* Card 1: Previously Paid */}
          <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '0.85rem', background: '#f8fafc' }}>
            <label style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
              PREVIOUSLY PAID AMOUNT
            </label>
            <input type="number" step="0.01" value={previouslyPaid} onChange={(e) => setPreviouslyPaid(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.45rem', fontSize: '0.95rem', fontWeight: 700, color: '#0f766e' }} />
            <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.3rem' }}>
              Prior receipts & milestone cleared
            </div>
          </div>

          {/* Card 2: NOW PAY AMOUNT (Due this demand) */}
          <div style={{ border: '2px solid #3b82f6', borderRadius: '8px', padding: '0.85rem', background: '#eff6ff' }}>
            <label style={{ fontSize: '0.78rem', color: '#1e40af', fontWeight: 800, display: 'block', marginBottom: '0.35rem' }}>
              NOW PAY AMOUNT (CURRENT DEMAND) *
            </label>
            <input type="number" step="0.01" value={nowPayAmount} onChange={(e) => setNowPayAmount(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.45rem', fontSize: '1.05rem', fontWeight: 800, color: '#1d4ed8' }} />
            <div style={{ fontSize: '0.72rem', color: '#2563eb', marginTop: '0.3rem', fontWeight: 600 }}>
              Amount requested from customer in this note
            </div>
          </div>

          {/* Card 3: Pending Balance */}
          <div style={{ border: '1px solid #fecaca', borderRadius: '8px', padding: '0.85rem', background: '#fef2f2' }}>
            <label style={{ fontSize: '0.75rem', color: '#991b1b', fontWeight: 700, display: 'block', marginBottom: '0.35rem' }}>
              PENDING BALANCE AMOUNT
            </label>
            <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#b91c1c', padding: '0.45rem 0' }}>
              {formatCurr(pendingBalance)}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#991b1b', marginTop: '0.1rem' }}>
              Remaining agreement value to be paid
            </div>
          </div>
        </div>

        {/* Remarks */}
        <div>
          <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>
            Demand Remarks & Payment Milestone Terms
          </label>
          <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="form-input" style={{ width: '100%', padding: '0.5rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
        </div>

        {/* Footer actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
          <Button variant="outline" type="button" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Generating Demand Note...' : 'Generate Demand Note (Option 1)'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

