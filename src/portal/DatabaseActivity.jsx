import { useEffect, useState } from 'react';
import { api } from './api';

export default function DatabaseActivity() {
  const [activity, setActivity] = useState([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api('/activity')
      .then(({ activity: rows }) => {
        if (active) setActivity(rows);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      });
    return () => { active = false; };
  }, []);

  return (
    <section className="pt-panel pt-scroll">
      <h3>Recorded activity</h3>
      {error && <p className="pt-err" role="alert">{error}</p>}
      {!error && activity.length === 0 && <p className="pt-empty">No activity recorded yet.</p>}
      {activity.length > 0 && (
        <table className="pt-table">
          <thead><tr><th>Time</th><th>Person</th><th>Role</th><th>Event</th><th>Detail</th></tr></thead>
          <tbody>
            {activity.map((row) => (
              <tr key={row.id}>
                <td>{new Date(row.at).toLocaleString()}</td>
                <td>{row.name || 'Deleted user'}</td>
                <td>{row.role || '—'}</td>
                <td>{row.type}</td>
                <td>{row.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
