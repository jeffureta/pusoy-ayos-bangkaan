import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import type {
  AckResult,
  ClientToServerEvents,
  ServerToClientEvents,
} from '../shared/protocol.js';
import type { SeatIndex } from '../shared/types.js';
import { logServerError } from './errorLogger.js';
import { getNetworkInfo } from './networkInfo.js';
import { RoomManager } from './roomManager.js';

type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

interface SocketMeta {
  role: 'tv' | 'phone';
  roomCode: string;
  seatIndex?: SeatIndex;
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

  const broadcastRoom = (room: RoomManager) => {
    const tvState = room.getTvView();
    for (const [sockId, meta] of socketMeta.entries()) {
      if (meta.roomCode !== room.roomCode) continue;
      const sock = io.sockets.sockets.get(sockId);
      if (!sock) continue;
      if (meta.role === 'tv') {
        sock.emit('tv:state', tvState);
      } else if (meta.role === 'phone' && meta.seatIndex !== undefined) {
        const phoneState = room.getPhoneView(meta.seatIndex);
        if (phoneState) {
          sock.emit('phone:state', phoneState);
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

  const syncSocketState = (socket: TypedSocket): void => {
    const meta = socketMeta.get(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    if (meta.role === 'phone' && meta.seatIndex !== undefined) {
      const view = room.getPhoneView(meta.seatIndex);
      if (view) socket.emit('phone:state', view);
    } else if (meta.role === 'tv') {
      socket.emit('tv:state', room.getTvView());
    }
  };

  const runSocketAction = async <T extends AckResult>(
    socket: TypedSocket,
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
            socketId: socket.id,
            payload,
            timestamp,
          },
          onErrorLog
        );
        socket.emit('room:error', {
          message,
          source: event,
          timestamp,
        });
        syncSocketState(socket);
      }
      ack?.(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logServerError(
        {
          event,
          message,
          roomCode,
          socketId: socket.id,
          payload,
          error: err,
          timestamp,
        },
        onErrorLog
      );
      socket.emit('room:error', {
        message,
        source: event,
        timestamp,
        details: err instanceof Error ? err.stack : undefined,
      });
      ack?.({ ok: false, error: message } as T);
    }
  };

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
    socket.on('tv:create_or_join', (payload, ack) => {
      void runSocketAction(
        socket,
        'tv:create_or_join',
        payload?.roomCode,
        payload,
        ack,
        async () => {
          const room = await getOrCreateRoom(payload?.roomCode);
          socketMeta.set(socket.id, { role: 'tv', roomCode: room.roomCode });
          socket.emit('tv:state', room.getTvView());
          return { ok: true, roomCode: room.roomCode };
        }
      );
    });

    socket.on('tv:add_bot', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:add_bot',
        meta?.roomCode,
        payload,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.addBot(payload?.seatIndex);
        }
      );
    });

    socket.on('tv:remove_bot', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:remove_bot',
        meta?.roomCode,
        payload,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          if (payload?.seatIndex === undefined) {
            return { ok: false, error: 'Invalid payload: seatIndex required' };
          }
          return room.removeBot(payload.seatIndex);
        }
      );
    });

    socket.on('tv:set_rules', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:set_rules',
        meta?.roomCode,
        payload,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.setRules(payload ?? {});
        }
      );
    });

    socket.on('tv:start_round', (ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:start_round',
        meta?.roomCode,
        undefined,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.startRound();
        }
      );
    });

    socket.on('tv:next_showdown_stage', (ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:next_showdown_stage',
        meta?.roomCode,
        undefined,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.nextShowdownStage();
        }
      );
    });

    socket.on('tv:pass_bangka', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:pass_bangka',
        meta?.roomCode,
        payload,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.passBangka(payload?.targetSeat);
        }
      );
    });

    socket.on('tv:reset_table', (ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'tv:reset_table',
        meta?.roomCode,
        undefined,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room) return { ok: false, error: 'Room not found' };
          return room.resetTable();
        }
      );
    });

    socket.on('phone:join', (payload, ack) => {
      void runSocketAction(
        socket,
        'phone:join',
        typeof payload?.roomCode === 'string'
          ? payload.roomCode.trim().toUpperCase()
          : undefined,
        payload,
        ack,
        () => {
          const roomCode = payload.roomCode.trim().toUpperCase();
          const room = rooms.get(roomCode);
          if (!room) return { ok: false, error: 'Room not found' };
          const res = room.joinPlayer(payload.name, payload.token);
          if (res.ok && res.seatIndex !== undefined) {
            socketMeta.set(socket.id, {
              role: 'phone',
              roomCode: room.roomCode,
              seatIndex: res.seatIndex,
            });
            const phoneState = room.getPhoneView(res.seatIndex);
            if (phoneState) socket.emit('phone:state', phoneState);
          }
          return res;
        }
      );
    });

    socket.on('phone:reconnect', (payload, ack) => {
      void runSocketAction(
        socket,
        'phone:reconnect',
        typeof payload?.roomCode === 'string'
          ? payload.roomCode.trim().toUpperCase()
          : undefined,
        payload,
        ack,
        () => {
          const roomCode = payload.roomCode.trim().toUpperCase();
          const room = rooms.get(roomCode);
          if (!room) return { ok: false, error: 'Room not found' };
          const res = room.reconnectPlayer(payload.token);
          if (res.ok && res.seatIndex !== undefined) {
            socketMeta.set(socket.id, {
              role: 'phone',
              roomCode: room.roomCode,
              seatIndex: res.seatIndex,
            });
            const phoneState = room.getPhoneView(res.seatIndex);
            if (phoneState) socket.emit('phone:state', phoneState);
          }
          return res;
        }
      );
    });

    socket.on('phone:set_taya', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'phone:set_taya',
        meta?.roomCode,
        payload,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.setTaya(meta.seatIndex, payload.taya);
        }
      );
    });

    socket.on('phone:lock_ayos', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'phone:lock_ayos',
        meta?.roomCode,
        payload,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.lockAyos(meta.seatIndex, payload.ayos);
        }
      );
    });

    socket.on('phone:surrender', (ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'phone:surrender',
        meta?.roomCode,
        undefined,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.surrender(meta.seatIndex);
        }
      );
    });

    socket.on('phone:declare_natural', (ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'phone:declare_natural',
        meta?.roomCode,
        undefined,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          return room.declareNatural(meta.seatIndex);
        }
      );
    });

    socket.on('phone:leave', (ack) => {
      const meta = socketMeta.get(socket.id);
      void runSocketAction(
        socket,
        'phone:leave',
        meta?.roomCode,
        undefined,
        ack,
        () => {
          const room = meta ? rooms.get(meta.roomCode) : undefined;
          if (!room || meta?.seatIndex === undefined) {
            return { ok: false, error: 'Not seated in a room' };
          }
          const res = room.leavePlayer(meta.seatIndex);
          socketMeta.delete(socket.id);
          return res;
        }
      );
    });

    socket.on('disconnect', () => {
      const meta = socketMeta.get(socket.id);
      if (meta?.role === 'phone' && meta.seatIndex !== undefined) {
        const room = rooms.get(meta.roomCode);
        room?.disconnectPlayer(meta.seatIndex);
      }
      socketMeta.delete(socket.id);
    });
  });

  return {
    port: actualPort,
    httpServer,
    io,
    close: async () => {
      for (const room of rooms.values()) {
        room.destroy();
      }
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}
