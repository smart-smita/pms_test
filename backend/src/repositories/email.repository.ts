import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

export interface EmailLogEntry {
  email_id?: number;
  module_name: string;
  ref_type: string;
  ref_id?: number | null;
  customer_id?: number | null;
  recipient: string;
  cc_bcc?: string | null;
  subject: string;
  attachment_reference?: string | null;
  email_type: string;
  status: 'pending' | 'sent' | 'failed' | 'skipped_disabled';
  error_details?: string | null;
  sent_at?: Date | null;
  triggered_by?: number | null;
  created_at?: Date;
}

export class EmailRepository {
  private static instance: EmailRepository;

  static getInstance(): EmailRepository {
    if (!EmailRepository.instance) {
      EmailRepository.instance = new EmailRepository();
    }
    return EmailRepository.instance;
  }

  async logAttempt(entry: EmailLogEntry): Promise<number> {
    const [result] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO email_logs 
       (module_name, ref_type, ref_id, customer_id, recipient, cc_bcc, subject, attachment_reference, email_type, status, error_details, triggered_by, sent_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entry.module_name,
        entry.ref_type,
        entry.ref_id || null,
        entry.customer_id || null,
        entry.recipient,
        entry.cc_bcc || null,
        entry.subject,
        entry.attachment_reference || null,
        entry.email_type,
        entry.status,
        entry.error_details || null,
        entry.triggered_by || null,
        entry.status === 'sent' ? new Date() : null,
      ]
    );
    return result.insertId;
  }

  async updateStatus(
    emailId: number,
    status: 'sent' | 'failed' | 'skipped_disabled',
    errorDetails?: string | null
  ): Promise<void> {
    await dbPool.query(
      `UPDATE email_logs 
       SET status = ?, 
           error_details = ?, 
           sent_at = IF(? = 'sent', NOW(), sent_at)
       WHERE email_id = ?`,
      [status, errorDetails || null, status, emailId]
    );
  }

  async getLogs(filter: {
    ref_type?: string;
    ref_id?: number;
    module_name?: string;
    limit?: number;
  }): Promise<EmailLogEntry[]> {
    let sql = 'SELECT * FROM email_logs WHERE 1=1';
    const params: any[] = [];

    if (filter.ref_type) {
      sql += ' AND ref_type = ?';
      params.push(filter.ref_type);
    }
    if (filter.ref_id) {
      sql += ' AND ref_id = ?';
      params.push(filter.ref_id);
    }
    if (filter.module_name) {
      sql += ' AND module_name = ?';
      params.push(filter.module_name);
    }

    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(filter.limit || 50);

    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows as EmailLogEntry[];
  }
}
