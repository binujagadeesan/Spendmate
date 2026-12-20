import { createApiApp } from './app.ts';
import { connectDatabase } from './config/db.ts';
import { env } from './config/env.ts';

async function bootstrap() {
  const connected = await connectDatabase();
  const app = createApiApp();
  const port = Number(process.env.PORT) || 5000;
  app.listen(port, '0.0.0.0', () => {
    console.log(
      `[SpendMate Backend] Listening on port ${port} (${connected ? 'MongoDB' : 'local persistent store'})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[SpendMate Backend] Fatal startup error:', err);
  process.exit(1);
});
