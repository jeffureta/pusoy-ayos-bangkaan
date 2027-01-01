import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AckResult,
  ClientToServerEvents,
  RoomErrorPayload,
  ServerToClientEvents,
} from '../shared/protocol.js';
import type { Ayos, HouseRules, HouseRulesPreset, SeatIndex } from '../shared/types.js';
import { logServerError } from './errorLogger.js';
import { getNetworkInfo } from './networkInfo.js';
import { RoomManager } from './roomManager.js';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

interface SocketMeta {
  role: 'tv' | 'phone';
  roomCode: string;
  seatIndex?: SeatIndex;
}

interface ClientTransport {
  readonly id: string;
  emit(
    event: keyof ServerToClientEvents,
    payload: unknown
  ): void;
}

export interface CreateGameServerOptions {
  port?: number;
  host?: string;
  botDelayMs?: number;
  onErrorLog?: (line: string) => void;
}

export interface GameServerHandle {
  port: number;
  httpServer: http.Server;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  close: () => Promise<void>;
}

export async function createGameServer(
  options: CreateGameServerOptions = {}
): Promise<GameServerHandle> {
  const requestedPort = options.port ?? Number(process.env.PORT ?? 3000);
  const host = options.host ?? '0.0.0.0';
  const botDelayMs = options.botDelayMs ?? 1200;
  const onErrorLog = options.onErrorLog;

  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const httpServer = http.createServer(app);
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(
    httpServer,
    {
      cors: { origin: '*' },
    }
  );

  const rooms = new Map<string, RoomManager>();
  const socketMeta = new Map<string, SocketMeta>();
  const clients = new Map<string, ClientTransport>();

  const broadcastRoom = (room: RoomManager) => {
    const tvState = room.getTvView();
    for (const [clientId, meta] of socketMeta.entries()) {
      if (meta.roomCode !== room.roomCode) continue;
      const client = clients.get(clientId);
      if (!client) continue;
      if (meta.role === 'tv') {
        client.emit('tv:state', tvState);
      } else if (meta.role === 'phone' && meta.seatIndex !== undefined) {
        const phoneState = room.getPhoneView(meta.seatIndex);
        if (phoneState) {
          client.emit('phone:state', phoneState);
        }
      }
    }
  };

  await new Promise<void>((resolve) => {
    httpServer.listen(requestedPort, host, () => resolve());
  });

  const addr = httpServer.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;

  app.get('/api/network-info', async (req, res) => {
    const roomCode =
      typeof req.query.room === 'string' ? req.query.room.toUpperCase() : undefined;
    const info = await getNetworkInfo(actualPort, roomCode);
    res.json(info);
  });

  const clientDist = path.resolve(process.cwd(), 'dist/client');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get(['/', '/tv', '/play'], (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  const getOrCreateRoom = async (roomCode?: string): Promise<RoomManager> => {
    const normalized = roomCode?.trim().toUpperCase();
    if (normalized && rooms.has(normalized)) {
      return rooms.get(normalized)!;
    }
    const room = new RoomManager({
      roomCode: normalized,
      botDelayMs,
      onStateChange: () => broadcastRoom(room),
    });
    const info = await getNetworkInfo(actualPort, room.roomCode);
    room.setNetworkInfo(info.playUrl, info.qrDataUrl);
    rooms.set(room.roomCode, room);
    return room;
  };

  const syncClientState = (client: ClientTransport): void => {
    const meta = socketMeta.get(client.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    if (meta.role === 'phone' && meta.seatIndex !== undefined) {
      const view = room.getPhoneView(meta.seatIndex);
      if (view) client.emit('phone:state', view);
    } else if (meta.role === 'tv') {
      client.emit('tv:state', room.getTvView());
    }
  };

  const runClientAction = async <T extends AckResult>(
    client: ClientTransport,
    event: string,
    roomCode: string | undefined,
    payload: unknown,
    ack: ((res: T) => void) | undefined,
    fn: () => T | Promise<T>
  ): Promise<void> => {
    const timestamp = new Date().toISOString();
    try {
      const result = await fn();
      if (!result.ok) {
        const message = result.error ?? 'Action failed';
        logServerError(
          {
            event,
            message,
            roomCode,
            socketId: client.id,
            payload,
            timestamp,
          },
          onErrorLog
        );
        const errPayload: RoomErrorPayload = {
          message,
          source: event,
          timestamp,
        };
        client.emit('room:error', errPayload);
        syncClientState(client);
      }
      ack?.(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logServerError(
        {
          event,
          message,
          roomCode,
          socketId: client.id,
          payload,
          error: err,
          timestamp,
        },
        onErrorLog
      );
      const errPayload: RoomErrorPayload = {
        message,
        source: event,
        timestamp,
        details: err instanceof Error ? err.stack : undefined,
      };
      client.emit('room:error', errPayload);
      ack?.({ ok: false, error: message } as T);
    }
  };

  const dispatchEvent = (
    client: ClientTransport,
    event: string,
    payload: unknown,
    ack?: (res: AckResult) => void
  ): void => {
    const meta = socketMeta.get(client.id);
    const data = (payload ?? {}) as Record<string, unknown>;

    switch (event) {
      case 'tv:create_or_join':
        void runClientAction(
          client,
          event,
          typeof data.roomCode === 'string' ? data.roomCode : undefined,
          payload,
          ack,
          async () => {
            const room = await getOrCreateRoom(
              typeof data.roomCode === 'string' ? data.roomCode : undefined
            );
            socketMeta.set(client.id, { role: 'tv', roomCode: room.roomCode });
            client.emit('tv:state', room.getTvView());
            return { ok: true, roomCode: room.roomCode };
          }
        );
        return;

      case 'tv:add_bot':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.addBot(data.seatIndex as SeatIndex | undefined);
        });
        return;

      case 'tv:remove_bot':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          if (data.seatIndex === undefined) {
            return { ok: false, error: 'Invalid payload: seatIndex required' };
          }
          return room.removeBot(data.seatIndex as SeatIndex);
        });
        return;

      case 'tv:set_rules':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.setRules(
            data as { preset?: HouseRulesPreset; rules?: Partial<HouseRules> }
          );
        });
        return;

      case 'tv:start_round':
        void runClientAction(client, event, meta?.roomCode, undefined, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.startRound();
        });
        return;

      case 'tv:open_showdown':
        void runClientAction(client, event, meta?.roomCode, undefined, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.openShowdown();
        });
        return;

      case 'tv:pass_bangka':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.passBangka(data.targetSeat as SeatIndex | undefined);
        });
        return;

      case 'tv:reset_table':
        void runClientAction(client, event, meta?.roomCode, undefined, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.resetTable();
        });
        return;

      case 'tv:set_debug_open_hands':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.setDebugOpenHands(Boolean(data.enabled));
        });
        return;

      case 'tv:cash_in':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.role !== 'tv') return { ok: false, error: 'Room not found' };
          return room.cashIn(data.seatIndex as SeatIndex, Number(data.amount));
        });
        return;

      case 'phone:join':
        void runClientAction(
          client,
          event,
          typeof data.roomCode === 'string'
            ? data.roomCode.trim().toUpperCase()
            : undefined,
          payload,
          ack,
          () => {
            const roomCode = String(data.roomCode ?? '').trim().toUpperCase();
            const room = rooms.get(roomCode);
            if (!room) return { ok: false, error: 'Room not found' };
            const res = room.joinPlayer(
              String(data.name ?? ''),
              typeof data.token === 'string' ? data.token : undefined
            );
            if (res.ok && res.seatIndex !== undefined) {
              socketMeta.set(client.id, {
                role: 'phone',
                roomCode: room.roomCode,
                seatIndex: res.seatIndex,
              });
              const phoneState = room.getPhoneView(res.seatIndex);
              if (phoneState) client.emit('phone:state', phoneState);
            }
            return res;
          }
        );
        return;

      case 'phone:reconnect':
        void runClientAction(
          client,
          event,
          typeof data.roomCode === 'string'
            ? data.roomCode.trim().toUpperCase()
            : undefined,
          payload,
          ack,
          () => {
            const roomCode = String(data.roomCode ?? '').trim().toUpperCase();
            const room = rooms.get(roomCode);
            if (!room) return { ok: false, error: 'Room not found' };
            const res = room.reconnectPlayer(String(data.token ?? ''));
            if (res.ok && res.seatIndex !== undefined) {
              socketMeta.set(client.id, {
                role: 'phone',
                roomCode: room.roomCode,
                seatIndex: res.seatIndex,
              });
              const phoneState = room.getPhoneView(res.seatIndex);
              if (phoneState) client.emit('phone:state', phoneState);
            }
            return res;
          }
        );
        return;

      case 'phone:lock_ayos':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.lockAyos(meta.seatIndex, data.ayos as Ayos);
        });
        return;

      case 'phone:surrender':
        void runClientAction(client, event, meta?.roomCode, undefined, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.surrender(meta.seatIndex);
        });
        return;

      case 'phone:leave':
        void runClientAction(client, event, meta?.roomCode, undefined, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          const res = room.leavePlayer(meta.seatIndex);
          socketMeta.delete(client.id);
          return res;
        });
        return;

      case 'phone:cash_in':
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.role !== 'phone' || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.cashIn(meta.seatIndex, Number(data.amount));
        });
        return;

      default:
        void runClientAction(client, event, meta?.roomCode, payload, ack, () => ({
          ok: false,
          error: `Unknown event: ${event}`,
        }));
    }
  };

  const handleDisconnect = (clientId: string): void => {
    const meta = socketMeta.get(clientId);
    if (meta?.role === 'phone' && meta.seatIndex !== undefined) {
      const room = rooms.get(meta.roomCode);
      room?.disconnectPlayer(meta.seatIndex);
    }
    socketMeta.delete(clientId);
    clients.delete(clientId);
  };

  const wss = new WebSocketServer({ noServer: true });
  let nextWsId = 1;

  httpServer.on('upgrade', (req, socket, head) => {
    const reqUrl = new URL(req.url ?? '/', 'http://localhost');
    if (reqUrl.pathname === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    const id = `ws-${nextWsId++}`;
    const transport: ClientTransport = {
      id,
      emit(event, payload) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ event, payload }));
        }
      },
    };
    clients.set(id, transport);

    ws.on('message', (raw) => {
      let msg: { id?: string; event?: string; payload?: unknown };
      try {
        msg = JSON.parse(raw.toString()) as {
          id?: string;
          event?: string;
          payload?: unknown;
        };
      } catch {
        transport.emit('room:error', {
          source: 'ws:parse',
          message: 'Received malformed JSON message.',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (typeof msg.event !== 'string') {
        transport.emit('room:error', {
          source: 'ws:parse',
          message: 'Missing event name in message.',
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const reqId = typeof msg.id === 'string' ? msg.id : undefined;
      dispatchEvent(transport, msg.event, msg.payload, (result) => {
        if (reqId && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ ack: reqId, result }));
        }
      });
    });

    ws.on('close', () => handleDisconnect(id));
  });

  io.engine.on('connection_error', (err) => {
    logServerError(
      {
        event: 'engine:connection_error',
        message: err.message,
        payload: { code: err.code, context: err.context },
      },
      onErrorLog
    );
  });

  io.on('connection', (socket: TypedSocket) => {
    const transport: ClientTransport = {
      id: socket.id,
      emit(event, payload) {
        (socket.emit as (ev: string, data: unknown) => boolean)(event, payload);
      },
    };
    clients.set(socket.id, transport);

    const eventsWithPayload: Array<keyof ClientToServerEvents> = [
      'tv:create_or_join',
      'tv:add_bot',
      'tv:remove_bot',
      'tv:set_rules',
      'tv:pass_bangka',
      'tv:set_debug_open_hands',
      'tv:cash_in',
      'phone:join',
      'phone:reconnect',
      'phone:lock_ayos',
      'phone:cash_in',
    ];
    for (const ev of eventsWithPayload) {
      socket.on(ev, ((payload: unknown, ack?: (res: AckResult) => void) => {
        dispatchEvent(transport, ev, payload, ack);
      }) as never);
    }

    const eventsWithoutPayload: Array<keyof ClientToServerEvents> = [
      'tv:start_round',
      'tv:open_showdown',
      'tv:reset_table',
      'phone:surrender',
      'phone:leave',
    ];
    for (const ev of eventsWithoutPayload) {
      socket.on(ev, ((ack?: (res: AckResult) => void) => {
        dispatchEvent(transport, ev, undefined, ack);
      }) as never);
    }

    socket.on('disconnect', () => handleDisconnect(socket.id));
  });

  return {
    port: actualPort,
    httpServer,
    io,
    close: async () => {
      for (const room of rooms.values()) {
        room.destroy();
      }
      for (const ws of wss.clients) {
        ws.close();
      }
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}
