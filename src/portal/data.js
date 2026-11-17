const demoUser = (id, name, username, role, extra = {}) => ({
  id,
  name,
  username,
  password: role === 'instructor' ? 'teach123' : role === 'viewer' ? 'view123' : 'learn123',
  role,
  active: true,
  ...extra,
});

export const USERS = [
  demoUser('u1', 'Alex Admin', 'admin', 'admin', { password: 'admin123' }),
  demoUser('u2', 'Ivy Inspector', 'instructor', 'instructor', { trainingRole: 'technician' }),
  demoUser('u3', 'Jordan Brooks', 'jordan.brooks', 'instructor', { trainingRole: 'engineer' }),
  demoUser('u4', 'Priya Nair', 'priya.nair', 'instructor', { trainingRole: 'lead' }),
  demoUser('u5', 'Marcus Lee', 'marcus.lee', 'instructor', { trainingRole: 'technician' }),
  demoUser('u6', 'Elena Torres', 'elena.torres', 'instructor', { trainingRole: 'engineer' }),
  demoUser('u7', 'Noah Williams', 'noah.williams', 'instructor', { trainingRole: 'lead' }),
  demoUser('u8', 'Maya Patel', 'maya.patel', 'instructor', { trainingRole: 'technician' }),
  demoUser('u9', 'Liam Chen', 'liam.chen', 'instructor', { trainingRole: 'engineer' }),
  demoUser('u10', 'Sofia Garcia', 'sofia.garcia', 'instructor', { trainingRole: 'lead' }),
  demoUser('u11', 'Ethan Wilson', 'ethan.wilson', 'instructor', { trainingRole: 'technician' }),
  demoUser('u12', 'Ava Robinson', 'ava.robinson', 'instructor', { trainingRole: 'engineer' }),
  demoUser('u13', 'Daniel Kim', 'daniel.kim', 'instructor', { trainingRole: 'lead' }),
  demoUser('u14', 'Grace Thompson', 'grace.thompson', 'instructor', { trainingRole: 'technician' }),
  demoUser('u15', 'Sam Student', 'student', 'student', { mustChange: true }),
  demoUser('u16', 'Kira Adams', 'kira.adams', 'student'),
  demoUser('u17', 'Owen Baker', 'owen.baker', 'student'),
  demoUser('u18', 'Nora Campbell', 'nora.campbell', 'student', { active: false }),
  demoUser('u19', 'Leo Davis', 'leo.davis', 'student'),
  demoUser('u20', 'Amara Evans', 'amara.evans', 'student'),
  demoUser('u21', 'Theo Foster', 'theo.foster', 'student'),
  demoUser('u22', 'Zoe Green', 'zoe.green', 'student', { mustChange: true }),
  demoUser('u23', 'Mason Harris', 'mason.harris', 'student'),
  demoUser('u24', 'Isla Jackson', 'isla.jackson', 'student'),
  demoUser('u25', 'Caleb King', 'caleb.king', 'student'),
  demoUser('u26', 'Layla Lewis', 'layla.lewis', 'student'),
  demoUser('u27', 'Eli Mitchell', 'eli.mitchell', 'student'),
  demoUser('u28', 'Ruby Nelson', 'ruby.nelson', 'student'),
  demoUser('u29', 'Finn Ortiz', 'finn.ortiz', 'student'),
  demoUser('u30', 'Mila Parker', 'mila.parker', 'student'),
  demoUser('u31', 'Hugo Quinn', 'hugo.quinn', 'student'),
  demoUser('u32', 'Sana Reed', 'sana.reed', 'student'),
  demoUser('u33', 'Arlo Scott', 'arlo.scott', 'student'),
  demoUser('u34', 'Tessa Turner', 'tessa.turner', 'student'),
  demoUser('u35', 'Jude Underwood', 'jude.underwood', 'student'),
  demoUser('u36', 'Wren Vega', 'wren.vega', 'student'),
  demoUser('u37', 'Max Walker', 'max.walker', 'student'),
  demoUser('u38', 'Luna Xu', 'luna.xu', 'student'),
  demoUser('u39', 'Kai Young', 'kai.young', 'student'),
  demoUser('u40', 'Iris Zimmerman', 'iris.zimmerman', 'student'),
  demoUser('u41', 'Aiden Allen', 'aiden.allen', 'student'),
  demoUser('u42', 'Bella Bennett', 'bella.bennett', 'student'),
  demoUser('u43', 'Carter Cooper', 'carter.cooper', 'student'),
  demoUser('u44', 'Daisy Edwards', 'daisy.edwards', 'student'),
  demoUser('u45', 'Emmett Flores', 'emmett.flores', 'student'),
  demoUser('u46', 'Freya Griffin', 'freya.griffin', 'student'),
  demoUser('u47', 'Gavin Hayes', 'gavin.hayes', 'student'),
  demoUser('u48', 'Hana Ingram', 'hana.ingram', 'student'),
  demoUser('u49', 'Ivan Jones', 'ivan.jones', 'student'),
  demoUser('u50', 'Jessa Knight', 'jessa.knight', 'student'),
  demoUser('u51', 'Morgan Manager', 'manager', 'viewer'),
  demoUser('u52', 'Harper Cole', 'harper.cole', 'viewer'),
  demoUser('u53', 'Quinn Morgan', 'quinn.morgan', 'viewer'),
  demoUser('u54', 'Riley Stone', 'riley.stone', 'viewer'),
  demoUser('u55', 'Casey Walsh', 'casey.walsh', 'viewer'),
  demoUser('u56', 'Taylor Woods', 'taylor.woods', 'viewer'),
  demoUser('u57', 'Jamie York', 'jamie.york', 'viewer'),
  demoUser('u58', 'Robin Zane', 'robin.zane', 'viewer'),
];

