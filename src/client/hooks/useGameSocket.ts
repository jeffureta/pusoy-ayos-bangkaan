import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientToServerEvents, RoomErrorPayload } from '../../shared/protocol.js';
import type { PhoneViewState, TvViewState } from '../../shared/types.js';
import {
  appendError,
  clearErrors as clearErrorList,
  createErrorEntry,
  dismissError as dismissErrorById,
  type AppErrorEntry,
  type CreateErrorEntryInput,
} from '../errors/errorStore.js';

export interface GameSocket {
  readonly connected: boolean;
  emit(event: string, payload?: unknown, ack?: (res: AckResponse) => void): void;
  disconnect(): void;
}

export const PLAYER_TOKEN_STORAGE_KEY = 'pusoy_player_token';

export interface AckResponse {
  ok?: boolean;
  error?: string;
}

interface WsAckMessage {
  ack: string;
  result: AckResponse;
}

interface WsEventMessage {
  event: 'tv:state' | 'phone:state' | 'room:error';
  payload: unknown;
}

function getWebSocketUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

export function useGameSocket(mode: 'tv' | 'phone') {
  const wsRef = useRef<WebSocket | null>(null);
  const socketRef = useRef<GameSocket | null>(null);
  const pendingAcksRef = useRef<Map<string, (res: AckResponse) => void>>(new Map());
  const nextReqIdRef = useRef(1);
  const unmountedRef = useRef(false);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<number | null>(null);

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

  const sendRaw = useCallback(
    (
      event: string,
      payload: unknown,
      ack?: (res: AckResponse) => void,
    ) => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        pushError({
          source: event,
          message: 'Not connected to game server. Please wait for reconnection.',
        });
        return;
      }

      const id = `req-${nextReqIdRef.current++}`;
      pendingAcksRef.current.set(id, (res: AckResponse) => {
        if (res && res.ok === false) {
          pushError({
            source: event,
            message: res.error || 'Action failed.',
          });
        }
        if (ack) {
          ack(res);
        }
      });

      ws.send(JSON.stringify({ id, event, payload }));
    },
    [pushError],
  );

  const emitAction = useCallback(
    <K extends keyof ClientToServerEvents>(
      event: K,
      ...args: Parameters<ClientToServerEvents[K]>
    ) => {
      const emitArgs = [...args] as unknown[];
      const lastArg = emitArgs[emitArgs.length - 1];
      let payload: unknown = {};
      let ack: ((res: AckResponse) => void) | undefined;

      if (typeof lastArg === 'function') {
        ack = lastArg as (res: AckResponse) => void;
        if (emitArgs.length > 1) {
          payload = emitArgs[0];
        }
      } else if (emitArgs.length > 0) {
        payload = emitArgs[0];
      }

      sendRaw(String(event), payload, ack);
    },
    [sendRaw],
  );

  useEffect(() => {
    unmountedRef.current = false;

    const connect = () => {
      if (unmountedRef.current) return;

      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;
      socketRef.current = {
        get connected() {
          return ws.readyState === WebSocket.OPEN;
        },
        emit(event: string, payload?: unknown, ack?: (res: AckResponse) => void) {
          sendRaw(event, payload ?? {}, ack);
        },
        disconnect() {
          unmountedRef.current = true;
          if (reconnectTimerRef.current !== null) {
            window.clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          ws.close();
        },
      };

      ws.addEventListener('open', () => {
        reconnectAttemptRef.current = 0;
        setConnected(true);
        if (mode === 'phone') {
          const params = new URLSearchParams(window.location.search);
          const roomCode = params.get('room');
          const token = localStorage.getItem(PLAYER_TOKEN_STORAGE_KEY);
          if (roomCode && token) {
            sendRaw('phone:reconnect', { roomCode, token });
          }
        }
      });

      ws.addEventListener('message', (event) => {
        if (typeof event.data !== 'string') return;
        let msg: Partial<WsAckMessage & WsEventMessage>;
        try {
          msg = JSON.parse(event.data) as Partial<WsAckMessage & WsEventMessage>;
        } catch {
          pushError({
            source: 'ws:parse',
            message: 'Received malformed message from game server.',
          });
          return;
        }

        if (typeof msg.ack === 'string') {
          const handler = pendingAcksRef.current.get(msg.ack);
          if (handler) {
            pendingAcksRef.current.delete(msg.ack);
            handler(msg.result ?? { ok: true });
          }
          return;
        }

        if (msg.event === 'tv:state') {
          setTvState(msg.payload as TvViewState);
        } else if (msg.event === 'phone:state') {
          setPhoneState(msg.payload as PhoneViewState);
        } else if (msg.event === 'room:error') {
          const { message, source, timestamp, details } = (msg.payload || {}) as RoomErrorPayload;
          pushError({
            source: source || 'room:error',
            message: message || 'Room error.',
            timestamp,
            details,
          });
        }
      });

      ws.addEventListener('error', () => {
        pushError({
          source: 'ws:error',
          message: 'Unable to connect to game server.',
        });
      });

      ws.addEventListener('close', (event) => {
        setConnected(false);
        pendingAcksRef.current.clear();

        if (!unmountedRef.current) {
          pushError({
            source: 'ws:close',
            message: `Disconnected from server (${event.reason || `code ${event.code}`}).`,
          });
          const delay = Math.min(500 * Math.pow(2, reconnectAttemptRef.current), 10000);
          reconnectAttemptRef.current += 1;
          reconnectTimerRef.current = window.setTimeout(connect, delay);
        }
      });
    };

    connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      pendingAcksRef.current.clear();
      wsRef.current?.close();
      wsRef.current = null;
      socketRef.current = null;
    };
  }, [mode, pushError, sendRaw]);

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
