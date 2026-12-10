import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Immediate health probe so port readiness checks succeed without waiting on heavy imports
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'CAMPUSGRID' });
  });

  // Lazily populated handlers initialized right after port bind
  let publicHandler: express.RequestHandler | null = null;
  let apiHandler: express.RequestHandler | null = null;
  let frontendHandler: express.RequestHandler | null = null;
  let viteServer: { close: () => Promise<void> } | null = null;

  const readyPromise = (async () => {
    const [{ publicStudentRouter }, { apiRouter }] = await Promise.all([
      import('./src/routes/publicStudent.ts'),
      import('./src/routes/api.ts'),
    ]);
    publicHandler = publicStudentRouter;
    apiHandler = apiRouter;

    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const disableHmr = process.env.DISABLE_HMR === 'true';
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
          watch: disableHmr ? null : {},
        },
        appType: 'spa',
      });
      viteServer = vite;
      frontendHandler = vite.middlewares;
    } else {
      const distDir = path.resolve(__dirname, 'dist');
      const staticMiddleware = express.static(distDir);
      frontendHandler = (req, res, next) => {
        staticMiddleware(req, res, (err) => {
          if (err) return next(err);
          res.sendFile(path.join(distDir, 'index.html'));
        });
      };
    }
  })();

  // Ensure startup errors surface clearly
  readyPromise.catch((err) => {
    console.error('CAMPUSGRID server initialization failed:', err);
  });

  app.use('/api/public', async (req, res, next) => {
    try {
      await readyPromise;
      if (publicHandler) return publicHandler(req, res, next);
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use('/api/v1', async (req, res, next) => {
    try {
      await readyPromise;
      if (apiHandler) return apiHandler(req, res, next);
      next();
    } catch (err) {
      next(err);
    }
  });

  app.use(async (req, res, next) => {
    try {
      await readyPromise;
      if (frontendHandler) return frontendHandler(req, res, next);
      next();
    } catch (err) {
      next(err);
    }
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`CAMPUSGRID server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = async () => {
    if (viteServer) {
      await viteServer.close().catch(() => {});
    }
    httpServer.close(() => process.exit(0));
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start CAMPUSGRID server:', err);
  process.exit(1);
});
