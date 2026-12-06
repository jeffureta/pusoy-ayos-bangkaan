import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { Server as SocketIOServer, type Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '../shared/protocol.js';
import type { SeatIndex } from '../shared/types.js';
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

  io.on('connection', (socket: TypedSocket) => {
    socket.on('tv:create_or_join', async (payload, ack) => {
      const room = await getOrCreateRoom(payload?.roomCode);
      socketMeta.set(socket.id, { role: 'tv', roomCode: room.roomCode });
      socket.emit('tv:state', room.getTvView());
      ack?.({ ok: true, roomCode: room.roomCode });
    });

    socket.on('tv:add_bot', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.addBot(payload?.seatIndex));
    });

    socket.on('tv:remove_bot', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.removeBot(payload.seatIndex));
    });

    socket.on('tv:set_rules', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.setRules(payload));
    });

    socket.on('tv:start_round', (ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.startRound());
    });

    socket.on('tv:next_showdown_stage', (ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.nextShowdownStage());
    });

    socket.on('tv:pass_bangka', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.passBangka(payload?.targetSeat));
    });

    socket.on('tv:reset_table', (ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
      ack?.(room.resetTable());
    });

    socket.on('phone:join', (payload, ack) => {
      const room = rooms.get(payload.roomCode.trim().toUpperCase());
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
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
      ack?.(res);
    });

    socket.on('phone:reconnect', (payload, ack) => {
      const room = rooms.get(payload.roomCode.trim().toUpperCase());
      if (!room) return ack?.({ ok: false, error: 'Room not found' });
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
      ack?.(res);
    });

    socket.on('phone:set_taya', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room || meta?.seatIndex === undefined) {
        return ack?.({ ok: false, error: 'Not seated in a room' });
      }
      ack?.(room.setTaya(meta.seatIndex, payload.taya));
    });

    socket.on('phone:lock_ayos', (payload, ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room || meta?.seatIndex === undefined) {
        return ack?.({ ok: false, error: 'Not seated in a room' });
      }
      ack?.(room.lockAyos(meta.seatIndex, payload.ayos));
    });

    socket.on('phone:surrender', (ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room || meta?.seatIndex === undefined) {
        return ack?.({ ok: false, error: 'Not seated in a room' });
      }
      ack?.(room.surrender(meta.seatIndex));
    });

    socket.on('phone:declare_natural', (ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room || meta?.seatIndex === undefined) {
        return ack?.({ ok: false, error: 'Not seated in a room' });
      }
      ack?.(room.declareNatural(meta.seatIndex));
    });

    socket.on('phone:leave', (ack) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomCode) : undefined;
      if (!room || meta?.seatIndex === undefined) {
        return ack?.({ ok: false, error: 'Not seated in a room' });
      }
      const res = room.leavePlayer(meta.seatIndex);
      socketMeta.delete(socket.id);
      ack?.(res);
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
