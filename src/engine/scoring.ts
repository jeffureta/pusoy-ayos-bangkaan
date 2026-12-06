import type {
  Ayos,
  HouseRules,
  MatchupResult,
  NaturalDetection,
  RoundResult,
  RowComparison,
  SeatIndex,
} from '../shared/types.js';
import { compareEvaluatedHands, validateAyos } from './handEvaluator.js';
import { calculateHandRoyalties } from './royalties.js';

/** Scores a 1-vs-1 matchup between a Mananaya and the Bangka. */
export function scoreMatchup(params: {
  mananayaSeat: SeatIndex;
  bangkaSeat: SeatIndex;
  mananayaAyos: Ayos | null;
  bangkaAyos: Ayos | null;
  mananayaNatural: NaturalDetection | null;
  bangkaNatural: NaturalDetection | null;
  surrendered: boolean;
  taya: number;
  rules: HouseRules;
}): MatchupResult {
  const {
    mananayaSeat,
    bangkaSeat,
    mananayaAyos,
    bangkaAyos,
    mananayaNatural,
    bangkaNatural,
    surrendered,
    taya,
    rules,
  } = params;

  const mult = taya * rules.baseStake;

  if (surrendered) {
    const netMananayaPoints = -1 * mult;
    return {
      mananayaSeat,
      bangkaSeat,
      taya,
      surrendered: true,
      mananayaFoul: false,
      bangkaFoul: false,
      mananayaNatural,
      bangkaNatural,
      rows: [],
      scoopWinner: null,
      royaltyDiff: 0,
      netMananayaPoints,
      netBangkaPoints: -netMananayaPoints,
    };
  }

  const mNat = mananayaNatural?.isNatural ? mananayaNatural : null;
  const bNat = bangkaNatural?.isNatural ? bangkaNatural : null;

  if (mNat || bNat) {
    const mPts = mNat?.points ?? 0;
    const bPts = bNat?.points ?? 0;
    const diff = mPts - bPts;
    const netMananayaPoints = diff * mult;
    return {
      mananayaSeat,
      bangkaSeat,
      taya,
      surrendered: false,
      mananayaFoul: false,
      bangkaFoul: false,
      mananayaNatural: mNat,
      bangkaNatural: bNat,
      rows: [],
      scoopWinner: null,
      royaltyDiff: 0,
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
      taya,
      surrendered: false,
      mananayaFoul: true,
      bangkaFoul: true,
      mananayaNatural: null,
      bangkaNatural: null,
      rows: [],
      scoopWinner: null,
      royaltyDiff: 0,
      netMananayaPoints: 0,
      netBangkaPoints: 0,
    };
  }

  if (mananayaFoul || bangkaFoul) {
    const foulPenalty = (3 + rules.scoopBonusPoints) * rules.scoopMultiplier;
    const netMananayaPoints = (mananayaFoul ? -foulPenalty : foulPenalty) * mult;
    return {
      mananayaSeat,
      bangkaSeat,
      taya,
      surrendered: false,
      mananayaFoul,
      bangkaFoul,
      mananayaNatural: null,
      bangkaNatural: null,
      rows: [],
      scoopWinner: mananayaFoul ? 'BANGKA' : 'MANANAYA',
      royaltyDiff: 0,
      netMananayaPoints,
      netBangkaPoints: -netMananayaPoints,
    };
  }

  // Both valid: compare 3 rows
  const rowPairs: Array<{
    row: 'front' | 'middle' | 'back';
    mEval: typeof mVal.frontEval;
    bEval: typeof bVal.frontEval;
  }> = [
    { row: 'front', mEval: mVal!.frontEval, bEval: bVal!.frontEval },
    { row: 'middle', mEval: mVal!.middleEval, bEval: bVal!.middleEval },
    { row: 'back', mEval: mVal!.backEval, bEval: bVal!.backEval },
  ];

  const rows: RowComparison[] = [];
  let rowScore = 0;
  let mWins = 0;
  let bWins = 0;

  for (const { row, mEval, bEval } of rowPairs) {
    const cmp = compareEvaluatedHands(mEval, bEval);
    const winner = cmp > 0 ? 'MANANAYA' : cmp < 0 ? 'BANGKA' : 'TIE';
    const points = cmp > 0 ? 1 : cmp < 0 ? -1 : 0;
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

  const scoopWinner = mWins === 3 ? 'MANANAYA' : bWins === 3 ? 'BANGKA' : null;
  let basePoints = rowScore;
  if (scoopWinner === 'MANANAYA') {
    basePoints = (rowScore + rules.scoopBonusPoints) * rules.scoopMultiplier;
  } else if (scoopWinner === 'BANGKA') {
    basePoints = (rowScore - rules.scoopBonusPoints) * rules.scoopMultiplier;
  }

  const mRoyalties = calculateHandRoyalties(
    mananayaAyos!.front,
    mananayaAyos!.middle,
    mananayaAyos!.back,
    rules
  );
  const bRoyalties = calculateHandRoyalties(
    bangkaAyos!.front,
    bangkaAyos!.middle,
    bangkaAyos!.back,
    rules
  );
  const royaltyDiff = mRoyalties.total - bRoyalties.total;

  const netMananayaPoints = (basePoints + royaltyDiff) * mult;

  return {
    mananayaSeat,
    bangkaSeat,
    taya,
    surrendered: false,
    mananayaFoul: false,
    bangkaFoul: false,
    mananayaNatural: null,
    bangkaNatural: null,
    rows,
    scoopWinner,
    royaltyDiff,
    netMananayaPoints,
    netBangkaPoints: -netMananayaPoints,
  };
}

/** Scores all 3 Mananaya-vs-Bangka matchups in a round (strictly zero-sum). */
export function scoreRound(params: {
  roundNumber: number;
  bangkaSeat: SeatIndex;
  seats: Array<{
    seatIndex: SeatIndex;
    ayos: Ayos | null;
    natural: NaturalDetection | null;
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
      mananayaNatural: seat.natural,
      bangkaNatural: bangka.natural,
      surrendered: seat.surrendered,
      taya: seat.taya,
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
