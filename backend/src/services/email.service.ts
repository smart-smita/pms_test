import nodemailer from 'nodemailer';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { SiteSurveyRepository } from '../repositories/siteSurvey.repository';
import { DemandRepository } from '../repositories/demand.repository';
import { QuotationRepository } from '../repositories/quotation.repository';
import { EmailRepository } from '../repositories/email.repository';
import { SettingService } from './setting.service';
import {
  generateInvoicePDFBuffer,
  generateSiteSurveyPDFBuffer,
  generateDemandNotePDFBuffer,
  generatePhotographicReportPDFBuffer,
  generateQuotationPDFBuffer,
} from '../utils/pdfGenerator';
import { AuditService } from './audit.service';

export interface SendDemandEmailOptions {
  recipient_email?: string;
  cc_emails?: string;
  subject?: string;
  message?: string;
  include_demand_note?: boolean;
  include_survey_report?: boolean;
  include_invoice?: boolean;
}

export interface SendInvoiceEmailOptions {
  recipient_email?: string;
  cc_emails?: string;
  include_survey_report?: boolean;
  subject?: string;
  message?: string;
}

export interface SendSurveyEmailOptions {
  recipient_email?: string;
  cc_emails?: string;
  subject?: string;
  message?: string;
}

export interface SendQuotationEmailOptions {
  recipient_email?: string;
  cc_emails?: string;
  subject?: string;
  message?: string;
}

