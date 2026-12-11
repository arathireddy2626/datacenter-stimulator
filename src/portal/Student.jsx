import { useEffect, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import { Banner } from './ui';
import { TRAINING_ROLES } from './data';
import { instructorsOf } from './access';
import { useStore } from './store';
import { EQUIPMENT } from './data';
import { EquipTree, Tabs } from './ui';
import SimulatorApp from '../simulator/SimulatorApp';
import Wiring3D from './Wiring3D';
import QuestionWorkspace from './QuestionWorkspace';
import { subscribeToUpdates } from './api';

export default function Student({ user }) {
  const [s, d] = useStore();
  const [tab, setTab] = useState('alarms');
  const [assignmentNotice, setAssignmentNotice] = useState(false);
  useEffect(() => subscribeToUpdates(({ type }) => {
    if (type === 'question-assigned') {
      setAssignmentNotice(true);
      setTab('alarms');
    }
  }), [user.id]);
  const myRoles = [
    ...new Set(
      instructorsOf(s, user.id)
        .map((id) => s.users.find((u) => u.id === id)?.trainingRole)
        .filter(Boolean),
    ),
  ];
  return (
    <main className="pt-main">
      <Banner
        icon={GraduationCap}
        sub={
          myRoles.length
            ? myRoles.map((r) => `${TRAINING_ROLES[r].label}: ${TRAINING_ROLES[r].duties}`).join(' ')
            : 'Review alarms and report your actions.'
        }
      >
        Welcome, {user.name.split(' ')[0]}
      </Banner>
      <p className="pt-empty">
        Alarms are live instructor assignments. Old browser-local practice alarms are hidden from this student view.
      </p>
      <Tabs
        tabs={[
          ['alarms', 'Alarms'],
          ['equip', 'Equipment status'],
          ['wire', '3D wiring'],
          ['topo', 'Topology diagram'],
        ]}
        value={tab}
        onChange={(key) => {
          setTab(key);
          d({ t: 'log', uid: user.id, type: 'view', detail: `Opened the ${key} tab` });
        }}
      />
      {assignmentNotice && (
        <p className="pt-simbar run" role="status">
          Your instructor assigned a new scenario. It is now available under Alarms.
          <button className="pt-btn ghost" onClick={() => setAssignmentNotice(false)}>Dismiss</button>
        </p>
      )}
      {tab === 'alarms' && <QuestionWorkspace user={user} mode="student" />}
      {tab === 'equip' && (
        <div className="pt-panel">
          <EquipTree nodes={EQUIPMENT} tickets={[]} />
        </div>
      )}
      {tab === 'wire' && <Wiring3D user={user} s={s} d={d} mode="student" />}
      {tab === 'topo' && <SimulatorApp user={user} showLocalTickets={false} />}
    </main>
  );
}
