import 'dotenv/config';
import { randomUUID, scrypt as scryptCallback, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { getPool, closePool } from './db.js';
import { FLAT, FAILURES } from '../src/portal/data.js';
import { DEFAULT_TOPOLOGY } from '../src/portal/power.js';

const scrypt = promisify(scryptCallback);

async function passwordHash(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString('base64url')}:${Buffer.from(hash).toString('base64url')}`;
}

try {
  const pool = getPool();
  for (const item of FLAT) {
    await pool.execute(
      `INSERT IGNORE INTO equipment (id, name, kind, is_custom)
       VALUES (?, ?, ?, ?)`,
      [item.id, item.label, item.kind, Boolean(item.custom)],
    );
  }
  for (const failure of FAILURES) {
    await pool.execute(
      `INSERT IGNORE INTO failures
       (id, equipment_kind, title, severity, expected_action, is_predefined)
       VALUES (?, ?, ?, ?, ?, TRUE)`,
      [failure.id, failure.kind, failure.title, failure.sev, failure.expect],
    );
  }
  await pool.execute(
    `INSERT IGNORE INTO master_topology (id, revision, diagram) VALUES (1, 1, ?)`,
    [JSON.stringify(DEFAULT_TOPOLOGY)],
  );

  const [users] = await pool.execute('SELECT id FROM users WHERE role = ? LIMIT 1', ['admin']);
  if (!users.length && process.env.BOOTSTRAP_ADMIN_USERNAME && process.env.BOOTSTRAP_ADMIN_PASSWORD) {
    const username = process.env.BOOTSTRAP_ADMIN_USERNAME.trim().toLowerCase();
    const email = (process.env.BOOTSTRAP_ADMIN_EMAIL || `${username}@localhost`).trim().toLowerCase();
    const name = process.env.BOOTSTRAP_ADMIN_NAME || 'System Administrator';
    const hash = await passwordHash(process.env.BOOTSTRAP_ADMIN_PASSWORD);
    await pool.execute(
      `INSERT INTO users (id, username, email, password_hash, name, role)
       VALUES (?, ?, ?, ?, ?, 'admin')`,
      [randomUUID(), username, email, hash, name],
    );
    console.log(`Created the initial administrator account "${username}".`);
  } else if (!users.length) {
    console.warn('No administrator exists. Set BOOTSTRAP_ADMIN_USERNAME and BOOTSTRAP_ADMIN_PASSWORD, then run db:seed again.');
  }

  console.log('Equipment, failure library, and immutable master diagram seeded where absent.');
} catch (error) {
  console.error(`Database seeding failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}
