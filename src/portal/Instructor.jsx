import { useEffect, useState } from 'react';
import { Gauge } from 'lucide-react';
import { Banner } from './ui';
import { instructorsOf, studentsOf } from './access';
import Activity from './Activity';
import { actionsFor, labelsFor, scoreTicket } from './sim';
import Responses from './Responses';
import ScenarioTable from './ScenarioTable';
import { useStore } from './store';
import { EQUIPMENT, FLAT, FAIL } from './data';
import { EquipTree, Pill, Tabs, when } from './ui';
import SimulatorApp from '../simulator/SimulatorApp';
import Wiring3D from './Wiring3D';
import { autoScore, SIM_ACTIONS } from './sim';
import QuestionWorkspace from './QuestionWorkspace';
import InstructorGroups from './InstructorGroups';
import { api, subscribeToUpdates } from './api';

const label = (id) => FLAT.find((e) => e.id === id)?.label || id;

function Scenario({ by, tk, groups, groupsLoading, groupsError, d, onLaunched }) {
  const [equipment, setEquipment] = useState([]);
  const [failures, setFailures] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [draft, setDraft] = useState([]);
  const [eq, setEq] = useState('');
  const [fid, setFid] = useState('');
  const [n, setN] = useState(3);
  const [gid, setGid] = useState(groups[0]?.id || '');
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState('');
  const [launchNotice, setLaunchNotice] = useState('');
  const targetGroup = groups.find((group) => group.id === gid);
  const targetStudents = targetGroup?.students || [];
  const opts = equipment.filter((item) => failures.some((failure) => failure.kind === item.kind));
  const selectedEquipment = opts.find((item) => item.id === eq);
  const compatibleFailures = failures.filter((failure) => failure.kind === selectedEquipment?.kind);
  const selectedFailure = compatibleFailures.find((failure) => failure.id === fid) || compatibleFailures[0];
  const equipmentName = (id) => equipment.find((item) => item.id === id)?.name || id;
  const failureById = new Map(failures.map((failure) => [failure.id, failure]));

  useEffect(() => {
    let active = true;
    const loadCatalog = async () => {
      setCatalogLoading(true);
      try {
        const [equipmentResult, failureResult] = await Promise.all([
          api('/equipment'),
          api('/failure-library'),
        ]);
        if (active) {
          setEquipment(equipmentResult.equipment);
          setFailures(failureResult.failures);
          setCatalogError('');
        }
      } catch (error) {
        if (active) setCatalogError(error.message);
      } finally {
        if (active) setCatalogLoading(false);
      }
    };
    loadCatalog();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'catalog') loadCatalog();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!groups.some((group) => group.id === gid)) setGid(groups[0]?.id || '');
  }, [groups, gid]);
  useEffect(() => {
    if (!opts.some((item) => item.id === eq)) setEq(opts[0]?.id || '');
  }, [opts, eq]);
  useEffect(() => {
    if (!compatibleFailures.some((failure) => failure.id === fid)) setFid(compatibleFailures[0]?.id || '');
  }, [compatibleFailures, fid]);
  const add = () =>
    eq && selectedFailure &&
    !draft.some((x) => x.equipId === eq && x.failId === selectedFailure.id) &&
    setDraft([...draft, { equipId: eq, failId: selectedFailure.id }]);
  const randomize = () => {
    const pick = [...opts].sort(() => Math.random() - 0.5).slice(0, n);
    setDraft(
      pick.map((e) => {
        const compatible = failures.filter((failure) => failure.kind === e.kind);
        return { equipId: e.id, failId: compatible[Math.floor(Math.random() * compatible.length)].id };
      }),
    );
  };
  const launch = async () => {
    setLaunching(true);
    setLaunchError('');
    setLaunchNotice('');
    let launched = 0;
    try {
      for (const item of draft) {
        const failure = failureById.get(item.failId);
        const selectedItem = equipment.find((entry) => entry.id === item.equipId);
        if (!failure || !selectedItem) {
          throw new Error('An equipment item or failure in this draft is no longer available. Update the draft and try again.');
        }
        await api('/questions', {
          method: 'POST',
          body: {
            prompt: `Alarm scenario: ${failure.title} on ${selectedItem.name}. Review the equipment diagram and explain the safe response, how you would verify recovery, and who should be notified.`,
            questionType: 'group',
            groupId: gid,
            equipmentId: item.equipId,
            failureId: item.failId,
          },
        });
        launched += 1;
      }
      setDraft([]);
      setLaunchNotice(`${launched} scenario${launched === 1 ? '' : 's'} assigned to ${targetGroup.name}. Students can find them under Assigned questions.`);
      onLaunched();
    } catch (error) {
      setDraft((current) => current.slice(launched));
      setLaunchError(
        launched
          ? `Assigned ${launched} of ${draft.length} scenarios. The rest were not launched: ${error.message}`
          : error.message,
      );
      if (launched) onLaunched();
    } finally {
      setLaunching(false);
    }
  };
  return (
    <div className="pt-two">
      <section className="pt-panel">
        <h3>Set up the environment</h3>
        <div className="pt-field">
          <label>
            Equipment
            <select value={eq} onChange={(e) => setEq(e.target.value)} disabled={catalogLoading || !opts.length}>
              {opts.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Failure
            <select value={selectedFailure?.id || ''} onChange={(e) => setFid(e.target.value)} disabled={catalogLoading || !compatibleFailures.length}>
              {compatibleFailures.map((failure) => (
                <option key={failure.id} value={failure.id}>
                  {failure.title}
                </option>
              ))}
            </select>
          </label>
          <button className="pt-btn" onClick={add} disabled={!eq || !selectedFailure}>
            Add to scenario
          </button>
        </div>
        {catalogLoading && <p className="pt-empty">Loading live equipment and failure catalog…</p>}
        {!catalogLoading && !opts.length && !catalogError && <p className="pt-empty">No compatible equipment and failures are available.</p>}
        {catalogError && <p className="pt-err" role="alert">{catalogError}</p>}
        <hr />
        <div className="pt-field inline">
          <label>
            Random failures
            <input
              type="number"
              min="1"
              max="8"
              value={n}
              onChange={(e) => setN(Math.max(1, Math.min(8, +e.target.value || 1)))}
            />
          </label>
          <button className="pt-btn ghost" onClick={randomize} disabled={!opts.length}>
            Generate random set
          </button>
        </div>
      </section>
      <section className="pt-panel">
        <h3>Ready to launch ({draft.length})</h3>
        {draft.length === 0 && <p className="pt-empty">Add failures manually or generate a random set.</p>}
        <ul className="pt-list">
          {draft.map((x, i) => (
            <li key={i}>
              <span>
                <b>{equipmentName(x.equipId)}</b> {failureById.get(x.failId)?.title || 'Unavailable failure'}
              </span>
              <Pill s={failureById.get(x.failId)?.sev || 'warning'} />
              <button className="pt-btn ghost" onClick={() => setDraft(draft.filter((_, j) => j !== i))}>
                Remove
              </button>
            </li>
          ))}
        </ul>
        <label className="pt-field">
          Launch to group
          <select value={gid} onChange={(e) => setGid(e.target.value)} disabled={!groups.length}>
            {!groups.length && <option value="">{groupsLoading ? 'Loading groups…' : 'No groups available'}</option>}
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          {groupsError && <small className="pt-fielderr">{groupsError}</small>}
          {!groups.length && !groupsLoading && !groupsError && (
            <small className="pt-empty">An administrator must assign you to a group before you can launch a scenario.</small>
          )}
          {targetGroup && (
            <small className={targetStudents.length ? 'ok' : 'pt-fielderr'}>
              {targetStudents.length
                ? `Students receiving this scenario: ${targetStudents.map((student) => student.name).join(', ')}`
                : 'No active students are assigned to this group yet.'}
            </small>
          )}
        </label>
        <div className="pt-actions">
          <button className="pt-btn" disabled={!draft.length || !gid || !targetStudents.length || launching} onClick={launch}>
            {launching ? 'Launching…' : 'Launch to students'}
          </button>
          <button
            className="pt-btn ghost danger"
            disabled={!tk.length}
            onClick={() =>
              window.confirm('Clear browser-local demo alarms and responses? MySQL instructor assignments will not be affected.') &&
              d({ t: 'clear', by })
            }
          >
            Clear browser demo ({tk.length} local)
          </button>
        </div>
        {launchError && <p className="pt-err" role="alert">{launchError}</p>}
        {launchNotice && <p className="pt-simbar run" role="status">{launchNotice}</p>}
      </section>
    </div>
  );
}

