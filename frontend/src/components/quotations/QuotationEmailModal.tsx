import React, { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { apiRequest } from '../../services/api';
import { showSuccess, showError } from '../../utils/toast';
import { Mail, Send, Paperclip, CheckCircle2, ShieldCheck, AlertCircle } from 'lucide-react';

interface QuotationEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  quotation: any;
  onSuccess?: () => void;
}

export const QuotationEmailModal: React.FC<QuotationEmailModalProps> = ({
  isOpen,
  onClose,
  quotation,
  onSuccess,
}) => {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [ccEmails, setCcEmails] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    if (quotation) {
      const defaultTo = quotation.billing_email || quotation.customer_email || '';
      const defaultCc = quotation.cc_recipients || quotation.additional_recipients || '';
      const code = quotation.quotation_code || `Q-${quotation.id || quotation.quotation_id}`;
      const proj = quotation.project_name || 'Project Proposal';

      setRecipientEmail(defaultTo);
      setCcEmails(defaultCc);
      setSubject(`Official Approved Quotation #${code} - ${proj}`);
      setMessage(
        `Dear ${quotation.customer_name || 'Client'},\n\nPlease review the attached official quotation proposal for ${proj}. Kindly let us know if you have any questions.`
      );
    }
  }, [quotation]);

  if (!quotation) return null;

  const curSym = quotation.currency_symbol || quotation.currency_code || '₹';
  const subtotal = Number(quotation.subtotal || quotation.total_amount || 0);
  const discount = Number(quotation.discount_amount || 0);
  const tax = Number(quotation.tax_amount || 0);
  const grandTotal = Number(quotation.grand_total || quotation.final_amount || subtotal - discount + tax);

  const fmt = (v: number) =>
    `${curSym} ${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail || !recipientEmail.includes('@')) {
      showError('Please enter a valid recipient email address');
      return;
    }

    setIsSending(true);
    try {
      const quotationId = quotation.id || quotation.quotation_id;
      const res = await apiRequest<any>(`/quotations/${quotationId}/send-email`, {
        method: 'POST',
        body: JSON.stringify({
          recipient_email: recipientEmail,
          cc_emails: ccEmails || undefined,
          subject,
          message,
        }),
      });

      if (res.success) {
        showSuccess(res.message || 'Quotation dispatched successfully by email!');
        if (onSuccess) onSuccess();
        onClose();
      } else {
        showError(res.message || 'Failed to dispatch quotation email');
      }
    } catch (err: any) {
      showError(err.message || 'Network error sending quotation email');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Dispatch Approved Quotation by Email" size="lg">
      <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        
        {/* Approved Quotation Financial Summary Badge */}
        <div
          style={{
            background: 'var(--bg-primary)',
            border: '1px solid var(--border-color)',
            borderRadius: '10px',
            padding: '1.1rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.4rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1e40af', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldCheck size={16} /> Approved Quotation Amount (Client Visible)
            </span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Quotation Ref: <strong>{quotation.quotation_code}</strong>
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem', fontSize: '0.82rem' }}>
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.74rem' }}>Subtotal:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{fmt(subtotal)}</strong>
            </div>
            {discount > 0 && (
              <div>
                <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.74rem' }}>Discount:</span>
                <strong style={{ color: '#16a34a' }}>- {fmt(discount)}</strong>
              </div>
            )}
            <div>
              <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.74rem' }}>Statutory Taxes:</span>
              <strong style={{ color: 'var(--text-primary)' }}>{fmt(tax)}</strong>
            </div>
            <div style={{ background: 'rgba(37, 99, 235, 0.08)', padding: '0.35rem 0.6rem', borderRadius: '6px' }}>
              <span style={{ color: '#1d4ed8', display: 'block', fontSize: '0.74rem', fontWeight: 600 }}>Grand Total:</span>
              <strong style={{ color: '#1e40af', fontSize: '0.92rem' }}>{fmt(grandTotal)}</strong>
            </div>
          </div>
        </div>

        {/* Recipient Email */}
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            Customer Recipient Email *
          </label>
          <input
            type="email"
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            required
            placeholder="client@example.com"
            className="form-input"
            style={{ width: '100%', padding: '0.55rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* CC Emails */}
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            CC Recipients (Comma-separated)
          </label>
          <input
            type="text"
            value={ccEmails}
            onChange={(e) => setCcEmails(e.target.value)}
            placeholder="accounts@client.com, pm@client.com"
            className="form-input"
            style={{ width: '100%', padding: '0.55rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* Subject */}
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            Email Subject *
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
            className="form-input"
            style={{ width: '100%', padding: '0.55rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* Message */}
        <div>
          <label style={{ fontSize: '0.8rem', color: 'var(--text-primary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            Message to Client
          </label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            className="form-input"
            style={{ width: '100%', padding: '0.55rem 0.75rem', fontSize: '0.85rem', resize: 'vertical' }}
          />
        </div>

        {/* Attachment Pill */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.6rem 0.85rem', background: 'var(--bg-primary)', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}>
          <Paperclip size={16} color="#64748b" />
          <span style={{ color: 'var(--text-secondary)' }}>Automated Attachment:</span>
          <span style={{ fontWeight: 600, color: '#1e40af', background: 'rgba(30, 64, 175, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
            Quotation-{quotation.quotation_code || 'Doc'}.pdf
          </span>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSending}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSending} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: '#2563eb' }}>
            <Send size={15} /> {isSending ? 'Sending...' : 'Send Quotation Email'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
