import { useEffect, useState } from 'react';
import { KIND_LABELS } from './data';
import { api, subscribeToUpdates } from './api';
import { Pill } from './ui';

export default function DatabaseFailureLibrary() {
  const [failures, setFailures] = useState([]);
  const [form, setForm] = useState({ kind: 'util', title: '', severity: 'warning', expectedAction: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const result = await api('/failure-library');
    setFailures(result.failures);
  };
  useEffect(() => {
    let active = true;
    const refresh = () => load().catch((requestError) => {
      if (active) setError(requestError.message);
    });
    refresh();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'catalog') refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const set = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const add = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/admin/failures', { method: 'POST', body: form });
      setForm((current) => ({ ...current, title: '', expectedAction: '' }));
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (failure) => {
    setBusy(true);
    setError('');
    try {
      await api(`/admin/failures/${failure.id}`, { method: 'DELETE' });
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
      <form className="pt-panel pt-field" onSubmit={add}>
        <h3>Add a failure description</h3>
        <div className="pt-field inline">
          <label>
            Equipment type
            <select value={form.kind} onChange={set('kind')}>
              {Object.entries(KIND_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <label>
            Failure name
            <input value={form.title} onChange={set('title')} required maxLength="200" />
          </label>
          <label>
            Severity
            <select value={form.severity} onChange={set('severity')}>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
          </label>
        </div>
        <label>
          Expected action
          <textarea value={form.expectedAction} onChange={set('expectedAction')} required rows="2" />
        </label>
        <p className="pt-empty">This library stores descriptions only. Failure occurrence times are recorded with scenarios.</p>
        <button className="pt-btn" disabled={busy}>Add failure</button>
      </form>
      <section className="pt-panel pt-scroll">
        <h3>{failures.length} failure descriptions</h3>
        <table className="pt-table">
          <thead><tr><th>Equipment</th><th>Failure</th><th>Severity</th><th>Expected action</th><th /></tr></thead>
          <tbody>
            {failures.map((failure) => (
              <tr key={failure.id}>
                <td>{KIND_LABELS[failure.kind] || failure.kind}</td>
                <td>{failure.title}</td>
                <td><Pill s={failure.sev} /></td>
                <td>{failure.expectedAction}</td>
                <td>{failure.is_predefined ? 'Predefined' : (
                  <button className="pt-btn ghost danger" disabled={busy} onClick={() => remove(failure)}>Delete</button>
                )}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
