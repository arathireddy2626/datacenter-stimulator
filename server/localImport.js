import { randomBytes, scrypt as scryptCallback } from 'node:crypto';
import { promisify } from 'node:util';
import { FAILURES as PREDEFINED_FAILURES } from '../src/portal/data.js';

const scrypt = promisify(scryptCallback);
const IMPORT_ID = 'equnix-v5-browser-local';
const ROLES = new Set(['admin', 'instructor', 'student', 'viewer']);
const TRAINING_ROLES = new Set(['technician', 'engineer', 'lead']);
const PREDEFINED_FAILURE_IDS = new Set(PREDEFINED_FAILURES.map((failure) => failure.id));

function requireRecord(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`The local ${label} data is invalid.`);
  }
  return value;
}

function records(value) {
  return Array.isArray(value) ? value : [];
}

function toDate(value) {
  const date = typeof value === 'number' ? new Date(value) : new Date(value || Date.now());
  return Number.isNaN(date.getTime()) ? new Date() : date;
}

function cleanText(value, maxLength, fallback = '') {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : fallback;
}

function removeSecrets(value) {
  if (Array.isArray(value)) return value.map(removeSecrets);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !/(password|token|secret|credential)/i.test(key))
      .map(([key, item]) => [key, removeSecrets(item)]),
  );
}

async function passwordHash(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `${salt.toString('base64url')}:${Buffer.from(hash).toString('base64url')}`;
}

function stateRecords(value) {
  if (Array.isArray(value)) return value.map((item, index) => [String(item?.id || index), item]);
  if (value && typeof value === 'object') return Object.entries(value);
  return [];
}

