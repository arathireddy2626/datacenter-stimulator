import { useEffect, useRef, useState } from 'react';
import { api, subscribeToUpdates } from './api';

export default function InstructorGroups() {
  const [groups, setGroups] = useState([]);
  const [unassigned, setUnassigned] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const selectedGroupRef = useRef('');

  useEffect(() => {
    selectedGroupRef.current = selectedGroup;
  }, [selectedGroup]);

  const load = async () => {
    const groupsResult = await api('/groups');
    setGroups(groupsResult.groups);
    const currentGroup = selectedGroupRef.current;
    const nextGroup = groupsResult.groups.some((group) => group.id === currentGroup)
      ? currentGroup
      : groupsResult.groups[0]?.id || '';
    selectedGroupRef.current = nextGroup;
    setSelectedGroup(nextGroup);
    if (nextGroup) {
      const studentsResult = await api(`/instructor/unassigned-students?groupId=${encodeURIComponent(nextGroup)}`);
      setUnassigned(studentsResult.students);
    } else {
      setUnassigned([]);
    }
  };

  useEffect(() => {
    let active = true;
    const refresh = () => load().catch((requestError) => {
      if (active) setError(requestError.message);
    });
    refresh();
    const unsubscribe = subscribeToUpdates(({ type }) => {
      if (type === 'groups') refresh();
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const changeMembership = async (studentId, add) => {
    setBusy(true);
    setError('');
    try {
      if (add) {
        await api(`/groups/${selectedGroup}/students`, { method: 'POST', body: { studentId } });
      } else {
        await api(`/groups/${selectedGroup}/students/${studentId}`, { method: 'DELETE' });
      }
      await load();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  };

  const group = groups.find((item) => item.id === selectedGroup);

  return (
    <section className="pt-panel">
      <h3>Assign students to your groups</h3>
      {error && <p className="pt-err" role="alert">{error}</p>}
      {!groups.length ? (
        <p className="pt-empty">An administrator must assign you to a group first.</p>
      ) : (
        <>
          <label className="pt-field">
            Group
            <select
              value={selectedGroup}
              onChange={async (event) => {
                const next = event.target.value;
                selectedGroupRef.current = next;
                setSelectedGroup(next);
                try {
                  const result = await api(`/instructor/unassigned-students?groupId=${encodeURIComponent(next)}`);
                  setUnassigned(result.students);
                  setError('');
                } catch (requestError) {
                  setError(requestError.message);
                }
              }}
            >
              {groups.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          {group && (
            <>
              <h4>Students ({group.students.length})</h4>
              <ul className="pt-list">
                {group.students.map((student) => (
                  <li key={student.id}>
                    <span>{student.name}</span>
                    <button className="pt-btn ghost danger" disabled={busy} onClick={() => changeMembership(student.id, false)}>
                      Remove
                    </button>
                  </li>
                ))}
                {!group.students.length && <li className="pt-empty">No students assigned yet.</li>}
              </ul>
              <h4>Approved students not in this group</h4>
              <ul className="pt-list">
                {unassigned.map((student) => (
                  <li key={student.id}>
                    <span>{student.name}</span>
                    <button className="pt-btn" disabled={busy} onClick={() => changeMembership(student.id, true)}>
                      Add to group
                    </button>
                  </li>
                ))}
                {!unassigned.length && <li className="pt-empty">No additional students are available.</li>}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
