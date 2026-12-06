import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../shared/protocol.js';
import type { PhoneViewState, TvViewState } from '../../shared/types.js';
import {
  appendError,
  clearErrors as clearErrorList,
  createErrorEntry,
  dismissError as dismissErrorById,
  type AppErrorEntry,
  type CreateErrorEntryInput,
} from '../errors/errorStore.js';

export type GameSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export const PLAYER_TOKEN_STORAGE_KEY = 'pusoy_player_token';

export interface AckResponse {
  ok?: boolean;
  error?: string;
}

export function useGameSocket(mode: 'tv' | 'phone') {
  const socketRef = useRef<GameSocket | null>(null);
  const [connected, setConnected] = useState(false);
  const [tvState, setTvState] = useState<TvViewState | null>(null);
  const [phoneState, setPhoneState] = useState<PhoneViewState | null>(null);
  const [errors, setErrors] = useState<AppErrorEntry[]>([]);

  const pushError = useCallback((input: CreateErrorEntryInput) => {
    const entry = createErrorEntry(input);
    setErrors((prev) => appendError(prev, entry));
  }, []);

  const dismissError = useCallback((id: string) => {
    setErrors((prev) => dismissErrorById(prev, id));
  }, []);

  const clearErrors = useCallback(() => {
    setErrors(clearErrorList());
  }, []);

  const emitAction = useCallback(
    <K extends keyof ClientToServerEvents>(
      event: K,
      ...args: Parameters<ClientToServerEvents[K]>
    ) => {
      const activeSocket = socketRef.current;
      if (!activeSocket || !activeSocket.connected) {
        pushError({
          source: String(event),
          message: 'Not connected to game server. Please wait for reconnection.',
        });
        return;
      }

      const emitArgs = [...args] as unknown[];
      const lastArg = emitArgs[emitArgs.length - 1];
      if (typeof lastArg === 'function') {
        const originalAck = lastArg as (res: AckResponse) => void;
        emitArgs[emitArgs.length - 1] = (res: AckResponse) => {
          if (res && res.ok === false) {
            pushError({
              source: String(event),
              message: res.error || 'Action failed.',
            });
          }
          originalAck(res);
        };
      } else {
        emitArgs.push((res: AckResponse) => {
          if (res && res.ok === false) {
            pushError({
              source: String(event),
              message: res.error || 'Action failed.',
            });
          }
        });
      }

      (activeSocket.emit as (...emitParams: unknown[]) => unknown)(event, ...emitArgs);
    },
    [pushError],
  );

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

    socket.on('disconnect', (reason) => {
      setConnected(false);
      if (reason !== 'io client disconnect') {
        pushError({
          source: 'socket:disconnect',
          message: `Disconnected from server (${reason}).`,
        });
      }
    });

    socket.on('connect_error', (err) => {
      pushError({
        source: 'socket:connect_error',
        message: err?.message || 'Unable to connect to game server.',
        details: err?.stack,
      });
    });

    socket.on('tv:state', (state) => {
      setTvState(state);
    });

    socket.on('phone:state', (state) => {
      setPhoneState(state);
    });

    socket.on('room:error', (payload) => {
      const { message, source, timestamp, details } = payload as {
        message: string;
        source?: string;
        timestamp?: string;
        details?: string;
      };
      pushError({
        source: source || 'room:error',
        message,
        timestamp,
        details,
      });
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [mode, pushError]);

  useEffect(() => {
    const handleWindowError = (event: ErrorEvent) => {
      pushError({
        source: 'window:error',
        message: event.message || 'Unhandled runtime error.',
        details: event.error instanceof Error ? event.error.stack : undefined,
      });
    };

    const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason;
      const message =
        reason instanceof Error
          ? reason.message
          : typeof reason === 'string'
            ? reason
            : 'Unhandled promise rejection.';
      const details = reason instanceof Error ? reason.stack : undefined;
      pushError({
        source: 'window:unhandledrejection',
        message,
        details,
      });
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [pushError]);

  return {
    socket: socketRef.current,
    connected,
    tvState,
    phoneState,
    errors,
    pushError,
    dismissError,
    clearErrors,
    emitAction,
  };
}
