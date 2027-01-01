import { describe, it, expect, afterEach, vi } from 'vitest';
import { io as ioc, type Socket } from 'socket.io-client';
import { createGameServer } from '../../src/server/socketServer.js';
import type {
  ClientToServerEvents,
  RoomErrorPayload,
  ServerToClientEvents,
} from '../../src/shared/protocol.js';
import type { PhoneViewState, TvViewState } from '../../src/shared/types.js';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

describe('socketServer integration', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it('serves /api/health and /api/network-info and runs full TV + Phone + 3 Bots game loop with reconnect', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean };
    expect(healthJson.ok).toBe(true);

    const netRes = await fetch(`${baseUrl}/api/network-info`);
    expect(netRes.status).toBe(200);
    const netJson = (await netRes.json()) as { qrDataUrl: string };
    expect(netJson.qrDataUrl).toMatch(/^data:image\/png;base64,/);

    const tvSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    const phoneSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      tvSocket.disconnect();
      phoneSocket.disconnect();
    });

    await Promise.all([
      new Promise<void>((res) => tvSocket.on('connect', () => res())),
      new Promise<void>((res) => phoneSocket.on('connect', () => res())),
    ]);

    let latestTv: TvViewState | null = null;
    let latestPhone: PhoneViewState | null = null;
    tvSocket.on('tv:state', (s) => {
      latestTv = s;
    });
    phoneSocket.on('phone:state', (s) => {
      latestPhone = s;
    });

    // 1. TV creates room
    const createRes = await new Promise<{ ok: boolean; roomCode?: string }>((res) =>
      tvSocket.emit('tv:create_or_join', {}, (r) => res(r))
    );
    expect(createRes.ok).toBe(true);
    const roomCode = createRes.roomCode!;

    // 2. Phone joins room + 3 bots added
    const joinRes = await new Promise<{ ok: boolean; token?: string }>((res) =>
      phoneSocket.emit('phone:join', { roomCode, name: 'Jeff' }, (r) => res(r))
    );
    expect(joinRes.ok).toBe(true);
    const token = joinRes.token!;

    for (let i = 0; i < 3; i++) {
      const botRes = await new Promise<{ ok: boolean }>((res) =>
        tvSocket.emit('tv:add_bot', {}, (r) => res(r))
      );
      expect(botRes.ok).toBe(true);
    }

    // 3. Update rules
    const rulesRes = await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:set_rules', { rules: { timerSeconds: 0 } }, (r) => res(r))
    );
    expect(rulesRes.ok).toBe(true);

    // Cash in human seat 0 so round can start
    await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:cash_in', { seatIndex: 0, amount: 200 }, (r) => res(r))
    );

    // 4. Start round
    const startRes = await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:start_round', (r) => res(r))
    );
    expect(startRes.ok).toBe(true);

    await new Promise((r) => setTimeout(r, 30));

    // Verify TV receives NO cards during ARRANGING
    expect(latestTv!.phase).toBe('ARRANGING');
    for (const s of latestTv!.seats) {
      expect(s.openedAyos).toBeUndefined();
    }

    // 5. Phone submits Ayos
    const hand = latestPhone!.hand;
    expect(hand).toHaveLength(13);
    const lockRes = await new Promise<{ ok: boolean }>((res) =>
      phoneSocket.emit(
        'phone:lock_ayos',
        {
          ayos: {
            top: hand.slice(0, 3),
            middle: hand.slice(3, 8),
            bottom: hand.slice(8, 13),
          },
        },
        (r) => res(r)
      )
    );
    expect(lockRes.ok).toBe(true);

    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.phase).toBe('SHOWDOWN');

    // Open showdown to ROUND_SUMMARY
    const openRes = await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:open_showdown', (r) => res(r))
    );
    expect(openRes.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.phase).toBe('ROUND_SUMMARY');
    const totalNetChips = latestTv!.seats.reduce((sum, s) => sum + s.netChips, 0);
    expect(totalNetChips).toBe(0);

    // 6. Reconnect token restore on a fresh socket
    phoneSocket.disconnect();
    const phone2: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      phone2.disconnect();
    });
    await new Promise<void>((res) => phone2.on('connect', () => res()));
    const reconRes = await new Promise<{ ok: boolean; seatIndex?: number }>((res) =>
      phone2.emit('phone:reconnect', { roomCode, token }, (r) => res(r))
    );
    expect(reconRes.ok).toBe(true);
    expect(reconRes.seatIndex).toBe(0);
  });

  it('mutates room state and broadcasts tv:state when tv:add_bot, tv:remove_bot, tv:set_rules, tv:pass_bangka are emitted WITHOUT ack callback', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const tvSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      tvSocket.disconnect();
    });
    await new Promise<void>((res) => tvSocket.on('connect', () => res()));

    let latestTv: TvViewState | null = null;
    tvSocket.on('tv:state', (s) => {
      latestTv = s;
    });

    await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:create_or_join', {}, (r) => res(r))
    );

    // tv:add_bot without ack
    tvSocket.emit('tv:add_bot', { seatIndex: 1 });
    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.seats[1].isBot).toBe(true);

    // tv:set_rules without ack
    tvSocket.emit('tv:set_rules', { rules: { timerSeconds: 45 } });
    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.rules.timerSeconds).toBe(45);

    // tv:pass_bangka without ack
    tvSocket.emit('tv:pass_bangka', { targetSeat: 1 });
    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.bangkaSeat).toBe(1);

    // tv:remove_bot without ack
    tvSocket.emit('tv:remove_bot', { seatIndex: 1 });
    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.seats[1].isBot).toBe(false);
  });

  it('emits room:error and calls onErrorLog on failing actions with and without ack callback', async () => {
    const onErrorLog = vi.fn();
    const srv = await createGameServer({ port: 0, botDelayMs: 0, onErrorLog });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const tvSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    const phoneSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      tvSocket.disconnect();
      phoneSocket.disconnect();
    });
    await Promise.all([
      new Promise<void>((res) => tvSocket.on('connect', () => res())),
      new Promise<void>((res) => phoneSocket.on('connect', () => res())),
    ]);

    const tvErrors: RoomErrorPayload[] = [];
    const phoneErrors: RoomErrorPayload[] = [];
    tvSocket.on('room:error', (e) => tvErrors.push(e));
    phoneSocket.on('room:error', (e) => phoneErrors.push(e));

    await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:create_or_join', {}, (r) => res(r))
    );
    await new Promise<{ ok: boolean }>((res) =>
      tvSocket.emit('tv:add_bot', { seatIndex: 0 }, (r) => res(r))
    );

    // Failing tv:add_bot on occupied seat WITH ack
    const failAck = await new Promise<{ ok: boolean; error?: string }>((res) =>
      tvSocket.emit('tv:add_bot', { seatIndex: 0 }, (r) => res(r))
    );
    expect(failAck.ok).toBe(false);
    expect(tvErrors.length).toBe(1);
    expect(tvErrors[0].source).toBe('tv:add_bot');
    expect(tvErrors[0].timestamp).toBeTruthy();
    expect(tvErrors[0].message).toBeTruthy();

    // Failing phone:join with invalid room code WITHOUT ack
    phoneSocket.emit('phone:join', { roomCode: 'ZZZZ', name: 'Test' });
    await new Promise((r) => setTimeout(r, 30));
    expect(phoneErrors.length).toBe(1);
    expect(phoneErrors[0].source).toBe('phone:join');
    expect(phoneErrors[0].timestamp).toBeTruthy();
    expect(phoneErrors[0].message).toBeTruthy();

    expect(onErrorLog).toHaveBeenCalledTimes(2);
    expect(onErrorLog.mock.calls[0][0]).toContain('[ERROR]');
    expect(onErrorLog.mock.calls[0][0]).toContain('event=tv:add_bot');
    expect(onErrorLog.mock.calls[1][0]).toContain('[ERROR]');
    expect(onErrorLog.mock.calls[1][0]).toContain('event=phone:join');
  });

  it('catches unexpected exceptions on malformed payloads without crashing, logs stack, emits room:error, and acks error', async () => {
    const onErrorLog = vi.fn();
    const srv = await createGameServer({ port: 0, botDelayMs: 0, onErrorLog });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const phoneSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      phoneSocket.disconnect();
    });
    await new Promise<void>((res) => phoneSocket.on('connect', () => res()));

    const phoneErrors: RoomErrorPayload[] = [];
    phoneSocket.on('room:error', (e) => phoneErrors.push(e));

    // Malformed null payload on phone:join
    const res = await new Promise<{ ok: boolean; error?: string }>((resolve) =>
      (phoneSocket as unknown as { emit: (ev: string, payload: unknown, ack: (r: { ok: boolean; error?: string }) => void) => void }).emit(
        'phone:join',
        null,
        (r) => resolve(r)
      )
    );

    expect(res.ok).toBe(false);
    expect(res.error).toBeTruthy();
    expect(phoneErrors.length).toBe(1);
    expect(phoneErrors[0].source).toBe('phone:join');
    expect(onErrorLog).toHaveBeenCalledTimes(1);
    expect(onErrorLog.mock.calls[0][0]).toContain('[ERROR]');
  });

  it('automatically broadcasts SHOWDOWN to tv:state and phone:state when timer expires', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const tvSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    const phoneSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      tvSocket.disconnect();
      phoneSocket.disconnect();
    });

    await Promise.all([
      new Promise<void>((res) => tvSocket.on('connect', () => res())),
      new Promise<void>((res) => phoneSocket.on('connect', () => res())),
    ]);

    const tvStates: TvViewState[] = [];
    const phoneStates: PhoneViewState[] = [];
    tvSocket.on('tv:state', (s) => tvStates.push(s));
    phoneSocket.on('phone:state', (s) => phoneStates.push(s));

    const createRes = await new Promise<{ ok: boolean; roomCode?: string }>((resolve) =>
      tvSocket.emit('tv:create_or_join', {}, resolve)
    );
    expect(createRes.ok).toBe(true);

    await new Promise((resolve) =>
      phoneSocket.emit('phone:join', { roomCode: createRes.roomCode!, name: 'Alice' }, resolve)
    );
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => tvSocket.emit('tv:add_bot', {}, resolve));
    }
    await new Promise((resolve) =>
      tvSocket.emit('tv:set_rules', { rules: { timerSeconds: 1 } }, resolve)
    );
    await new Promise((resolve) =>
      tvSocket.emit('tv:cash_in', { seatIndex: 0, amount: 200 }, resolve)
    );
    await new Promise((resolve) => tvSocket.emit('tv:start_round', resolve));

    await new Promise((r) => setTimeout(r, 1200));

    expect(tvStates[tvStates.length - 1]?.phase).toBe('SHOWDOWN');
    expect(phoneStates[phoneStates.length - 1]?.phase).toBe('SHOWDOWN');
  });

  it('self-heals stale client state by emitting fresh phone:state on failed phone:lock_ayos in SHOWDOWN', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const tvSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    const phoneSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      tvSocket.disconnect();
      phoneSocket.disconnect();
    });

    await Promise.all([
      new Promise<void>((res) => tvSocket.on('connect', () => res())),
      new Promise<void>((res) => phoneSocket.on('connect', () => res())),
    ]);

    const phoneStates: PhoneViewState[] = [];
    const phoneErrors: RoomErrorPayload[] = [];
    phoneSocket.on('phone:state', (s) => phoneStates.push(s));
    phoneSocket.on('room:error', (e) => phoneErrors.push(e));

    const createRes = await new Promise<{ ok: boolean; roomCode?: string }>((resolve) =>
      tvSocket.emit('tv:create_or_join', {}, resolve)
    );
    await new Promise((resolve) =>
      phoneSocket.emit('phone:join', { roomCode: createRes.roomCode!, name: 'Alice' }, resolve)
    );
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => tvSocket.emit('tv:add_bot', {}, resolve));
    }
    await new Promise((resolve) =>
      tvSocket.emit('tv:set_rules', { rules: { timerSeconds: 1 } }, resolve)
    );
    await new Promise((resolve) =>
      tvSocket.emit('tv:cash_in', { seatIndex: 0, amount: 200 }, resolve)
    );
    await new Promise((resolve) => tvSocket.emit('tv:start_round', resolve));

    await new Promise((r) => setTimeout(r, 1200));

    const hand = phoneStates[phoneStates.length - 1].hand;
    const statesBefore = phoneStates.length;

    const lockRes = await new Promise<{ ok: boolean; error?: string }>((resolve) =>
      phoneSocket.emit(
        'phone:lock_ayos',
        { ayos: { top: hand.slice(0, 3), middle: hand.slice(3, 8), bottom: hand.slice(8, 13) } },
        resolve
      )
    );

    expect(lockRes).toEqual({ ok: false, error: 'Not in arranging phase' });
    expect(phoneErrors.length).toBe(1);
    expect(phoneErrors[0].source).toBe('phone:lock_ayos');
    expect(phoneErrors[0].message).toBe('Not in arranging phase');
    expect(phoneStates.length).toBeGreaterThan(statesBefore);
    expect(phoneStates[phoneStates.length - 1].phase).toBe('SHOWDOWN');
  });

  it('handles tv:set_debug_open_hands with 4 bots and broadcasts debugOpenHands in tv:state', async () => {
    const srv = await createGameServer({ port: 0, botDelayMs: 0 });
    cleanups.push(() => srv.close());

    const baseUrl = `http://127.0.0.1:${srv.port}`;
    const tvSocket: TestSocket = ioc(baseUrl, { transports: ['websocket'] });
    cleanups.push(async () => {
      tvSocket.disconnect();
    });
    await new Promise<void>((res) => tvSocket.on('connect', () => res()));

    let latestTv: TvViewState | null = null;
    tvSocket.on('tv:state', (s) => {
      latestTv = s;
    });

    await new Promise<{ ok: boolean }>((resolve) =>
      tvSocket.emit('tv:create_or_join', {}, resolve)
    );
    for (let i = 0; i < 4; i++) {
      await new Promise<{ ok: boolean }>((resolve) =>
        tvSocket.emit('tv:add_bot', {}, resolve)
      );
    }

    const enableRes = await new Promise<{ ok: boolean; error?: string }>((resolve) =>
      tvSocket.emit('tv:set_debug_open_hands', { enabled: true }, resolve)
    );
    expect(enableRes.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 30));
    expect(latestTv!.debugOpenHands).toBe(true);
  });
});