export const TRAINING_ROLES = {
  technician: {
    label: 'Data Center Technician',
    duties: 'Respond to alarms, execute procedures and escalate issues.',
  },
  engineer: {
    label: 'Operations Engineer',
    duties: 'Perform root cause analysis, coordinate responses and review system health.',
  },
  lead: {
    label: 'Shift Lead',
    duties: 'Allocate resources, approve decisions and command the incident.',
  },
};

export const ACCOUNT_ROLES = [
  ['student', 'Student'],
  ['instructor', 'Instructor'],
  ['viewer', 'Management viewer'],
];

USERS.forEach((u) => {
  if (u.role === 'instructor' && !u.trainingRole) u.trainingRole = 'technician';
  u.email = `${u.username}@equnix.test`;
  u.status = 'active';
  u.createdAt = Date.UTC(2026, 8, 1);
});

const instructorIds = USERS.filter((u) => u.role === 'instructor').map((u) => u.id);
const studentIds = USERS.filter((u) => u.role === 'student').map((u) => u.id);
const groupNames = [
  'Cohort 1',
  'Cohort 2',
  'North Operations',
  'South Operations',
  'Night Shift',
  'Incident Response',
  'New Starters',
  'Leadership Lab',
];

export const GROUPS = groupNames.map((name, index) => ({
  id: `g${index + 1}`,
  name,
  instructorIds: [instructorIds[index % instructorIds.length], instructorIds[(index + 3) % instructorIds.length]],
  studentIds: Array.from({ length: 10 }, (_, offset) => studentIds[(index * 5 + offset) % studentIds.length]),
}));

