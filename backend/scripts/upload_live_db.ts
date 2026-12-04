import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(__dirname, '../.env') });

// Override DB_* env vars from LIVE_DB_* before importing db/env modules if provided
if (process.env.LIVE_DB_HOST) process.env.DB_HOST = process.env.LIVE_DB_HOST;
if (process.env.LIVE_DB_PORT) process.env.DB_PORT = process.env.LIVE_DB_PORT;
if (process.env.LIVE_DB_USER) process.env.DB_USER = process.env.LIVE_DB_USER;
if (process.env.LIVE_DB_PASSWORD !== undefined) process.env.DB_PASSWORD = process.env.LIVE_DB_PASSWORD;
if (process.env.LIVE_DB_NAME) process.env.DB_NAME = process.env.LIVE_DB_NAME;

import mysql from 'mysql2/promise';
import { env } from '../config/env';
import { runSqlMigrations } from '../src/utils/sqlMigrationRunner';
import { migrate } from '../src/migrate';
import { dbPool } from '../src/config/db';

async function main() {
  console.log(`🌐 Target DB: ${env.DB_USER}@${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`);

  // Ensure target database exists if user has CREATE DATABASE privileges
  const bootstrapConn = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
  });
  try {
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
  } finally {
    await bootstrapConn.end();
  }

  console.log('🔄 Applying all versioned SQL migrations...');
  await runSqlMigrations();
  console.log('🌱 Applying idempotent baseline & RBAC seeds...');
  await migrate();
  console.log('✅ Live database is completely up to date!');
}

main()
  .then(async () => {
    await dbPool.end().catch(() => {});
    process.exit(0);
  })
  .catch(async (err) => {
    console.error('❌ Live database upload failed:', err);
    await dbPool.end().catch(() => {});
    process.exit(1);
  });

