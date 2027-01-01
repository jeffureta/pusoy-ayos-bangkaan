import { describe, it, expect, afterEach } from 'vitest';
import WebSocket from 'ws';
import { io as ioc, type Socket } from 'socket.io-client';
import { createGameServer } from '../../src/server/socketServer.js';
import type {
  AckResult,
  ClientToServerEvents,
  JoinAckResult,
  RoomErrorPayload,
  ServerToClientEvents,
} from '../../src/shared/protocol.js';
import type { PhoneViewState, TvViewState } from '../../src/shared/types.js';

interface WsAckMsg<T = AckResult> {
  ack: string;
  result: T;
}

interface WsEventMsg<T = unknown> {
  event: 'tv:state' | 'phone:state' | 'room:error';
  payload: T;
}

class TestWsClient {
  ws: WebSocket;
  private nextId = 1;
  private pending = new Map<string, (res: unknown) => void>();
  private listeners = new Map<string, Array<(payload: unknown) => void>>();

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (data) => {
      const msg = JSON.parse(data.toString()) as Partial<WsAckMsg & WsEventMsg>;
      if (typeof msg.ack === 'string') {
        const cb = this.pending.get(msg.ack);
        if (cb) {
          this.pending.delete(msg.ack);
          cb(msg.result);
        }
        return;
      }
      if (typeof msg.event === 'string') {
        const cbs = this.listeners.get(msg.event) ?? [];
        for (const cb of cbs) cb(msg.payload);
      }
    });
  }

  open(): Promise<void> {
    if (this.ws.readyState === WebSocket.OPEN) return Promise.resolve();
    return new Promise((resolve, reject) => {
      this.ws.once('open', () => resolve());
      this.ws.once('error', (err) => reject(err));
    });
  }

  on<T = unknown>(event: string, cb: (payload: T) => void): void {
    const list = this.listeners.get(event) ?? [];
    list.push(cb as (payload: unknown) => void);
    this.listeners.set(event, list);
  }

  send<T = AckResult>(event: string, payload?: unknown): Promise<T> {
    const id = `req-${this.nextId++}`;
    return new Promise((resolve) => {
      this.pending.set(id, (res) => resolve(res as T));
      this.ws.send(JSON.stringify({ id, event, payload: payload ?? {} }));
    });
  }

  close(): void {
    this.ws.close();
  }
}

