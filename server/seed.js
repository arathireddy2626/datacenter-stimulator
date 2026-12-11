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
  const seedDemoAccounts = process.argv.includes('--demo-accounts');
  if (seedDemoAccounts && process.env.NODE_ENV === 'production') {
    throw new Error('Demo accounts cannot be seeded when NODE_ENV is production.');
  }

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

  if (seedDemoAccounts) {
    const accounts = [
      {
        username: 'admin.demo',
        email: 'alex.admin.demo@equnix.test',
        name: 'Alex Admin (Demo)',
        role: 'admin',
        trainingRole: null,
        password: 'admin123',
      },
      {
        username: 'ivy.inspector',
        email: 'ivy.inspector@equnix.test',
        name: 'Ivy Inspector',
        role: 'instructor',
        trainingRole: 'technician',
        password: 'teach123',
      },
      {
        username: 'kira.adams',
        email: 'kira.adams@equnix.test',
        name: 'Kira Adams',
        role: 'student',
        trainingRole: null,
        password: 'learn123',
      },
    ];
    const seeded = {};

    for (const account of accounts) {
      const [matches] = await pool.execute(
        'SELECT id, username, email, role FROM users WHERE username = ? OR email = ? LIMIT 1',
        [account.username, account.email],
      );
      let id;
      if (matches.length) {
        const existing = matches[0];
        if (
          existing.username !== account.username ||
          existing.email !== account.email ||
          existing.role !== account.role
        ) {
          throw new Error(`Cannot seed ${account.username}: its username or email is already used by another account.`);
        }
        id = existing.id;
        await pool.execute(
          `UPDATE users
           SET name = ?, password_hash = ?, training_role = ?, active = TRUE, must_change_password = FALSE
           WHERE id = ?`,
          [account.name, await passwordHash(account.password), account.trainingRole, id],
        );
      } else {
        id = randomUUID();
        await pool.execute(
          `INSERT INTO users
             (id, username, email, password_hash, name, role, training_role, must_change_password)
           VALUES (?, ?, ?, ?, ?, ?, ?, FALSE)`,
          [
            id,
            account.username,
            account.email,
            await passwordHash(account.password),
            account.name,
            account.role,
            account.trainingRole,
          ],
        );
      }
      seeded[account.role] = id;
    }

    const groupNames = [
      'Demo Training Group',
      'Demo Cohort 1',
      'Demo Cohort 2',
      'Demo North Operations',
      'Demo South Operations',
      'Demo Night Shift',
      'Demo Incident Response',
      'Demo Leadership Lab',
    ];
    for (const name of groupNames) {
      const [existingGroups] = await pool.execute('SELECT id FROM `groups` WHERE name = ? LIMIT 1', [name]);
      const groupId = existingGroups[0]?.id || randomUUID();
      if (!existingGroups.length) {
        await pool.execute('INSERT INTO `groups` (id, name) VALUES (?, ?)', [groupId, name]);
      }
      for (const [userId, role] of [
        [seeded.instructor, 'instructor'],
        [seeded.student, 'student'],
      ]) {
        await pool.execute(
          `INSERT IGNORE INTO group_memberships (group_id, user_id, member_role)
           VALUES (?, ?, ?)`,
          [groupId, userId, role],
        );
      }
    }
    console.log(`Demo instructor and student accounts are ready in ${groupNames.length} groups.`);
  }

  console.log('Equipment, failure library, and immutable master diagram seeded where absent.');
} catch (error) {
  console.error(`Database seeding failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await closePool();
}
