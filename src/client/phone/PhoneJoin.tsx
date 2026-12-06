import React, { useEffect, useState } from 'react';
import { TAYA_MULTIPLIERS } from '../../shared/constants.js';
import type { PhoneViewState } from '../../shared/types.js';
import { PLAYER_TOKEN_STORAGE_KEY, type GameSocket } from '../hooks/useGameSocket.js';

export interface PhoneJoinProps {
  socket: GameSocket | null;
  connected: boolean;
  phoneState: PhoneViewState | null;
  onError: (msg: string) => void;
}

export const PhoneJoin: React.FC<PhoneJoinProps> = ({
  socket,
  connected,
  phoneState,
  onError,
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

    setJoining(true);
    const existingToken = localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY) ?? undefined;
    socket.emit(
      'phone:join',
      { roomCode: cleanRoom, name: cleanName, token: existingToken },
      (res) => {
        setJoining(false);
        if (!res.ok) {
          onError(res.error ?? 'Failed to join table.');
          return;
        }
        if (res.token) {
          localStorage.setItem(PLAYER_TOKEN_STORAGE_KEY, res.token);
        }
      }
    );
  };

  const handleSetTaya = (taya: number) => {
    if (!socket || busyAction) return;
    setBusyAction(true);
    socket.emit('phone:set_taya', { taya }, (res) => {
      setBusyAction(false);
      if (!res.ok) {
        onError(res.error ?? 'Could not update Taya.');
      }
    });
  };

  const handlePassBangka = () => {
    if (!socket || busyAction) return;
    setBusyAction(true);
    socket.emit('tv:pass_bangka', {}, (res) => {
      setBusyAction(false);
      if (!res.ok) {
        onError(res.error ?? 'Could not pass Bangka.');
      }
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
            Score: {phoneState.chips >= 0 ? `+${phoneState.chips}` : phoneState.chips}u
          </div>
        </div>
      </div>

      {!phoneState.isBangka && (
        <div>
          <span className="phone-label">Taya Multiplier</span>
          <div className="taya-picker">
            {TAYA_MULTIPLIERS.map((mult) => (
              <button
                key={mult}
                type="button"
                className={`taya-chip ${phoneState.taya === mult ? 'active' : ''}`}
                disabled={busyAction}
                onClick={() => handleSetTaya(mult)}
              >
                {mult}x
              </button>
            ))}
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