const demoRequestAt = Date.UTC(2026, 10, 3, 10, 0);
export const DEMO_REQUESTS = [
  {
    id: 'r-demo-1',
    first: 'Avery',
    last: 'Johnson',
    username: 'avery.johnson',
    email: 'avery.johnson@equnix.test',
    phone: '+1 214 555 0131',
    role: 'student',
    status: 'pending',
    at: demoRequestAt,
  },
  {
    id: 'r-demo-2',
    first: 'Rohan',
    last: 'Mehta',
    username: 'rohan.mehta',
    email: 'rohan.mehta@equnix.test',
    phone: '+1 214 555 0132',
    role: 'instructor',
    status: 'pending',
    at: demoRequestAt + 3600000,
  },
  {
    id: 'r-demo-3',
    first: 'Chloe',
    last: 'Martin',
    username: 'chloe.martin',
    email: 'chloe.martin@equnix.test',
    phone: '+1 214 555 0133',
    role: 'viewer',
    status: 'pending',
    at: demoRequestAt + 7200000,
  },
  {
    id: 'r-demo-4',
    first: 'Diego',
    last: 'Rivera',
    username: 'diego.rivera',
    email: 'diego.rivera@equnix.test',
    phone: '+1 214 555 0134',
    role: 'student',
    status: 'approved',
    at: demoRequestAt - 86400000 * 2,
    decidedAt: demoRequestAt - 86400000,
  },
  {
    id: 'r-demo-5',
    first: 'Nina',
    last: 'Shah',
    username: 'nina.shah',
    email: 'nina.shah@equnix.test',
    phone: '+1 214 555 0135',
    role: 'instructor',
    status: 'rejected',
    reason: 'Please request access with your company email.',
    at: demoRequestAt - 86400000 * 3,
    decidedAt: demoRequestAt - 86400000 * 2,
  },
];

export const DEMO_OUTBOX = [
  {
    id: 'm-demo-1',
    to: 'diego.rivera@equnix.test',
    subject: 'Your Equinix Simulator account is approved',
    body: 'Hello Diego,\n\nYour account request was approved.\n\nUsername: diego.rivera\nTemporary password: DemoPass123\n\nSign in to choose a new password.',
    at: demoRequestAt - 86400000,
    status: 'sent',
    mode: 'outlook',
  },
  {
    id: 'm-demo-2',
    to: 'nina.shah@equnix.test',
    subject: 'Your Equinix Simulator account request',
    body: 'Hello Nina,\n\nYour account request was not approved.\n\nReason: Please request access with your company email.',
    at: demoRequestAt - 86400000 * 2,
    status: 'sent',
    mode: 'outlook',
  },
  {
    id: 'm-demo-3',
    to: 'avery.johnson@equnix.test',
    subject: 'Equinix Simulator request received',
    body: 'Hello Avery,\n\nYour account request is waiting for an administrator decision.',
    at: demoRequestAt,
    status: 'logged',
    mode: 'outlook',
  },
];

const demoScenarioAt = Date.UTC(2026, 10, 17, 8, 30);
export const DEMO_TICKETS = [
  { id: 'TKT-DEMO-1', by: 'u2', groupId: 'g1', at: demoScenarioAt, equipId: 'UTIL-A', failId: 'f1' },
  { id: 'TKT-DEMO-2', by: 'u3', groupId: 'g2', at: demoScenarioAt - 3600000, equipId: 'ATS-B', failId: 'f3' },
  { id: 'TKT-DEMO-3', by: 'u4', groupId: 'g3', at: demoScenarioAt - 7200000, equipId: 'UPS-A1', failId: 'f6' },
  { id: 'TKT-DEMO-4', by: 'u5', groupId: 'g4', at: demoScenarioAt - 10800000, equipId: 'PDU-B1', failId: 'f11' },
  { id: 'TKT-DEMO-5', by: 'u6', groupId: 'g5', at: demoScenarioAt - 14400000, equipId: 'RACK-2', failId: 'f12' },
  { id: 'TKT-DEMO-6', by: 'u7', groupId: 'g6', at: demoScenarioAt - 18000000, equipId: 'GEN-A1', failId: 'f5' },
  { id: 'TKT-DEMO-7', by: 'u8', groupId: 'g7', at: demoScenarioAt - 21600000, equipId: 'UPS-B2', failId: 'f7' },
  { id: 'TKT-DEMO-8', by: 'u12', groupId: 'g8', at: demoScenarioAt - 25200000, equipId: 'RACK-1', failId: 'f13' },
  { id: 'TKT-DEMO-9', by: 'u10', groupId: 'g6', at: demoScenarioAt - 28800000, equipId: 'MSB-A', failId: 'f10' },
  { id: 'TKT-DEMO-10', by: 'u11', groupId: 'g7', at: demoScenarioAt - 32400000, equipId: 'GEN-B1', failId: 'f4' },
];

