import { describe, expect, it } from 'vitest';
import { calculateRowStakes, scoreMatchup, scoreRound } from '../../src/engine/scoring.js';
import { DEFAULT_HOUSE_RULES } from '../../src/shared/constants.js';
import type { Ayos, Card, HouseRules, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

// Strong valid hand WITH Luck (Middle Full House +2, Bottom Royal Flush +10 => total 12)
const luckStrongAyos: Ayos = {
  top: [c(14, 'S'), c(14, 'H'), c(13, 'D')],
  middle: [c(10, 'S'), c(10, 'H'), c(10, 'D'), c(4, 'C'), c(4, 'S')],
  bottom: [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
};

// Strong valid hand WITH smaller Luck (Middle Full House +2, Bottom stronger Full House)
const smallLuckAyos: Ayos = {
  top: [c(12, 'S'), c(12, 'H'), c(9, 'D')],
  middle: [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(5, 'C'), c(5, 'S')],
  bottom: [c(9, 'C'), c(9, 'H'), c(9, 'S'), c(6, 'H'), c(6, 'D')],
};

// Valid hand WITHOUT Luck (stronger than weakAyos in all 3 rows)
const plainStrongAyos: Ayos = {
  top: [c(13, 'S'), c(13, 'H'), c(12, 'D')],
  middle: [c(9, 'S'), c(9, 'H'), c(7, 'D'), c(7, 'C'), c(6, 'S')],
  bottom: [c(14, 'D'), c(14, 'C'), c(11, 'H'), c(11, 'S'), c(3, 'C')],
};

// Valid hand that beats plainStrongAyos on top & bottom, loses middle
const splitHandAyos: Ayos = {
  top: [c(14, 'S'), c(14, 'H'), c(2, 'D')], // beats K K Q
  middle: [c(6, 'S'), c(6, 'H'), c(5, 'D'), c(5, 'C'), c(8, 'S')], // Two Pair < 9 9 7 7 6
  bottom: [c(13, 'D'), c(12, 'D'), c(11, 'D'), c(9, 'D'), c(7, 'D')], // Flush beats Two Pair
};

const weakAyos: Ayos = {
  top: [c(2, 'S'), c(3, 'H'), c(5, 'D')],
  middle: [c(6, 'S'), c(7, 'H'), c(8, 'D'), c(11, 'C'), c(12, 'S')],
  bottom: [c(9, 'C'), c(9, 'D'), c(4, 'H'), c(3, 'C'), c(2, 'C')],
};

// Foul hand (top pair > middle high card)
const foulAyos: Ayos = {
  top: [c(14, 'S'), c(14, 'H'), c(13, 'D')],
  middle: [c(2, 'S'), c(3, 'H'), c(5, 'D'), c(7, 'C'), c(9, 'S')],
  bottom: [c(10, 'C'), c(10, 'D'), c(4, 'H'), c(3, 'C'), c(2, 'C')],
};

const rulesWithBet = (betAmount: number, overrides?: Partial<HouseRules>): HouseRules => ({
  ...DEFAULT_HOUSE_RULES,
  betAmount,
  ...overrides,
});

describe('calculateRowStakes', () => {
  it('allocates 25% / 50% / 25% rounding top/bottom down and giving remainder to middle', () => {
    expect(calculateRowStakes(5)).toEqual({ top: 1, middle: 3, bottom: 1 });
    expect(calculateRowStakes(10)).toEqual({ top: 2, middle: 6, bottom: 2 });
    expect(calculateRowStakes(15)).toEqual({ top: 3, middle: 9, bottom: 3 });
    expect(calculateRowStakes(20)).toEqual({ top: 5, middle: 10, bottom: 5 });
    expect(calculateRowStakes(100)).toEqual({ top: 25, middle: 50, bottom: 25 });
  });
});

describe('scoring', () => {
  it('scores surrender (Sukô) at 100% of bet', () => {
    const res = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: null,
      bangkaAyos: plainStrongAyos,
      surrendered: true,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(res.surrendered).toBe(true);
    expect(res.netMananayaPoints).toBe(-20);
    expect(res.netBangkaPoints).toBe(20);
  });

  it('scores Bangka surrender (Talo nalang) as 1x bet payout to playing Mananaya and push vs surrendered Mananaya', () => {
    const vsPlaying = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: plainStrongAyos,
      bangkaAyos: null,
      surrendered: false,
      bangkaSurrendered: true,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(vsPlaying.bangkaSurrendered).toBe(true);
    expect(vsPlaying.netMananayaPoints).toBe(20);
    expect(vsPlaying.netBangkaPoints).toBe(-20);

    const bothSurrendered = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: null,
      bangkaAyos: null,
      surrendered: true,
      bangkaSurrendered: true,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(bothSurrendered.surrendered).toBe(true);
    expect(bothSurrendered.bangkaSurrendered).toBe(true);
    expect(bothSurrendered.netMananayaPoints).toBe(0);
    expect(bothSurrendered.netBangkaPoints).toBe(0);
  });

  it('scores mixed row wins using rounded 25/50/25 row stakes', () => {
    const res20 = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: splitHandAyos,
      bangkaAyos: plainStrongAyos,
      surrendered: false,
      taya: 20,
      rules: rulesWithBet(20),
    });
    // top +5, middle -10, bottom +5 => 0
    expect(res20.pusoyWinner).toBeNull();
    expect(res20.netMananayaPoints).toBe(0);
    expect(res20.netBangkaPoints).toBe(0);

    const res5 = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: splitHandAyos,
      bangkaAyos: plainStrongAyos,
      surrendered: false,
      taya: 5,
      rules: rulesWithBet(5),
    });
    // top +1, middle -3, bottom +1 => -1
    expect(res5.netMananayaPoints).toBe(-1);
    expect(res5.netBangkaPoints).toBe(1);
  });

  it('scores Pusoy sweep both ways as 2x bet', () => {
    const mananayaSweep = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: plainStrongAyos,
      bangkaAyos: weakAyos,
      surrendered: false,
      taya: 5,
      rules: rulesWithBet(5),
    });
    expect(mananayaSweep.pusoyWinner).toBe('MANANAYA');
    expect(mananayaSweep.netMananayaPoints).toBe(10);
    expect(mananayaSweep.netBangkaPoints).toBe(-10);

    const bangkaSweep = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: weakAyos,
      bangkaAyos: plainStrongAyos,
      surrendered: false,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(bangkaSweep.pusoyWinner).toBe('BANGKA');
    expect(bangkaSweep.netMananayaPoints).toBe(-40);
    expect(bangkaSweep.netBangkaPoints).toBe(40);
  });

  it('does NOT treat Full House as Luck, and scores 4K/SF/RF as automatic Pusoy win with poker & suit tiebreaks', () => {
    // Full House in Middle + Bottom (smallLuckAyos) is NOT Luck anymore
    const fullHouseNotLuck = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: smallLuckAyos,
      bangkaAyos: plainStrongAyos,
      surrendered: false,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(fullHouseNotLuck.pusoyReason).not.toBe('LUCK');

    // Royal Flush beats Full House via LUCK (2x bet = 40)
    const oneLuck = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: luckStrongAyos,
      bangkaAyos: plainStrongAyos,
      surrendered: false,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(oneLuck.pusoyWinner).toBe('MANANAYA');
    expect(oneLuck.pusoyReason).toBe('LUCK');
    expect(oneLuck.netMananayaPoints).toBe(40);
    expect(oneLuck.netBangkaPoints).toBe(-40);

    // Royal Flush of Spades beats Royal Flush of Clubs via suit hierarchy
    const rfClubsAyos: Ayos = {
      top: [c(2, 'C'), c(3, 'D'), c(4, 'H')],
      middle: [c(6, 'C'), c(6, 'D'), c(7, 'H'), c(7, 'S'), c(8, 'C')],
      bottom: [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
    };
    const rfSpadesAyos: Ayos = {
      top: [c(2, 'S'), c(3, 'H'), c(4, 'D')],
      middle: [c(6, 'S'), c(6, 'H'), c(7, 'D'), c(7, 'C'), c(8, 'S')],
      bottom: [c(14, 'S'), c(13, 'S'), c(12, 'S'), c(11, 'S'), c(10, 'S')],
    };
    const bothRf = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: rfClubsAyos,
      bangkaAyos: rfSpadesAyos,
      surrendered: false,
      taya: 20,
      rules: rulesWithBet(20),
    });
    expect(bothRf.pusoyWinner).toBe('BANGKA');
    expect(bothRf.pusoyReason).toBe('LUCK');
    expect(bothRf.netMananayaPoints).toBe(-40);
    expect(bothRf.netBangkaPoints).toBe(40);
  });

  it('scores single foul as Pusoy loss (2x bet) and double foul as 0', () => {
    const singleFoul = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: foulAyos,
      bangkaAyos: weakAyos,
      surrendered: false,
      taya: 15,
      rules: rulesWithBet(15),
    });
    expect(singleFoul.pusoyWinner).toBe('BANGKA');
    expect(singleFoul.pusoyReason).toBe('FOUL');
    expect(singleFoul.netMananayaPoints).toBe(-30);
    expect(singleFoul.netBangkaPoints).toBe(30);

    const doubleFoul = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: foulAyos,
      bangkaAyos: foulAyos,
      surrendered: false,
      taya: 15,
      rules: rulesWithBet(15),
    });
    expect(doubleFoul.netMananayaPoints).toBe(0);
    expect(doubleFoul.netBangkaPoints).toBe(0);
  });

  it('scoreRound evaluates only the 3 Mananaya vs Bangka matchups and is zero-sum', () => {
    const round = scoreRound({
      roundNumber: 1,
      bangkaSeat: 0,
      seats: [
        { seatIndex: 0, ayos: plainStrongAyos, surrendered: false, taya: 20 },
        { seatIndex: 1, ayos: weakAyos, surrendered: false, taya: 20 },
        { seatIndex: 2, ayos: null, surrendered: true, taya: 20 },
        { seatIndex: 3, ayos: splitHandAyos, surrendered: false, taya: 20 },
      ],
      rules: rulesWithBet(20),
    });

    expect(round.matchups).toHaveLength(3);
    expect(round.matchups.every((m) => m.bangkaSeat === 0)).toBe(true);
    const totalDelta =
      round.seatDeltas[0] + round.seatDeltas[1] + round.seatDeltas[2] + round.seatDeltas[3];
    expect(totalDelta).toBe(0);
  });
});
