import { describe, expect, it } from 'vitest';
import { RoomManager } from '../../src/server/roomManager.js';

describe('RoomManager cash-in system', () => {
  it('starts human seats at 0 chips flagged as short', () => {
    const room = new RoomManager({ roomCode: 'CASH', botDelayMs: 0 });
    const join = room.joinPlayer('Alice');
    expect(join.ok).toBe(true);

    const tv = room.getTvView();
    const seat0 = tv.seats[0]; // Bangka by default (bet 20 -> needs 120)
    expect(seat0.chips).toBe(0);
    expect(seat0.totalCashIn).toBe(0);
    expect(seat0.netChips).toBe(0);
    expect(seat0.requiredChips).toBe(120);
    expect(seat0.shortfall).toBe(120);
    expect(seat0.isShort).toBe(true);

    const phone = room.getPhoneView(0)!;
    expect(phone.totalCashIn).toBe(0);
    expect(phone.netChips).toBe(0);
    expect(phone.requiredChips).toBe(120);
    expect(phone.shortfall).toBe(120);
    expect(phone.isShort).toBe(true);
    room.destroy();
  });

  it('auto cashes in bots with the smallest covering denomination on addBot, setRules, and passBangka', () => {
    const room = new RoomManager({ roomCode: 'BOTC', botDelayMs: 0 });
    room.addBot(0); // Bangka, bet 20 -> needs 120 -> auto cash-in 200
    room.addBot(1); // Mananaya, bet 20 -> needs 40 -> auto cash-in 50
    room.addBot(2);
    room.addBot(3);

    let tv = room.getTvView();
    expect(tv.seats[0].chips).toBe(200);
    expect(tv.seats[0].totalCashIn).toBe(200);
    expect(tv.seats[0].isShort).toBe(false);
    expect(tv.seats[1].chips).toBe(50);
    expect(tv.seats[1].totalCashIn).toBe(50);
    expect(tv.seats[1].isShort).toBe(false);

    // Passing Bangka to seat 1 (has 50, needs 120, shortfall 70 -> auto cash-in 100 -> total 150)
    room.passBangka(1);
    tv = room.getTvView();
    expect(tv.seats[1].chips).toBe(150);
    expect(tv.seats[1].totalCashIn).toBe(150);
    expect(tv.seats[1].isShort).toBe(false);

    // Raising bet to 50 (Mananaya needs 100, Bangka needs 300)
    room.setRules({ rules: { betAmount: 50 } });
    tv = room.getTvView();
    expect(tv.seats[1].chips).toBeGreaterThanOrEqual(300);
    expect(tv.seats[1].isShort).toBe(false);
    expect(tv.seats[2].chips).toBeGreaterThanOrEqual(100);
    expect(tv.seats[2].isShort).toBe(false);
    room.destroy();
  });

  it('validates denominations and blocks cash-in during active round', () => {
    const room = new RoomManager({ roomCode: 'VALC', botDelayMs: 0 });
    room.joinPlayer('Alice');
    room.addBot(1);
    room.addBot(2);
    room.addBot(3);

    expect(room.cashIn(0, 25).ok).toBe(false);
    expect(room.cashIn(0, 150).ok).toBe(false);
    expect(room.cashIn(0, -50).ok).toBe(false);
    expect(room.cashIn(0, 50).ok).toBe(true);
    expect(room.cashIn(0, 100).ok).toBe(true);

    const seat0 = room.getTvView().seats[0];
    expect(seat0.chips).toBe(150);
    expect(seat0.totalCashIn).toBe(150);
    expect(seat0.netChips).toBe(0);
    expect(seat0.isShort).toBe(false);

    expect(room.startRound().ok).toBe(true);
    expect(room.cashIn(0, 50).ok).toBe(false);
    room.destroy();
  });

  it('hard-gates startRound when any occupied seat is short', () => {
    const room = new RoomManager({ roomCode: 'GATE', botDelayMs: 0 });
    room.joinPlayer('Alice'); // seat 0 (Bangka, needs 120)
    room.addBot(1);
    room.addBot(2);
    room.addBot(3);

    const blocked = room.startRound();
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toMatch(/Alice/);

    room.cashIn(0, 100); // still short by 20
    expect(room.startRound().ok).toBe(false);

    room.cashIn(0, 50); // now 150 >= 120
    expect(room.startRound().ok).toBe(true);
    room.destroy();
  });
});