export const DEMO_RESPONSES = {
  'TKT-DEMO-1:u15': {
    action: 'Transfer or shed load',
    text: 'I acknowledged the utility outage, confirmed the generator was available, and transferred the ATS to the emergency source before checking the downstream load.',
    at: demoScenarioAt + 420000,
  },
  'TKT-DEMO-1:u16': {
    action: 'Verify on site',
    text: 'I verified the utility feed and ATS indication on site, then escalated the outage to the shift lead for the generator transfer.',
    at: demoScenarioAt + 600000,
  },
  'TKT-DEMO-2:u20': {
    action: 'Verify on site',
    text: 'I checked the ATS controller and confirmed that the transfer had failed. I kept the load stable and escalated to the engineer.',
    at: demoScenarioAt - 3180000,
  },
  'TKT-DEMO-3:u25': {
    action: 'Acknowledge and monitor',
    text: 'I acknowledged the UPS battery alarm, checked the remaining runtime, and prepared the team for a generator transfer.',
    at: demoScenarioAt - 6900000,
  },
  'TKT-DEMO-4:u31': {
    action: 'Start or reset equipment',
    text: 'I inspected the downstream PDU breaker and confirmed the circuit fault before requesting a controlled reset.',
    at: demoScenarioAt - 10500000,
  },
};

export const DEMO_GRADES = {
  'TKT-DEMO-1:u15': { score: 9, fb: 'Good sequence and clear verification. Add an explicit facilities notification next time.', gradedBy: 'u2' },
  'TKT-DEMO-1:u16': { score: 7, fb: 'Good escalation. Include the ATS emergency-source confirmation in the written response.', gradedBy: 'u2' },
  'TKT-DEMO-2:u20': { score: 8, fb: 'Strong safety-first response. Document the controller state before escalation.', gradedBy: 'u3' },
  'TKT-DEMO-3:u25': { score: 8, fb: 'Good runtime awareness. Include the estimated minutes remaining.', gradedBy: 'u4' },
};

export const DEMO_DIAGRAM_ACTIONS = {
  'TKT-DEMO-1:u15': [
    { id: 'ack', at: demoScenarioAt + 90000 },
    { id: 'diagnose', note: 'utility', at: demoScenarioAt + 150000 },
    { id: 'startGen', at: demoScenarioAt + 240000 },
    { id: 'transfer', at: demoScenarioAt + 360000 },
    { id: 'escalate', at: demoScenarioAt + 400000 },
  ],
  'TKT-DEMO-1:u16': [
    { id: 'ack', at: demoScenarioAt + 180000 },
    { id: 'diagnose', note: 'utility', at: demoScenarioAt + 300000 },
    { id: 'escalate', at: demoScenarioAt + 480000 },
  ],
  'TKT-DEMO-2:u20': [
    { id: 'ack', at: demoScenarioAt - 3420000 },
    { id: 'inspect', at: demoScenarioAt - 3300000 },
    { id: 'escalate', at: demoScenarioAt - 3180000 },
  ],
};

