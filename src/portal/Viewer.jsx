import { useState } from 'react';
import { Eye } from 'lucide-react';
import { Banner, Tabs } from './ui';
import ManagementReports from './ManagementReports';
import DatabaseActivity from './DatabaseActivity';

export default function Viewer() {
  const [tab, setTab] = useState('reports');
  return (
    <main className="pt-main">
      <Banner icon={Eye} sub="Read-only MySQL reports and activity. Print reports or save them as PDF.">
        Management view
      </Banner>
      <Tabs
        tabs={[
          ['reports', 'Reports'],
          ['activity', 'Activity'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'reports' && <ManagementReports />}
      {tab === 'activity' && <DatabaseActivity />}
    </main>
  );
}