export async function importLocalState(pool, admin) {
  const state = requireRecord(admin.state, 'root');
  const counts = {
    users: 0,
    groups: 0,
    memberships: 0,
    failures: 0,
    accountRequests: 0,
    tickets: 0,
    responses: 0,
    actions: 0,
    topologies: 0,
    activities: 0,
    auxiliaryRecords: 0,
    excludedOutboxMessages: Number.isSafeInteger(state.outboxCount) ? state.outboxCount : 0,
    importedUsersNeedPasswordReset: 0,
  };
  const userMap = new Map();
  const groupMap = new Map();
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    try {
      await connection.execute(
        'INSERT INTO local_data_imports (id, imported_by, record_counts) VALUES (?, ?, ?)',
        [IMPORT_ID, admin.id, JSON.stringify({ status: 'in_progress' })],
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        const duplicate = new Error('The local browser data has already been imported.');
        duplicate.code = 'LOCAL_IMPORT_ALREADY_DONE';
        throw duplicate;
      }
      throw error;
    }

    for (const [index, user] of records(state.users).entries()) {
      if (!user || typeof user !== 'object') throw new Error(`Local user ${index + 1} is invalid.`);
      const username = cleanText(user.username, 32).toLowerCase();
      const email = cleanText(user.email, 254).toLowerCase();
      const name = cleanText(user.name, 160);
      if (!username || !email || !name || !ROLES.has(user.role)) {
        throw new Error(`Local user ${index + 1} is missing a valid username, email, name, or role.`);
      }
      if (user.role === 'admin' && username === admin.username) {
        userMap.set(String(user.id), admin.id);
        continue;
      }
      const [existing] = await connection.execute(
        'SELECT id, role FROM users WHERE username = ? OR email = ?',
        [username, email],
      );
      if (existing.length) {
        const ids = new Set(existing.map((row) => row.id));
        if (ids.size !== 1 || existing[0].role !== user.role) {
          throw new Error(`Local account "${username}" conflicts with a different MySQL account.`);
        }
        userMap.set(String(user.id), existing[0].id);
        continue;
      }
      if (user.role === 'admin') {
        throw new Error(`The local administrator "${username}" does not match the signed-in MySQL administrator.`);
      }
      const id = cleanText(user.id, 36) || randomBytes(16).toString('hex');
      const randomInitialPassword = randomBytes(32).toString('base64url');
      await connection.execute(
        `INSERT INTO users
         (id, username, email, password_hash, name, phone, role, training_role, active, must_change_password, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, ?)`,
        [
          id,
          username,
          email,
          await passwordHash(randomInitialPassword),
          name,
          cleanText(user.phone, 32) || null,
          user.role,
          TRAINING_ROLES.has(user.trainingRole) ? user.trainingRole : null,
          user.active !== false,
          toDate(user.createdAt),
        ],
      );
      userMap.set(String(user.id), id);
      counts.users += 1;
      counts.importedUsersNeedPasswordReset += 1;
    }

    for (const [index, group] of records(state.groups).entries()) {
      if (!group || typeof group !== 'object') throw new Error(`Local group ${index + 1} is invalid.`);
      const name = cleanText(group.name, 120);
      if (!name) throw new Error(`Local group ${index + 1} has no name.`);
      const id = cleanText(group.id, 36) || randomBytes(16).toString('hex');
      await connection.execute(
        'INSERT IGNORE INTO `groups` (id, name, created_by) VALUES (?, ?, ?)',
        [id, name, admin.id],
      );
      const [savedGroups] = await connection.execute('SELECT id FROM `groups` WHERE name = ?', [name]);
      if (!savedGroups.length) throw new Error(`Could not import group "${name}".`);
      groupMap.set(String(group.id), savedGroups[0].id);
      if (savedGroups[0].id === id) counts.groups += 1;
    }

    for (const group of records(state.groups)) {
      const groupId = groupMap.get(String(group.id));
      for (const [memberRole, ids] of [['instructor', group.instructorIds], ['student', group.studentIds]]) {
        for (const localUserId of records(ids)) {
          const userId = userMap.get(String(localUserId));
          if (!userId) continue;
          const [result] = await connection.execute(
            `INSERT IGNORE INTO group_memberships (group_id, user_id, member_role, added_by)
             VALUES (?, ?, ?, ?)`,
            [groupId, userId, memberRole, admin.id],
          );
          counts.memberships += result.affectedRows;
        }
      }
    }

    for (const failure of records(state.failures)) {
      if (!failure || typeof failure !== 'object') continue;
      const id = cleanText(failure.id, 80);
      const kind = cleanText(failure.kind, 60);
      const title = cleanText(failure.title, 200);
      const expected = cleanText(failure.expect || failure.expectedAction, 10000);
      const severity = ['normal', 'warning', 'critical'].includes(failure.sev || failure.severity)
        ? failure.sev || failure.severity
        : 'warning';
      if (!id || !kind || !title || !expected) continue;
      const [result] = await connection.execute(
        `INSERT IGNORE INTO failures
         (id, equipment_kind, title, severity, expected_action, is_predefined, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, kind, title, severity, expected, PREDEFINED_FAILURE_IDS.has(id), admin.id],
      );
      counts.failures += result.affectedRows;
    }

    for (const request of records(state.requests)) {
      if (!request || typeof request !== 'object') continue;
      const role = ['student', 'instructor', 'viewer'].includes(request.role) ? request.role : null;
      const status = ['pending', 'approved', 'rejected'].includes(request.status) ? request.status : 'pending';
      if (!role || !request.username || !request.email) continue;
      const [result] = await connection.execute(
        `INSERT IGNORE INTO account_requests
         (id, first_name, last_name, username, email, phone, requested_role, status, reason, decided_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cleanText(request.id, 36) || randomBytes(16).toString('hex'),
          cleanText(request.first, 80, 'Unknown'),
          cleanText(request.last, 80, 'Unknown'),
          cleanText(request.username, 32).toLowerCase(),
          cleanText(request.email, 254).toLowerCase(),
          cleanText(request.phone, 32, 'Not provided'),
          role,
          status,
          cleanText(request.reason, 1000) || null,
          request.decidedAt ? toDate(request.decidedAt) : null,
          toDate(request.at),
        ],
      );
      counts.accountRequests += result.affectedRows;
    }

    for (const ticket of records(state.tickets)) {
      if (!ticket || typeof ticket !== 'object') continue;
      const instructorId = userMap.get(String(ticket.by));
      const groupId = groupMap.get(String(ticket.groupId));
      if (!instructorId || !groupId) continue;
      const [result] = await connection.execute(
        `INSERT IGNORE INTO simulator_tickets
         (id, instructor_id, group_id, equipment_id, failure_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          cleanText(ticket.id, 80),
          instructorId,
          groupId,
          cleanText(ticket.equipId, 80),
          cleanText(ticket.failId, 80),
          toDate(ticket.at),
        ],
      );
      counts.tickets += result.affectedRows;
    }

    for (const [key, response] of Object.entries(state.resp || {})) {
      const separator = key.indexOf(':');
      if (separator < 1 || !response || typeof response !== 'object') continue;
      const ticketId = key.slice(0, separator);
      const studentId = userMap.get(key.slice(separator + 1));
      if (!studentId) continue;
      const [result] = await connection.execute(
        `INSERT IGNORE INTO simulator_responses
         (ticket_id, student_id, action, answer, submitted_at, score, feedback, graded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ticketId,
          studentId,
          cleanText(response.action, 160, 'Other'),
          cleanText(response.text, 20000),
          toDate(response.at),
          Number.isFinite(Number(response.score)) ? Number(response.score) : null,
          cleanText(response.fb || response.feedback, 10000) || null,
          userMap.get(String(response.gradedBy)) || null,
        ],
      );
      counts.responses += result.affectedRows;
    }

    for (const [key, actions] of Object.entries(state.acts || {})) {
      const separator = key.indexOf(':');
      if (separator < 1) continue;
      const ticketId = key.slice(0, separator);
      const studentId = userMap.get(key.slice(separator + 1));
      if (!studentId) continue;
      for (const [index, action] of records(actions).entries()) {
        if (!action || typeof action !== 'object') continue;
        const [result] = await connection.execute(
          `INSERT IGNORE INTO simulator_actions
           (ticket_id, student_id, action_order, action_type, note, occurred_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            ticketId,
            studentId,
            index,
            cleanText(action.id, 80, 'unknown'),
            cleanText(action.note, 1000) || null,
            toDate(action.at),
          ],
        );
        counts.actions += result.affectedRows;
      }
    }

    for (const topology of records(state.topologies)) {
      if (!topology || typeof topology !== 'object' || !Array.isArray(topology.nodes) || !Array.isArray(topology.links)) continue;
      const [result] = await connection.execute(
        `INSERT IGNORE INTO simulator_topologies (id, name, published, nodes, links)
         VALUES (?, ?, ?, ?, ?)`,
        [
          cleanText(topology.id, 80) || randomBytes(16).toString('hex'),
          cleanText(topology.name, 160, 'Imported topology'),
          Boolean(topology.published),
          JSON.stringify(removeSecrets(topology.nodes)),
          JSON.stringify(removeSecrets(topology.links)),
        ],
      );
      counts.topologies += result.affectedRows;
    }

    for (const activity of records(state.activity)) {
      if (!activity || typeof activity !== 'object') continue;
      const [result] = await connection.execute(
        `INSERT INTO activities (user_id, event_type, detail, created_at)
         VALUES (?, ?, ?, ?)`,
        [
          userMap.get(String(activity.uid)) || null,
          cleanText(activity.type, 60, 'legacy_activity'),
          cleanText(activity.detail, 1000, 'Imported local activity'),
          toDate(activity.at),
        ],
      );
      counts.activities += result.affectedRows;
    }

    for (const type of ['types', 'faults', 'plays', 'delegations']) {
      for (const [key, value] of stateRecords(state[type])) {
        const payload = removeSecrets(value);
        const [result] = await connection.execute(
          `INSERT IGNORE INTO simulator_state_records (record_type, record_key, payload)
           VALUES (?, ?, ?)`,
          [type, cleanText(key, 120, 'record'), JSON.stringify(payload)],
        );
        counts.auxiliaryRecords += result.affectedRows;
      }
    }

    await connection.execute(
      'UPDATE local_data_imports SET record_counts = ? WHERE id = ?',
      [JSON.stringify(counts), IMPORT_ID],
    );
    await connection.commit();
    return counts;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export const localImportId = IMPORT_ID;
