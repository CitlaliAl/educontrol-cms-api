import { createApp } from './app';
import { connectDatabase } from './config/database';
import { env } from './config/env';
import { articleService } from './services/articleService';
import { ensureBootstrapAdmin } from './services/authService';
import { ensureDefaultCategories } from './services/taxonomyService';

async function bootstrap() {
  await connectDatabase();
  await ensureBootstrapAdmin();
  await ensureDefaultCategories();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[educontrol-cms-api] Escuchando en http://localhost:${env.port}`);
  });

  const workerInterval = setInterval(() => {
    articleService.processDueSchedules().catch((err) => {
      console.error('[CMS Schedule Worker]', err);
    });
  }, 30000);

  const shutdown = () => {
    clearInterval(workerInterval);
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[educontrol-cms-api] Error al iniciar:', err);
  process.exit(1);
});
