import type { Card, HouseRules, NaturalDetection, Suit } from '../shared/types.js';

const NO_NATURAL: NaturalDetection = {
  isNatural: false,
  type: null,
  label: null,
  points: 0,
};

const STRAIGHTS_3: number[][] = [
  [14, 2, 3],
  ...Array.from({ length: 11 }, (_, i) => [i + 2, i + 3, i + 4]),
];

const STRAIGHTS_5: number[][] = [
  [14, 2, 3, 4, 5],
  ...Array.from({ length: 9 }, (_, i) => [i + 2, i + 3, i + 4, i + 5, i + 6]),
];

function isDragon(rankCounts: Map<number, number>): boolean {
  if (rankCounts.size !== 13) return false;
  for (let r = 2; r <= 14; r++) {
    if ((rankCounts.get(r) ?? 0) !== 1) return false;
  }
  return true;
}

function canFormThreeStraights(rankCounts: Map<number, number>): boolean {
  const counts = new Array<number>(15).fill(0);
  for (const [r, c] of rankCounts.entries()) {
    counts[r] = c;
  }

  const canTake = (ranks: number[]): boolean => ranks.every((r) => counts[r]! > 0);
  const take = (ranks: number[], delta: number): void => {
    for (const r of ranks) counts[r] = counts[r]! + delta;
  };

  for (const s3 of STRAIGHTS_3) {
    if (!canTake(s3)) continue;
    take(s3, -1);
    for (const s5a of STRAIGHTS_5) {
      if (!canTake(s5a)) continue;
      take(s5a, -1);
      for (const s5b of STRAIGHTS_5) {
        if (canTake(s5b)) {
          return true;
        }
      }
      take(s5a, 1);
    }
    take(s3, 1);
  }
  return false;
}

function isThreeFlushes(cards: Card[]): boolean {
  const suitCounts: Record<Suit, number> = { S: 0, H: 0, C: 0, D: 0 };
  for (const c of cards) {
    suitCounts[c.suit]++;
  }
  const counts = Object.values(suitCounts).filter((n) => n > 0);
  // Partition counts into one group of 3 and two groups of 5.
  // Each suit count n must be expressible as 3*a + 5*b (a in {0,1}, b in {0,1,2})
  // with sum(a) === 1 and sum(b) === 2.
  let threesLeft = 1;
  let fivesLeft = 2;

  function solve(idx: number): boolean {
    if (idx === counts.length) {
      return threesLeft === 0 && fivesLeft === 0;
    }
    const n = counts[idx]!;
    for (let a = 0; a <= threesLeft; a++) {
      for (let b = 0; b <= fivesLeft; b++) {
        if (3 * a + 5 * b === n) {
          threesLeft -= a;
          fivesLeft -= b;
          if (solve(idx + 1)) return true;
          threesLeft += a;
          fivesLeft += b;
        }
      }
    }
    return false;
  }

  return solve(0);
}

function isSixPairs(rankCounts: Map<number, number>): boolean {
  let pairs = 0;
  for (const count of rankCounts.values()) {
    pairs += Math.floor(count / 2);
  }
  return pairs === 6;
}

/** Detects the highest-tier Natural in a 13-card hand, if naturals are enabled. */
export function detectNatural(cards: Card[], rules: HouseRules): NaturalDetection {
  if (!rules.naturalsEnabled || cards.length !== 13) {
    return NO_NATURAL;
  }

  const rankCounts = new Map<number, number>();
  for (const c of cards) {
    rankCounts.set(c.rank, (rankCounts.get(c.rank) ?? 0) + 1);
  }

  if (isDragon(rankCounts)) {
    return {
      isNatural: true,
      type: 'DRAGON',
      label: 'Dragon (2-A)',
      points: 13,
    };
  }
  if (canFormThreeStraights(rankCounts)) {
    return {
      isNatural: true,
      type: 'THREE_STRAIGHTS',
      label: 'Three Straights',
      points: 6,
    };
  }
  if (isThreeFlushes(cards)) {
    return {
      isNatural: true,
      type: 'THREE_FLUSHES',
      label: 'Three Flushes',
      points: 6,
    };
  }
  if (isSixPairs(rankCounts)) {
    return {
      isNatural: true,
      type: 'SIX_PAIRS',
      label: 'Six Pairs',
      points: 6,
    };
  }

  return NO_NATURAL;
}