const n = (id, name, kind, children = []) => ({ id, name, kind, children });
const ups = (s, i) => {
  const k = `${s}${i}`;
  return n(`UPS-${k}`, `UPS-${k}`, 'ups', [
    n(`RECT-${k}`, 'Rectifier', 'rectifier'),
    n(`INV-${k}`, 'Inverter', 'inverter'),
    n(`BYP-${k}`, 'Static bypass', 'bypass'),
    n(`BATT-${k}`, 'Battery string', 'battery'),
  ]);
};
const gen = (s, i) => {
  const k = `${s}${i}`;
  return n(`GEN-${k}`, `GEN-${k}`, 'gen', [
    n(`ENG-${k}`, 'Engine', 'engine'),
    n(`FUEL-${k}`, 'Fuel system', 'fuel'),
    n(`ALT-${k}`, 'Alternator', 'alternator'),
    n(`CTL-${k}`, 'Controller', 'gencontrol'),
  ]);
};
const feed = (s) =>
  n(`FEED-${s}`, `Feed ${s}`, 'group', [
    n(`UTIL-${s}`, `UTIL-${s}`, 'util'),
    n(`MV-${s}`, `MV-${s}`, 'mv'),
    n(`ATS-${s}`, `ATS-${s}`, 'ats', [
      n(`ATSC-${s}`, 'Transfer controller', 'atscontrol'),
      n(`ATSN-${s}`, 'Normal contactor', 'contactor'),
      n(`ATSE-${s}`, 'Emergency contactor', 'contactor'),
    ]),
    gen(s, 1),
    gen(s, 2),
    n(`MSB-${s}`, `MSB-${s}`, 'msb'),
    ups(s, 1),
    ups(s, 2),
    n(`PDU-${s}1`, `PDU-${s}1`, 'pdu'),
    n(`PDU-${s}2`, `PDU-${s}2`, 'pdu'),
  ]);
export const EQUIPMENT = [
  feed('A'),
  feed('B'),
  n(
    'RACKS',
    'Rack rows',
    'group',
    [1, 2, 3].map((r) => n(`RACK-${r}`, `Rack row ${r}`, 'rack')),
  ),
];

EQUIPMENT.push(
  n('COOLING', 'Cooling', 'group', [
    n('CRAH-1', 'CRAH-1', 'crah'),
    n('CRAH-2', 'CRAH-2', 'crah'),
    n('CHW-LOOP', 'Chilled water loop', 'chiller'),
  ]),
  n('IT', 'IT systems', 'group', [
    n('NET-CORE', 'Core network', 'network'),
    n('STOR-1', 'Storage array', 'storage'),
    n('SRV-CL', 'Server cluster', 'server'),
  ]),
  n('SAFETY', 'Safety and security', 'group', [
    n('FIRE-PNL', 'Fire alarm panel', 'fire'),
    n('LEAK-DET', 'Leak detection', 'leak'),
    n('ACCESS', 'Access control', 'security'),
  ]),
);

export const FLAT = [];
const walk = (list, p = '') =>
  list.forEach((e) => {
    FLAT.push({ id: e.id, kind: e.kind, label: p + e.name });
    walk(e.children, e.kind === 'group' ? '' : p + e.name + ' / ');
  });
walk(EQUIPMENT);

