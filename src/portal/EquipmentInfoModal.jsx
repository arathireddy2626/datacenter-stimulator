import { useEffect } from 'react';
import { AREA_INFO, INFO } from './equipInfo';

export default function EquipmentInfoModal({ node, status, onClose }) {
  const info = AREA_INFO[node.id] || INFO[node.kind];

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="pt-modal" onClick={onClose}>
      <section
        className="pt-sheet pt-info-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-info-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pt-sheet-info">
          <h3 id="equipment-info-title">
            {node.name} <span className={`pt-pill ${status}`}>{status}</span>
          </h3>
          <p className="pt-empty">{info?.title || node.kind}</p>
          <dl>
            <dt>What it is</dt>
            <dd>{info?.what || 'Equipment used in the data-center power and operations system.'}</dd>
            <dt>Why it is used</dt>
            <dd>{info?.why || info?.what}</dd>
            <dt>Where it is used</dt>
            <dd>{info?.where || 'Used in the data-center infrastructure path shown in this diagram.'}</dd>
            <dt>Normal condition</dt>
            <dd>{info?.normal}</dd>
            <dt>If it fails</dt>
            <dd>{info?.fail}</dd>
            <dt>Student tip</dt>
            <dd>{info?.tip || 'Check the status, identify the affected load, and follow the approved procedure.'}</dd>
          </dl>
          <div className="pt-actions">
            <button className="pt-btn ghost" onClick={onClose}>
              Close
            </button>
          </div>
          <small className="pt-empty">Typical training guidance; site procedures always take priority.</small>
        </div>
      </section>
    </div>
  );
}
