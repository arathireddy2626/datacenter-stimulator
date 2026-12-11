import { useEffect, useState } from 'react';
import { api, subscribeToUpdates } from './api';
import { TRAINING_ROLES } from './data';

export default function DatabaseAdmin() {
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [newGroupName, setNewGroupName] = useState('');
  const [newInstructorIds, setNewInstructorIds] = useState([]);
  const [trainingRoles, setTrainingRoles] = useState({});
  const [localImport, setLocalImport] = useState({ imported: false, importedAt: null, recordCounts: null });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [usersResult, groupsResult, requestsResult, importResult] = await Promise.all([
      api('/admin/users'),
      api('/admin/groups'),
      api('/admin/requests'),
      api('/admin/local-import/status'),
    ]);
    setUsers(usersResult.users);
    setGroups(groupsResult.groups);
    setRequests(requestsResult.requests);
    setLocalImport(importResult);
    setSelectedGroup((current) => current || groupsResult.groups[0]?.id || '');
  };

  useEffect(() => {
    let active = true;
    const refresh = () => load().catch((requestError) => {
      if (active) setError(requestError.message);
    });
    refresh();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'admin-data') refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const selected = groups.find((group) => group.id === selectedGroup);
  const instructors = users.filter((user) => user.role === 'instructor' && user.active);
  const students = users.filter((user) => user.role === 'student' && user.active);
  const toggle = (values, id) => values.includes(id) ? values.filter((value) => value !== id) : [...values, id];
  const accountNameCollisions = Object.values(users.reduce((byName, user) => {
    const key = user.name.trim().toLowerCase();
    if (!byName[key]) byName[key] = { name: user.name, usernames: [] };
    byName[key].usernames.push(user.username);
    return byName;
  }, {})).filter((entry) => entry.usernames.length > 1);
  const groupNameSet = new Set(groups.map((group) => group.name.trim().toLowerCase()));
  const similarGroupNames = groups
    .filter((group) => /^demo\s+/i.test(group.name))
    .map((group) => {
      const baseName = group.name.replace(/^demo\s+/i, '').trim();
      return groupNameSet.has(baseName.toLowerCase()) ? `${baseName} / ${group.name}` : null;
    })
    .filter(Boolean);
  const oldPendingRequests = requests.filter((request) =>
    request.status === 'pending' &&
    Date.now() - new Date(request.at).getTime() >= 30 * 24 * 60 * 60 * 1000,
  );
  const importedCounts = localImport.recordCounts || {};

  const createGroup = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/admin/groups', { method: 'POST', body: { name: newGroupName, instructorIds: newInstructorIds } });
      setNewGroupName('');
      setNewInstructorIds([]);
      setNotice('Group created in MySQL.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const saveGroup = async (event) => {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError('');
    try {
      await api(`/admin/groups/${selected.id}`, { method: 'PUT', body: selected });
      setNotice('Group membership saved.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const decide = async (request, approve) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/admin/requests/${request.id}/decision`, {
        method: 'POST',
        body: { approve, trainingRole: trainingRoles[request.id] || 'technician' },
      });
      if (approve) {
        try {
          const mail = await api('/send-email', {
            method: 'POST',
            body: {
              to: request.email,
              subject: 'Your Data Center Simulator account is approved',
              body: `Hello ${request.first},\n\nYour account request was approved.\n\nUsername: ${result.user.username}\nTemporary password: ${result.tempPassword}\n\nSign in and choose a new password.`,
            },
          });
          if (mail.mode === 'test' && mail.previewUrl) {
            setNotice(`Approved ${request.username}; demo email preview: ${mail.previewUrl}`);
          } else if (mail.mode === 'log') {
            setNotice(`Approved ${request.username}, but email was not delivered. Temporary password: ${result.tempPassword}`);
          } else {
            setNotice(`Approved ${request.username}; account details were emailed.`);
          }
        } catch (mailError) {
          setNotice(`Approved ${request.username}, but email delivery failed (${mailError.message}). Temporary password: ${result.tempPassword}`);
        }
      } else {
        try {
          const mail = await api('/send-email', {
            method: 'POST',
            body: {
              to: request.email,
              subject: 'Your Data Center Simulator account request',
              body: `Hello ${request.first},\n\nYour account request was not approved. Please contact an administrator if you have questions.`,
            },
          });
          if (mail.mode === 'test' && mail.previewUrl) {
            setNotice(`Rejected ${request.username}; demo email preview: ${mail.previewUrl}`);
          } else if (mail.mode === 'log') {
            setNotice(`Rejected ${request.username}, but email was not delivered.`);
          } else {
            setNotice(`Rejected ${request.username}; notification was emailed.`);
          }
        } catch (mailError) {
          setNotice(`Rejected ${request.username}, but the notification could not be sent (${mailError.message}).`);
        }
      }
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (user) => {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/users/${user.id}`, { method: 'PATCH', body: { active: !user.active } });
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const importLocalData = async () => {
    const stored = localStorage.getItem('equnix-v5');
    if (!stored) {
      setError('No saved local simulator data was found in this browser.');
      return;
    }
    if (!window.confirm('Import this browser’s saved simulator data into MySQL? The local copy will remain. This import can run only once, and imported accounts will need password resets.')) {
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const local = JSON.parse(stored);
      const state = {
        users: (local.users || []).map(({ password, ...user }) => user),
        groups: local.groups || [],
        failures: local.failures || [],
        requests: local.requests || [],
        tickets: local.tickets || [],
        resp: local.resp || {},
        acts: local.acts || {},
        activity: local.activity || [],
        topologies: local.topologies || [],
        types: local.types || [],
        faults: local.faults || [],
        plays: local.plays || {},
        delegations: local.delegations || [],
        outboxCount: Array.isArray(local.outbox) ? local.outbox.length : 0,
      };
      const result = await api('/admin/local-import', { method: 'POST', body: { state } });
      setNotice(
        `Imported ${result.counts.users} users, ${result.counts.groups} groups, ${result.counts.memberships} memberships, ${result.counts.tickets} simulator tickets, and ${result.counts.responses} responses. ${result.counts.importedUsersNeedPasswordReset} new accounts need an admin-issued temporary password. Email outbox entries were excluded.`,
      );
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async (user) => {
    if (!window.confirm(`Issue a temporary password for ${user.name}? They will need to change it at sign-in.`)) {
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api(`/admin/users/${user.id}/reset-password`, { method: 'POST', body: {} });
      setNotice(`Temporary password for ${user.username}: ${result.temporaryPassword}. Share it securely; it is shown only once.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pt-cards">
      {error && <p className="pt-err" role="alert">{error}</p>}
      {notice && <p className="pt-simbar run" role="status">{notice}</p>}
      <section className="pt-panel">
        <h3>Import saved browser data</h3>
        {localImport.imported ? (
          <>
            <p className="pt-empty">
              Legacy browser data was imported into MySQL on {new Date(localImport.importedAt).toLocaleString()}.
              The browser copy was kept. Imported records are now live MySQL data and have not been removed.
              {` Import counts: ${importedCounts.users || 0} users, ${importedCounts.groups || 0} groups, `}
              {`${importedCounts.tickets || 0} simulator tickets, ${importedCounts.responses || 0} responses, `}
              {`${importedCounts.accountRequests || 0} account requests.`}
            </p>
            {(accountNameCollisions.length > 0 || similarGroupNames.length > 0 || oldPendingRequests.length > 0) && (
              <p className="pt-empty" role="status">
                Review before choosing groups or processing requests:
                {accountNameCollisions.length > 0 && ` matching account names: ${accountNameCollisions
                  .map((entry) => `${entry.name} (${entry.usernames.join(', ')})`).join('; ')}.`}
                {similarGroupNames.length > 0 && ` similarly named groups: ${similarGroupNames.join('; ')}.`}
                {oldPendingRequests.length > 0 && ` ${oldPendingRequests.length} pending account requests are over 30 days old.`}
                {' '}No records were automatically deleted.
              </p>
            )}
          </>
        ) : (
          <>
            <p className="pt-empty">
              One-time import of users, groups, requests, failures, simulator scenarios, responses, actions,
              topologies and activity from this browser. Email outbox messages and passwords are not imported.
              New imported accounts require an admin-issued temporary password.
            </p>
            <button className="pt-btn" disabled={busy} onClick={importLocalData}>Import local data into MySQL</button>
          </>
        )}
      </section>
      <section className="pt-panel">
        <h3>MySQL account requests</h3>
        {!requests.some((request) => request.status === 'pending') && <p className="pt-empty">No pending account requests.</p>}
        {requests.filter((request) => request.status === 'pending').map((request) => (
          <article className="pt-request" key={request.id}>
            <div>
              <b>{request.first} {request.last}</b> · {request.username}
              <p>{request.email} · {request.phone} · {request.role} · {new Date(request.at).toLocaleString()}</p>
              {request.role === 'instructor' && (
                <label>
                  Training role
                  <select
                    value={trainingRoles[request.id] || 'technician'}
                    onChange={(event) => setTrainingRoles((current) => ({ ...current, [request.id]: event.target.value }))}
                  >
                    {Object.entries(TRAINING_ROLES).map(([key, role]) => (
                      <option key={key} value={key}>{role.label}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            <div className="pt-actions">
              <button className="pt-btn" disabled={busy} onClick={() => decide(request, true)}>Approve</button>
              <button className="pt-btn ghost danger" disabled={busy} onClick={() => decide(request, false)}>Reject</button>
            </div>
          </article>
        ))}
      </section>

      <section className="pt-panel">
        <h3>Manage MySQL groups</h3>
        <form className="pt-field" onSubmit={createGroup}>
          <label>
            New group name
            <input value={newGroupName} onChange={(event) => setNewGroupName(event.target.value)} required maxLength="120" />
          </label>
          <fieldset>
            <legend>Assign instructors</legend>
            {instructors.map((user) => (
              <label key={user.id}>
                <input
                  type="checkbox"
                  checked={newInstructorIds.includes(user.id)}
                  onChange={() => setNewInstructorIds((values) => toggle(values, user.id))}
                />
                {user.name} ({user.username})
              </label>
            ))}
          </fieldset>
          <button className="pt-btn" disabled={busy || !newInstructorIds.length}>Create group</button>
        </form>
        <label className="pt-field">
          Select group
          <select value={selectedGroup} onChange={(event) => setSelectedGroup(event.target.value)}>
            <option value="">Choose group</option>
            {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
        </label>
        {selected && (
          <form className="pt-field" onSubmit={saveGroup}>
            <label>
              Group name
              <input
                value={selected.name}
                onChange={(event) => setGroups((current) => current.map((group) =>
                  group.id === selected.id ? { ...group, name: event.target.value } : group))}
              />
            </label>
            <fieldset>
              <legend>Instructors</legend>
              {instructors.map((user) => (
                <label key={user.id}>
                  <input
                    type="checkbox"
                    checked={selected.instructorIds.includes(user.id)}
                    onChange={() => setGroups((current) => current.map((group) =>
                      group.id === selected.id
                        ? { ...group, instructorIds: toggle(group.instructorIds, user.id) }
                        : group))}
                  />
                  {user.name} ({user.username})
                </label>
              ))}
            </fieldset>
            <fieldset>
              <legend>Students</legend>
              {students.map((user) => (
                <label key={user.id}>
                  <input
                    type="checkbox"
                    checked={selected.studentIds.includes(user.id)}
                    onChange={() => setGroups((current) => current.map((group) =>
                      group.id === selected.id
                        ? { ...group, studentIds: toggle(group.studentIds, user.id) }
                        : group))}
                  />
                  {user.name} ({user.username})
                </label>
              ))}
            </fieldset>
            <button className="pt-btn" disabled={busy || !selected.instructorIds.length}>Save group</button>
          </form>
        )}
      </section>

      <section className="pt-panel pt-scroll">
        <h3>MySQL users</h3>
        <table className="pt-table">
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.name}</td>
                <td>{user.username}</td>
                <td>
                  {user.role === 'instructor'
                    ? `Instructor${user.trainingRole ? ` (${TRAINING_ROLES[user.trainingRole]?.label || user.trainingRole})` : ''}`
                    : user.role === 'viewer' ? 'Management viewer' : user.role}
                </td>
                <td>{user.active ? (user.mustChange ? 'Must change password' : 'Active') : 'Disabled'}</td>
                <td>
                  {user.role !== 'admin' && (
                    <button className="pt-btn ghost" disabled={busy} onClick={() => resetPassword(user)}>Reset password</button>
                  )}
                  {' '}
                  <button className="pt-btn ghost" disabled={busy} onClick={() => toggleActive(user)}>{user.active ? 'Disable' : 'Enable'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
