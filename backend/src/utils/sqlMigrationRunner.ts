import mysql from 'mysql2/promise';
import * as fs from 'fs';
import * as path from 'path';
import { env } from '../config/env';

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1] || '';

    if (inLineComment) {
      current += ch;
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      current += ch;
      if (ch === '*' && next === '/') {
        current += next;
        i++;
        inBlockComment = false;
      }
      continue;
    }

    if (!inSingle && !inDouble) {
      if (ch === '-' && next === '-' && (sql[i + 2] === ' ' || sql[i + 2] === '\t' || sql[i + 2] === '\r' || sql[i + 2] === '\n')) {
        inLineComment = true;
        current += ch;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        current += ch;
        continue;
      }
    }

    if (ch === "'" && !inDouble && sql[i - 1] !== '\\') {
      inSingle = !inSingle;
    } else if (ch === '"' && !inSingle && sql[i - 1] !== '\\') {
      inDouble = !inDouble;
    } else if (ch === ';' && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      continue;
    }
    current += ch;
  }

  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

function normalizeMysqlDdl(sql: string): string {
  return sql
    .replace(/ADD\s+COLUMN\s+IF\s+NOT\s+EXISTS/gi, 'ADD COLUMN')
    .replace(/ADD\s+UNIQUE\s+INDEX\s+IF\s+NOT\s+EXISTS/gi, 'ADD UNIQUE INDEX')
    .replace(/ADD\s+UNIQUE\s+KEY\s+IF\s+NOT\s+EXISTS/gi, 'ADD UNIQUE KEY')
    .replace(/ADD\s+INDEX\s+IF\s+NOT\s+EXISTS/gi, 'ADD INDEX')
    .replace(/ADD\s+KEY\s+IF\s+NOT\s+EXISTS/gi, 'ADD KEY')
    .replace(/\)\s*PERSISTENT\b/gi, ') STORED');
}

export async function runSqlMigrations(): Promise<void> {
  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    multipleStatements: true,
  });

  try {
    const [verRows]: any = await connection.query(`SELECT VERSION() AS ver`);
    const dbVersion = String(verRows?.[0]?.ver || '');
    const isMariaDb = dbVersion.toLowerCase().includes('mariadb');

    // 1. Ensure schema_migrations exists
    await connection.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB;
    `);

    // Ensure version column exists
    const [cols]: any = await connection.query(`DESCRIBE schema_migrations`);
    const colNames = cols.map((c: any) => c.Field);
    const versionCol = colNames.includes('version') ? 'version' : 'migration';

    const possibleDirs = [
      path.resolve(__dirname, '../database/migrations'),
      path.resolve(process.cwd(), 'dist/database/migrations'),
      path.resolve(__dirname, '../../../database/migrations'),
      path.resolve(process.cwd(), 'database/migrations'),
      path.resolve(process.cwd(), '../database/migrations'),
      path.resolve(__dirname, '../../database/migrations'),
    ];
    let migrationsDir = '';
    for (const d of possibleDirs) {
      if (fs.existsSync(d) && fs.statSync(d).isDirectory()) {
        migrationsDir = d;
        break;
      }
    }

    if (!migrationsDir) {
      console.warn('⚠️ No migrations directory found in search paths:', possibleDirs);
      return;
    }
    console.log(`📁 Using migrations directory: ${migrationsDir}`);

    const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).sort();

    // Check applied migrations
    const [rows]: any = await connection.query(`SELECT ${versionCol} AS ver FROM schema_migrations`);
    const appliedSet = new Set<string>(rows.map((r: any) => r.ver));

    // Baseline: Mark existing 001-094 as applied if baseline tables already exist
    const [existingTables]: any = await connection.query(`SHOW TABLES`);
    const tableList = existingTables.map((t: any) => Object.values(t)[0]);
    const hasBaseline = tableList.includes('projects') && tableList.includes('materials');

    for (const file of files) {
      const isAlreadyApplied = appliedSet.has(file) || appliedSet.has(file.replace('.sql', ''));
      const matchNum = file.match(/^(\d+)_/);
      const fileNum = matchNum ? parseInt(matchNum[1], 10) : 999;

      if (!isAlreadyApplied && hasBaseline && fileNum < 95) {
        await connection.query(
          `INSERT INTO schema_migrations (${versionCol}) VALUES (?) ON DUPLICATE KEY UPDATE ${versionCol} = ${versionCol}`,
          [file]
        );
        appliedSet.add(file);
        continue;
      }

      if (!isAlreadyApplied) {
        console.log(`\n⏳ Applying migration: ${file}`);
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        const upSql = sql.split('-- DOWN')[0].replace('-- UP', '').trim();

        await connection.beginTransaction();
        try {
          if (isMariaDb) {
            await connection.query(upSql);
          } else {
            // Standard MySQL 5.7/8.0 does not support ADD COLUMN/INDEX IF NOT EXISTS
            const normalizedSql = normalizeMysqlDdl(upSql);
            const statements = splitSqlStatements(normalizedSql);
            for (const stmt of statements) {
              try {
                await connection.query(stmt);
              } catch (stmtErr: any) {
                // 1050 = ER_TABLE_EXISTS_ERROR, 1060 = ER_DUP_FIELDNAME, 1061 = ER_DUP_KEYNAME
                if (stmtErr?.errno === 1050 || stmtErr?.errno === 1060 || stmtErr?.errno === 1061) {
                  continue;
                }
                if (stmtErr?.errno === 1062 || stmtErr?.errno === 1215 || stmtErr?.errno === 1451 || stmtErr?.errno === 1452) {
                  console.warn(`⚠️ Skipping incompatible FK/seed/dup row in ${file}: ${stmtErr.sqlMessage || stmtErr.message}`);
                  continue;
                }
                throw stmtErr;
              }
            }
          }
          await connection.query(
            `INSERT IGNORE INTO schema_migrations (${versionCol}) VALUES (?)`,
            [file]
          );
          await connection.commit();
          appliedSet.add(file);
          console.log(`✅ Successfully applied migration: ${file}`);
        } catch (err: any) {
          await connection.rollback();
          console.error(`❌ Migration failed: ${file}`);
          console.error('Error detail:', err.message);
          throw err;
        }
      }
    }

    console.log('🎯 All database migrations are up to date.');
  } finally {
    await connection.end();
  }
}