export class EmailService {
  /**
   * Internal helper: Resolve SMTP transporter dynamically from settings
   */
  private static async getTransporterConfig() {
    const config = await SettingService.getResolvedEmailConfig();
    const host = config.smtp_host || 'unitglo.com';
    const port = Number(config.smtp_port || 465);
    const user = config.smtp_user || 'api-email@unitglo.com';
    const pass = config.smtp_pass || 'PexsL1,wjy){';
    const encryption = config.smtp_encryption || (port === 465 ? 'ssl' : 'tls');
    const fromName = config.from_name || 'PMS ERP';
    const fromEmail = config.smtp_from_email || 'api-email@unitglo.com';
    const replyTo = config.smtp_reply_to || 'api-email@unitglo.com';

    const isSecure = encryption === 'ssl' || port === 465;

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure: isSecure,
      auth: user && pass ? { user, pass } : undefined,
      tls: {
        rejectUnauthorized: false,
      },
    });

    return {
      transporter,
      fromAddress: `"${fromName}" <${fromEmail}>`,
      replyTo,
      host,
      port,
      user,
      enabled: config.email_enabled !== '0' && config.email_enabled !== 'false',
    };
  }

  /**
   * Centralized Internal Dispatcher with:
   * 1. Global toggle check (blocks if disabled and logs as skipped_disabled)
   * 2. Comprehensive email logging in email_logs
   * 3. Error capture and status reporting
   */
  private static async sendMailInternal(params: {
    module_name: string;
    ref_type: string;
    ref_id?: number | null;
    customer_id?: number | null;
    recipient: string;
    cc_bcc?: string | null;
    subject: string;
    html: string;
    attachments?: Array<{ filename: string; content: Buffer }>;
    email_type: string;
    triggered_by?: number | null;
  }): Promise<{ success: boolean; skipped?: boolean; message: string; email_id?: number }> {
    const emailRepo = EmailRepository.getInstance();
    const config = await this.getTransporterConfig();

    // 1. Check Global Email Switch
    if (!config.enabled) {
      const emailId = await emailRepo.logAttempt({
        module_name: params.module_name,
        ref_type: params.ref_type,
        ref_id: params.ref_id,
        customer_id: params.customer_id,
        recipient: params.recipient,
        cc_bcc: params.cc_bcc,
        subject: params.subject,
        attachment_reference: params.attachments?.map((a) => a.filename).join(', ') || null,
        email_type: params.email_type,
        status: 'skipped_disabled',
        error_details: 'Email sending is currently disabled by Super Admin.',
        triggered_by: params.triggered_by,
      });

      return {
        success: false,
        skipped: true,
        email_id: emailId,
        message: 'Email sending is currently disabled by Super Admin.',
      };
    }

    // 2. Log Pending Attempt
    const emailId = await emailRepo.logAttempt({
      module_name: params.module_name,
      ref_type: params.ref_type,
      ref_id: params.ref_id,
      customer_id: params.customer_id,
      recipient: params.recipient,
      cc_bcc: params.cc_bcc,
      subject: params.subject,
      attachment_reference: params.attachments?.map((a) => a.filename).join(', ') || null,
      email_type: params.email_type,
      status: 'pending',
      triggered_by: params.triggered_by,
    });

    try {
      // 3. Dispatch via SMTP
      const mailOptions: any = {
        from: config.fromAddress,
        replyTo: config.replyTo,
        to: params.recipient,
        subject: params.subject,
        html: params.html,
        attachments: params.attachments || [],
      };

      if (params.cc_bcc) {
        mailOptions.cc = params.cc_bcc;
      }

      await config.transporter.sendMail(mailOptions);

      // 4. Update Log on Success
      await emailRepo.updateStatus(emailId, 'sent', null);

      return {
        success: true,
        email_id: emailId,
        message: 'Email dispatched successfully.',
      };
    } catch (error: any) {
      console.error(`[EmailService] Failed to send email to ${params.recipient}:`, error);
      // 5. Update Log on Failure
      await emailRepo.updateStatus(emailId, 'failed', error.message || 'SMTP delivery failed');
      throw new Error(`Failed to send email: ${error.message || 'SMTP connection failed'}`);
    }
  }

  /**
   * Test SMTP Connection (Super Admin tool)
   */
  static async testConnection(): Promise<{ success: boolean; message: string; latency_ms: number; details: any }> {
    const start = Date.now();
    try {
      const config = await this.getTransporterConfig();
      await config.transporter.verify();
      const latency = Date.now() - start;
      return {
        success: true,
        message: `SMTP server connection verified successfully in ${latency}ms. Gateway: ${config.host}:${config.port}`,
        latency_ms: latency,
        details: {
          host: config.host,
          port: config.port,
          user: config.user,
          from: config.fromAddress,
        },
      };
    } catch (err: any) {
      const latency = Date.now() - start;
      return {
        success: false,
        message: `SMTP connection failed: ${err.message}`,
        latency_ms: latency,
        details: { error: err.message, code: err.code },
      };
    }
  }

  /**
   * Send Test Email (Super Admin tool)
   */
  static async sendTestEmail(recipientEmail: string, userId?: number): Promise<{ success: boolean; message: string }> {
    if (!recipientEmail || !recipientEmail.includes('@')) {
      throw new Error('Valid recipient email address is required.');
    }

    const testHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background: #1e40af; padding: 20px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px;">PMS ERP — SMTP Verification</h2>
          <p style="color: #bfdbfe; margin: 5px 0 0; font-size: 13px;">Test Email Dispatch Confirmation</p>
        </div>
        <div style="padding: 24px; background: #ffffff;">
          <p>Hello,</p>
          <p>This is a test email sent from the <strong>PMS ERP</strong> application to verify that your outgoing SMTP mail gateway is properly configured and operational.</p>
          <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 15px; margin: 20px 0;">
            <table style="width: 100%; font-size: 13px;">
              <tr><td style="color: #64748b; padding: 4px 0;"><strong>Timestamp:</strong></td><td style="padding: 4px 0;">${new Date().toLocaleString()}</td></tr>
              <tr><td style="color: #64748b; padding: 4px 0;"><strong>Target Recipient:</strong></td><td style="padding: 4px 0;">${recipientEmail}</td></tr>
              <tr><td style="color: #64748b; padding: 4px 0;"><strong>Status:</strong></td><td style="padding: 4px 0; color: #16a34a; font-weight: bold;">CONNECTED & VERIFIED ✅</td></tr>
            </table>
          </div>
          <p style="font-size: 13px; color: #64748b;">If you received this message, quotation dispatches, monthly tax invoices, and demand notifications will function correctly.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
          <p style="font-size: 11px; color: #94a3b8; text-align: center; margin: 0;">PMS ERP Project Management & Construction System</p>
        </div>
      </div>
    `;

    const result = await this.sendMailInternal({
      module_name: 'system',
      ref_type: 'test',
      recipient: recipientEmail,
      subject: 'PMS ERP - SMTP Test Email Verification',
      html: testHtml,
      email_type: 'test_email',
      triggered_by: userId,
    });

    return {
      success: result.success,
      message: result.skipped
        ? result.message
        : `Test email dispatched successfully to ${recipientEmail}`,
    };
  }

  /**
   * Send Customer Quotation with Approved Quotation-Level Amounts & Attached PDF
   * CRITICAL REQUIREMENT: Email and PDF must display approved quotation-level amounts,
   * NEVER individual task execution costs or actual work costs.
   */
  static async sendQuotationEmail(
    quotationId: number,
    options: SendQuotationEmailOptions = {},
    userId?: number,
    ipAddress?: string
  ) {
    const quotation = await QuotationRepository.getById(quotationId);
    if (!quotation) {
      throw new Error(`Quotation #${quotationId} not found`);
    }

    const recipient =
      options.recipient_email ||
      (quotation as any).billing_email ||
      (quotation as any).customer_email ||
      'client@example.com';

    // 1. Approved Quotation Amounts
    const curSym = quotation.currency_symbol || quotation.currency_code || '₹';
    const subtotal = Number(quotation.subtotal_amount || quotation.subtotal || quotation.total_amount || 0);
    const discount = Number(quotation.discount_amount || 0);
    const tax = Number(quotation.tax_amount || 0);
    const grandTotal = Number(quotation.total_amount || quotation.grand_total || quotation.final_amount || subtotal - discount + tax);

    const fmt = (v: number) =>
      `${curSym} ${v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    // 2. Generate Quotation PDF Buffer
    const pdfBuffer = await generateQuotationPDFBuffer(quotation);
    const attachments = [
      {
        filename: `Quotation-${quotation.quotation_code}.pdf`,
        content: pdfBuffer,
      },
    ];

    // 3. Compose PMS ERP Branded Quotation Email
    const subject =
      options.subject ||
      `Official Approved Quotation #${quotation.quotation_code} - ${quotation.project_name || 'Project Proposal'}`;

    const quotationHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 650px; margin: 0 auto; line-height: 1.6; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <div style="background: #1e3a8a; padding: 22px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px; letter-spacing: 0.5px;">APPROVED PROJECT QUOTATION</h2>
          <p style="color: #bfdbfe; margin: 6px 0 0; font-size: 13px;">${quotation.project_name || 'Project'} | Ref: ${quotation.quotation_code}</p>
        </div>

        <div style="padding: 24px; background: #ffffff;">
          <p>Dear <strong>${quotation.customer_name || 'Valued Client'}</strong>,</p>
          <p>We are pleased to present the official approved quotation proposal for project <strong>${quotation.project_name || 'Project'}</strong>. Please find the formal financial quotation summary below and the detailed proposal attached.</p>

          <!-- Approved Quotation Financial Card -->
          <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 18px; margin: 20px 0;">
            <div style="font-size: 14px; font-weight: bold; color: #1e40af; margin-bottom: 12px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px;">
              Quotation Financial Summary
            </div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Quotation Code:</strong></td>
                <td style="padding: 6px 0; font-weight: bold; color: #0f172a;">${quotation.quotation_code} (Rev ${quotation.revision_number || 1})</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Date:</strong></td>
                <td style="padding: 6px 0; color: #0f172a;">${quotation.quotation_date ? new Date(quotation.quotation_date).toLocaleDateString() : 'N/A'}</td>
              </tr>
              <tr style="border-top: 1px solid #e2e8f0;">
                <td style="padding: 8px 0 4px; color: #475569;"><strong>Subtotal (Scope Value):</strong></td>
                <td style="padding: 8px 0 4px; font-weight: bold; color: #0f172a;">${fmt(subtotal)}</td>
              </tr>
              ${discount > 0 ? `
              <tr>
                <td style="padding: 4px 0; color: #16a34a;"><strong>Discount Applied:</strong></td>
                <td style="padding: 4px 0; font-weight: bold; color: #16a34a;">- ${fmt(discount)}</td>
              </tr>` : ''}
              <tr>
                <td style="padding: 4px 0; color: #475569;"><strong>Tax / Statutory Levies:</strong></td>
                <td style="padding: 4px 0; color: #0f172a;">${fmt(tax)}</td>
              </tr>
              <tr style="background: #eff6ff; border-radius: 6px;">
                <td style="padding: 10px 8px; color: #1e40af; font-size: 15px;"><strong>APPROVED GRAND TOTAL:</strong></td>
                <td style="padding: 10px 8px; font-weight: bold; color: #1d4ed8; font-size: 16px;">${fmt(grandTotal)}</td>
              </tr>
            </table>
          </div>

          ${options.message ? `<div style="padding: 14px; background: #f0fdf4; border-left: 4px solid #22c55e; margin-bottom: 20px; font-size: 13.5px;">${options.message}</div>` : ''}

          <p style="font-size: 13px; color: #475569;">
            Attached Documents (1):<br />
            • <strong>Quotation-${quotation.quotation_code}.pdf</strong> (Complete Quotation Document)
          </p>

          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #64748b; text-align: center;">
            This is an official communication from <strong>PMS ERP</strong> Project Management & Engineering Services.
          </p>
        </div>
      </div>
    `;

    // 4. Send via Centralized Dispatcher
    const sendResult = await this.sendMailInternal({
      module_name: 'quotations',
      ref_type: 'quotation',
      ref_id: quotationId,
      customer_id: quotation.customer_id,
      recipient,
      cc_bcc: options.cc_emails,
      subject,
      html: quotationHtml,
      attachments,
      email_type: 'customer_dispatch',
      triggered_by: userId,
    });

    if (sendResult.skipped) {
      return {
        success: false,
        skipped: true,
        message: sendResult.message,
      };
    }

    // 5. Audit Log
    await AuditService.log({
      user_id: userId,
      action: 'SEND_QUOTATION_EMAIL',
      module: 'quotations',
      record_id: quotationId,
      description: `Dispatched approved Quotation #${quotation.quotation_code} with Grand Total ${fmt(grandTotal)} to ${recipient}`,
      ip_address: ipAddress,
    });

    return {
      success: true,
      recipient,
      subject,
      quotation_code: quotation.quotation_code,
      grand_total: grandTotal,
      message: `Quotation #${quotation.quotation_code} sent successfully to ${recipient}`,
    };
  }

  /**
   * Send Customer Invoice with optional Photographic Site Survey Report attached
   */
  static async sendInvoiceEmail(
    invoiceId: number,
    options: SendInvoiceEmailOptions = {},
    userId?: number,
    ipAddress?: string
  ) {
    const invoice = await new InvoiceRepository().getInvoiceById(invoiceId);
    if (!invoice) {
      throw new Error(`Invoice #${invoiceId} not found`);
    }

    const recipient =
      options.recipient_email ||
      (invoice as any).billing_email ||
      (invoice as any).customer_email ||
      (invoice as any).client_email ||
      'client@example.com';

    const attachments: Array<{ filename: string; content: Buffer }> = [];

    // 1. Generate Invoice PDF Buffer
    const invoicePdfBuffer = await generateInvoicePDFBuffer(invoice);
    attachments.push({
      filename: `Tax-Invoice-${invoice.invoice_number || invoice.invoice_id}.pdf`,
      content: invoicePdfBuffer,
    });

    let surveyAttached = false;
    let surveyCode = '';

    // 2. Attach Photographic Report if requested and linked
    const targetSurveyId = invoice.survey_id;
    if (options.include_survey_report && targetSurveyId) {
      const survey = await SiteSurveyRepository.getById(Number(targetSurveyId));
      if (survey) {
        const surveyPdfBuffer = await generateSiteSurveyPDFBuffer(survey);
        const reportNum = survey.report_number || survey.survey_code || `SRV-${survey.survey_id}`;
        surveyCode = reportNum;
        attachments.push({
          filename: `Photographic-Report-${reportNum}.pdf`,
          content: surveyPdfBuffer,
        });
        surveyAttached = true;
      }
    }

    // 3. Compose Email
    const subject =
      options.subject ||
      `Tax Invoice #${invoice.invoice_number} - ${invoice.project_name || 'Project Work Milestone'}${surveyAttached ? ' (With Site Photographic Report)' : ''}`;

    const defaultHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; line-height: 1.6; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin: 0 auto;">
        <div style="background: #1e3a8a; padding: 20px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px;">TAX INVOICE</h2>
          <p style="color: #bfdbfe; margin: 4px 0 0; font-size: 13px;">${invoice.project_name || 'Project'} | Inv: #${invoice.invoice_number}</p>
        </div>
        <div style="padding: 24px; background: #ffffff;">
          <p>Dear ${invoice.customer_name || 'Valued Client'},</p>
          <p>Please find attached your Tax Invoice for work executed on project <strong>${invoice.project_name || 'Project'}</strong>.</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
              <tr><td><strong>Invoice Date:</strong></td><td>${invoice.invoice_date ? new Date(invoice.invoice_date).toLocaleDateString() : 'N/A'}</td></tr>
              <tr><td><strong>Total Amount:</strong></td><td style="font-weight: bold; color: #1e40af;">₹${Number(invoice.total_amount || 0).toLocaleString()}</td></tr>
              <tr><td><strong>Due Date:</strong></td><td>${invoice.due_date ? new Date(invoice.due_date).toLocaleDateString() : 'N/A'}</td></tr>
              ${surveyAttached ? `<tr><td><strong>Attached Site Report:</strong></td><td>Photographic Report #${surveyCode}</td></tr>` : ''}
            </table>
          </div>
          ${options.message ? `<p style="padding: 10px; background: #eff6ff; border-left: 4px solid #3b82f6;">${options.message}</p>` : ''}
          <p>Kindly verify and proceed with payment clearance as per the milestone terms.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #64748b; text-align: center;">This is an automated dispatch from PMS ERP Billing & Project Control System.</p>
        </div>
      </div>
    `;

    const sendResult = await this.sendMailInternal({
      module_name: 'invoices',
      ref_type: 'invoice',
      ref_id: invoiceId,
      customer_id: invoice.customer_id,
      recipient,
      cc_bcc: options.cc_emails,
      subject,
      html: defaultHtml,
      attachments,
      email_type: 'customer_dispatch',
      triggered_by: userId,
    });

    if (sendResult.skipped) {
      return {
        success: false,
        skipped: true,
        message: sendResult.message,
      };
    }

    // 4. Audit Log
    await AuditService.log({
      user_id: userId,
      action: 'SEND_INVOICE_EMAIL',
      module: 'invoices',
      record_id: invoiceId,
      description: `Dispatched Invoice #${invoice.invoice_number} to ${recipient}${surveyAttached ? ' with Photographic Report attached' : ''}`,
      ip_address: ipAddress,
    });

    return {
      success: true,
      recipient,
      subject,
      attachments_count: attachments.length,
      survey_attached: surveyAttached,
      message: `Invoice #${invoice.invoice_number} sent successfully to ${recipient}${surveyAttached ? ' along with Photographic Report' : ''}`,
    };
  }

  /**
   * Send Standalone Photographic Report to Customer without an Invoice
   */
  static async sendSurveyReportEmail(
    surveyId: number,
    options: SendSurveyEmailOptions = {},
    userId?: number,
    ipAddress?: string
  ) {
    const survey = await SiteSurveyRepository.getById(surveyId);
    if (!survey) {
      throw new Error(`Site Survey #${surveyId} not found`);
    }

    const recipient = options.recipient_email || survey.customer_email || 'client@example.com';
    const reportNum = survey.report_number || survey.survey_code || `SRV-${survey.survey_id}`;

    // 1. Generate Photographic Report PDF Buffer
    const surveyPdfBuffer = await generateSiteSurveyPDFBuffer(survey);
    const attachments = [
      {
        filename: `Photographic-Report-${reportNum}.pdf`,
        content: surveyPdfBuffer,
      },
    ];

    // 2. Compose Email
    const subject =
      options.subject ||
      `Site Photographic Progress Report #${reportNum} - ${survey.project_name || 'Project Update'}`;

    const defaultHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; line-height: 1.6; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin: 0 auto;">
        <div style="background: #1e3a8a; padding: 20px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px;">SITE PHOTOGRAPHIC PROGRESS REPORT</h2>
          <p style="color: #bfdbfe; margin: 4px 0 0; font-size: 13px;">${survey.project_name || 'Project Update'} | Ref: ${reportNum}</p>
        </div>
        <div style="padding: 24px; background: #ffffff;">
          <p>Dear ${survey.customer_name || 'Valued Client'},</p>
          <p>We are pleased to share the latest photographic documentation of construction and site execution progress for project <strong>${survey.project_name || 'Project'}</strong>.</p>
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; margin: 16px 0;">
            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
              <tr><td><strong>Report Number:</strong></td><td>${reportNum}</td></tr>
              <tr><td><strong>Inspection Date:</strong></td><td>${survey.survey_date ? new Date(survey.survey_date).toLocaleDateString() : 'N/A'}</td></tr>
              <tr><td><strong>Site Location:</strong></td><td>${survey.location_details || survey.project_address || 'On-Site'}</td></tr>
              <tr><td><strong>Photos Included:</strong></td><td>${survey.photos?.length || 0} Captures</td></tr>
            </table>
          </div>
          ${options.message ? `<p style="padding: 10px; background: #eff6ff; border-left: 4px solid #3b82f6;">${options.message}</p>` : ''}
          <p>Please review the attached formal Photographic Report PDF for full visual details.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #64748b; text-align: center;">This is an automated site progress update from PMS ERP Project Management & Engineering Services.</p>
        </div>
      </div>
    `;

    const sendResult = await this.sendMailInternal({
      module_name: 'site_surveys',
      ref_type: 'survey',
      ref_id: surveyId,
      customer_id: survey.customer_id,
      recipient,
      cc_bcc: options.cc_emails,
      subject,
      html: defaultHtml,
      attachments,
      email_type: 'customer_dispatch',
      triggered_by: userId,
    });

    if (sendResult.skipped) {
      return {
        success: false,
        skipped: true,
        message: sendResult.message,
      };
    }

    // 3. Audit Log
    await AuditService.log({
      user_id: userId,
      action: 'SEND_SURVEY_REPORT_EMAIL',
      module: 'site_surveys',
      record_id: surveyId,
      description: `Dispatched standalone Photographic Report #${reportNum} to ${recipient}`,
      ip_address: ipAddress,
    });

    return {
      success: true,
      recipient,
      subject,
      report_number: reportNum,
      message: `Photographic Report #${reportNum} sent successfully to ${recipient}`,
    };
  }

  /**
   * Send Discipline Demand Email with Demand Note, Site Survey Report, and Invoice attachments
   */
  static async sendDemandEmail(
    demandId: number,
    options: SendDemandEmailOptions = {},
    userId?: number,
    ipAddress?: string
  ) {
    const demandRepo = DemandRepository.getInstance();
    const demand = await demandRepo.findById(demandId);
    if (!demand) {
      throw new Error(`Demand #${demandId} not found`);
    }

    const recipient =
      options.recipient_email ||
      (demand as any).billing_email ||
      demand.customer_email ||
      'client@example.com';

    const attachments: Array<{ filename: string; content: Buffer }> = [];

    // 1. Generate Demand Note PDF Buffer
    if (options.include_demand_note !== false) {
      const demandPdfBuffer = await generateDemandNotePDFBuffer(demand);
      attachments.push({
        filename: `Demand-Note-${demand.demand_number}.pdf`,
        content: demandPdfBuffer,
      });
    }

    // 2. If survey linked, attach Photographic Site Survey Report
    if (options.include_survey_report !== false && demand.survey_id) {
      const survey = await SiteSurveyRepository.getById(demand.survey_id);
      if (survey) {
        if (survey.attached_report_path) {
          try {
            const fs = await import('fs');
            const path = await import('path');
            const filePath = path.resolve(process.cwd(), survey.attached_report_path.replace(/^\//, ''));
            if (fs.existsSync(filePath)) {
              attachments.push({
                filename: `Site-Inspection-Report-${survey.report_number || survey.survey_code}.pdf`,
                content: fs.readFileSync(filePath),
              });
            }
          } catch (e) {
            console.error('Failed to attach uploaded survey report file:', e);
          }
        }

        if (survey.photos && survey.photos.length > 0) {
          const surveyPdf = await generatePhotographicReportPDFBuffer(survey);
          attachments.push({
            filename: `Photographic-Survey-Report-${survey.report_number || survey.survey_code}.pdf`,
            content: surveyPdf,
          });
        } else if (!survey.attached_report_path) {
          const surveyPdf = await generatePhotographicReportPDFBuffer(survey);
          attachments.push({
            filename: `Photographic-Survey-Report-${survey.report_number || survey.survey_code}.pdf`,
            content: surveyPdf,
          });
        }
      }
    }

    // 3. If invoice generated, attach Tax Invoice PDF
    if (options.include_invoice !== false && demand.invoice_id) {
      const invoiceRepo = new InvoiceRepository();
      const invoice = await invoiceRepo.getInvoiceById(demand.invoice_id);
      if (invoice) {
        const invoicePdf = await generateInvoicePDFBuffer(invoice);
        attachments.push({
          filename: `Tax-Invoice-${invoice.invoice_number}.pdf`,
          content: invoicePdf,
        });
      }
    }

    const formatCurr = (val: any) =>
      `${demand.currency_symbol || '₹'} ${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

    const subject =
      options.subject ||
      `Payment Demand Note & Site Progress #${demand.demand_number} - ${demand.project_name || 'Project'}`;

    const defaultHtml = `
      <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 650px; line-height: 1.6; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden; margin: 0 auto;">
        <div style="background: #1e3a8a; padding: 20px; text-align: center;">
          <h2 style="color: #ffffff; margin: 0; font-size: 20px;">PAYMENT DEMAND NOTICE</h2>
          <p style="color: #bfdbfe; margin: 4px 0 0; font-size: 13px;">${demand.project_name || 'Project'} | Demand Ref: ${demand.demand_number}</p>
        </div>

        <div style="padding: 24px; background: #ffffff;">
          <p>Dear <strong>${demand.customer_name || 'Valued Client'}</strong>,</p>
          <p>Please find attached the official Payment Demand Note along with photographic documentation and tax invoice for executed work under project <strong>${demand.project_name || 'Project'}</strong>.</p>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px; margin: 20px 0;">
            <table style="width: 100%; border-collapse: collapse; font-size: 13.5px;">
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Demand Number:</strong></td>
                <td style="padding: 6px 0; font-weight: bold; color: #0f172a;">${demand.demand_number}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Project Code / Ref:</strong></td>
                <td style="padding: 6px 0; color: #0f172a;">${demand.project_code || 'PRJ'} | Quotation: ${demand.quotation_number || 'N/A'}</td>
              </tr>
              ${demand.unit_number ? `
              <tr>
                <td style="padding: 6px 0; color: #64748b;"><strong>Unit / Floor:</strong></td>
                <td style="padding: 6px 0; color: #0f172a;">${demand.unit_number} (Floor: ${demand.floor_number || 'N/A'}, ${demand.carpet_area_sqft || ''} sq.ft)</td>
              </tr>` : ''}
              <tr style="border-top: 1px solid #cbd5e1;">
                <td style="padding: 10px 0 6px; color: #0f766e;"><strong>Previously Paid:</strong></td>
                <td style="padding: 10px 0 6px; font-weight: bold; color: #0f766e;">${formatCurr(demand.previously_paid_amount)}</td>
              </tr>
              <tr style="background: #eff6ff;">
                <td style="padding: 10px 8px; color: #1e40af; font-size: 15px;"><strong>NOW PAY AMOUNT (DUE):</strong></td>
                <td style="padding: 10px 8px; font-weight: bold; color: #1d4ed8; font-size: 16px;">${formatCurr(demand.now_pay_amount)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #b91c1c;"><strong>Pending Balance:</strong></td>
                <td style="padding: 6px 0; font-weight: bold; color: #b91c1c;">${formatCurr(demand.pending_balance_amount)}</td>
              </tr>
            </table>
          </div>

          ${options.message ? `<div style="padding: 14px; background: #eff6ff; border-left: 4px solid #3b82f6; margin-bottom: 20px; font-size: 13.5px;">${options.message}</div>` : ''}

          <div style="background: #f1f5f9; padding: 14px; border-radius: 6px; font-size: 12.5px; color: #334155; margin-bottom: 20px;">
            <strong>Bank Remittance Details:</strong><br />
            Bank: HDFC Bank, Kharadi Branch, Pune | Account Name: PMS INFRASTRUCTURE PVT LTD<br />
            Account No: 50200012345678 | IFSC: HDFC0001234
          </div>

          <p style="font-size: 13px; color: #475569;">
            Attached Documents (${attachments.length}):<br />
            ${attachments.map((a) => `• <strong>${a.filename}</strong>`).join('<br />')}
          </p>

          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;" />
          <p style="font-size: 12px; color: #64748b; text-align: center;">
            This is an automated communication from <strong>PMS ERP</strong>. For queries, please contact billing@pmserp.com.
          </p>
        </div>
      </div>
    `;

    const sendResult = await this.sendMailInternal({
      module_name: 'discipline_demands',
      ref_type: 'demand',
      ref_id: demandId,
      customer_id: demand.customer_id,
      recipient,
      cc_bcc: options.cc_emails,
      subject,
      html: defaultHtml,
      attachments,
      email_type: 'customer_dispatch',
      triggered_by: userId,
    });

    if (sendResult.skipped) {
      return {
        success: false,
        skipped: true,
        message: sendResult.message,
      };
    }

    // Update demand status to 'sent' if draft/submitted
    if (demand.status === 'draft' || demand.status === 'submitted' || demand.status === 'under_verification') {
      await demandRepo.updateStatus(demandId, 'sent');
    }

    await AuditService.log({
      user_id: userId,
      action: 'SEND_DEMAND_EMAIL',
      module: 'discipline_demands',
      record_id: demandId,
      description: `Dispatched Demand Note #${demand.demand_number} with ${attachments.length} attachment(s) to ${recipient}`,
      ip_address: ipAddress,
    });

    return {
      success: true,
      recipient,
      subject,
      demand_number: demand.demand_number,
      attachment_count: attachments.length,
      message: `Demand Note #${demand.demand_number} email sent successfully to ${recipient}`,
    };
  }
}
