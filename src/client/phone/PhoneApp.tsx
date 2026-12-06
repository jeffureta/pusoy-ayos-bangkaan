import React from 'react';
import { useGameSocket } from '../hooks/useGameSocket.js';

export const PhoneApp: React.FC = () => {
  const { connected, phoneState, errorToast } = useGameSocket('phone');

  return (
    <div style={{ padding: 16 }}>
      <h1>Pusoy Ayos — Controller</h1>
      <p>Status: {connected ? 'Connected' : 'Connecting...'}</p>
      {phoneState && <p>Seat: {phoneState.seatIndex + 1}</p>}
      {errorToast && <div style={{ color: 'var(--crimson)' }}>{errorToast}</div>}
    </div>
  );
};
