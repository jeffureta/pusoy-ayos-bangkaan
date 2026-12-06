import React from 'react';
import { useGameSocket } from '../hooks/useGameSocket.js';

export const TvApp: React.FC = () => {
  const { connected, tvState, errorToast } = useGameSocket('tv');

  return (
    <div style={{ padding: 24 }}>
      <h1>Pusoy Ayos — Bangkaan (TV)</h1>
      <p>Status: {connected ? 'Connected' : 'Connecting...'}</p>
      {tvState && <p>Room: {tvState.roomCode}</p>}
      {errorToast && <div style={{ color: 'var(--crimson)' }}>{errorToast}</div>}
    </div>
  );
};
