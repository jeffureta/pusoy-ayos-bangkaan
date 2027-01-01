import React, { useEffect, useState } from 'react';
import { CASH_IN_DENOMINATIONS } from '../../shared/constants.js';
import type { PhoneViewState } from '../../shared/types.js';
import { PLAYER_TOKEN_STORAGE_KEY, type GameSocket, type useGameSocket } from '../hooks/useGameSocket.js';

export interface PhoneJoinProps {
  socket: GameSocket | null;
  connected: boolean;
  phoneState: PhoneViewState | null;
  onError: (msg: string) => void;
  emitAction: ReturnType<typeof useGameSocket>['emitAction'];
}

export const PhoneJoin: React.FC<PhoneJoinProps> = ({
  socket,
  connected,
  phoneState,
  onError,
  emitAction,
}) => {
  const [roomCode, setRoomCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').toUpperCase();
  });
  const [name, setName] = useState('');
  const [joining, setJoining] = useState(false);
  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    if (!socket || !connected || phoneState) return;
    const token = localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY);
    if (roomCode && token) {
      socket.emit('phone:reconnect', { roomCode, token });
    }
  }, [socket, connected, phoneState, roomCode]);

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !connected) {
      onError('Not connected to server yet.');
      return;
    }
    const cleanRoom = roomCode.trim().toUpperCase();
    const cleanName = name.trim();
    if (!cleanRoom) {
      onError('Enter the room code shown on the TV.');
      return;
    }
    if (!cleanName) {
      onError('Enter your player name.');
      return;
    }

    if (!socket || !socket.connected || joining) return;
    setJoining(true);
    const existingToken = localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY) ?? undefined;
    emitAction(
      'phone:join',
      { roomCode: cleanRoom, name: cleanName, token: existingToken },
      (res) => {
        setJoining(false);
        if (!res.ok) return;
        if (res.token) {
          localStorage.setItem(PLAYER_TOKEN_STORAGE_KEY, res.token);
        }
      }
    );
  };

  const handlePassBangka = () => {
    if (!socket || !socket.connected || busyAction) return;
    setBusyAction(true);
    emitAction('tv:pass_bangka', {}, () => {
      setBusyAction(false);
    });
  };

  const handleCashIn = (amount: number) => {
    if (!socket || !socket.connected || busyAction) return;
    setBusyAction(true);
    emitAction('phone:cash_in', { amount }, () => {
      setBusyAction(false);
    });
  };

  if (!phoneState) {
    return (
      <form className="phone-card" onSubmit={handleJoin}>
        <div>
          <span className="phone-label">Room Code</span>
          <input
            className="phone-input"
            type="text"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
            placeholder="e.g. ABCD"
            maxLength={8}
            autoCapitalize="characters"
            autoComplete="off"
          />
        </div>

        <div>
          <span className="phone-label">Your Name</span>
          <input
            className="phone-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter nickname"
            maxLength={16}
            autoComplete="off"
          />
        </div>

        <button
          type="submit"
          className="phone-btn phone-btn-primary"
          disabled={!connected || joining}
        >
          {joining ? 'Joining...' : 'Join Table'}
        </button>
      </form>
    );
  }

  return (
    <div className="phone-card">
      <div className="arranger-header">
        <div>
          <span className="phone-label">Seat {phoneState.seatIndex + 1}</span>
          <div style={{ fontSize: 18, fontWeight: 800 }}>{phoneState.name}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span className={`role-badge ${phoneState.isBangka ? 'bangka' : 'mananaya'}`}>
            {phoneState.isBangka ? '👑 BANGKA' : 'MANANAYA'}
          </span>
          <div style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
            Balance: {phoneState.chips}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Buy-in: {phoneState.totalCashIn} • Net:{' '}
            {phoneState.netChips >= 0 ? `+${phoneState.netChips}` : phoneState.netChips}
          </div>
        </div>
      </div>

      {phoneState.isShort && (
        <div className="phone-short-alert" role="alert">
          You are short for the next round — need {phoneState.requiredChips} (short by{' '}
          {phoneState.shortfall}). Cash in below to play.
        </div>
      )}

      <div>
        <span className="phone-label">Cash In (Play Money)</span>
        <div className="phone-cashin-row">
          {CASH_IN_DENOMINATIONS.map((amt) => (
            <button
              key={amt}
              type="button"
              className="phone-cashin-btn"
              disabled={busyAction}
              onClick={() => handleCashIn(amt)}
            >
              +{amt}
            </button>
          ))}
        </div>
      </div>

      {!phoneState.isBangka && (
        <div>
          <span className="phone-label">Table Bet (Set by Bangka)</span>
          <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--accent-gold, #f5c842)' }}>
            {phoneState.rules.betAmount}
          </div>
        </div>
      )}

      {phoneState.isBangka && phoneState.phase === 'ROUND_SUMMARY' && (
        <button
          type="button"
          className="phone-btn phone-btn-secondary"
          disabled={busyAction}
          onClick={handlePassBangka}
        >
          Pass Bangka (Pasa)
        </button>
      )}

      <div>
        <span className="phone-label">Table Seats</span>
        <div className="seat-grid">
          {phoneState.seats.map((seat) => {
            const isMe = seat.seatIndex === phoneState.seatIndex;
            const statusText = !seat.occupied
              ? 'Open'
              : seat.isBot
                ? 'Bot'
                : seat.isConnected
                  ? 'Ready'
                  : 'Offline';
            return (
              <div
                key={seat.seatIndex}
                className={`seat-tile ${isMe ? 'is-me' : ''} ${!seat.occupied ? 'is-open' : ''}`}
              >
                <div className="seat-tile-head">
                  <span>Seat {seat.seatIndex + 1}</span>
                  <span>{seat.isBangka ? '👑 Bangka' : statusText}</span>
                </div>
                <div className="seat-tile-name">
                  {seat.occupied ? seat.name : 'Empty Seat'}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
