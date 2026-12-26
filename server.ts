import 'dotenv/config';
import express, { Request, Response } from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import { createApiApp } from './apps/api/src/main';
import { SqlitePlatformStore } from './apps/api/src/persistence/SqlitePlatformStore';
import { PostgresPlatformAdapter } from './apps/api/src/persistence/PostgresPlatformAdapter';
import { validateJwtStartupConfiguration } from './apps/api/src/common/auth/jwt-key-manager';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const port = isProduction
    ? Number(process.env.PORT || 3000)
    : Number(process.env.DEV_PORT || 3000);

  // 0. Validate persistent JWT signing key configuration (fails closed in production/strict mode)
  const jwtStatus = validateJwtStartupConfiguration(process.env);
  console.log(JSON.stringify({ level: 'info', event: 'JWT_KEYS_VALIDATED', source: jwtStatus.rs256Source, keyId: jwtStatus.rs256KeyId, ts: new Date().toISOString() }));

  // 1. Initialize durable SQLite WAL persistence before serving traffic
  const store = SqlitePlatformStore.getInstance();

  // 2. Live Prometheus-compatible metrics & structured request logging (registered BEFORE routes to avoid missing API/health responses)
  let httpRequestsTotal = 0;
  let httpErrorsTotal = 0;
  const recentLatencies: number[] = [];

  const isTrackedOperationalPath = (reqPath: string): boolean => {
    return (
      reqPath.startsWith('/api/') ||
      reqPath === '/health' ||
      reqPath === '/healthz' ||
      reqPath === '/health/live' ||
      reqPath === '/health/ready' ||
      reqPath === '/readiness'
    );
  };

  const observabilityMiddleware: express.RequestHandler = (req, res, next) => {
    const reqPath = req.path || req.url.split('?')[0];
    if (!isTrackedOperationalPath(reqPath)) {
      return next();
    }
    const start = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - start;
      httpRequestsTotal += 1;
      if (res.statusCode >= 500) httpErrorsTotal += 1;
      recentLatencies.push(durationMs);
      if (recentLatencies.length > 500) recentLatencies.shift();
      console.log(
        JSON.stringify({
          level: res.statusCode >= 500 ? 'error' : 'info',
          ts: new Date().toISOString(),
          method: req.method,
          path: reqPath,
          status: res.statusCode,
          durationMs,
          correlationId: (req as any).correlationId || null,
        })
      );
    });
    next();
  };

  // 3. Create unified API application with pre-route observability hook
  // (also serves separated liveness: /healthz, /health/live; readiness: /readiness, /health/ready; summary: /health)
  const app = createApiApp({ preRouteMiddleware: observabilityMiddleware });

  const timingSafeEqualStr = (a: string, b: string): boolean => {
    const ha = crypto.createHash('sha256').update(a, 'utf8').digest();
    const hb = crypto.createHash('sha256').update(b, 'utf8').digest();
    return crypto.timingSafeEqual(ha, hb);
  };

  app.get('/metrics', (req: Request, res: Response) => {
    const configuredToken = (process.env.METRICS_TOKEN || '').trim();
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const headerToken = typeof req.headers['x-metrics-token'] === 'string' ? req.headers['x-metrics-token'].trim() : '';
    const supplied = bearer || headerToken;

    if (configuredToken) {
      if (!supplied || !timingSafeEqualStr(supplied, configuredToken)) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Valid metrics token required.' } });
        return;
      }
    } else if (isProduction) {
      res.status(503).json({ success: false, error: { code: 'METRICS_DISABLED', message: 'METRICS_TOKEN must be configured in production.' } });
      return;
    } else {
      const remoteAddr = req.socket.remoteAddress || '';
      const isLoopback = remoteAddr === '127.0.0.1' || remoteAddr === '::1' || remoteAddr === '::ffff:127.0.0.1';
      if (!isLoopback || req.headers['x-forwarded-for']) {
        res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Metrics endpoint restricted to loopback unless METRICS_TOKEN is configured.' } });
        return;
      }
    }

    const sorted = [...recentLatencies].sort((a, b) => a - b);
    const p95 = sorted.length > 0 ? sorted[Math.floor(sorted.length * 0.95)] : 0;
    const memMb = Math.round((process.memoryUsage().rss / (1024 * 1024)) * 100) / 100;
    res.setHeader('Content-Type', 'text/plain; version=0.0.4');
    res.send(
      [
        '# HELP http_requests_total Total number of HTTP requests',
        '# TYPE http_requests_total counter',
        `http_requests_total ${httpRequestsTotal}`,
        '# HELP http_errors_total Total number of HTTP 5xx errors',
        '# TYPE http_errors_total counter',
        `http_errors_total ${httpErrorsTotal}`,
        '# HELP p95_latency_ms P95 API Latency in milliseconds',
        '# TYPE p95_latency_ms gauge',
        `p95_latency_ms ${p95}`,
        '# HELP process_resident_memory_mb Process RSS memory in MB',
        '# TYPE process_resident_memory_mb gauge',
        `process_resident_memory_mb ${memMb}`,
        '# HELP process_uptime_seconds Process uptime in seconds',
        '# TYPE process_uptime_seconds counter',
        `process_uptime_seconds ${Math.floor(process.uptime())}`,
      ].join('\n') + '\n'
    );
  });

  // 4. Mount Vite dev middleware or serve production static bundle
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        host: '0.0.0.0',
        port,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  // 5. Start listening & wire graceful shutdown
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`GCC Tax Platform listening on http://0.0.0.0:${port} (mode=${isProduction ? 'production' : 'development'})`);
  });

  const shutdown = async (signal: string) => {
    console.log(JSON.stringify({ level: 'info', event: 'GRACEFUL_SHUTDOWN', signal, ts: new Date().toISOString() }));
    server.close(async () => {
      await PostgresPlatformAdapter.getInstance().close().catch(() => {});
      try { store.db.close(); } catch { /* already closed */ }
      process.exit(0);
    });
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
