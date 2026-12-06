import React from 'react';
import { PersistentErrorBox } from '../components/PersistentErrorBox.js';
import { useGameSocket } from '../hooks/useGameSocket.js';
import '../styles/phone.css';
import { CardArranger } from './CardArranger.js';
import { PhoneJoin } from './PhoneJoin.js';
import { PhoneResult } from './PhoneResult.js';

export const PhoneApp: React.FC = () => {
  const { socket, connected, phoneState, errors, pushError, dismissError, clearErrors, emitAction } =
    useGameSocket('phone');

  const handleError = (msg: string) => {
    pushError({ source: 'phone', message: msg });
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
          emitAction={emitAction}
        />
      )}

      {phoneState && phoneState.phase === 'LOBBY' && (
        <PhoneJoin
          socket={socket}
          connected={connected}
          phoneState={phoneState}
          onError={handleError}
          emitAction={emitAction}
        />
      )}

      {phoneState && phoneState.phase === 'ARRANGING' && (
        <CardArranger
          socket={socket}
          phoneState={phoneState}
          emitAction={emitAction}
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
            emitAction={emitAction}
          />
        </>
      )}

      <PersistentErrorBox
        errors={errors}
        onDismiss={dismissError}
        onClearAll={clearErrors}
      />
    </div>
  );
};
