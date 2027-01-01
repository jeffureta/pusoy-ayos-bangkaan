import { describe, expect, it } from 'vitest';
import { RoomManager } from '../../src/server/roomManager.js';
import { scoreMatchup } from '../../src/engine/scoring.js';
import type { HouseRules } from '../../src/shared/types.js';

describe('Cash-In + Integrated Rules integration', () => {
  it('applies Bangka Talo nalang payout and updates cash-in balance and short flag accurately', async () => {
    const room = new RoomManager({ roomCode: 'BNKT', botDelayMs: 0 });
    room.joinPlayer('BangkaHuman');
    room.addBot(1);
    room.addBot(2);
    room.addBot(3);

    // Bangka bet 20 requires 120; cash in exact 200 so after paying 3 * 20 = 60, balance is 140
    // Wait: with bet 50, Bangka requires 300. Cash in 300 -> after paying 3 * 50 = 150, balance is 150 (short by 150).
    room.setRules({ rules: { betAmount: 50 } });
    expect(room.cashIn(0, 200).ok).toBe(true);
    expect(room.cashIn(0, 100).ok).toBe(true);

    expect(room.getTvView().seats[0].chips).toBe(300);
    expect(room.getTvView().seats[0].isShort).toBe(false);

    expect(room.startRound().ok).toBe(true);
    const surrenderRes = room.surrender(0);
    expect(surrenderRes.ok).toBe(true);

    // Let bots finish locking so showdown settles
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(room.openShowdown().ok).toBe(true);
    const summary = room.getTvView();
    expect(summary.phase).toBe('ROUND_SUMMARY');

    const bangkaAfter = summary.seats[0];
    // Bangka paid 50 to each of the 3 non-surrendering bots (or 0 to any bot that also surrendered)
    const botSurrenderedCount = summary.roundResult!.matchups.filter(
      (m) => m.surrendered && m.bangkaSurrendered
    ).length;
    const expectedPaid = (3 - botSurrenderedCount) * 50;
    expect(bangkaAfter.chips).toBe(300 - expectedPaid);
    expect(bangkaAfter.netChips).toBe(-expectedPaid);
    if (expectedPaid > 0) {
      expect(bangkaAfter.isShort).toBe(true);
      expect(bangkaAfter.shortfall).toBe(expectedPaid);
    }

    room.destroy();
  });

  it('always applies 2x Pusoy payout with simplified HouseRules (no legacy toggle flags)', () => {
    const rules: HouseRules = {
      timerSeconds: 60,
      betAmount: 20,
    };

    // Mananaya fouls, Bangka does not -> automatic Pusoy win for Bangka (2x bet = 40)
    const c = (rank: number, suit: 'S' | 'H' | 'C' | 'D') => ({ id: `${rank}${suit}`, rank: rank as any, suit });
    const result = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: {
        top: [c(14, 'S'), c(14, 'H'), c(2, 'C')],
        middle: [c(3, 'C'), c(5, 'D'), c(7, 'H'), c(9, 'S'), c(11, 'C')],
        bottom: [c(2, 'D'), c(4, 'C'), c(6, 'S'), c(8, 'H'), c(10, 'D')],
      },
      bangkaAyos: {
        top: [c(3, 'D'), c(4, 'H'), c(5, 'S')],
        middle: [c(6, 'C'), c(6, 'D'), c(7, 'C'), c(8, 'D'), c(9, 'C')],
        bottom: [c(10, 'S'), c(10, 'H'), c(10, 'C'), c(12, 'D'), c(13, 'H')],
      },
      surrendered: false,
      bangkaSurrendered: false,
      taya: rules.betAmount,
      rules,
    });

    expect(result.mananayaFoul).toBe(true);
    expect(result.netMananayaPoints).toBe(-40);
    expect(result.netBangkaPoints).toBe(40);
  });

  it('preserves cash-in state when updating simplified HouseRules', () => {
    const room = new RoomManager({ roomCode: 'RULE', botDelayMs: 0 });
    room.joinPlayer('Alice');
    room.addBot(1);
    room.addBot(2);
    room.addBot(3);

    expect(room.cashIn(0, 100).ok).toBe(true);
    const rulesRes = room.setRules({ rules: { timerSeconds: 45, betAmount: 30 } });
    expect(rulesRes.ok).toBe(true);

    const tv = room.getTvView();
    expect(tv.rules).toEqual({ timerSeconds: 45, betAmount: 30 });
    // Human seat keeps cash-in balance of 100 and is flagged short for Bangka bet 30 (needs 180)
    expect(tv.seats[0].chips).toBe(100);
    expect(tv.seats[0].totalCashIn).toBe(100);
    expect(tv.seats[0].isShort).toBe(true);
    expect(tv.seats[0].shortfall).toBe(80);
    // Bot seats auto cash-in to cover Mananaya bet 30 (needs 60)
    expect(tv.seats[1].chips).toBeGreaterThanOrEqual(60);
    expect(tv.seats[1].isShort).toBe(false);

    room.destroy();
  });
});
