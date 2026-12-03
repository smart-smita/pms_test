import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });

import { runSqlMigrations } from '../src/utils/sqlMigrationRunner';
import { migrate } from '../src/migrate';
import { dbPool } from '../src/config/db';

async function main() {
  console.log('🔄 Running versioned SQL migrations...');
  await runSqlMigrations();
  console.log('🌱 Running idempotent baseline & RBAC seeds...');
  await migrate();
  console.log('✅ Database tables, migrations, and seeds are fully up to date.');
}

main()
  .then(async () => {
    await dbPool.end().catch(() => {});
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('❌ Database sync failed:', err);
    await dbPool.end().catch(() => {});
    process.exit(1);
  });

