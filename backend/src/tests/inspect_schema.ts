import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';

async function inspect() {
  console.log('--- TABLES LIKE task% ---');
  const [taskTables] = await dbPool.query<RowDataPacket[]>("SHOW TABLES LIKE '%task%'");
  console.log(taskTables);

  console.log('--- TABLES LIKE %wbs% ---');
  const [wbsTables] = await dbPool.query<RowDataPacket[]>("SHOW TABLES LIKE '%wbs%'");
  console.log(wbsTables);

  console.log('--- TABLES LIKE %quot% ---');
  const [quotTables] = await dbPool.query<RowDataPacket[]>("SHOW TABLES LIKE '%quot%'");
  console.log(quotTables);

  console.log('--- TABLES LIKE %cost% ---');
  const [costTables] = await dbPool.query<RowDataPacket[]>("SHOW TABLES LIKE '%cost%'");
  console.log(costTables);

  console.log('--- TABLES LIKE %equip% ---');
  const [eqTables] = await dbPool.query<RowDataPacket[]>("SHOW TABLES LIKE '%equip%'");
  console.log(eqTables);

  console.log('--- SAMPLE TASKS ---');
  const [tasks] = await dbPool.query<RowDataPacket[]>("SELECT * FROM tasks LIMIT 5");
  console.log(tasks);

  console.log('--- TASK USED MATERIALS ---');
  const [materials] = await dbPool.query<RowDataPacket[]>("SELECT * FROM task_used_materials LIMIT 5");
  console.log(materials);

  console.log('--- LABOUR WORK LOGS (Task allocations) ---');
  const [logs] = await dbPool.query<RowDataPacket[]>("SELECT * FROM labour_work_logs WHERE task_id IS NOT NULL LIMIT 5");
  console.log(logs);

  console.log('--- EQUIPMENT USAGE LOGS ---');
  try {
    const [eqLogs] = await dbPool.query<RowDataPacket[]>("SELECT * FROM equipment_usage_logs LIMIT 5");
    console.log(eqLogs);
  } catch (e: any) {
    console.log('Equipment usage logs err:', e.message);
  }
}

inspect()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

