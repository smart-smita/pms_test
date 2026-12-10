import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

export type TaskActionType =
  | 'created'
  | 'employee_assigned'
  | 'employee_changed'
  | 'started'
  | 'paused'
  | 'resumed'
  | 'progress_updated'
  | 'hours_updated'
  | 'material_used'
  | 'photo_uploaded'
  | 'completed'
  | 'manager_approved'
  | 'updated';

export interface LogTaskActivityInput {
  task_id: number;
  project_id: number;
  action_type: TaskActionType | string;
  user_id?: number | null;
  old_value?: any;
  new_value?: any;
  description?: string | null;
  attachments_json?: any;
}

export class TaskActivityService {
  static async log(input: LogTaskActivityInput, conn?: any): Promise<number> {
    const executor = conn || dbPool;
    const oldStr = input.old_value !== undefined && input.old_value !== null
      ? (typeof input.old_value === 'string' ? input.old_value : JSON.stringify(input.old_value))
      : null;
    const newStr = input.new_value !== undefined && input.new_value !== null
      ? (typeof input.new_value === 'string' ? input.new_value : JSON.stringify(input.new_value))
      : null;
    const attStr = input.attachments_json ? JSON.stringify(input.attachments_json) : null;

    const [res] = await executor.query(
      `INSERT INTO task_activity_logs (task_id, project_id, action_type, user_id, old_value, new_value, description, attachments_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.task_id,
        input.project_id,
        input.action_type,
        input.user_id || null,
        oldStr,
        newStr,
        input.description || null,
        attStr,
      ]
    ) as [ResultSetHeader, any];

    return res.insertId;
  }

  static async getByTask(taskId: number): Promise<any[]> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT tal.*, e.name AS user_name, e.employee_code AS user_code
       FROM task_activity_logs tal
       LEFT JOIN employees e ON tal.user_id = e.employee_id
       WHERE tal.task_id = ?
       ORDER BY tal.created_at DESC, tal.id DESC`,
      [taskId]
    );
    return rows.map((r) => ({
      ...r,
      attachments_json: typeof r.attachments_json === 'string' ? JSON.parse(r.attachments_json) : (r.attachments_json || []),
    }));
  }

  static async getByProject(projectId: number, limit: number = 100): Promise<any[]> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT tal.*, t.task_name, t.task_code, t.module_type, e.name AS user_name
       FROM task_activity_logs tal
       LEFT JOIN tasks t ON tal.task_id = t.task_id
       LEFT JOIN employees e ON tal.user_id = e.employee_id
       WHERE tal.project_id = ?
       ORDER BY tal.created_at DESC, tal.id DESC
       LIMIT ?`,
      [projectId, limit]
    );
    return rows;
  }
}
