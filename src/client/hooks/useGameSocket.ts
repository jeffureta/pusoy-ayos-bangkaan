import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.js';
import type { PhoneViewState, TvViewState } from '../../shared/types.js';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const PLAYER_TOKEN_STORAGE_KEY = 'pusoy_player_token';

export function useGameSocket(mode: 'tv' | 'phone') {
  const socketRef = useRef<GameSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [tvState, setTvState] = useState<TvViewState | null>(null);
  const [phoneState, setPhoneState] = useState<PhoneViewState | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  useEffect(() => {
    const socket: GameSocket = io({
      autoConnect: true,
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      if (mode === 'phone') {
        const params = new URLSearchParams(window.location.search);
        const roomCode = params.get('room');
        const token = localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY);
        if (roomCode && token) {
          socket.emit('phone:reconnect', { roomCode, token });
        }
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('tv:state', (state) => {
      setTvState(state);
    });

    socket.on('phone:state', (state) => {
      setPhoneState(state);
    });

    socket.on('room:error', ({ message }) => {
      setErrorToast(message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [mode]);

  useEffect(() => {
    if (!errorToast) return;
    const timer = setTimeout(() => setErrorToast(null), 4000);
    return () => clearTimeout(timer);
  }, [errorToast]);

  return {
    socket: socketRef.current,
    connected,
    tvState,
    phoneState,
    errorToast,
    clearError: () => setErrorToast(null),
  };
}
