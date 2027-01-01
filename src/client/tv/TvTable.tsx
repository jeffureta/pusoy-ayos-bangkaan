import React from 'react';
import type { Ayos, PlayerRoundStatus, PublicSeatView, TvViewState } from '../../shared/types.js';
import { PlayingCard } from '../components/PlayingCard.js';

export interface TvTableProps {
  state: TvViewState;
}

const STATUS_META: Record<PlayerRoundStatus, { label: string; className: string }> = {
  WAITING: { label: 'Waiting...', className: 'tv-status-arranging' },
  ARRANGING: { label: 'Arranging...', className: 'tv-status-arranging' },
  LOCKED: { label: 'Ready ✓', className: 'tv-status-locked' },
  SURRENDERED: { label: 'TALO NALANG', className: 'tv-status-surrendered' },
};

const FaceDownStack: React.FC = () => (
  <div className="tv-facedown-rows" aria-label="Face-down 3-5-5 card stack">
    <div className="tv-facedown-row">
      {[0, 1, 2].map((i) => (
        <PlayingCard key={`f-${i}`} faceDown size="xs" />
      ))}
    </div>
    <div className="tv-facedown-row">
      {[0, 1, 2, 3, 4].map((i) => (
        <PlayingCard key={`m-${i}`} faceDown size="xs" />
      ))}
    </div>
    <div className="tv-facedown-row">
      {[0, 1, 2, 3, 4].map((i) => (
        <PlayingCard key={`b-${i}`} faceDown size="xs" />
      ))}
    </div>
  </div>
);

const OpenHandStack: React.FC<{ ayos: Ayos }> = ({ ayos }) => (
  <div className="tv-facedown-rows" aria-label="Opened 3-5-5 card stack">
    <div className="tv-facedown-row">
      {ayos.top.map((card) => (
        <PlayingCard key={card.id} card={card} size="xs" />
      ))}
    </div>
    <div className="tv-facedown-row">
      {ayos.middle.map((card) => (
        <PlayingCard key={card.id} card={card} size="xs" />
      ))}
    </div>
    <div className="tv-facedown-row">
      {ayos.bottom.map((card) => (
        <PlayingCard key={card.id} card={card} size="xs" />
      ))}
    </div>
  </div>
);

const renderSeatCards = (seat: PublicSeatView, debugOpenHands: boolean) =>
  debugOpenHands && seat.openedAyos ? (
    <OpenHandStack ayos={seat.openedAyos} />
  ) : (
    <FaceDownStack />
  );

const renderSeatStatus = (seat: PublicSeatView) => {
  const meta = STATUS_META[seat.roundStatus] ?? STATUS_META.ARRANGING;
  return <span className={`tv-status-pill ${meta.className}`}>{meta.label}</span>;
};

export const TvTable: React.FC<TvTableProps> = ({ state }) => {
  const bangkaSeat =
    state.seats.find((s) => s.isBangka || s.seatIndex === state.bangkaSeat) ?? state.seats[0];
  const mananayaSeats = state.seats.filter((s) => s.seatIndex !== bangkaSeat.seatIndex);

  return (
    <div className="tv-table-main">
      {/* Subtle Corner Reconnect QR */}
      <div className="tv-corner-qr" title="Scan to reconnect">
        {state.qrDataUrl && <img src={state.qrDataUrl} alt="Reconnect QR" />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Reconnect
          </span>
          <strong style={{ fontSize: '0.95rem', letterSpacing: '0.1em' }}>{state.roomCode}</strong>
        </div>
      </div>

      {/* Top-Center: Bangka */}
      <div className="tv-bangka-zone">
        <div className="tv-bangka-card">
          <div className="tv-player-header">
            <div className="tv-seat-identity">
              <span
                className={`tv-dot ${
                  bangkaSeat.isConnected || bangkaSeat.isBot ? 'online' : 'offline'
                }`}
              />
              <span className="tv-player-name">{bangkaSeat.name}</span>
              <span className="tv-badge tv-badge-gold">👑 Bangka</span>
            </div>
            {renderSeatStatus(bangkaSeat)}
          </div>
          {renderSeatCards(bangkaSeat, state.debugOpenHands)}
        </div>
      </div>

      {/* VS Bangka Divider + Timer */}
      <div className="tv-vs-divider">
        <div className="tv-vs-line" />
        <span className="tv-vs-pill">VS BANGKA</span>
        {state.timerRemaining !== null && (
          <span className={`tv-timer-badge ${state.timerRemaining <= 15 ? 'urgent' : ''}`}>
            ⏱ {state.timerRemaining}s
          </span>
        )}
        <div className="tv-vs-line" />
      </div>

      {/* Bottom: 3 Mananaya Seats */}
      <div className="tv-mananaya-grid">
        {mananayaSeats.map((seat) => (
          <div key={seat.seatIndex} className="tv-mananaya-card">
            <div className="tv-player-header">
              <div className="tv-seat-identity">
                <span
                  className={`tv-dot ${seat.isConnected || seat.isBot ? 'online' : 'offline'}`}
                />
                <span className="tv-player-name">{seat.name}</span>
              </div>
              <span className="tv-badge tv-badge-taya">Bet {seat.taya}</span>
            </div>

            {renderSeatCards(seat, state.debugOpenHands)}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Chips: {seat.chips >= 0 ? `+${seat.chips}` : seat.chips}
              </span>
              {renderSeatStatus(seat)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
