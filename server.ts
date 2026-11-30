import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { createApp } from './server/app.ts';
import { NeonRequestStore } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer(): Promise<void> {
  const store = new NeonRequestStore(process.env.DATABASE_URL);
  const app = createApp(store);

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NISAssist.URA server listening on port ${port}`);
  });

  const missingSecrets: string[] = [];
  if (!(process.env.DATABASE_URL ?? '').trim()) missingSecrets.push('DATABASE_URL');
  if (!(process.env.MODERATOR_PASSWORD ?? '').trim()) missingSecrets.push('MODERATOR_PASSWORD');
  if (!(process.env.SESSION_SECRET ?? '').trim()) missingSecrets.push('SESSION_SECRET');
  if (!(process.env.RATE_LIMIT_SECRET ?? '').trim()) missingSecrets.push('RATE_LIMIT_SECRET');
  if (missingSecrets.length > 0) {
    console.warn(
      `Missing server environment secrets (${missingSecrets.join(', ')}). Configure them in server secrets for persistent Neon PostgreSQL storage, moderator sessions, and rate limits.`
    );
  }

  // Non-blocking startup connection check & one-time seed check
  const health = await store.checkHealth();
  if (health.ok) {
    await store.seedIfEmpty();
    console.log('Neon PostgreSQL connected and initialized.');
  } else {
    console.warn(`Neon PostgreSQL startup check: ${health.errorCode} — ${health.message}`);
  }
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
