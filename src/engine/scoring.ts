import type {
  Ayos,
  HouseRules,
  MatchupResult,
  RoundResult,
  RowComparison,
  RowStakes,
  SeatIndex,
} from '../shared/types.js';
import { compareEvaluatedHands, validateAyos } from './handEvaluator.js';
import { compareLuckHands, getBestLuckHand } from './luck.js';

/**
 * Allocates a bet across Top (25%), Middle (50%), and Bottom (25%).
 * Top and Bottom are rounded down to the nearest whole number; the remainder
 * goes to Middle so Top + Middle + Bottom always equals `bet`.
 */
export function calculateRowStakes(bet: number): RowStakes {
  const top = Math.floor(bet * 0.25);
  const bottom = Math.floor(bet * 0.25);
  const middle = bet - top - bottom;
  return { top, middle, bottom };
}

/** Scores a 1-vs-1 matchup between a Mananaya and the Bangka. */
export function scoreMatchup(params: {
  mananayaSeat: SeatIndex;
  bangkaSeat: SeatIndex;
  mananayaAyos: Ayos | null;
  bangkaAyos: Ayos | null;
  surrendered: boolean;
  bangkaSurrendered?: boolean;
  taya: number;
  rules: HouseRules;
}): MatchupResult {
  const {
    mananayaSeat,
    bangkaSeat,
    mananayaAyos,
    bangkaAyos,
    surrendered,
    bangkaSurrendered = false,
    rules,
  } = params;

  const bet = rules.betAmount;
  const pusoyPayout = bet * 2;

  if (surrendered && bangkaSurrendered) {
    return {
      mananayaSeat,
      bangkaSeat,
      taya: bet,
      surrendered: true,
      bangkaSurrendered: true,
      mananayaFoul: false,
      bangkaFoul: false,
      rows: [],
      pusoyWinner: null,
      pusoyReason: null,
      netMananayaPoints: 0,
      netBangkaPoints: 0,
    };
  }

  if (surrendered) {
    const netMananayaPoints = -bet;
    return {
      mananayaSeat,
      bangkaSeat,
      taya: bet,
      surrendered: true,
      bangkaSurrendered: false,
      mananayaFoul: false,
      bangkaFoul: false,
      rows: [],
      pusoyWinner: null,
      pusoyReason: null,
      netMananayaPoints,
      netBangkaPoints: -netMananayaPoints,
    };
  }

  if (bangkaSurrendered) {
    const netMananayaPoints = bet;
    return {
      mananayaSeat,
      bangkaSeat,
      taya: bet,
      surrendered: false,
      bangkaSurrendered: true,
      mananayaFoul: false,
      bangkaFoul: false,
      rows: [],
      pusoyWinner: null,
      pusoyReason: null,
      netMananayaPoints,
      netBangkaPoints: -netMananayaPoints,
    };
  }

  const mVal = mananayaAyos ? validateAyos(mananayaAyos, rules) : null;
  const bVal = bangkaAyos ? validateAyos(bangkaAyos, rules) : null;
  const mananayaFoul = !mVal || mVal.isFoul;
  const bangkaFoul = !bVal || bVal.isFoul;

  if (mananayaFoul && bangkaFoul) {
    return {
      mananayaSeat,
      bangkaSeat,
      taya: bet,
      surrendered: false,
      mananayaFoul: true,
      bangkaFoul: true,
      rows: [],
      pusoyWinner: null,
      pusoyReason: null,
      netMananayaPoints: 0,
      netBangkaPoints: 0,
    };
  }

  if (mananayaFoul || bangkaFoul) {
    const netMananayaPoints = mananayaFoul ? -pusoyPayout : pusoyPayout;
    return {
      mananayaSeat,
      bangkaSeat,
      taya: bet,
      surrendered: false,
      mananayaFoul,
      bangkaFoul,
      rows: [],
      pusoyWinner: mananayaFoul ? 'BANGKA' : 'MANANAYA',
      pusoyReason: 'FOUL',
      netMananayaPoints,
      netBangkaPoints: -netMananayaPoints,
    };
  }

  // Check Luck: Four of a Kind, Straight Flush, or Royal Flush counts as an automatic Pusoy win.
  // If both players hold Luck hands, the superior 5-card hand wins (Royal Flush ties broken by suit: S > H > D > C).
  {
    const mBestLuck = getBestLuckHand(
      mananayaAyos!.middle,
      mananayaAyos!.bottom,
      rules
    );
    const bBestLuck = getBestLuckHand(
      bangkaAyos!.middle,
      bangkaAyos!.bottom,
      rules
    );

    if (mBestLuck || bBestLuck) {
      let pusoyWinner: 'BANGKA' | 'MANANAYA' | null = null;
      if (mBestLuck && !bBestLuck) {
        pusoyWinner = 'MANANAYA';
      } else if (!mBestLuck && bBestLuck) {
        pusoyWinner = 'BANGKA';
      } else if (mBestLuck && bBestLuck) {
        const cmp = compareLuckHands(mBestLuck, bBestLuck);
        if (cmp > 0) pusoyWinner = 'MANANAYA';
        else if (cmp < 0) pusoyWinner = 'BANGKA';
      }

      if (pusoyWinner) {
        const netMananayaPoints =
          pusoyWinner === 'MANANAYA' ? pusoyPayout : -pusoyPayout;
        return {
          mananayaSeat,
          bangkaSeat,
          taya: bet,
          surrendered: false,
          mananayaFoul: false,
          bangkaFoul: false,
          rows: [],
          pusoyWinner,
          pusoyReason: 'LUCK',
          netMananayaPoints,
          netBangkaPoints: -netMananayaPoints,
        };
      }
    }
  }

  // Normal 3-row comparison with 25% / 50% / 25% stakes
  const stakes = calculateRowStakes(bet);
  const rowPairs: Array<{
    row: 'top' | 'middle' | 'bottom';
    mEval: typeof mVal.topEval;
    bEval: typeof bVal.topEval;
  }> = [
    { row: 'top', mEval: mVal!.topEval, bEval: bVal!.topEval },
    { row: 'middle', mEval: mVal!.middleEval, bEval: bVal!.middleEval },
    { row: 'bottom', mEval: mVal!.bottomEval, bEval: bVal!.bottomEval },
  ];

  const rows: RowComparison[] = [];
  let rowScore = 0;
  let mWins = 0;
  let bWins = 0;

  for (const { row, mEval, bEval } of rowPairs) {
    const cmp = compareEvaluatedHands(mEval, bEval);
    const winner = cmp > 0 ? 'MANANAYA' : cmp < 0 ? 'BANGKA' : 'TIE';
    const rowStake = stakes[row];
    const points = cmp > 0 ? rowStake : cmp < 0 ? -rowStake : 0;
    rowScore += points;
    if (cmp > 0) mWins++;
    if (cmp < 0) bWins++;
    rows.push({
      row,
      bangkaEval: bEval,
      mananayaEval: mEval,
      winner,
      points,
    });
  }

  const pusoyWinner = mWins === 3 ? 'MANANAYA' : bWins === 3 ? 'BANGKA' : null;
  let netMananayaPoints = rowScore;
  if (pusoyWinner === 'MANANAYA') {
    netMananayaPoints = pusoyPayout;
  } else if (pusoyWinner === 'BANGKA') {
    netMananayaPoints = -pusoyPayout;
  }

  return {
    mananayaSeat,
    bangkaSeat,
    taya: bet,
    surrendered: false,
    mananayaFoul: false,
    bangkaFoul: false,
    rows,
    pusoyWinner,
    pusoyReason: pusoyWinner ? 'SWEEP' : null,
    netMananayaPoints,
    netBangkaPoints: netMananayaPoints === 0 ? 0 : -netMananayaPoints,
  };
}

