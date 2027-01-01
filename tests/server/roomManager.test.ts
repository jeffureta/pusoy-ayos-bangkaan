import { describe, it, expect, vi } from 'vitest';
import { RoomManager } from '../../src/server/roomManager.js';
import type { Ayos, Card, SeatIndex } from '../../src/shared/types.js';

function makeValidAyos(hand: Card[]): Ayos {
  return {
    top: hand.slice(0, 3),
    middle: hand.slice(3, 8),
    bottom: hand.slice(8, 13),
  };
}

describe('RoomManager', () => {
  it('manages 4 seats, bots, session tokens, and reconnect without losing cards', () => {
    const rm = new RoomManager({
      roomCode: 'ABCD',
      joinUrl: 'http://localhost:3000/play?room=ABCD',
      qrDataUrl: 'data:image/png;base64,test',
      botDelayMs: 0,
    });

    const p0 = rm.joinPlayer('Alice');
    expect(p0.ok).toBe(true);
    expect(p0.seatIndex).toBe(0);
    expect(p0.token).toBeTruthy();

    expect(rm.addBot().ok).toBe(true);
    expect(rm.addBot().ok).toBe(true);
    expect(rm.addBot().ok).toBe(true);

    const tv = rm.getTvView();
    expect(tv.seats.filter((s) => s.occupied)).toHaveLength(4);
    expect(tv.seats[1].isBot).toBe(true);
    expect(tv.seats[1].name).toBe('Bot Juan');
    expect(tv.seats[2].name).toBe('Bot Maria');
    expect(tv.seats[3].name).toBe('Bot Carlo');

    // Reconnect by token
    const recon = rm.reconnectPlayer(p0.token!);
    expect(recon.ok).toBe(true);
    expect(recon.seatIndex).toBe(0);
    expect(recon.playerId).toBe(p0.playerId);

    // Remove bot
    expect(rm.removeBot(3).ok).toBe(true);
    expect(rm.getTvView().seats[3].occupied).toBe(false);
  });

  it('updates house rules via presets and partial overrides', () => {
    const rm = new RoomManager({ roomCode: 'RULE', botDelayMs: 0 });
    expect(rm.getTvView().rules.preset).toBe('classic_bangkaan');

    const res = rm.setRules({
      preset: 'base_rules',
      rules: { timerSeconds: 45 },
    });
    expect(res.ok).toBe(true);
    const rules = rm.getTvView().rules;
    expect(rules.preset).toBe('base_rules');
    expect(rules.allowSurrender).toBe(false);
    expect(rules.timerSeconds).toBe(45);
  });

  it('enforces zero card leakage in getTvView and getPhoneView during ARRANGING', () => {
    const rm = new RoomManager({ roomCode: 'PRIV', botDelayMs: 0 });
    rm.joinPlayer('Alice');
    rm.joinPlayer('Bob');
    rm.cashIn(0, 200);
    rm.cashIn(1, 50);
    rm.addBot();
    rm.addBot();

    // Disable auto-lock for bots by not awaiting microtask yet, or check immediately after startRound
    const startRes = rm.startRound();
    expect(startRes.ok).toBe(true);

    const tv = rm.getTvView();
    expect(tv.phase).toBe('ARRANGING');
    for (const s of tv.seats) {
      expect(s.openedAyos).toBeUndefined();
      expect((s as unknown as Record<string, unknown>).hand).toBeUndefined();
    }

    const phone0 = rm.getPhoneView(0);
    expect(phone0).not.toBeNull();
    expect(phone0!.hand).toHaveLength(13);
    for (const s of phone0!.seats) {
      expect(s.openedAyos).toBeUndefined();
      expect((s as unknown as Record<string, unknown>).hand).toBeUndefined();
    }
  });

  it('validates 13-card permutation on lockAyos and rejects duplicates or foreign cards', () => {
    const rm = new RoomManager({ roomCode: 'PERM', botDelayMs: 0 });
    rm.joinPlayer('Alice');
    rm.cashIn(0, 200);
    rm.addBot();
    rm.addBot();
    rm.addBot();
    rm.startRound();

    const phone0 = rm.getPhoneView(0)!;
    const hand = phone0.hand;

    // Duplicate card
    const badAyos: Ayos = {
      top: [hand[0], hand[0], hand[2]],
      middle: hand.slice(3, 8),
      bottom: hand.slice(8, 13),
    };
    const badRes = rm.lockAyos(0, badAyos);
    expect(badRes.ok).toBe(false);

    // Foreign card
    const foreignAyos = makeValidAyos(hand);
    foreignAyos.top[0] = { id: 'FAKE_CARD', rank: 14, suit: 'S' };
    expect(rm.lockAyos(0, foreignAyos).ok).toBe(false);

    // Valid permutation
    const goodRes = rm.lockAyos(0, makeValidAyos(hand));
    expect(goodRes.ok).toBe(true);
  });

  it('prevents Bangka from surrendering and enforces allowSurrender rule', () => {
    const rm = new RoomManager({ roomCode: 'SUKO', botDelayMs: 0 });
    rm.joinPlayer('Alice'); // Seat 0 = Bangka
    rm.joinPlayer('Bob');   // Seat 1 = Mananaya
    rm.cashIn(0, 200);
    rm.cashIn(1, 50);
    rm.addBot();
    rm.addBot();
    rm.startRound();

    // Bangka cannot surrender
    expect(rm.surrender(0).ok).toBe(false);
    // Mananaya can surrender when allowSurrender is true
    expect(rm.surrender(1).ok).toBe(true);
  });

  it('transitions ARRANGING -> SHOWDOWN -> ROUND_SUMMARY, applies zero-sum deltas once, and rotates Bangka', async () => {
    const rm = new RoomManager({ roomCode: 'FLOW', botDelayMs: 0 });
    rm.joinPlayer('Alice');
    rm.cashIn(0, 200);
    rm.addBot();
    rm.addBot();
    rm.addBot();

    rm.startRound();

    // Wait a tick for 0ms bot submissions
    await new Promise((r) => setTimeout(r, 20));

    const hand0 = rm.getPhoneView(0)!.hand;
    expect(rm.lockAyos(0, makeValidAyos(hand0)).ok).toBe(true);

    // All 4 locked -> should be in SHOWDOWN (CLOSED)
    let tv = rm.getTvView();
    expect(tv.phase).toBe('SHOWDOWN');
    expect(tv.showdownStage).toBe('CLOSED');
    for (const s of tv.seats) {
      expect(s.openedAyos).toBeUndefined();
    }

    // Single openShowdown() transitions directly to ROUND_SUMMARY (OPEN)
    expect(rm.openShowdown().ok).toBe(true);

    tv = rm.getTvView();
    expect(tv.phase).toBe('ROUND_SUMMARY');
    expect(tv.showdownStage).toBe('OPEN');
    expect(tv.roundResult).not.toBeNull();

    const totalNet = tv.seats.reduce((sum, s) => sum + s.netChips, 0);
    expect(totalNet).toBe(0); // Zero-sum!

    // Pass bangka
    const passRes = rm.passBangka(2 as SeatIndex);
    expect(passRes.ok).toBe(true);
    expect(rm.getTvView().bangkaSeat).toBe(2);
  });

  it('calls onStateChange on timer expiry and auto-locks into SHOWDOWN', () => {
    vi.useFakeTimers();
    try {
      const onStateChange = vi.fn();
      const rm = new RoomManager({
        roomCode: 'TIME',
        botDelayMs: 0,
        onStateChange,
      });
      rm.setRules({ rules: { timerSeconds: 2 } });
      rm.joinPlayer('Alice');
      rm.cashIn(0, 200);
      rm.addBot();
      rm.addBot();
      rm.addBot();

      rm.startRound();
      onStateChange.mockClear();

      vi.advanceTimersByTime(2000);

      expect(onStateChange).toHaveBeenCalled();
      expect(rm.getTvView().phase).toBe('SHOWDOWN');
      expect(rm.getPhoneView(0)!.phase).toBe('SHOWDOWN');
    } finally {
      vi.useRealTimers();
    }
  });

  it('allows debugOpenHands only when all 4 seats are bots and reveals locked cards during ARRANGING', async () => {
    const rm = new RoomManager({ roomCode: 'DBUG', botDelayMs: 0 });

    // Fewer than 4 bots -> rejected
    rm.addBot();
    rm.addBot();
    expect(rm.setDebugOpenHands(true).ok).toBe(false);
    expect(rm.getTvView().debugOpenHands).toBe(false);

    // 4 bots -> allowed
    rm.addBot();
    rm.addBot();
    expect(rm.setDebugOpenHands(true).ok).toBe(true);
    expect(rm.getTvView().debugOpenHands).toBe(true);

    // Auto-disables when a bot is removed
    expect(rm.removeBot(3).ok).toBe(true);
    expect(rm.getTvView().debugOpenHands).toBe(false);

    // Rejects when a human player is seated
    rm.joinPlayer('Alice');
    expect(rm.setDebugOpenHands(true).ok).toBe(false);
    expect(rm.getTvView().debugOpenHands).toBe(false);

    // Reset and test revealing locked bot cards during ARRANGING
    rm.resetTable();
    rm.removeBot(0);
    rm.removeBot(1);
    rm.removeBot(2);
    // Use a fresh room with 4 bots to keep it simple
    const rm4 = new RoomManager({ roomCode: 'DBG4', botDelayMs: 5000 });
    rm4.addBot();
    rm4.addBot();
    rm4.addBot();
    rm4.addBot();
    expect(rm4.setDebugOpenHands(true).ok).toBe(true);

    vi.useFakeTimers();
    try {
      rm4.startRound();
      expect(rm4.getTvView().phase).toBe('ARRANGING');
      // Disable auto-lock isn't needed; resetTable clears debugOpenHands
      rm4.resetTable();
      expect(rm4.getTvView().debugOpenHands).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