export const FAILURES = [
  {
    id: 'f1',
    kind: 'util',
    title: 'Utility outage',
    sev: 'critical',
    expect:
      'Confirm ATS moved to emergency source, verify generator started and is carrying load, notify facilities.',
  },
  {
    id: 'f2',
    kind: 'mv',
    title: 'Breaker tripped',
    sev: 'critical',
    expect:
      'Do not reclose blindly. Inspect for cause, confirm Feed B is carrying load, escalate to electrical.',
  },
  {
    id: 'f3',
    kind: 'ats',
    title: 'Failed to transfer',
    sev: 'critical',
    expect:
      'Check controller state, attempt manual transfer per procedure, confirm load is on a live source.',
  },
  {
    id: 'f4',
    kind: 'gen',
    title: 'Failed to start',
    sev: 'critical',
    expect: 'Check fuel, starter batteries and controller faults; attempt manual start; escalate to vendor.',
  },
  {
    id: 'f5',
    kind: 'gen',
    title: 'Low fuel (below 20%)',
    sev: 'warning',
    expect: 'Verify tank level, order fuel delivery, estimate remaining runtime.',
  },
  {
    id: 'f6',
    kind: 'ups',
    title: 'Running on battery',
    sev: 'warning',
    expect: 'Identify input loss cause, check remaining runtime, prepare for generator transfer.',
  },
  {
    id: 'f7',
    kind: 'ups',
    title: 'Overload (above 100%)',
    sev: 'critical',
    expect: 'Identify loads, shed non-critical load, verify bypass is not required, escalate.',
  },
  {
    id: 'f8',
    kind: 'battery',
    title: 'High temperature',
    sev: 'warning',
    expect: 'Check cabinet cooling, inspect for swelling or leaks, reduce charge rate, log for maintenance.',
  },
  {
    id: 'f9',
    kind: 'battery',
    title: 'Low runtime',
    sev: 'critical',
    expect: 'Confirm runtime estimate, plan load transfer, escalate battery replacement.',
  },
  {
    id: 'f10',
    kind: 'msb',
    title: 'Bus overcurrent',
    sev: 'critical',
    expect: 'Identify the feeder at fault, isolate it, confirm the other feed is carrying load.',
  },
  {
    id: 'f11',
    kind: 'pdu',
    title: 'Breaker tripped',
    sev: 'warning',
    expect: 'Check the downstream circuit for a fault before resetting; confirm racks keep one live feed.',
  },
  {
    id: 'f12',
    kind: 'rack',
    title: 'Over-temperature',
    sev: 'warning',
    expect: 'Check cooling, inspect airflow and blanking panels, move load if needed.',
  },
  {
    id: 'f13',
    kind: 'rack',
    title: 'Lost redundant feed',
    sev: 'critical',
    expect: 'Confirm the surviving feed is healthy, avoid any work on it, restore the lost feed.',
  },
  {
    id: 'f14',
    kind: 'inverter',
    title: 'Fan failure',
    sev: 'warning',
    expect: 'Check temperature trend, schedule fan replacement, monitor for derating.',
  },
  {
    id: 'f15',
    kind: 'rectifier',
    title: 'Rectifier module fault',
    sev: 'critical',
    expect: 'Check module alarms, confirm remaining modules carry the load, escalate for replacement.',
  },
  {
    id: 'f16',
    kind: 'rectifier',
    title: 'Input phase imbalance',
    sev: 'warning',
    expect:
      'Check incoming voltage on each phase, look for a loose connection upstream, log for the engineer.',
  },
  {
    id: 'f17',
    kind: 'inverter',
    title: 'Inverter fault, load on bypass',
    sev: 'critical',
    expect: 'Confirm the load moved to bypass, check the other UPS is healthy, escalate to the vendor.',
  },
  {
    id: 'f18',
    kind: 'bypass',
    title: 'Static bypass not available',
    sev: 'warning',
    expect: 'Check bypass source voltage and sync, avoid maintenance on the UPS, escalate.',
  },
  {
    id: 'f19',
    kind: 'bypass',
    title: 'Static switch fault',
    sev: 'critical',
    expect: 'Do not transfer to bypass, confirm the inverter is carrying the load, escalate immediately.',
  },
  {
    id: 'f20',
    kind: 'engine',
    title: 'High coolant temperature',
    sev: 'warning',
    expect: 'Check coolant level and radiator airflow, reduce load if allowed, prepare for shutdown.',
  },
  {
    id: 'f21',
    kind: 'engine',
    title: 'Overspeed shutdown',
    sev: 'critical',
    expect:
      'Do not restart, inspect the governor and controller log, confirm the other generator is available.',
  },
  {
    id: 'f22',
    kind: 'fuel',
    title: 'Fuel leak detected',
    sev: 'critical',
    expect: 'Isolate the fuel supply, keep ignition sources away, follow spill procedure and notify safety.',
  },
  {
    id: 'f23',
    kind: 'fuel',
    title: 'Fuel filter clogged',
    sev: 'warning',
    expect: 'Check pressure readings, switch to the backup filter if fitted, schedule replacement.',
  },
  {
    id: 'f24',
    kind: 'alternator',
    title: 'Voltage regulator fault',
    sev: 'critical',
    expect: 'Check output voltage, confirm the load can move to the other generator, escalate.',
  },
  {
    id: 'f25',
    kind: 'alternator',
    title: 'Winding temperature high',
    sev: 'warning',
    expect: 'Check load and cooling airflow, reduce load if needed, log for maintenance.',
  },
  {
    id: 'f26',
    kind: 'gencontrol',
    title: 'Controller communication loss',
    sev: 'warning',
    expect: 'Check network cables and the controller display, confirm the generator still responds locally.',
  },
  {
    id: 'f27',
    kind: 'gencontrol',
    title: 'Controller fault, will not start',
    sev: 'critical',
    expect: 'Try a manual start from the local panel, check for fault codes, escalate to the vendor.',
  },
  {
    id: 'f28',
    kind: 'atscontrol',
    title: 'Controller communication loss',
    sev: 'warning',
    expect: 'Check the controller display, confirm the ATS position locally, escalate if it cannot be read.',
  },
  {
    id: 'f29',
    kind: 'atscontrol',
    title: 'Sync check failed',
    sev: 'critical',
    expect: 'Check source frequency and voltage, do not force a transfer, escalate to the engineer.',
  },
  {
    id: 'f30',
    kind: 'contactor',
    title: 'Contactor stuck',
    sev: 'critical',
    expect: 'Confirm which source is feeding the load, do not operate under load, escalate for repair.',
  },
  {
    id: 'f31',
    kind: 'contactor',
    title: 'Contact overheating',
    sev: 'warning',
    expect: 'Check thermal readings, reduce load if possible, schedule an inspection.',
  },
  {
    id: 'f100',
    kind: 'crah',
    title: 'CRAH fan failure',
    sev: 'warning',
    expect: 'Check airflow and temperature trend, bring the standby CRAH up, schedule a repair.',
  },
  {
    id: 'f101',
    kind: 'crah',
    title: 'CRAH offline',
    sev: 'critical',
    expect: 'Confirm the other CRAH units can carry the heat load, watch rack inlet temperatures, escalate.',
  },
  {
    id: 'f102',
    kind: 'crah',
    title: 'High temperature alarm',
    sev: 'warning',
    expect: 'Find the hot zone, check airflow and blanking panels, move load if needed.',
  },
  {
    id: 'f103',
    kind: 'chiller',
    title: 'Cooling loop interruption',
    sev: 'critical',
    expect:
      'Check pumps and valves, switch to the redundant loop, warn the IT teams about rising temperatures.',
  },
  {
    id: 'f104',
    kind: 'chiller',
    title: 'Chilled water loss',
    sev: 'critical',
    expect: 'Confirm the chiller plant status, start emergency cooling steps, prepare to shed IT load.',
  },
  {
    id: 'f105',
    kind: 'network',
    title: 'Network outage',
    sev: 'critical',
    expect:
      'Find which uplinks are down, check power to the network gear, fail over to the backup path, escalate.',
  },
  {
    id: 'f106',
    kind: 'network',
    title: 'Packet loss on core uplink',
    sev: 'warning',
    expect: 'Check optics and cabling on the uplink, compare with the backup path, log for the network team.',
  },
  {
    id: 'f107',
    kind: 'storage',
    title: 'Storage latency spike',
    sev: 'warning',
    expect: 'Check array load and rebuild activity, identify the busiest hosts, tell the application owners.',
  },
  {
    id: 'f108',
    kind: 'storage',
    title: 'Storage controller failure',
    sev: 'critical',
    expect: 'Confirm the partner controller took over, check cache battery state, open a vendor case.',
  },
  {
    id: 'f109',
    kind: 'server',
    title: 'Server failure',
    sev: 'warning',
    expect: 'Check power and console, move the workload to a spare, open a ticket for hardware repair.',
  },
  {
    id: 'f110',
    kind: 'server',
    title: 'Cluster node down',
    sev: 'critical',
    expect: 'Confirm the cluster is still healthy, check the rack power feed, escalate to the platform team.',
  },
  {
    id: 'f111',
    kind: 'rack',
    title: 'Rack power loss',
    sev: 'critical',
    expect: 'Check both rack feeds and the PDU breakers, restore power safely, tell the customer.',
  },
  {
    id: 'f112',
    kind: 'pdu',
    title: 'PDU overload',
    sev: 'critical',
    expect:
      'Find which circuits are overloaded, move load to the other side, do not reset until the cause is known.',
  },
  {
    id: 'f113',
    kind: 'ups',
    title: 'UPS failure',
    sev: 'critical',
    expect: 'Confirm the load moved to bypass or the second UPS, check alarms, escalate to the vendor.',
  },
  {
    id: 'f114',
    kind: 'battery',
    title: 'Battery degradation',
    sev: 'warning',
    expect: 'Check battery health reports and runtime, schedule a replacement, increase monitoring.',
  },
  {
    id: 'f115',
    kind: 'msb',
    title: 'Arc flash hazard',
    sev: 'critical',
    expect:
      'Keep everyone clear, do not operate equipment, follow the arc flash procedure and call the electrical safety lead.',
    cat: 'Safety',
  },
  {
    id: 'f116',
    kind: 'fire',
    title: 'Fire alarm activation',
    sev: 'critical',
    expect: 'Follow the evacuation procedure, confirm the alarm zone, call emergency services if confirmed.',
  },
  {
    id: 'f117',
    kind: 'leak',
    title: 'Water leak detected',
    sev: 'critical',
    expect: 'Find the source safely, isolate the water supply, protect equipment, notify facilities.',
  },
  {
    id: 'f118',
    kind: 'security',
    title: 'Physical security breach',
    sev: 'critical',
    expect: 'Alert security, do not confront anyone, lock down the area and record what you saw.',
  },
];
export const FAIL = Object.fromEntries(FAILURES.map((f) => [f.id, f]));
export const ACTIONS = [
  'Acknowledge and monitor',
  'Verify on site',
  'Transfer or shed load',
  'Start or reset equipment',
  'Escalate to vendor or engineer',
  'Other',
];

