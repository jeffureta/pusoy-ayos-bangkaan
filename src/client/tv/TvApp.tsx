import React, { useEffect, useState } from 'react';
import { HouseRulesModal } from '../components/HouseRulesModal.js';
import { PersistentErrorBox } from '../components/PersistentErrorBox.js';
import { useGameSocket } from '../hooks/useGameSocket.js';
import '../styles/tv.css';
import { TvLobby } from './TvLobby.js';
import { TvShowdown } from './TvShowdown.js';
import { TvTable } from './TvTable.js';

export const TvApp: React.FC = () => {
  const { socket, connected, tvState, errors, dismissError, clearErrors, emitAction } =
    useGameSocket('tv');
  const [rulesOpen, setRulesOpen] = useState(false);

  const allBots = Boolean(tvState && tvState.seats.every((s) => s.occupied && s.isBot));

  useEffect(() => {
    if (connected && socket && !tvState) {
      socket.emit('tv:create_or_join', {});
    }
  }, [connected, socket, tvState]);

  useEffect(() => {
    if (!tvState || !allBots || tvState.debugOpenHands) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('debug') === '1') {
      emitAction('tv:set_debug_open_hands', { enabled: true });
    }
  }, [allBots, tvState?.debugOpenHands, tvState, emitAction]);

  return (
    <div className="tv-viewport">
      <PersistentErrorBox
        errors={errors}
        onDismiss={dismissError}
        onClearAll={clearErrors}
      />

      <header className="tv-header">
        <div className="tv-title-group">
          <h1 className="tv-title">Pusoy Ayos — Bangkaan</h1>
          {tvState && (
            <span className="tv-subtitle-badge">
              Room {tvState.roomCode}
              {tvState.roundNumber > 0 ? ` • Round ${tvState.roundNumber}` : ''}
            </span>
          )}
        </div>

        <div className="tv-header-right">
          {tvState && allBots && (
            <button
              type="button"
              className={`tv-btn ${tvState.debugOpenHands ? 'tv-btn-gold' : ''}`}
              onClick={() =>
                emitAction('tv:set_debug_open_hands', { enabled: !tvState.debugOpenHands })
              }
            >
              {tvState.debugOpenHands ? 'Debug: Open Hands ON' : 'Debug: Open Hands'}
            </button>
          )}
          <div className="tv-connection-pill">
            <span className={`tv-dot ${connected ? 'online' : 'offline'}`} />
            <span>{connected ? 'Live' : 'Connecting...'}</span>
          </div>
        </div>
      </header>

      {!tvState ? (
        <div style={{ flex: 1, display: 'grid', placeItems: 'center', fontSize: '1.25rem' }}>
          Creating room...
        </div>
      ) : tvState.phase === 'LOBBY' ? (
        <TvLobby
          state={tvState}
          onAddBot={(seatIndex) => emitAction('tv:add_bot', { seatIndex })}
          onRemoveBot={(seatIndex) => emitAction('tv:remove_bot', { seatIndex })}
          onMakeBangka={(targetSeat) => emitAction('tv:pass_bangka', { targetSeat })}
          onOpenRules={() => setRulesOpen(true)}
          onStartRound={() => emitAction('tv:start_round')}
        />
      ) : tvState.phase === 'ARRANGING' ? (
        <TvTable state={tvState} />
      ) : (
        <TvShowdown
          state={tvState}
          onNextStage={() => emitAction('tv:next_showdown_stage')}
          onStartRound={() => emitAction('tv:start_round')}
          onPassBangka={() => emitAction('tv:pass_bangka', {})}
          onOpenRules={() => setRulesOpen(true)}
          onResetTable={() => emitAction('tv:reset_table')}
        />
      )}

      {tvState && (
        <HouseRulesModal
          isOpen={rulesOpen}
          rules={tvState.rules}
          onClose={() => setRulesOpen(false)}
          onSelectPreset={(preset) => emitAction('tv:set_rules', { preset })}
          onUpdateRules={(rules) => emitAction('tv:set_rules', { rules })}
        />
      )}
    </div>
  );
};
