import { useState } from 'react';
import TechnicalAnalysisPanel from './TechnicalAnalysisPanel.jsx';
import { useRoomIndicators } from './useIndicators.js';
import './RoomTechnicalPanel.css';

/**
 * Analyse technique de la salle : repliée par défaut pour ne pas distraire pendant le scénario.
 * Calculée côté serveur sur les prix déjà joués (aucune donnée du futur du scénario).
 */
export default function RoomTechnicalPanel({ roomId, symbol }) {
  const [open, setOpen] = useState(false);
  const { data, loading, error, reload } = useRoomIndicators(roomId, symbol, open);

  return (
    <div className="room-ta">
      <button type="button" className="room-ta__toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <span>Analyse technique de la salle</span>
        <span aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && (
        <TechnicalAnalysisPanel
          title="Analyse technique · séance"
          symbolLabel={data?.symbol ?? symbol}
          data={data}
          loading={loading}
          error={error}
          onRetry={reload}
        />
      )}
    </div>
  );
}
