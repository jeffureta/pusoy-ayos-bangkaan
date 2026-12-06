import React, { useState } from 'react';
import { useGameSocket } from '../hooks/useGameSocket.js';
import '../styles/phone.css';
import { CardArranger } from './CardArranger.js';
import { PhoneJoin } from './PhoneJoin.js';
import { PhoneResult } from './PhoneResult.js';

export const PhoneApp: React.FC = () => {
  const { socket, connected, phoneState, errorToast, clearError } =
    useGameSocket('phone');
  const [localError, setLocalError] = useState<string | null>(null);

  const activeError = localError ?? errorToast;

  const handleError = (msg: string) => {
    setLocalError(msg);
    setTimeout(() => setLocalError(null), 4000);
  };

  return (
    <div className="phone-shell">
      <header className="phone-topbar">
        <h1 className="phone-title">Pusoy Ayos</h1>
        <div style={{ fontSize: 12, fontWeight: 600 }}>
          <span className={`status-dot ${connected ? 'online' : 'offline'}`} />
          {connected ? (phoneState ? `Room ${phoneState.roomCode}` : 'Online') : 'Connecting...'}
        </div>
      </header>

      {!phoneState && (
        <PhoneJoin
          socket={socket}
          connected={connected}
          phoneState={null}
          onError={handleError}
        />
      )}

      {phoneState && phoneState.phase === 'LOBBY' && (
        <PhoneJoin
          socket={socket}
          connected={connected}
          phoneState={phoneState}
          onError={handleError}
        />
      )}

      {phoneState && phoneState.phase === 'ARRANGING' && (
        <CardArranger
          socket={socket}
          phoneState={phoneState}
          onError={handleError}
        />
      )}

      {phoneState && phoneState.phase === 'SHOWDOWN' && (
        <PhoneResult phoneState={phoneState} />
      )}

      {phoneState && phoneState.phase === 'ROUND_SUMMARY' && (
        <>
          <PhoneResult phoneState={phoneState} />
          <PhoneJoin
            socket={socket}
            connected={connected}
            phoneState={phoneState}
            onError={handleError}
          />
        </>
      )}

      {activeError && (
        <div className="error-toast" role="alert">
          <span>{activeError}</span>
          <button
            type="button"
            className="phone-btn phone-btn-secondary"
            style={{ minHeight: 32, padding: '4px 8px', fontSize: 12 }}
            onClick={() => {
              setLocalError(null);
              clearError();
            }}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
};
