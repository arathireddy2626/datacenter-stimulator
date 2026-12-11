import { useEffect, useState } from 'react';
import TopoCanvas from './TopoCanvas';
import { api, subscribeToUpdates } from './api';

const when = (value) => (value ? new Date(value).toLocaleString() : 'Not submitted');

function Diagram({ diagram }) {
  if (!diagram) return null;
  return <TopoCanvas topo={{ nodes: diagram.nodes, links: diagram.links }} />;
}

function ConnectionEditor({ question, onSaved, onError }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [saving, setSaving] = useState(false);
  const nodes = question.diagram.nodes;
  const byId = Object.fromEntries(nodes.map((node) => [node.id, node]));
  const links = question.diagram.links;
  const hasLink = (a, b) => links.some((link) =>
    (link.from === a && link.to === b) || (link.from === b && link.to === a));

  const save = async (nextLinks) => {
    setSaving(true);
    try {
      await api(`/questions/${question.id}/diagram/connections`, {
        method: 'PUT',
        body: { links: nextLinks },
      });
      await onSaved();
      onError('');
    } catch (error) {
      onError(error.message);
    } finally {
      setSaving(false);
    }
  };

  const add = () => {
    if (!from || !to || from === to || hasLink(from, to)) {
      onError('Choose two different items that are not already connected.');
      return;
    }
    save([...links, { from, to }]);
    setFrom('');
    setTo('');
  };

  return (
    <div className="pt-panel">
      <h4>Edit this question’s copied connections</h4>
      <div className="pt-field inline">
        <select value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Connection from">
          <option value="">From equipment</option>
          {nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}
        </select>
        <select value={to} onChange={(e) => setTo(e.target.value)} aria-label="Connection to">
          <option value="">To equipment</option>
          {nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}
        </select>
        <button className="pt-btn" disabled={saving} onClick={add}>Add connection</button>
      </div>
      <ul className="pt-list">
        {links.map((link, index) => (
          <li key={`${link.from}:${link.to}:${index}`}>
            <span>{byId[link.from]?.name || link.from} → {byId[link.to]?.name || link.to}</span>
            <button
              className="pt-btn ghost danger"
              disabled={saving}
              onClick={() => save(links.filter((_, i) => i !== index))}
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function QuestionWorkspace({ user, mode }) {
  const [questions, setQuestions] = useState([]);
  const [groups, setGroups] = useState([]);
  const [students, setStudents] = useState([]);
  const [equipment, setEquipment] = useState([]);
  const [failures, setFailures] = useState([]);
  const [questionType, setQuestionType] = useState('group');
  const [groupId, setGroupId] = useState('');
  const [studentIds, setStudentIds] = useState([]);
  const [equipmentId, setEquipmentId] = useState('');
  const [failureId, setFailureId] = useState('');
  const [prompt, setPrompt] = useState('');
  const [answers, setAnswers] = useState({});
  const [grades, setGrades] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const data = await api('/questions');
    setQuestions(data.questions);
  };

  useEffect(() => {
    let active = true;
    const refreshQuestions = async () => {
      try {
        const result = await api('/questions');
        if (active) {
          setQuestions(result.questions);
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    };
    const refreshInstructorData = async () => {
      try {
        const [groupsResult, equipmentResult, failureResult, studentsResult] = await Promise.all([
          api('/groups'),
          api('/equipment'),
          api('/failure-library'),
          api('/instructor/students'),
        ]);
        if (!active) return;
        setGroups(groupsResult.groups);
        setEquipment(equipmentResult.equipment);
        setFailures(failureResult.failures);
        setStudents(studentsResult.students);
      } catch (requestError) {
        if (active) setError(requestError.message);
      }
    };
    refreshQuestions();
    if (mode === 'instructor') refreshInstructorData();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'questions') refreshQuestions();
      if (mode === 'instructor' && (type === 'groups' || type === 'catalog')) refreshInstructorData();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [mode, user.id]);

  const compatibleFailures = failures.filter((failure) =>
    !equipmentId || failure.kind === equipment.find((item) => item.id === equipmentId)?.kind);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await api('/questions', {
        method: 'POST',
        body: {
          prompt,
          questionType,
          groupId: questionType === 'group' ? groupId : undefined,
          studentIds: questionType === 'individual' ? studentIds : [],
          equipmentId,
          failureId,
        },
      });
      setPrompt('');
      setStudentIds([]);
      setNotice(`${created.questionNumber} created. Its diagram is a separate copy of the master topology.`);
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const submitAnswer = async (questionId) => {
    setBusy(true);
    setError('');
    try {
      await api(`/questions/${questionId}/answer`, {
        method: 'PUT',
        body: { answer: answers[questionId] || '' },
      });
      setNotice('Your answer was saved.');
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const submitGrade = async (questionId, studentId) => {
    setBusy(true);
    setError('');
    try {
      const grade = grades[`${questionId}:${studentId}`] || {};
      await api(`/questions/${questionId}/responses/${studentId}/grade`, {
        method: 'PUT',
        body: { score: grade.score, feedback: grade.feedback || '' },
      });
      setNotice('Grade and feedback saved.');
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
      {mode === 'instructor' && (
        <form className="pt-panel pt-field" onSubmit={create}>
          <h3>Create a question and scenario</h3>
          <label>
            Question
            <textarea rows="3" maxLength="5000" value={prompt} onChange={(e) => setPrompt(e.target.value)} required />
          </label>
          <div className="pt-field inline">
            <label>
              Question assignment
              <select value={questionType} onChange={(e) => { setQuestionType(e.target.value); setStudentIds([]); }}>
                <option value="group">Group question</option>
                <option value="individual">Individual student question</option>
              </select>
            </label>
            {questionType === 'group' ? (
              <label>
                Group
                <select value={groupId} onChange={(e) => setGroupId(e.target.value)} required>
                  <option value="">Choose a group</option>
                  {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                </select>
              </label>
            ) : (
              <fieldset>
                <legend>Assign to students in your groups</legend>
                {students.map((student) => (
                  <label key={student.id}>
                    <input
                      type="checkbox"
                      checked={studentIds.includes(student.id)}
                      onChange={() => setStudentIds((current) =>
                        current.includes(student.id)
                          ? current.filter((id) => id !== student.id)
                          : [...current, student.id])}
                    />
                    {student.name}
                  </label>
                ))}
              </fieldset>
            )}
            <label>
              Equipment
              <select value={equipmentId} onChange={(e) => { setEquipmentId(e.target.value); setFailureId(''); }} required>
                <option value="">Choose equipment</option>
                {equipment.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>
              Failure
              <select value={failureId} onChange={(e) => setFailureId(e.target.value)} required>
                <option value="">Choose failure</option>
                {compatibleFailures.map((failure) => <option key={failure.id} value={failure.id}>{failure.title}</option>)}
              </select>
            </label>
          </div>
          <button className="pt-btn" disabled={busy || (questionType === 'individual' && !studentIds.length)}>
            Create question
          </button>
        </form>
      )}

      {questions.length === 0 && (
        <p className="pt-empty">
          {mode === 'student' ? 'No live alarms have been assigned yet.' : 'No questions have been assigned yet.'}
        </p>
      )}
      {questions.map((question) => (
        <article className="pt-panel pt-card" key={question.id}>
          <header>
            <b>{question.questionNumber}</b> {question.equipment.name} — {question.failure.title}
            <small>{question.questionType === 'group' ? 'Group question' : 'Individual question'} · Created {when(question.createdAt)}</small>
          </header>
          <p>{question.prompt}</p>
          <p className="pt-empty">
            Scenario created {when(question.scenario.createdAt)} · Failure occurred {when(question.scenario.occurredAt)}
          </p>
          <Diagram diagram={question.diagram} />
          {mode === 'instructor' ? (
            <>
              <ConnectionEditor
                question={question}
                onSaved={load}
                onError={setError}
              />
              <h4>Student responses</h4>
              {!question.responses.length && <p className="pt-empty">No answers submitted yet.</p>}
              {question.responses.map((response) => {
                const key = `${question.id}:${response.studentId}`;
                const grade = grades[key] || { score: response.score ?? '', feedback: response.feedback || '' };
                return (
                  <section className="pt-panel" key={response.studentId}>
                    <b>{response.studentName}</b>
                    <p className="pt-empty">Submitted {when(response.submittedAt)}</p>
                    <blockquote>{response.answer}</blockquote>
                    <div className="pt-field inline">
                      <label>
                        Score (0–10)
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.5"
                          value={grade.score}
                          onChange={(e) => setGrades((current) => ({ ...current, [key]: { ...grade, score: e.target.value } }))}
                        />
                      </label>
                      <label>
                        Feedback
                        <textarea
                          rows="2"
                          value={grade.feedback}
                          onChange={(e) => setGrades((current) => ({ ...current, [key]: { ...grade, feedback: e.target.value } }))}
                        />
                      </label>
                      <button className="pt-btn" disabled={busy || grade.score === ''} onClick={() => submitGrade(question.id, response.studentId)}>
                        Save grade
                      </button>
                    </div>
                    {response.score != null && <p className="pt-score">Grade: {response.score}/10 · {response.feedback}</p>}
                  </section>
                );
              })}
            </>
          ) : (
            <>
              {question.responses[0]?.score != null && (
                <p className="pt-score">
                  Grade: {question.responses[0].score}/10 · {question.responses[0].feedback || 'No feedback provided.'}
                </p>
              )}
              <label className="pt-field">
                Your textual answer
                <textarea
                  rows="5"
                  maxLength="20000"
                  value={answers[question.id] ?? question.responses[0]?.answer ?? ''}
                  disabled={question.responses[0]?.score != null}
                  onChange={(e) => setAnswers((current) => ({ ...current, [question.id]: e.target.value }))}
                />
              </label>
              {question.responses[0]?.score == null && (
                <button className="pt-btn" disabled={busy} onClick={() => submitAnswer(question.id)}>
                  {question.responses[0]?.answer ? 'Update answer' : 'Submit answer'}
                </button>
              )}
              {question.responses[0]?.submittedAt && <small>Submitted {when(question.responses[0].submittedAt)}</small>}
            </>
          )}
        </article>
      ))}
    </div>
  );
}