export const DEFAULT_FAILURES = FAILURES.slice();

export const KIND_LABELS = {
  util: 'Utility feed',
  mv: 'MV breaker',
  ats: 'Transfer switch',
  gen: 'Generator',
  msb: 'Main switchboard',
  ups: 'UPS',
  battery: 'Battery string',
  pdu: 'PDU',
  rack: 'Rack row',
  rectifier: 'Rectifier',
  inverter: 'Inverter',
  bypass: 'Static bypass',
  engine: 'Engine',
  fuel: 'Fuel system',
  alternator: 'Alternator',
  gencontrol: 'Generator controller',
  atscontrol: 'ATS controller',
  contactor: 'Contactor',
  crah: 'CRAH unit',
  chiller: 'Chilled water loop',
  network: 'Core network',
  storage: 'Storage array',
  server: 'Server cluster',
  fire: 'Fire alarm panel',
  leak: 'Leak detection',
  security: 'Access control',
};

export const KIND_CATEGORY = {
  crah: 'Cooling',
  chiller: 'Cooling',
  network: 'IT operations',
  storage: 'IT operations',
  server: 'IT operations',
  fire: 'Safety',
  leak: 'Safety',
  security: 'Safety',
};
export const categoryOf = (f) => f.cat || KIND_CATEGORY[f.kind] || 'Critical infrastructure';
