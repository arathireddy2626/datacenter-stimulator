import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import express from 'express';
import { getPool } from './db.js';
import { importLocalState, localImportId } from './localImport.js';

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = 'dc-sim-session';
const loginAttempts = new Map();
const eventStreams = new Set();
const asyncRoute = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

function publishUpdate(type, userIds = null) {
  const targets = userIds ? new Set(userIds) : null;
  const message = `event: update\ndata: ${JSON.stringify({ type })}\n\n`;
  for (const stream of eventStreams) {
    if ((!targets || targets.has(stream.userId)) && !stream.res.destroyed && !stream.res.writableEnded) {
      stream.res.write(message);
    }
  }
}

function hashToken(token) {
  return createHash('sha256').update(token).digest();
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString('base64url')}:${Buffer.from(hash).toString('base64url')}`;
}

async function verifyPassword(password, stored) {
  const [saltText, hashText] = String(stored || '').split(':');
  if (!saltText || !hashText) return false;
  const expected = Buffer.from(hashText, 'base64url');
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltText, 'base64url'), expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function cookieOptions(maxAge) {
  const secure = process.env.COOKIE_SECURE === 'true' ? '; Secure' : '';
  return `Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function safeUser(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    name: user.name,
    phone: user.phone,
    role: user.role,
    trainingRole: user.training_role || undefined,
    active: Boolean(user.active),
    mustChange: Boolean(user.must_change_password),
    createdAt: user.created_at,
  };
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in is required.' });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: 'You do not have permission to do this.' });
    next();
  };
}

const authRequired = requireRole('admin', 'instructor', 'student', 'viewer');

async function authenticate(req, res, next) {
  const token = (req.headers.cookie || '')
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1);
  if (!token) return next();
  const pool = getPool();
  const [rows] = await pool.execute(
    `SELECT u.*, s.expires_at
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP(3) AND u.active = TRUE`,
    [hashToken(decodeURIComponent(token))],
  );
  if (rows[0]) req.user = rows[0];
  next();
}

export function requireAdministrator(req, res, next) {
  authenticate(req, res, () => {
    if (!req.user) return res.status(401).json({ error: 'Sign in is required.' });
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Administrator access is required.' });
    if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
      return res.status(403).json({ error: 'A same-origin request is required.' });
    }
    next();
  }).catch(next);
}

async function recordActivity(pool, userId, type, detail, questionId = null) {
  await pool.execute(
    'INSERT INTO activities (user_id, event_type, detail, question_id) VALUES (?, ?, ?, ?)',
    [userId || null, type, detail.slice(0, 1000), questionId],
  );
  publishUpdate('activity');
}

function publicQuestionNumber(number) {
  return `Q-${String(number).padStart(6, '0')}`;
}

