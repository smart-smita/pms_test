import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';

async function inspectQuotations() {
  const [quotations] = await dbPool.query<RowDataPacket[]>("SELECT * FROM quotations LIMIT 3");
  console.log('--- QUOTATIONS ---');
  console.log(quotations);

  const [disciplines] = await dbPool.query<RowDataPacket[]>("SELECT * FROM quotation_disciplines LIMIT 5");
  console.log('--- QUOTATION DISCIPLINES ---');
  console.log(disciplines);

  const [wbsItems] = await dbPool.query<RowDataPacket[]>("SELECT * FROM quotation_wbs_items LIMIT 5");
  console.log('--- QUOTATION WBS ITEMS ---');
  console.log(wbsItems);

  const [wbsLabour] = await dbPool.query<RowDataPacket[]>("SELECT * FROM quotation_wbs_labour LIMIT 5");
  console.log('--- QUOTATION WBS LABOUR ---');
  console.log(wbsLabour);

  const [wbsMaterial] = await dbPool.query<RowDataPacket[]>("SELECT * FROM quotation_wbs_material LIMIT 5");
  console.log('--- QUOTATION WBS MATERIAL ---');
  console.log(wbsMaterial);
}

inspectQuotations().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });

