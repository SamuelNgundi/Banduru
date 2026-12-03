import 'dotenv/config';
import { ensureBootstrapAdmin } from './admin-auth.js';
import { app } from './app.js';
import { pool } from './db.js';
import { migrateDatabase } from './migrations.js';

const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port.');
}

async function startServer() {
  try {
    await migrateDatabase();
    await ensureBootstrapAdmin();
    const server = app.listen(port, () => {
      console.info(`Banduru API listening on http://localhost:${port}`);
    });

    for (const signal of ['SIGINT', 'SIGTERM'] as const) {
      process.on(signal, () => {
        server.close(() => {
          void pool.end().then(() => process.exit(0));
        });
      });
    }
  } catch (error) {
    console.error('API startup failed; API was not started:', error);
    try {
      await pool.end();
    } catch (closeError) {
      console.error('Could not close the database pool after startup failure:', closeError);
    }
    process.exitCode = 1;
  }
}

void startServer();
