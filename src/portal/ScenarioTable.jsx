import { useEffect, useState } from 'react';
import { Pill } from './ui';
import { api, subscribeToUpdates } from './api';

// Every scenario launched to the instructor's groups, with who is handling it and who is in the group.
export default function ScenarioTable({ groups = [], reloadKey }) {
  const [questions, setQuestions] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => {
      setLoading(true);
      api('/questions')
        .then(({ questions: result }) => {
          if (active) {
            setQuestions(result.filter((question) => question.questionType === 'group'));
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
      if (type === 'questions' || type === 'groups') load();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [reloadKey]);

  const groupIds = new Set(groups.map((group) => group.id));
  const rows = questions
    .filter((question) => groupIds.has(question.groupId))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return (
    <section className="pt-panel pt-scroll">
      <h3>Scenarios launched to your groups</h3>
      {error && <p className="pt-err" role="alert">{error}</p>}
      {loading && <p className="pt-empty">Loading scenarios…</p>}
      {rows.length === 0 ? (
        !loading && <p className="pt-empty">Nothing launched to your groups yet.</p>
      ) : (
        <table className="pt-table">
          <thead>
            <tr>
              <th>Scenario</th>
              <th>Equipment</th>
              <th>Failure</th>
              <th>Group</th>
              <th>Instructors in the group</th>
              <th>Students in the group</th>
              <th>Set up</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((question) => {
              const group = groups.find((item) => item.id === question.groupId);
              const studentNames = group?.students?.map((student) => student.name) || [];
              return (
                <tr key={question.id}>
                  <td className="mono">{question.questionNumber}</td>
                  <td className="mono">{question.equipment.name}</td>
                  <td>
                    {question.failure.title} <Pill s={question.failure.severity} />
                  </td>
                  <td>{group?.name || 'Group no longer available'}</td>
                  <td>{group?.instructors?.map((instructor) => instructor.name).join(', ') || 'No active instructors'}</td>
                  <td>{studentNames.join(', ') || (group ? 'No students assigned' : 'Group was removed')}</td>
                  <td>{new Date(question.createdAt).toLocaleString()}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
