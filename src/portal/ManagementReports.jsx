import { useEffect, useState } from 'react';
import { api, subscribeToUpdates } from './api';

const when = (value) => (value ? new Date(value).toLocaleString() : '—');

export default function ManagementReports() {
  const [reports, setReports] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      api('/viewer/reports')
        .then(({ reports: result }) => {
          if (active) {
            setReports(result);
            setError('');
          }
        })
        .catch((requestError) => {
          if (active) setError(requestError.message);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    load();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'questions') load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return (
    <section className="pt-panel pt-scroll">
      <div className="pt-field inline">
        <h3>Question and response report</h3>
        <button className="pt-btn" onClick={() => window.print()} disabled={!reports.length}>
          Print / Save as PDF
        </button>
      </div>
      <p className="pt-empty">Use your browser’s print dialog and choose “Save as PDF” to export this read-only report.</p>
      {loading && <p className="pt-empty">Loading reports…</p>}
      {error && <p className="pt-err" role="alert">{error}</p>}
      {!loading && !error && !reports.length && <p className="pt-empty">No assigned questions or responses to report.</p>}
      {reports.length > 0 && (
        <table className="pt-table">
          <thead>
            <tr>
              <th>Question</th>
              <th>Type</th>
              <th>Group</th>
              <th>Scenario</th>
              <th>Student</th>
              <th>Question created</th>
              <th>Failure occurred</th>
              <th>Answer / submitted</th>
              <th>Grade / feedback</th>
            </tr>
          </thead>
          <tbody>
            {reports.map((row) => (
              <tr key={`${row.questionId}:${row.studentId}`}>
                <td>{row.questionNumber}<br />{row.prompt}</td>
                <td>{row.responseType === 'group' ? 'Group' : 'Individual'}</td>
                <td>{row.responseType === 'group' ? row.groupName || 'Group removed' : '—'}</td>
                <td>{row.equipmentName} — {row.failureTitle}</td>
                <td>{row.studentName}</td>
                <td>{when(row.questionCreatedAt)}</td>
                <td>{when(row.failureOccurredAt)}</td>
                <td>{row.answer || 'No answer'}<br /><small>{when(row.submittedAt)}</small></td>
                <td>{row.score == null ? 'Not graded' : `${row.score}/10`}<br />{row.feedback || ''}<br /><small>{when(row.gradedAt)}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
