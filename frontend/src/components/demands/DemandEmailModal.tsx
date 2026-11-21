import React, { useState } from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { apiRequest } from '../../services/api';
import { showSuccess, showError } from '../../utils/toast';
import { Mail, Paperclip, Send, CheckCircle2, FileText, Camera } from 'lucide-react';

interface DemandEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  demand: any;
  onSuccess?: () => void;
}

export const DemandEmailModal: React.FC<DemandEmailModalProps> = ({
  isOpen,
  onClose,
  demand,
  onSuccess,
}) => {
  const [recipientEmail, setRecipientEmail] = useState(demand?.billing_email || demand?.customer_email || '');
  const [ccEmails, setCcEmails] = useState(demand?.cc_recipients || '');
  const [subject, setSubject] = useState(
    `Payment Demand Note & Site Progress #${demand?.demand_number || 'DMD'} - ${demand?.project_name || 'Project'}`
  );
  const [message, setMessage] = useState(
    'Please review the attached Payment Demand Note along with the certified photographic site survey report and official customer tax invoice for work completed on site.'
  );

  const [includeDemandNote, setIncludeDemandNote] = useState(true);
  const [includeSurveyReport, setIncludeSurveyReport] = useState(!!demand?.survey_id);
  const [includeInvoice, setIncludeInvoice] = useState(!!demand?.invoice_id);
  const [isSending, setIsSending] = useState(false);

  React.useEffect(() => {
    if (demand) {
      setRecipientEmail(demand.billing_email || demand.customer_email || '');
      setCcEmails(demand.cc_recipients || demand.additional_recipients || '');
      setSubject(`Payment Demand Note & Site Progress #${demand.demand_number || 'DMD'} - ${demand.project_name || 'Project'}`);
      setIncludeSurveyReport(!!demand.survey_id);
      setIncludeInvoice(!!demand.invoice_id);
    }
  }, [demand]);

  if (!demand) return null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recipientEmail) {
      showError('Please provide a valid recipient email address');
      return;
    }

    setIsSending(true);
    try {
      const res = await apiRequest<any>(`/demands/${demand.demand_id}/send-email`, {
        method: 'POST',
        body: JSON.stringify({
          recipient_email: recipientEmail,
          cc_emails: ccEmails || undefined,
          subject,
          message,
          include_demand_note: includeDemandNote,
          include_survey_report: includeSurveyReport,
          include_invoice: includeInvoice,
        }),
      });

      if (res.success) {
        showSuccess(res.message || 'Demand email sent successfully!');
        if (onSuccess) onSuccess();
        onClose();
      } else {
        showError(res.message || 'Failed to dispatch email');
      }
    } catch (err: any) {
      showError(err.message || 'Network error sending demand email');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Dispatch Demand & Reports to Customer" size="lg">
      <form onSubmit={handleSend} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        
        {/* Recipient */}
        <div>
          <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            Customer Recipient Email *
          </label>
          <input
            type="email"
            value={recipientEmail}
            onChange={(e) => setRecipientEmail(e.target.value)}
            required
            className="form-input"
            style={{ width: '100%', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* CC Emails */}
        <div>
          <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            CC Recipients (Comma-separated)
          </label>
          <input
            type="text"
            value={ccEmails}
            onChange={(e) => setCcEmails(e.target.value)}
            placeholder="e.g. accounts@client.com, pm@client.com"
            className="form-input"
            style={{ width: '100%', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* Subject */}
        <div>
          <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            Email Subject *
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            required
            className="form-input"
            style={{ width: '100%', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* Message */}
        <div>
          <label style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
            Personalized Message
          </label>
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="form-input"
            style={{ width: '100%', padding: '0.5rem 0.75rem', fontSize: '0.85rem' }}
          />
        </div>

        {/* Attachment Selection */}
        <div style={{ border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.85rem 1rem', background: 'var(--bg-secondary)' }}>
          <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--text-primary)', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Paperclip size={16} /> Attached Formal PDF Documents
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={includeDemandNote} onChange={(e) => setIncludeDemandNote(e.target.checked)} />
              <FileText size={15} color="#2563eb" />
              <span><strong>Demand-Note-{demand.demand_number}.pdf</strong> (Payment Demand Note & Commercial Breakdown)</span>
            </label>

            {demand.survey_id && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeSurveyReport} onChange={(e) => setIncludeSurveyReport(e.target.checked)} />
                <Camera size={15} color="#6366f1" />
                <span><strong>Photographic-Report-{demand.report_number || demand.survey_code}.pdf</strong> (PLN-03-F04 Multi-Page Inspection)</span>
              </label>
            )}

            {demand.invoice_id && (
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                <input type="checkbox" checked={includeInvoice} onChange={(e) => setIncludeInvoice(e.target.checked)} />
                <FileText size={15} color="#10b981" />
                <span><strong>Tax-Invoice-{demand.invoice_number}.pdf</strong> (Customer Tax Invoice)</span>
              </label>
            )}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
          <Button variant="outline" type="button" onClick={onClose} disabled={isSending}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isSending} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Send size={15} />
            {isSending ? 'Dispatching Email...' : 'Send Demand & Reports'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