function GradeCard({ t, k, r, d, canGrade = true, handler, grader }) {
  const [state] = useStore();
  const log = (state.acts || {})[k] || [];
  const labels = labelsFor(t, state.users.find((u) => u.id === t.by)?.trainingRole);
  const auto = log.length ? scoreTicket(t, log, labels) : null;
  const [score, setScore] = useState(r?.score ?? (auto ? auto.score : ''));
  const [fb, setFb] = useState(r?.fb ?? '');
  const f = FAIL[t.failId];
  return (
    <article className="pt-panel pt-card">
      <header>
        <b>{t.id}</b> {label(t.equipId)} - {f.title} <Pill s={f.sev} />
        <small>Instructor: {handler}</small>
      </header>
      <p className="pt-exp">
        <b>Expected:</b> {f.expect}
      </p>
      {r?.action ? (
        <blockquote>
          <b>{r.action}</b> <small>{when(r.at)}</small>
          <br />
          {r.text}
        </blockquote>
      ) : (
        <p className="pt-empty">No response yet.</p>
      )}
      {auto && (
        <div className="pt-auto">
          <b>Auto score from diagram actions: {auto.score}/10</b>
          <ul>
            {auto.notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
          <small>Actions in order: {log.map((a) => labels[a.id] || SIM_ACTIONS[a.id]).join(', ')}</small>
        </div>
      )}
      <div className="pt-grade">
        <label>
          Score (0 to 10)
          <input
            type="number"
            min="0"
            max="10"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            disabled={!canGrade || (!r?.action && !auto)}
          />
        </label>
        <label className="grow">
          Feedback
          <input
            value={fb}
            onChange={(e) => setFb(e.target.value)}
            disabled={!canGrade || (!r?.action && !auto)}
          />
        </label>
        <button
          className="pt-btn"
          disabled={!canGrade || (!r?.action && !auto) || score === ''}
          onClick={() =>
            d({ t: 'grade', key: k, score: Math.max(0, Math.min(10, +score)), fb, by: grader })
          }
        >
          {r?.score != null ? 'Update grade' : 'Save grade'}
        </button>
      </div>
    </article>
  );
}

export default function Instructor({ user }) {
  const [s, d] = useStore();
  const [tab, setTab] = useState('questions');
  const [myGroups, setMyGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupsError, setGroupsError] = useState('');
  const [scenarioReload, setScenarioReload] = useState(0);

  useEffect(() => {
    let active = true;
    const loadGroups = () => {
      setGroupsLoading(true);
      api('/groups')
        .then(({ groups }) => {
          if (active) {
            setMyGroups(groups);
            setGroupsError('');
          }
        })
        .catch((error) => {
          if (active) setGroupsError(error.message);
        })
        .finally(() => {
          if (active) setGroupsLoading(false);
        });
    };
    loadGroups();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'groups') loadGroups();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [user.id]);

  const can = (t) => t.by === user.id;
  const tk = s.tickets.filter((t) => myGroups.some((g) => g.id === t.groupId));
  const studs = s.users.filter(
    (u) => u.role === 'student' && u.active && myGroups.some((g) => g.studentIds.includes(u.id)),
  );
  const answered = Object.entries(s.resp).filter(
    ([k, r]) => r.action && tk.some((t) => k.startsWith(t.id + ':')),
  ).length;
  return (
    <main className="pt-main">
      <Banner icon={Gauge} sub="Run scenarios, watch equipment status and grade student responses.">
        Instructor
      </Banner>
      <p className="pt-empty">
        Scenario setup, Questions &amp; review, and Group roster use live MySQL data. The older simulator panels show browser-local demo data.
      </p>
      <Tabs
        tabs={[
          ['equip', 'Equipment status'],
          ['setup', 'Scenario setup'],
          ['questions', 'Questions & review'],
          ['groups', 'Group roster'],
          ['resp', 'Student responses', answered || null],
          ['activity', 'Student activity'],
          ['wire', '3D wiring'],
          ['topo', 'Topology diagram'],
        ]}
        value={tab}
        onChange={(key) => {
          setTab(key);
          d({ t: 'log', uid: user.id, type: 'view', detail: `Opened the ${key} tab` });
        }}
      />
      {tab === 'equip' && (
        <div className="pt-panel">
          <EquipTree nodes={EQUIPMENT} tickets={tk} />
        </div>
      )}
      {tab === 'setup' && (
        <>
          <Scenario
            by={user.id}
            tk={tk.filter((t) => t.by === user.id)}
            groups={myGroups}
            groupsLoading={groupsLoading}
            groupsError={groupsError}
            d={d}
            onLaunched={() => setScenarioReload((value) => value + 1)}
          />
          <ScenarioTable groups={myGroups} reloadKey={scenarioReload} />
        </>
      )}
      {tab === 'questions' && <QuestionWorkspace user={user} mode="instructor" />}
      {tab === 'groups' && <InstructorGroups />}
      {tab === 'resp' && (
        <Responses me={user.id} can={can} studs={studs} tk={tk} s={s} d={d} Card={GradeCard} />
      )}
      {tab === 'activity' && <Activity users={studs} activity={s.activity || []} />}
      {tab === 'wire' && <Wiring3D user={user} s={s} d={d} mode="instructor" groups={myGroups} />}
      {tab === 'topo' && <SimulatorApp user={user} />}
    </main>
  );
}