/** Scores all 3 Mananaya-vs-Bangka matchups in a round (strictly zero-sum). */
export function scoreRound(params: {
  roundNumber: number;
  bangkaSeat: SeatIndex;
  seats: Array<{
    seatIndex: SeatIndex;
    ayos: Ayos | null;
    surrendered: boolean;
    taya: number;
  }>;
  rules: HouseRules;
}): RoundResult {
  const { roundNumber, bangkaSeat, seats, rules } = params;
  const bangka = seats.find((s) => s.seatIndex === bangkaSeat);
  if (!bangka) {
    throw new Error(`Bangka seat ${bangkaSeat} not found in seats`);
  }

  const seatDeltas: Record<SeatIndex, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };
  const matchups: MatchupResult[] = [];

  for (const seat of seats) {
    if (seat.seatIndex === bangkaSeat) continue;
    const matchup = scoreMatchup({
      mananayaSeat: seat.seatIndex,
      bangkaSeat,
      mananayaAyos: seat.ayos,
      bangkaAyos: bangka.ayos,
      surrendered: seat.surrendered,
      bangkaSurrendered: bangka.surrendered,
      taya: rules.betAmount,
      rules,
    });
    matchups.push(matchup);
    seatDeltas[seat.seatIndex] += matchup.netMananayaPoints;
    seatDeltas[bangkaSeat] += matchup.netBangkaPoints;
  }

  return {
    roundNumber,
    bangkaSeat,
    matchups,
    seatDeltas,
  };
}
