import React, { useState } from 'react';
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
  currencySymbol = 'AED',
  onSuccess,
}) => {
  const [unitNumber, setUnitNumber] = useState('Unit 902');
  const [floorNumber, setFloorNumber] = useState('9');
  const [unitType, setUnitType] = useState('Office');
  const [carpetArea, setCarpetArea] = useState('1065');

  // Commercial amounts (Pre-filled with 24 Wallstreet commercial reference)
  const [basicValue, setBasicValue] = useState('15442500');
  const [otherCharges, setOtherCharges] = useState('1258850'); // 308850 (Common dev) + 700000 (MSEB) + 250000 (Infra)
  const [stampDuty, setStampDuty] = useState('1169094.50');
  const [registrationFee, setRegistrationFee] = useState('30000');
  const [gstTax, setGstTax] = useState('2004162');
  const [previouslyPaid, setPreviouslyPaid] = useState('5000000');
  const [nowPayAmount, setNowPayAmount] = useState('3340270');
  const [remarks, setRemarks] = useState('Milestone Demand Note for Agreement & Structural Work Stage');
  const [isSubmitting, setIsSubmitting] = useState(false);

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
          customer_id: customerId,
          quotation_id: quotationId,
          unit_number: unitNumber,
          floor_number: floorNumber,
          unit_type: unitType,
          carpet_area_sqft: parseFloat(carpetArea) || 1065,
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
              Customer: <strong>{customerName}</strong>
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: '0.75rem', color: '#2563eb', fontWeight: 600, background: '#eff6ff', padding: '0.25rem 0.6rem', borderRadius: '6px' }}>
              Format: Unit Commercial & Milestone Note
            </span>
          </div>
        </div>

        {/* 1. Unit & Property Details */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem', background: 'var(--bg-secondary)' }}>
          <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--text-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Building2 size={16} /> Unit & Property Specifications
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.85rem' }}>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Unit No.</label>
              <input type="text" value={unitNumber} onChange={(e) => setUnitNumber(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Floor No.</label>
              <input type="text" value={floorNumber} onChange={(e) => setFloorNumber(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Type</label>
              <input type="text" value={unitType} onChange={(e) => setUnitType(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
            <div>
              <label style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.25rem' }}>Carpet Area (Sq.ft)</label>
              <input type="number" step="0.01" value={carpetArea} onChange={(e) => setCarpetArea(e.target.value)} required className="form-input" style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.82rem', borderRadius: '6px', border: '1px solid var(--border-color)' }} />
            </div>
          </div>
        </div>

        {/* 2. Commercial Pricing & Tax Breakdown Table (24 Wallstreet Excel Format) */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', overflow: 'hidden' }}>
          <div style={{ background: '#2563eb', padding: '0.6rem 0.85rem', color: '#fff', fontWeight: 700, fontSize: '0.88rem' }}>
            Unit Commercial Breakdown (INR)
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

