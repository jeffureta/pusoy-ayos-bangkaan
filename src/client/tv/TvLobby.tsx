import React from 'react';
import { CASH_IN_DENOMINATIONS } from '../../shared/constants.js';
import type { SeatIndex, TvViewState } from '../../shared/types.js';

export interface TvLobbyProps {
  state: TvViewState;
  onAddBot: (seatIndex: SeatIndex) => void;
  onRemoveBot: (seatIndex: SeatIndex) => void;
  onMakeBangka: (seatIndex: SeatIndex) => void;
  onCashIn?: (seatIndex: SeatIndex, amount: number) => void;
  onOpenRules: () => void;
  onStartRound: () => void;
}

const PRESET_LABELS: Record<TvViewState['rules']['preset'], string> = {
  classic_bangkaan: 'Classic Bangkaan',
  base_rules: 'Base Rules',
};

export const TvLobby: React.FC<TvLobbyProps> = ({
  state,
  onAddBot,
  onRemoveBot,
  onMakeBangka,
  onCashIn,
  onOpenRules,
  onStartRound,
}) => {
  const occupiedCount = state.seats.filter((s) => s.occupied).length;
  const allOccupied = occupiedCount === 4;
  const anyShort = state.seats.some((s) => s.occupied && s.isShort);

  return (
    <>
      <div className="tv-lobby-main">
        {/* Scan to Join QR Card */}
        <section className="tv-qr-card" aria-label="Scan to Join">
          <div className="tv-qr-label">Scan to Join</div>
          <div className="tv-qr-frame">
            {state.qrDataUrl ? (
              <img className="tv-qr-img" src={state.qrDataUrl} alt="Join Room QR Code" />
            ) : (
              <div className="tv-qr-img" style={{ display: 'grid', placeItems: 'center', color: '#0f172a' }}>
                Loading QR...
              </div>
            )}
          </div>
          <div className="tv-qr-info">
            <div className="tv-room-code-box">
              <span className="tv-room-code-caption">Room Code</span>
              <span className="tv-room-code">{state.roomCode}</span>
            </div>
            <div className="tv-join-url">{state.joinUrl}</div>
          </div>
        </section>

        {/* 4 Seat Cards */}
        <section className="tv-seats-grid" aria-label="Table Seats">
          {state.seats.map((seat) => {
            const isBangka = seat.isBangka || seat.seatIndex === state.bangkaSeat;
            return (
              <div
                key={seat.seatIndex}
                className={`tv-seat-card ${isBangka ? 'is-bangka' : ''} ${
                  !seat.occupied ? 'is-empty' : ''
                }`}
              >
                <div className="tv-seat-top">
                  <div className="tv-seat-identity">
                    <span
                      className={`tv-dot ${
                        seat.occupied && (seat.isConnected || seat.isBot) ? 'online' : 'offline'
                      }`}
                    />
                    <span className="tv-seat-name">
                      {seat.occupied ? seat.name : `Seat ${seat.seatIndex + 1} — Open`}
                    </span>
                  </div>

                  <div className="tv-seat-role-badges">
                    {seat.isBot && <span className="tv-badge tv-badge-bot">AI Bot</span>}
                    {isBangka && <span className="tv-badge tv-badge-gold">👑 Bangka</span>}
                    {seat.occupied && !isBangka && (
                      <span className="tv-badge tv-badge-taya">Bet {seat.taya}</span>
                    )}
                  </div>
                </div>

                <div className="tv-seat-meta">
                  <span>
                    {seat.occupied
                      ? `Balance: ${seat.chips}${seat.totalCashIn > 0 ? ` • Net: ${seat.netChips >= 0 ? `+${seat.netChips}` : seat.netChips}` : ''}`
                      : 'Waiting for player or bot'}
                  </span>
                  <span>Seat {seat.seatIndex + 1}</span>
                </div>

                {seat.occupied && seat.isShort && (
                  <div className="tv-short-alert" role="alert">
                    Short by {seat.shortfall} (need {seat.requiredChips})
                  </div>
                )}

                {seat.occupied && onCashIn && (
                  <div className="tv-cashin-row" aria-label={`Cash in for ${seat.name}`}>
                    {CASH_IN_DENOMINATIONS.map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        className="tv-cashin-btn"
                        onClick={() => onCashIn(seat.seatIndex, amt)}
                      >
                        +{amt}
                      </button>
                    ))}
                  </div>
                )}

                <div className="tv-seat-actions">
                  {!seat.occupied ? (
                    <button
                      type="button"
                      className="tv-btn tv-btn-sm"
                      onClick={() => onAddBot(seat.seatIndex)}
                    >
                      + Add AI Bot
                    </button>
                  ) : (
                    <>
                      {!isBangka && (
                        <button
                          type="button"
                          className="tv-btn tv-btn-sm"
                          onClick={() => onMakeBangka(seat.seatIndex)}
                        >
                          👑 Make Bangka
                        </button>
                      )}
                      {seat.isBot && (
                        <button
                          type="button"
                          className="tv-btn tv-btn-sm tv-btn-danger"
                          onClick={() => onRemoveBot(seat.seatIndex)}
                        >
                          Remove Bot
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </section>
      </div>

      {/* Footer: House Rules Summary + Deal Cards CTA */}
      <footer className="tv-lobby-footer">
        <div className="tv-rules-summary">
          <span className="tv-rules-pill">{PRESET_LABELS[state.rules.preset]}</span>
          <span className="tv-rules-pill">
            Pusoy: {state.rules.pusoyEnabled ? '2x' : 'Off'} • Bet: {state.rules.betAmount}
          </span>
          <span className="tv-rules-pill">
            Luck: {state.rules.luckEnabled ? 'On' : 'Off'}
          </span>
          <span className="tv-rules-pill">
            Sukô: {state.rules.allowSurrender ? 'On' : 'Off'}
          </span>
          <span className="tv-rules-pill">
            Timer: {state.rules.timerSeconds > 0 ? `${state.rules.timerSeconds}s` : 'Off'}
          </span>
        </div>

        <div className="tv-lobby-cta">
          <button type="button" className="tv-btn" onClick={onOpenRules}>
            House Rules
          </button>
          <button
            type="button"
            className="tv-btn tv-btn-gold tv-btn-lg"
            disabled={!allOccupied || anyShort}
            onClick={onStartRound}
          >
            {!allOccupied
              ? `Need ${4 - occupiedCount} More`
              : anyShort
                ? 'Waiting for Cash-In'
                : 'Deal Cards'}
          </button>
        </div>
      </footer>
    </>
  );
};
