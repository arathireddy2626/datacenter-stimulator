import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from './db.js';

try {
  const pool = getPool();
  const path = fileURLToPath(new URL('./schema.sql', import.meta.url));
  const schema = await readFile(path, 'utf8');
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  console.log('MySQL schema is up to date.');
} catch (error) {
  console.error(`Database migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}