function temporaryPassword() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const pick = (characters) => characters[randomBytes(1)[0] % characters.length];
  const chars = Array.from({ length: 10 }, () => pick(letters));
  chars.push(pick(digits), pick(digits));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBytes(1)[0] % (i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function parseJson(value) {
  return typeof value === 'string' ? JSON.parse(value) : value;
}

function questionRow(row) {
  return {
    id: row.id,
    questionNumber: publicQuestionNumber(row.question_number),
    instructorId: row.instructor_id,
    prompt: row.prompt,
    questionType: row.question_type,
    groupId: row.group_id,
    equipment: { id: row.equipment_id, name: row.equipment_name, kind: row.equipment_kind },
    failure: {
      id: row.failure_id,
      title: row.failure_title,
      severity: row.failure_severity,
      expectedAction: row.expected_action,
    },
    createdAt: row.created_at,
    scenario: {
      createdAt: row.scenario_created_at,
      occurredAt: row.occurred_at,
    },
    diagram: {
      masterRevision: row.master_revision,
      nodes: parseJson(row.nodes),
      links: parseJson(row.links),
      savedAt: row.diagram_saved_at,
    },
  };
}

export function createApiRouter() {
  const router = express.Router();
  router.use(express.json({ limit: '2mb' }));
  router.use((req, res, next) => {
    authenticate(req, res, next).catch(next);
  });
  router.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) &&
        req.headers['x-requested-with'] !== 'XMLHttpRequest') {
      return res.status(403).json({ error: 'A same-origin request is required.' });
    }
    next();
  });

  router.get('/events', authRequired, (req, res) => {
    res.set({
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'Content-Type': 'text/event-stream',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    const stream = { res, userId: req.user.id };
    eventStreams.add(stream);
    res.write(': connected\n\n');
    const heartbeat = setInterval(() => {
      if (!res.destroyed && !res.writableEnded) res.write(': keep-alive\n\n');
    }, 20_000);
    res.on('close', () => {
      clearInterval(heartbeat);
      eventStreams.delete(stream);
    });
  });

  router.post('/auth/login', asyncRoute(async (req, res) => {
    const now = Date.now();
    const address = req.ip || req.socket.remoteAddress || 'unknown';
    const attempts = (loginAttempts.get(address) || []).filter((time) => now - time < 60_000);
    if (attempts.length >= 10) return res.status(429).json({ error: 'Too many sign-in attempts. Try again in a minute.' });
    attempts.push(now);
    loginAttempts.set(address, attempts);
    if (loginAttempts.size > 2000) {
      for (const [ip, times] of loginAttempts) {
        if (!times.length || now - times[times.length - 1] >= 60_000) loginAttempts.delete(ip);
      }
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) return res.status(400).json({ error: 'Username and password are required.' });
    const pool = getPool();
    const [rows] = await pool.execute('SELECT * FROM users WHERE username = ? LIMIT 1', [username]);
    const user = rows[0];
    if (!user || !user.active || !(await verifyPassword(password, user.password_hash))) {
      return res.status(401).json({ error: 'Username or password is incorrect.' });
    }
    loginAttempts.delete(address);
    const token = randomBytes(32).toString('base64url');
    await pool.execute('DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP(3)');
    await pool.execute(
      'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 8 HOUR))',
      [hashToken(token), user.id],
    );
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; ${cookieOptions(8 * 60 * 60)}`);
    await recordActivity(pool, user.id, 'login', 'Signed in');
    res.json({ user: safeUser(user) });
  }));

  router.get('/auth/session', asyncRoute(async (req, res) => {
    res.json({ user: req.user ? safeUser(req.user) : null });
  }));

  router.post('/auth/logout', asyncRoute(async (req, res) => {
    const pool = getPool();
    const token = (req.headers.cookie || '')
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${COOKIE_NAME}=`))
      ?.slice(COOKIE_NAME.length + 1);
    if (token) await pool.execute('DELETE FROM sessions WHERE token_hash = ?', [hashToken(decodeURIComponent(token))]);
    if (req.user) await recordActivity(pool, req.user.id, 'logout', 'Signed out');
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; ${cookieOptions(0)}`);
    res.json({ ok: true });
  }));

  router.post('/auth/password', authRequired, asyncRoute(async (req, res) => {
    const password = req.body?.password;
    if (typeof password !== 'string' || password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return res.status(400).json({ error: 'Use at least 8 characters, including a letter and a number.' });
    }
    const pool = getPool();
    const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
    if (await verifyPassword(password, rows[0].password_hash)) {
      return res.status(400).json({ error: 'Choose a password different from your current password.' });
    }
    await pool.execute(
      'UPDATE users SET password_hash = ?, must_change_password = FALSE WHERE id = ?',
      [await hashPassword(password), req.user.id],
    );
    await recordActivity(pool, req.user.id, 'password', 'Changed account password');
    res.json({ ok: true });
  }));

  router.post('/auth/requests', asyncRoute(async (req, res) => {
    const { first, last, username, email, phone, role } = req.body || {};
    const cleanUsername = typeof username === 'string' ? username.trim().toLowerCase() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (typeof first !== 'string' || !first.trim() || typeof last !== 'string' || !last.trim()) {
      return res.status(400).json({ error: 'First and last names are required.' });
    }
    if (!/^[a-z0-9._-]{3,20}$/.test(cleanUsername) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Enter a valid username and email address.' });
    }
    if (!['student', 'instructor', 'viewer'].includes(role) || typeof phone !== 'string' || phone.trim().length < 7) {
      return res.status(400).json({ error: 'Choose a valid role and enter a phone number.' });
    }
    const pool = getPool();
    const [existing] = await pool.execute(
      `SELECT username FROM users WHERE username = ? OR email = ?
       UNION SELECT username FROM account_requests WHERE username = ? OR email = ?`,
      [cleanUsername, cleanEmail, cleanUsername, cleanEmail],
    );
    if (existing.length) return res.status(409).json({ error: 'That username or email already has an account or request.' });
    await pool.execute(
      `INSERT INTO account_requests
       (id, first_name, last_name, username, email, phone, requested_role)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [randomUUID(), first.trim(), last.trim(), cleanUsername, cleanEmail, phone.trim(), role],
    );
    publishUpdate('admin-data');
    res.status(201).json({ ok: true });
  }));

  router.get('/admin/requests', requireRole('admin'), asyncRoute(async (req, res) => {
    const [rows] = await getPool().execute(
      `SELECT id, first_name AS first, last_name AS last, username, email, phone,
              requested_role AS role, status, reason, created_at AS at, decided_at AS decidedAt
       FROM account_requests ORDER BY created_at DESC`,
    );
    res.json({ requests: rows });
  }));

  router.post('/admin/requests/:id/decision', requireRole('admin'), asyncRoute(async (req, res) => {
    const { approve, reason = '', trainingRole, instructorGroupIds = [] } = req.body || {};
    if (typeof approve !== 'boolean' || typeof reason !== 'string' || !Array.isArray(instructorGroupIds)) {
      return res.status(400).json({ error: 'A valid account decision is required.' });
    }
    const pool = getPool();
    const connection = await pool.getConnection();
    let tempPassword;
    let newUser;
    try {
      await connection.beginTransaction();
      const [requests] = await connection.execute('SELECT * FROM account_requests WHERE id = ? FOR UPDATE', [req.params.id]);
      const request = requests[0];
      if (!request || request.status !== 'pending') {
        await connection.rollback();
        return res.status(404).json({ error: 'Pending account request not found.' });
      }
      if (approve) {
        if (request.requested_role === 'instructor' && instructorGroupIds.length) {
          const [groups] = await connection.execute(
            `SELECT id FROM \`groups\` WHERE id IN (${instructorGroupIds.map(() => '?').join(',')})`,
            instructorGroupIds,
          );
          if (groups.length !== new Set(instructorGroupIds).size) {
            await connection.rollback();
            return res.status(400).json({ error: 'One or more selected groups do not exist.' });
          }
        } else if (request.requested_role !== 'instructor' && instructorGroupIds.length) {
          await connection.rollback();
          return res.status(400).json({ error: 'Only instructors can be assigned to groups during approval.' });
        }
        tempPassword = temporaryPassword();
        const id = randomUUID();
        await connection.execute(
          `INSERT INTO users (id, username, email, password_hash, name, phone, role, training_role, must_change_password)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)`,
          [
            id,
            request.username,
            request.email,
            await hashPassword(tempPassword),
            `${request.first_name} ${request.last_name}`,
            request.phone,
            request.requested_role,
            request.requested_role === 'instructor' ? trainingRole || 'technician' : null,
          ],
        );
        for (const groupId of instructorGroupIds) {
          await connection.execute(
            `INSERT INTO group_memberships (group_id, user_id, member_role, added_by)
             VALUES (?, ?, 'instructor', ?)`,
            [groupId, id, req.user.id],
          );
        }
        newUser = { id, username: request.username, email: request.email, role: request.requested_role };
      }
      await connection.execute(
        `UPDATE account_requests
         SET status = ?, reason = ?, decided_by = ?, decided_at = UTC_TIMESTAMP(3)
         WHERE id = ?`,
        [approve ? 'approved' : 'rejected', reason.trim() || null, req.user.id, request.id],
      );
      await connection.commit();
      await recordActivity(pool, req.user.id, approve ? 'request_approved' : 'request_rejected', `${approve ? 'Approved' : 'Rejected'} account request ${request.username}`);
      publishUpdate('admin-data');
      if (instructorGroupIds.length) publishUpdate('groups');
      res.json({ ok: true, user: newUser, tempPassword });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.get('/admin/users', requireRole('admin'), asyncRoute(async (req, res) => {
    const [rows] = await getPool().execute(
      `SELECT id, username, email, name, phone, role, training_role, active,
              must_change_password, created_at
       FROM users ORDER BY name`,
    );
    res.json({ users: rows.map(safeUser) });
  }));

  router.post('/admin/users/:id/reset-password', requireRole('admin'), asyncRoute(async (req, res) => {
    if (req.params.id === req.user.id) {
      return res.status(400).json({ error: 'Use the signed-in password-change screen for your own account.' });
    }
    const temporary = temporaryPassword();
    const [result] = await getPool().execute(
      `UPDATE users SET password_hash = ?, must_change_password = TRUE
       WHERE id = ? AND role <> 'admin'`,
      [await hashPassword(temporary), req.params.id],
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Non-administrator account not found.' });
    await getPool().execute('DELETE FROM sessions WHERE user_id = ?', [req.params.id]);
    await recordActivity(getPool(), req.user.id, 'password_reset', `Issued a temporary password for user ${req.params.id}`);
    publishUpdate('admin-data');
    res.json({ temporaryPassword: temporary });
  }));

  router.get('/admin/local-import/status', requireRole('admin'), asyncRoute(async (_req, res) => {
    const [rows] = await getPool().execute(
      'SELECT imported_at AS importedAt, record_counts AS recordCounts FROM local_data_imports WHERE id = ?',
      [localImportId],
    );
    res.json({
      imported: Boolean(rows.length),
      importedAt: rows[0]?.importedAt || null,
      recordCounts: rows[0]?.recordCounts || null,
    });
  }));

  router.post('/admin/local-import', requireRole('admin'), asyncRoute(async (req, res) => {
    const counts = await importLocalState(getPool(), {
      id: req.user.id,
      username: req.user.username,
      state: req.body?.state,
    });
    publishUpdate('admin-data');
    publishUpdate('groups');
    res.status(201).json({ ok: true, counts });
  }));

  router.patch('/admin/users/:id', requireRole('admin'), asyncRoute(async (req, res) => {
    if (typeof req.body?.active !== 'boolean') return res.status(400).json({ error: 'An active status is required.' });
    if (req.params.id === req.user.id && !req.body.active) return res.status(400).json({ error: 'You cannot disable your own account.' });
    const pool = getPool();
    const [result] = await pool.execute('UPDATE users SET active = ? WHERE id = ?', [req.body.active, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'User not found.' });
    if (!req.body.active) await pool.execute('DELETE FROM sessions WHERE user_id = ?', [req.params.id]);
    publishUpdate('admin-data');
    publishUpdate('groups');
    res.json({ ok: true });
  }));

  router.get('/admin/groups', requireRole('admin'), asyncRoute(async (req, res) => {
    const [groups] = await getPool().execute('SELECT id, name, created_at FROM `groups` ORDER BY name');
    const [members] = await getPool().execute(
      `SELECT group_id, user_id, member_role FROM group_memberships ORDER BY added_at`,
    );
    res.json({
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        createdAt: group.created_at,
        instructorIds: members.filter((m) => m.group_id === group.id && m.member_role === 'instructor').map((m) => m.user_id),
        studentIds: members.filter((m) => m.group_id === group.id && m.member_role === 'student').map((m) => m.user_id),
      })),
    });
  }));

  router.get('/groups', authRequired, asyncRoute(async (req, res) => {
    const pool = getPool();
    if (req.user.role === 'student') {
      const [rows] = await pool.execute(
        `SELECT g.id, g.name FROM \`groups\` g
         JOIN group_memberships own ON own.group_id = g.id AND own.user_id = ?
         ORDER BY g.name`,
        [req.user.id],
      );
      return res.json({
        groups: rows.map((row) => ({ id: row.id, name: row.name, instructorIds: [], studentIds: [], instructors: [], students: [] })),
      });
    }
    let predicate = '';
    const params = [];
    if (req.user.role === 'instructor') {
      predicate = 'WHERE g.id IN (SELECT group_id FROM group_memberships WHERE user_id = ?)';
      params.push(req.user.id);
    }
    const [rows] = await pool.execute(
      `SELECT g.id, g.name, gm.user_id, gm.member_role, u.name AS member_name
       FROM \`groups\` g
       LEFT JOIN group_memberships gm ON gm.group_id = g.id
       LEFT JOIN users u ON u.id = gm.user_id AND u.active = TRUE
       ${predicate} ORDER BY g.name`,
      params,
    );
    const groups = new Map();
    for (const row of rows) {
      if (!groups.has(row.id)) {
        groups.set(row.id, { id: row.id, name: row.name, instructorIds: [], studentIds: [], instructors: [], students: [] });
      }
      if (!row.member_role || !row.member_name) continue;
      if (row.member_role === 'instructor') {
        groups.get(row.id).instructorIds.push(row.user_id);
        groups.get(row.id).instructors.push({ id: row.user_id, name: row.member_name });
      }
      if (row.member_role === 'student') {
        groups.get(row.id).studentIds.push(row.user_id);
        groups.get(row.id).students.push({ id: row.user_id, name: row.member_name });
      }
    }
    res.json({ groups: [...groups.values()] });
  }));

  router.get('/equipment', authRequired, asyncRoute(async (req, res) => {
    const [equipment] = await getPool().execute(
      'SELECT id, name, kind, is_custom AS isCustom FROM equipment ORDER BY name',
    );
    res.json({ equipment });
  }));

  router.get('/instructor/students', requireRole('instructor'), asyncRoute(async (req, res) => {
    const [students] = await getPool().execute(
      `SELECT DISTINCT u.id, u.name, u.username
       FROM group_memberships instructor_membership
       JOIN group_memberships student_membership
         ON student_membership.group_id = instructor_membership.group_id
        AND student_membership.member_role = 'student'
       JOIN users u ON u.id = student_membership.user_id AND u.active = TRUE
       WHERE instructor_membership.user_id = ? AND instructor_membership.member_role = 'instructor'
       ORDER BY u.name`,
      [req.user.id],
    );
    res.json({ students });
  }));

  router.get('/instructor/unassigned-students', requireRole('instructor'), asyncRoute(async (req, res) => {
    const groupId = typeof req.query.groupId === 'string' ? req.query.groupId : '';
    const pool = getPool();
    const [owned] = await pool.execute(
      `SELECT 1 FROM group_memberships
       WHERE group_id = ? AND user_id = ? AND member_role = 'instructor'`,
      [groupId, req.user.id],
    );
    if (!owned.length) return res.status(403).json({ error: 'You do not manage the selected group.' });
    const [students] = await pool.execute(
      `SELECT u.id, u.name, u.username
       FROM users u
       WHERE u.role = 'student' AND u.active = TRUE
         AND NOT EXISTS (
           SELECT 1 FROM group_memberships gm WHERE gm.group_id = ? AND gm.user_id = u.id
         )
       ORDER BY u.name`,
      [groupId],
    );
    res.json({ students });
  }));

  router.post('/admin/equipment', requireRole('admin'), asyncRoute(async (req, res) => {
    const { id, name, kind, details } = req.body || {};
    if (![id, name, kind].every((value) => typeof value === 'string' && value.trim()) ||
        id.length > 80 || name.length > 160 || kind.length > 60) {
      return res.status(400).json({ error: 'Equipment ID, name, and kind are required.' });
    }
    await getPool().execute(
      'INSERT INTO equipment (id, name, kind, details, is_custom) VALUES (?, ?, ?, ?, TRUE)',
      [id.trim(), name.trim(), kind.trim(), JSON.stringify(details || {})],
    );
    publishUpdate('admin-data');
    publishUpdate('catalog');
    res.status(201).json({ equipment: { id: id.trim(), name: name.trim(), kind: kind.trim(), isCustom: true } });
  }));

  router.post('/admin/groups', requireRole('admin'), asyncRoute(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const instructorIds = req.body?.instructorIds;
    if (!name || name.length > 120 || !Array.isArray(instructorIds) || instructorIds.length === 0) {
      return res.status(400).json({ error: 'A group name and at least one instructor are required.' });
    }
    const pool = getPool();
    const id = randomUUID();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [instructors] = await connection.execute(
        `SELECT id FROM users WHERE role = 'instructor' AND active = TRUE AND id IN (${instructorIds.map(() => '?').join(',')})`,
        instructorIds,
      );
      if (instructors.length !== new Set(instructorIds).size) {
        await connection.rollback();
        return res.status(400).json({ error: 'Select active instructor accounts only.' });
      }
      await connection.execute('INSERT INTO `groups` (id, name, created_by) VALUES (?, ?, ?)', [id, name, req.user.id]);
      for (const instructorId of instructorIds) {
        await connection.execute(
          `INSERT INTO group_memberships (group_id, user_id, member_role, added_by)
           VALUES (?, ?, 'instructor', ?)`,
          [id, instructorId, req.user.id],
        );
      }
      await connection.commit();
      await recordActivity(pool, req.user.id, 'group_created', `Created group ${name}`);
      publishUpdate('admin-data');
      publishUpdate('groups');
      res.status(201).json({ group: { id, name, instructorIds, studentIds: [] } });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.put('/admin/groups/:id', requireRole('admin'), asyncRoute(async (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const instructorIds = req.body?.instructorIds;
    const studentIds = req.body?.studentIds;
    if (!name || name.length > 120 || !Array.isArray(instructorIds) || !Array.isArray(studentIds)) {
      return res.status(400).json({ error: 'A name, instructor list, and student list are required.' });
    }
    const pool = getPool();
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [groups] = await connection.execute('SELECT id FROM `groups` WHERE id = ? FOR UPDATE', [req.params.id]);
      if (!groups.length) {
        await connection.rollback();
        return res.status(404).json({ error: 'Group not found.' });
      }
      const members = [...new Set([...instructorIds, ...studentIds])];
      if (members.length) {
        const [valid] = await connection.execute(
          `SELECT id, role FROM users WHERE active = TRUE AND id IN (${members.map(() => '?').join(',')})`,
          members,
        );
        const roles = new Map(valid.map((u) => [u.id, u.role]));
        if (instructorIds.some((id) => roles.get(id) !== 'instructor') || studentIds.some((id) => roles.get(id) !== 'student')) {
          await connection.rollback();
          return res.status(400).json({ error: 'Group membership roles must match active user roles.' });
        }
      }
      if (!instructorIds.length) {
        await connection.rollback();
        return res.status(400).json({ error: 'Every group must have at least one instructor.' });
      }
      await connection.execute('UPDATE `groups` SET name = ? WHERE id = ?', [name, req.params.id]);
      await connection.execute('DELETE FROM group_memberships WHERE group_id = ?', [req.params.id]);
      for (const [ids, role] of [[instructorIds, 'instructor'], [studentIds, 'student']]) {
        for (const userId of new Set(ids)) {
          await connection.execute(
            'INSERT INTO group_memberships (group_id, user_id, member_role, added_by) VALUES (?, ?, ?, ?)',
            [req.params.id, userId, role, req.user.id],
          );
        }
      }
      await connection.commit();
      await recordActivity(pool, req.user.id, 'group_updated', `Updated group ${name}`);
      publishUpdate('admin-data');
      publishUpdate('groups');
      res.json({ ok: true });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.delete('/admin/groups/:id', requireRole('admin'), asyncRoute(async (req, res) => {
    const [result] = await getPool().execute('DELETE FROM `groups` WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: 'Group not found.' });
    publishUpdate('admin-data');
    publishUpdate('groups');
    res.json({ ok: true });
  }));

  router.post('/groups/:id/students', requireRole('admin', 'instructor'), asyncRoute(async (req, res) => {
    const studentId = req.body?.studentId;
    if (typeof studentId !== 'string') return res.status(400).json({ error: 'A student ID is required.' });
    const pool = getPool();
    if (req.user.role === 'instructor') {
      const [owned] = await pool.execute(
        `SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND member_role = 'instructor'`,
        [req.params.id, req.user.id],
      );
      if (!owned.length) return res.status(403).json({ error: 'You do not manage this group.' });
    }
    const [students] = await pool.execute(`SELECT id FROM users WHERE id = ? AND role = 'student' AND active = TRUE`, [studentId]);
    if (!students.length) return res.status(404).json({ error: 'Active student not found.' });
    await pool.execute(
      `INSERT INTO group_memberships (group_id, user_id, member_role, added_by)
       VALUES (?, ?, 'student', ?)
       ON DUPLICATE KEY UPDATE added_by = VALUES(added_by)`,
      [req.params.id, studentId, req.user.id],
    );
    await recordActivity(pool, req.user.id, 'student_added_to_group', `Added student ${studentId} to group ${req.params.id}`);
    publishUpdate('admin-data');
    publishUpdate('groups');
    res.status(201).json({ ok: true });
  }));

  router.delete('/groups/:id/students/:studentId', requireRole('admin', 'instructor'), asyncRoute(async (req, res) => {
    const pool = getPool();
    if (req.user.role === 'instructor') {
      const [owned] = await pool.execute(
        `SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND member_role = 'instructor'`,
        [req.params.id, req.user.id],
      );
      if (!owned.length) return res.status(403).json({ error: 'You do not manage this group.' });
    }
    await pool.execute(
      `DELETE FROM group_memberships WHERE group_id = ? AND user_id = ? AND member_role = 'student'`,
      [req.params.id, req.params.studentId],
    );
    await recordActivity(pool, req.user.id, 'student_removed_from_group', `Removed student ${req.params.studentId} from group ${req.params.id}`);
    publishUpdate('admin-data');
    publishUpdate('groups');
    res.json({ ok: true });
  }));

  router.get('/failure-library', authRequired, asyncRoute(async (req, res) => {
    const [failures] = await getPool().execute(
      `SELECT id, equipment_kind AS kind, title, severity AS sev, expected_action AS expectedAction, is_predefined
       FROM failures ORDER BY equipment_kind, title`,
    );
    res.json({ failures });
  }));

  router.post('/admin/failures', requireRole('admin'), asyncRoute(async (req, res) => {
    const { kind, title, severity, expectedAction } = req.body || {};
    if (![kind, title, expectedAction].every((v) => typeof v === 'string' && v.trim()) ||
        !['warning', 'critical'].includes(severity)) {
      return res.status(400).json({ error: 'Equipment kind, title, severity, and expected action are required.' });
    }
    const [equipmentKinds] = await getPool().execute('SELECT 1 FROM equipment WHERE kind = ? LIMIT 1', [kind.trim()]);
    if (!equipmentKinds.length) return res.status(400).json({ error: 'Choose an equipment type present in the equipment catalog.' });
    const failure = { id: randomUUID(), kind: kind.trim(), title: title.trim(), severity, expectedAction: expectedAction.trim() };
    await getPool().execute(
      `INSERT INTO failures (id, equipment_kind, title, severity, expected_action, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [failure.id, failure.kind, failure.title, failure.severity, failure.expectedAction, req.user.id],
    );
    publishUpdate('admin-data');
    publishUpdate('catalog');
    res.status(201).json({ failure });
  }));

  router.delete('/admin/failures/:id', requireRole('admin'), asyncRoute(async (req, res) => {
    const [result] = await getPool().execute(
      'DELETE FROM failures WHERE id = ? AND is_predefined = FALSE',
      [req.params.id],
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Custom failure not found.' });
    publishUpdate('admin-data');
    publishUpdate('catalog');
    res.json({ ok: true });
  }));

  router.get('/topology/master', authRequired, asyncRoute(async (req, res) => {
    const [rows] = await getPool().execute('SELECT revision, diagram FROM master_topology WHERE id = 1');
    if (!rows.length) return res.status(503).json({ error: 'Master topology has not been seeded. Run npm run db:seed.' });
    res.json({ revision: rows[0].revision, diagram: parseJson(rows[0].diagram) });
  }));

  const questionSelect = `
    SELECT q.id, q.question_number, q.instructor_id, q.prompt, q.question_type, q.group_id,
           q.created_at, sc.equipment_id, e.name AS equipment_name, e.kind AS equipment_kind,
           sc.failure_id, f.title AS failure_title, f.severity AS failure_severity,
           f.expected_action, sc.created_at AS scenario_created_at, sc.occurred_at,
           d.master_revision, d.nodes, d.links, d.saved_at AS diagram_saved_at
    FROM questions q
    JOIN scenarios sc ON sc.question_id = q.id
    JOIN equipment e ON e.id = sc.equipment_id
    JOIN failures f ON f.id = sc.failure_id
    JOIN question_diagrams d ON d.question_id = q.id`;

  router.get('/questions', authRequired, asyncRoute(async (req, res) => {
    const pool = getPool();
    let filter = '';
    let params = [];
    if (req.user.role === 'instructor') {
      filter = ' WHERE q.instructor_id = ?';
      params = [req.user.id];
    } else if (req.user.role === 'student') {
      filter = ' JOIN question_assignments qa ON qa.question_id = q.id WHERE qa.student_id = ?';
      params = [req.user.id];
    }
    const [rows] = await pool.execute(`${questionSelect}${filter} ORDER BY q.created_at DESC`, params);
    const questions = rows.map(questionRow);
    if (questions.length) {
      const questionIds = questions.map((question) => question.id);
      let responseFilter = `WHERE r.question_id IN (${questionIds.map(() => '?').join(',')})`;
      const responseParams = [...questionIds];
      if (req.user.role === 'student') {
        responseFilter += ' AND r.student_id = ?';
        responseParams.push(req.user.id);
      }
      const [responses] = await pool.execute(
        `SELECT r.student_id AS studentId, u.name AS studentName, r.answer, r.submitted_at AS submittedAt,
                r.question_id AS questionId, r.score, r.feedback, r.graded_by AS gradedBy,
                r.graded_at AS gradedAt, r.feedback_at AS feedbackAt
         FROM student_responses r JOIN users u ON u.id = r.student_id
         ${responseFilter} ORDER BY r.submitted_at`,
        responseParams,
      );
      const byQuestion = new Map(questions.map((question) => [question.id, []]));
      responses.forEach((response) => byQuestion.get(response.questionId)?.push(response));
      questions.forEach((question) => { question.responses = byQuestion.get(question.id); });
    }
    questions.forEach((question) => { question.responses = question.responses || []; });
    res.json({ questions });
  }));

  router.post('/questions', requireRole('instructor'), asyncRoute(async (req, res) => {
    const { prompt, questionType, groupId, studentIds = [], equipmentId, failureId } = req.body || {};
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 5000 ||
        !['group', 'individual'].includes(questionType) || typeof equipmentId !== 'string' ||
        typeof failureId !== 'string' || !Array.isArray(studentIds)) {
      return res.status(400).json({ error: 'Question text, type, equipment, and failure are required.' });
    }
    if (questionType === 'group' && typeof groupId !== 'string') {
      return res.status(400).json({ error: 'Choose a group for a group-based question.' });
    }
    if (questionType === 'individual' && !studentIds.length) {
      return res.status(400).json({ error: 'Choose at least one student for an individual question.' });
    }

    const pool = getPool();
    const connection = await pool.getConnection();
    const questionId = randomUUID();
    try {
      await connection.beginTransaction();
      const [masterRows] = await connection.execute('SELECT revision, diagram FROM master_topology WHERE id = 1 FOR SHARE');
      if (!masterRows.length) {
        await connection.rollback();
        return res.status(503).json({ error: 'Master topology has not been seeded. Run npm run db:seed.' });
      }
      const [equipmentRows] = await connection.execute('SELECT id, kind FROM equipment WHERE id = ?', [equipmentId]);
      const [failureRows] = await connection.execute('SELECT id, equipment_kind FROM failures WHERE id = ?', [failureId]);
      if (!equipmentRows.length || !failureRows.length || equipmentRows[0].kind !== failureRows[0].equipment_kind) {
        await connection.rollback();
        return res.status(400).json({ error: 'Choose a valid failure for the selected equipment.' });
      }

      let assignedStudents;
      if (questionType === 'group') {
        const [owned] = await connection.execute(
          `SELECT 1 FROM group_memberships WHERE group_id = ? AND user_id = ? AND member_role = 'instructor'`,
          [groupId, req.user.id],
        );
        if (!owned.length) {
          await connection.rollback();
          return res.status(403).json({ error: 'You do not manage the selected group.' });
        }
        const [students] = await connection.execute(
          `SELECT gm.user_id FROM group_memberships gm
           JOIN users u ON u.id = gm.user_id AND u.active = TRUE
           WHERE gm.group_id = ? AND gm.member_role = 'student'`,
          [groupId],
        );
        assignedStudents = students.map((row) => row.user_id);
        if (!assignedStudents.length) {
          await connection.rollback();
          return res.status(400).json({ error: 'The selected group has no active students.' });
        }
      } else {
        const uniqueStudentIds = [...new Set(studentIds)];
        const [students] = await connection.execute(
          `SELECT DISTINCT gm.user_id FROM group_memberships gm
           JOIN group_memberships gi ON gi.group_id = gm.group_id
           JOIN users u ON u.id = gm.user_id AND u.active = TRUE
           WHERE gi.user_id = ? AND gi.member_role = 'instructor'
             AND gm.member_role = 'student'
             AND gm.user_id IN (${uniqueStudentIds.map(() => '?').join(',')})`,
          [req.user.id, ...uniqueStudentIds],
        );
        assignedStudents = students.map((row) => row.user_id);
        if (assignedStudents.length !== uniqueStudentIds.length) {
          await connection.rollback();
          return res.status(403).json({ error: 'You can assign individual questions only to students in your groups.' });
        }
      }
      const [result] = await connection.execute(
        `INSERT INTO questions (id, instructor_id, prompt, question_type, group_id)
         VALUES (?, ?, ?, ?, ?)`,
        [questionId, req.user.id, prompt.trim(), questionType, questionType === 'group' ? groupId : null],
      );
      await connection.execute(
        `INSERT INTO scenarios (id, question_id, equipment_id, failure_id, instructor_id)
         VALUES (?, ?, ?, ?, ?)`,
        [randomUUID(), questionId, equipmentId, failureId, req.user.id],
      );
      const master = parseJson(masterRows[0].diagram);
      await connection.execute(
        `INSERT INTO question_diagrams (question_id, master_revision, nodes, links)
         VALUES (?, ?, ?, ?)`,
        [questionId, masterRows[0].revision, JSON.stringify(master.nodes), JSON.stringify(master.links)],
      );
      for (const studentId of assignedStudents) {
        await connection.execute(
          'INSERT INTO question_assignments (question_id, student_id, assigned_by) VALUES (?, ?, ?)',
          [questionId, studentId, req.user.id],
        );
      }
      await connection.commit();
      await recordActivity(pool, req.user.id, 'question_created', `Created ${publicQuestionNumber(result.insertId)}`, questionId);
      publishUpdate('questions');
      publishUpdate('question-assigned', assignedStudents);
      res.status(201).json({ id: questionId, questionNumber: publicQuestionNumber(result.insertId), assignedCount: assignedStudents.length });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }));

  router.put('/questions/:id/diagram/connections', requireRole('instructor'), asyncRoute(async (req, res) => {
    const links = req.body?.links;
    if (!Array.isArray(links) || links.length > 500) return res.status(400).json({ error: 'A valid connection list is required.' });
    const pool = getPool();
    const [rows] = await pool.execute(
      `SELECT q.id, d.nodes FROM questions q
       JOIN question_diagrams d ON d.question_id = q.id
       WHERE q.id = ? AND q.instructor_id = ?`,
      [req.params.id, req.user.id],
    );
    if (!rows.length) return res.status(404).json({ error: 'Question diagram not found.' });
    const nodes = parseJson(rows[0].nodes);
    const nodeIds = new Set(nodes.map((node) => node.id));
    const normalized = [];
    const seen = new Set();
    for (const link of links) {
      if (!link || !nodeIds.has(link.from) || !nodeIds.has(link.to) || link.from === link.to) {
        return res.status(400).json({ error: 'Connections must join two different items on this question diagram.' });
      }
      const key = [link.from, link.to].sort().join(':');
      if (seen.has(key)) return res.status(400).json({ error: 'Duplicate connections are not allowed.' });
      seen.add(key);
      normalized.push({ from: link.from, to: link.to });
    }
    await pool.execute('UPDATE question_diagrams SET links = ? WHERE question_id = ?', [JSON.stringify(normalized), req.params.id]);
    await recordActivity(pool, req.user.id, 'diagram_updated', 'Updated question diagram connections', req.params.id);
    publishUpdate('questions');
    res.json({ ok: true });
  }));

  router.put('/questions/:id/answer', requireRole('student'), asyncRoute(async (req, res) => {
    const answer = req.body?.answer;
    if (typeof answer !== 'string' || !answer.trim() || answer.length > 20000) {
      return res.status(400).json({ error: 'Enter an answer of 1 to 20,000 characters.' });
    }
    const pool = getPool();
    const [assigned] = await pool.execute(
      `SELECT q.id FROM questions q JOIN question_assignments qa ON qa.question_id = q.id
       WHERE q.id = ? AND qa.student_id = ?`,
      [req.params.id, req.user.id],
    );
    if (!assigned.length) return res.status(404).json({ error: 'Assigned question not found.' });
    const [graded] = await pool.execute(
      'SELECT score FROM student_responses WHERE question_id = ? AND student_id = ?',
      [req.params.id, req.user.id],
    );
    if (graded[0]?.score !== null && graded.length) return res.status(409).json({ error: 'A graded answer can no longer be changed.' });
    await pool.execute(
      `INSERT INTO student_responses (id, question_id, student_id, answer)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE answer = VALUES(answer), submitted_at = UTC_TIMESTAMP(3)`,
      [randomUUID(), req.params.id, req.user.id, answer.trim()],
    );
    await recordActivity(pool, req.user.id, 'response_submitted', 'Submitted a textual answer', req.params.id);
    publishUpdate('questions');
    res.json({ ok: true });
  }));

  router.put('/questions/:id/responses/:studentId/grade', requireRole('instructor'), asyncRoute(async (req, res) => {
    const score = Number(req.body?.score);
    const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';
    if (!Number.isFinite(score) || score < 0 || score > 10 || feedback.length > 5000) {
      return res.status(400).json({ error: 'Enter a score from 0 to 10 and feedback up to 5,000 characters.' });
    }
    const pool = getPool();
    const [owned] = await pool.execute(
      'SELECT question_number FROM questions WHERE id = ? AND instructor_id = ?',
      [req.params.id, req.user.id],
    );
    if (!owned.length) return res.status(404).json({ error: 'Question not found.' });
    const [result] = await pool.execute(
      `UPDATE student_responses
       SET score = ?, feedback = ?, graded_by = ?, graded_at = UTC_TIMESTAMP(3), feedback_at = UTC_TIMESTAMP(3)
       WHERE question_id = ? AND student_id = ?`,
      [score, feedback || null, req.user.id, req.params.id, req.params.studentId],
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Student response not found.' });
    await recordActivity(pool, req.user.id, 'response_graded', `Graded ${publicQuestionNumber(owned[0].question_number)}`, req.params.id);
    publishUpdate('questions');
    res.json({ ok: true });
  }));

  router.get('/viewer/reports', requireRole('admin', 'viewer'), asyncRoute(async (req, res) => {
    const [rows] = await getPool().execute(
      `SELECT q.id AS questionId, q.question_number, q.prompt, q.question_type, q.created_at AS questionCreatedAt,
              sc.created_at AS scenarioCreatedAt, sc.occurred_at AS failureOccurredAt,
              e.name AS equipmentName, f.title AS failureTitle,
              g.name AS groupName, u.id AS studentId, u.name AS studentName,
              r.answer, r.submitted_at AS submittedAt, r.score, r.feedback,
              r.graded_at AS gradedAt, r.feedback_at AS feedbackAt
       FROM questions q
       JOIN question_assignments qa ON qa.question_id = q.id
       JOIN users u ON u.id = qa.student_id
       JOIN scenarios sc ON sc.question_id = q.id
       JOIN equipment e ON e.id = sc.equipment_id
       JOIN failures f ON f.id = sc.failure_id
       LEFT JOIN \`groups\` g ON g.id = q.group_id
       LEFT JOIN student_responses r ON r.question_id = q.id AND r.student_id = u.id
       ORDER BY q.created_at DESC, u.name`,
    );
    res.json({
      reports: rows.map((row) => ({
        ...row,
        questionNumber: publicQuestionNumber(row.question_number),
        responseType: row.question_type,
      })),
    });
  }));

  router.get('/activity', requireRole('admin', 'instructor', 'viewer'), asyncRoute(async (req, res) => {
    const pool = getPool();
    let filter = '';
    const params = [];
    if (req.user.role === 'instructor') {
      filter = `WHERE a.user_id = ? OR a.question_id IN (SELECT id FROM questions WHERE instructor_id = ?)`;
      params.push(req.user.id, req.user.id);
    }
    const [rows] = await pool.execute(
      `SELECT a.id, a.user_id AS userId, u.name, u.role, a.event_type AS type, a.detail,
              a.question_id AS questionId, a.created_at AS at
       FROM activities a LEFT JOIN users u ON u.id = a.user_id
       ${filter} ORDER BY a.created_at DESC LIMIT 2000`,
      params,
    );
    res.json({ activity: rows });
  }));

  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    console.error('Application API error:', error.message);
    if (error.code === 'LOCAL_IMPORT_ALREADY_DONE') return res.status(409).json({ error: error.message });
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That value is already in use.' });
    if (error.code === 'ECONNREFUSED' || error.code === 'ER_BAD_DB_ERROR' || error.code === 'PROTOCOL_CONNECTION_LOST') {
      return res.status(503).json({ error: 'MySQL is unavailable. Check the database settings and run the database migration.' });
    }
    if (error.code === 'ER_NO_SUCH_TABLE') {
      return res.status(503).json({ error: 'The application schema is missing. Run npm run db:migrate.' });
    }
    if (error.message.includes('MYSQL_DATABASE') || error.message.includes('MYSQL_USER')) {
      return res.status(503).json({ error: error.message });
    }
    res.status(500).json({ error: 'The application request failed. Check the server log for details.' });
  });
  return router;
}
