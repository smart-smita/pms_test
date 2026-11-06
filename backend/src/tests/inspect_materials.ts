import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';

async function inspectMaterials() {
  console.log('--- DESCRIBE project_materials ---');
  const [desc] = await dbPool.query<RowDataPacket[]>('DESCRIBE project_materials');
  console.log(desc);

  console.log('--- project_materials for project 2 ---');
  const [pms] = await dbPool.query<RowDataPacket[]>('SELECT * FROM project_materials WHERE project_id = 2');
  console.log(pms);

  console.log('--- task_used_materials for project 2 ---');
  const [tums] = await dbPool.query<RowDataPacket[]>('SELECT * FROM task_used_materials WHERE project_id = 2');
  console.log(tums);

  console.log('--- project_wbs for project 2 ---');
  const [pwbs] = await dbPool.query<RowDataPacket[]>('SELECT * FROM project_wbs WHERE project_id = 2');
  console.log(pwbs);

  console.log('--- tasks for project 2 ---');
  const [tasks] = await dbPool.query<RowDataPacket[]>('SELECT task_id, task_name, wbs_id, project_id FROM tasks WHERE project_id = 2');
  console.log(tasks);
}

inspectMaterials().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });

