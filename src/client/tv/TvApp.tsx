import React, { useEffect, useState } from 'react';
import { HouseRulesModal } from '../components/HouseRulesModal.js';
import { useGameSocket } from '../hooks/useGameSocket.js';
import '../styles/tv.css';
import { TvLobby } from './TvLobby.js';
import { TvShowdown } from './TvShowdown.js';
import { TvTable } from './TvTable.js';

export const TvApp: React.FC = () => {
  const { socket, connected, tvState, errorToast } = useGameSocket('tv');
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    if (connected && socket && !tvState) {
      socket.emit('tv:create_or_join', {});
    }
  }, [connected, socket, tvState]);

  return (
    <div className="tv-viewport">
      {errorToast && <div className="tv-error-toast">{errorToast}</div>}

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
          onAddBot={(seatIndex) => socket?.emit('tv:add_bot', { seatIndex })}
          onRemoveBot={(seatIndex) => socket?.emit('tv:remove_bot', { seatIndex })}
          onMakeBangka={(targetSeat) => socket?.emit('tv:pass_bangka', { targetSeat })}
          onOpenRules={() => setRulesOpen(true)}
          onStartRound={() => socket?.emit('tv:start_round')}
        />
      ) : tvState.phase === 'ARRANGING' ? (
        <TvTable state={tvState} />
      ) : (
        <TvShowdown
          state={tvState}
          onNextStage={() => socket?.emit('tv:next_showdown_stage')}
          onStartRound={() => socket?.emit('tv:start_round')}
          onPassBangka={() => socket?.emit('tv:pass_bangka', {})}
          onOpenRules={() => setRulesOpen(true)}
          onResetTable={() => socket?.emit('tv:reset_table')}
        />
      )}

      {tvState && (
        <HouseRulesModal
          isOpen={rulesOpen}
          rules={tvState.rules}
          onClose={() => setRulesOpen(false)}
          onSelectPreset={(preset) => socket?.emit('tv:set_rules', { preset })}
          onUpdateRules={(rules) => socket?.emit('tv:set_rules', { rules })}
        />
      )}
    </div>
  );
};
