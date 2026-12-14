import express from 'express';
import cors from 'cors';
import path from 'path';
import { env } from './config/env';
import { testDbConnection } from './config/db';
import { runSqlMigrations } from './utils/sqlMigrationRunner';
import { migrate } from './migrate';
import apiRoutes from './routes';
import { errorHandler } from './middleware/errorHandler';
import { authenticateJwt } from './middleware/auth';
import { requirePermission } from './middleware/permission.middleware';

const app = express();

// CORS — allow configured origin(s) in production and development
const defaultOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://pms-test-tau.vercel.app'
];
const allowedOrigins = env.CORS_ORIGIN
  ? [...new Set([...defaultOrigins, ...env.CORS_ORIGIN.split(',').map((o) => o.trim())])]
  : defaultOrigins;

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. mobile apps, curl, Postman)
    if (!origin) return callback(null, true);
    if (
      allowedOrigins.includes('*') ||
      allowedOrigins.includes(origin) ||
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:')
    ) {
      return callback(null, true);
    }
    callback(new Error(`CORS policy: Origin ${origin} not allowed`));
  },
  credentials: true,
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// DB connection + auto-migration
testDbConnection();

// Health Check
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), env: env.NODE_ENV });
});

app.get('/test-reports', authenticateJwt, requirePermission('report.view'), async (_req, res) => {
  try {
    delete require.cache[require.resolve('./repositories/report.repository')];
    const { ReportRepository } = require('./repositories/report.repository');
    const repo = new ReportRepository();
    const [profitLoss, plannedVsActual] = await Promise.all([
      repo.getProjectProfitLossReport(),
      repo.getPlannedVsActualReport()
    ]);
    res.json({ success: true, profitLoss, plannedVsActual });
  } catch (error: any) {
    res.status(200).json({ success: false, message: error.message, stack: error.stack });
  }
});

// API Routes
app.use('/api/v1', apiRoutes);
app.use('/api', apiRoutes);

// JSON 404 Handler for API routes
app.use('/api/*', (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Global Error Handler
app.use(errorHandler);

const PORT = parseInt(String(env.PORT || 5000), 10);

if (process.env.NODE_ENV !== 'test') {
  (async () => {
    try {
      console.log('🔄 Checking and applying pending database migrations...');
      await runSqlMigrations();
      await migrate();
      console.log('✅ Database migrations verified and up to date.');
    } catch (err: any) {
      console.error('❌ FATAL: Database migration failed during startup:', err);
      process.exit(1);
    }

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Backend running in ${env.NODE_ENV} mode on port ${PORT}`);
      console.log(`📍 API: /api/v1  |  Health: /health`);

      // Initialize automatic document expiry engine
      setTimeout(async () => {
        try {
          const { DocumentService } = await import('./services/document.service');
          const ds = new DocumentService();
          const res = await ds.triggerExpiryCheckJob();
          console.log(`⏰ [Expiry Engine] Initial check complete: checked ${res.checked_count} docs, sent ${res.notifications_sent} alert(s).`);
        } catch (e: any) {
          console.warn('⏰ [Expiry Engine] Initial check error:', e.message);
        }
      }, 4000);

      // Run periodic check every 6 hours
      setInterval(async () => {
        try {
          const { DocumentService } = await import('./services/document.service');
          const ds = new DocumentService();
          await ds.triggerExpiryCheckJob();
        } catch (e: any) {
          console.warn('⏰ [Expiry Engine] Periodic check error:', e.message);
        }
      }, 6 * 60 * 60 * 1000);
    });
  })();
}

export default app;