describe('native WebSocket (/ws) integration', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it('connects on /ws and runs full TV + Phone + 3 Bots game loop with reconnect', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const wsUrl = `ws://127.0.0.1:${srv.port}/ws`;
    const tv = new TestWsClient(wsUrl);
    const phone = new TestWsClient(wsUrl);
    cleanups.push(async () => {
      tv.close();
      phone.close();
    });

    await Promise.all([tv.open(), phone.open()]);

    let latestTv: TvViewState | null = null;
    let latestPhone: PhoneViewState | null = null;
    tv.on<TvViewState>('tv:state', (s) => {
      latestTv = s;
    });
    phone.on<PhoneViewState>('phone:state', (s) => {
      latestPhone = s;
    });

    // 1. TV creates room
    const createRes = await tv.send<AckResult & { roomCode?: string }>('tv:create_or_join', {});
    expect(createRes.ok).toBe(true);
    expect(createRes.roomCode).toBeTruthy();
    const roomCode = createRes.roomCode!;
    expect(latestTv).not.toBeNull();
    expect(latestTv!.roomCode).toBe(roomCode);

    // 2. Phone joins room + 3 bots added
    const joinRes = await phone.send<JoinAckResult>('phone:join', { roomCode, name: 'Jeff' });
    expect(joinRes.ok).toBe(true);
    expect(joinRes.token).toBeTruthy();
    const token = joinRes.token!;
    expect(latestPhone).not.toBeNull();

    for (let i = 0; i < 3; i++) {
      const botRes = await tv.send<AckResult>('tv:add_bot', {});
      expect(botRes.ok).toBe(true);
    }

    // 3. Update rules
    const rulesRes = await tv.send<AckResult>('tv:set_rules', { rules: { timerSeconds: 0 } });
    expect(rulesRes.ok).toBe(true);

    // Cash in human seat 0 so round can start
    const cashInRes = await tv.send<AckResult>('tv:cash_in', { seatIndex: 0, amount: 200 });
    expect(cashInRes.ok).toBe(true);

    // 4. Start round
    const startRes = await tv.send<AckResult>('tv:start_round');
    expect(startRes.ok).toBe(true);

    // Wait briefly for bots to lock
    await new Promise((r) => setTimeout(r, 50));
    expect(latestPhone!.hand.length).toBe(13);

    // 5. Phone disconnects and reconnects with token
    phone.close();
    await new Promise((r) => setTimeout(r, 50));

    const phone2 = new TestWsClient(wsUrl);
    cleanups.push(async () => phone2.close());
    await phone2.open();
    const reconRes = await phone2.send<JoinAckResult>('phone:reconnect', { roomCode, token });
    expect(reconRes.ok).toBe(true);

    // 6. Lock ayos and open showdown
    const cards = latestPhone!.hand;
    const ayos = {
      top: cards.slice(0, 3),
      middle: cards.slice(3, 8),
      bottom: cards.slice(8, 13),
    };
    const lockRes = await phone2.send<AckResult>('phone:lock_ayos', { ayos });
    expect(lockRes.ok).toBe(true);

    const showdownRes = await tv.send<AckResult>('tv:open_showdown');
    expect(showdownRes.ok).toBe(true);
  });

  it('emits room:error for malformed JSON and unknown events', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const wsUrl = `ws://127.0.0.1:${srv.port}/ws`;
    const client = new TestWsClient(wsUrl);
    cleanups.push(async () => client.close());
    await client.open();

    const errors: RoomErrorPayload[] = [];
    client.on<RoomErrorPayload>('room:error', (err) => {
      errors.push(err);
    });

    // Malformed JSON
    client.ws.send('{not valid json');
    await new Promise((r) => setTimeout(r, 30));
    expect(errors.some((e) => e.source === 'ws:parse')).toBe(true);

    // Unknown event
    const unknownRes = await client.send<AckResult>('does:not_exist');
    expect(unknownRes.ok).toBe(false);
    expect(unknownRes.error).toContain('Unknown event');
    expect(errors.some((e) => e.source === 'does:not_exist')).toBe(true);
  });

  it('coexists with Socket.IO clients in the same room', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const tv = new TestWsClient(`ws://127.0.0.1:${srv.port}/ws`);
    const sioPhone: Socket<ServerToClientEvents, ClientToServerEvents> = ioc(
      `http://127.0.0.1:${srv.port}`,
      { transports: ['websocket'] }
    );
    cleanups.push(async () => {
      tv.close();
      sioPhone.disconnect();
    });

    await Promise.all([
      tv.open(),
      new Promise<void>((res) => sioPhone.on('connect', () => res())),
    ]);

    let latestTv: TvViewState | null = null;
    tv.on<TvViewState>('tv:state', (s) => {
      latestTv = s;
    });

    const createRes = await tv.send<AckResult & { roomCode?: string }>('tv:create_or_join', {});
    expect(createRes.ok).toBe(true);
    const roomCode = createRes.roomCode!;

    const joinRes = await new Promise<JoinAckResult>((res) =>
      sioPhone.emit('phone:join', { roomCode, name: 'SioPlayer' }, (r) => res(r))
    );
    expect(joinRes.ok).toBe(true);

    await new Promise((r) => setTimeout(r, 30));
    const seatedNames = latestTv!.seats.map((s) => s.name).filter(Boolean);
    expect(seatedNames).toContain('SioPlayer');
  });
});
