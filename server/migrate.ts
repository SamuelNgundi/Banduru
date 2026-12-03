import 'dotenv/config';
import { pool } from './db.js';
import { migrateDatabase } from './migrations.js';

void migrateDatabase()
  .catch((error: unknown) => {
    console.error('Database migration failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => pool.end());
