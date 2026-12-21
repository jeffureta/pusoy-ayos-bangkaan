import { RANK_LABELS } from '../shared/constants.js';
import type {
  Ayos,
  AyosValidation,
  Card,
  EvaluatedHand,
  HouseRules,
  Rank,
} from '../shared/types.js';

function getRankCounts(cards: Card[]): Array<{ rank: Rank; count: number }> {
  const counts = new Map<Rank, number>();
  for (const c of cards) {
    counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([rank, count]) => ({ rank, count }))
    .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.rank - a.rank));
}

function getStraightHigh(sortedDescRanks: number[]): number | null {
  if (sortedDescRanks.length !== 5) return null;
  const unique = new Set(sortedDescRanks);
  if (unique.size !== 5) return null;

  // Wheel: A-5-4-3-2
  if (
    sortedDescRanks[0] === 14 &&
    sortedDescRanks[1] === 5 &&
    sortedDescRanks[2] === 4 &&
    sortedDescRanks[3] === 3 &&
    sortedDescRanks[4] === 2
  ) {
    return 5;
  }

  if (sortedDescRanks[0]! - sortedDescRanks[4]! === 4) {
    return sortedDescRanks[0]!;
  }
  return null;
}

/** Evaluates a 3-card Top hand (High Card, One Pair, or Three of a Kind only). */
export function evaluate3CardHand(cards: Card[]): EvaluatedHand {
  if (cards.length !== 3) {
    throw new Error(`evaluate3CardHand requires 3 cards, got ${cards.length}`);
  }
  const groups = getRankCounts(cards);
  const top = groups[0]!;

  if (top.count === 3) {
    return {
      category: 'THREE_OF_A_KIND',
      categoryRank: 3,
      tiebreakers: [top.rank],
      label: `Three of a Kind, ${RANK_LABELS[top.rank]}s`,
    };
  }
  if (top.count === 2) {
    const kicker = groups[1]!.rank;
    return {
      category: 'ONE_PAIR',
      categoryRank: 1,
      tiebreakers: [top.rank, kicker],
      label: `Pair of ${RANK_LABELS[top.rank]}s`,
    };
  }
  const ranks = groups.map((g) => g.rank);
  return {
    category: 'HIGH_CARD',
    categoryRank: 0,
    tiebreakers: ranks,
    label: `${RANK_LABELS[ranks[0]!]} High`,
  };
}

/** Evaluates a 5-card Middle or Bottom hand (High Card through Royal Flush). */
export function evaluate5CardHand(cards: Card[]): EvaluatedHand {
  if (cards.length !== 5) {
    throw new Error(`evaluate5CardHand requires 5 cards, got ${cards.length}`);
  }
  const sortedRanks = cards.map((c) => c.rank).sort((a, b) => b - a);
  const isFlush = cards.every((c) => c.suit === cards[0]!.suit);
  const straightHigh = getStraightHigh(sortedRanks);

  if (isFlush && straightHigh !== null) {
    if (straightHigh === 14) {
      return {
        category: 'ROYAL_FLUSH',
        categoryRank: 9,
        tiebreakers: [14],
        label: 'Royal Flush',
      };
    }
    return {
      category: 'STRAIGHT_FLUSH',
      categoryRank: 8,
      tiebreakers: [straightHigh],
      label: `Straight Flush, ${RANK_LABELS[straightHigh as Rank]} High`,
    };
  }

  const groups = getRankCounts(cards);
  const g0 = groups[0]!;
  const g1 = groups[1];

  if (g0.count === 4) {
    return {
      category: 'FOUR_OF_A_KIND',
      categoryRank: 7,
      tiebreakers: [g0.rank, g1!.rank],
      label: `Four of a Kind, ${RANK_LABELS[g0.rank]}s`,
    };
  }
  if (g0.count === 3 && g1?.count === 2) {
    return {
      category: 'FULL_HOUSE',
      categoryRank: 6,
      tiebreakers: [g0.rank, g1.rank],
      label: `Full House, ${RANK_LABELS[g0.rank]}s full of ${RANK_LABELS[g1.rank]}s`,
    };
  }
  if (isFlush) {
    return {
      category: 'FLUSH',
      categoryRank: 5,
      tiebreakers: sortedRanks,
      label: `Flush, ${RANK_LABELS[sortedRanks[0] as Rank]} High`,
    };
  }
  if (straightHigh !== null) {
    return {
      category: 'STRAIGHT',
      categoryRank: 4,
      tiebreakers: [straightHigh],
      label: `Straight, ${RANK_LABELS[straightHigh as Rank]} High`,
    };
  }
  if (g0.count === 3) {
    return {
      category: 'THREE_OF_A_KIND',
      categoryRank: 3,
      tiebreakers: [g0.rank, g1!.rank, groups[2]!.rank],
      label: `Three of a Kind, ${RANK_LABELS[g0.rank]}s`,
    };
  }
  if (g0.count === 2 && g1?.count === 2) {
    return {
      category: 'TWO_PAIR',
      categoryRank: 2,
      tiebreakers: [g0.rank, g1.rank, groups[2]!.rank],
      label: `Two Pair, ${RANK_LABELS[g0.rank]}s & ${RANK_LABELS[g1.rank]}s`,
    };
  }
  if (g0.count === 2) {
    return {
      category: 'ONE_PAIR',
      categoryRank: 1,
      tiebreakers: [g0.rank, g1!.rank, groups[2]!.rank, groups[3]!.rank],
      label: `Pair of ${RANK_LABELS[g0.rank]}s`,
    };
  }
  return {
    category: 'HIGH_CARD',
    categoryRank: 0,
    tiebreakers: sortedRanks,
    label: `${RANK_LABELS[sortedRanks[0] as Rank]} High`,
  };
}

const FULL_RANK_NAMES: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'Jack',
  12: 'Queen',
  13: 'King',
  14: 'Ace',
};

/** Returns a concise, UI-friendly label for an evaluated hand (e.g. "King High", "Pair of 10s", "Two Pair"). */
export function formatConciseHandLabel(evaluated: EvaluatedHand): string {
  switch (evaluated.category) {
    case 'HIGH_CARD': {
      const rank = evaluated.tiebreakers[0] as Rank;
      return `${FULL_RANK_NAMES[rank]} High`;
    }
    case 'ONE_PAIR': {
      const rank = evaluated.tiebreakers[0] as Rank;
      return `Pair of ${RANK_LABELS[rank]}s`;
    }
    case 'TWO_PAIR':
      return 'Two Pair';
    case 'THREE_OF_A_KIND':
      return 'Three of a Kind';
    case 'STRAIGHT':
      return 'Straight';
    case 'FLUSH':
      return 'Flush';
    case 'FULL_HOUSE':
      return 'Full House';
    case 'FOUR_OF_A_KIND':
      return 'Four of a Kind';
    case 'STRAIGHT_FLUSH':
      return 'Straight Flush';
    case 'ROYAL_FLUSH':
      return 'Royal Flush';
  }
}

/** Compares two evaluated hands. Returns 1 if a > b, -1 if a < b, 0 if tied. */
export function compareEvaluatedHands(a: EvaluatedHand, b: EvaluatedHand): number {
  if (a.categoryRank !== b.categoryRank) {
    return a.categoryRank > b.categoryRank ? 1 : -1;
  }
  const len = Math.max(a.tiebreakers.length, b.tiebreakers.length);
  for (let i = 0; i < len; i++) {
    const va = a.tiebreakers[i] ?? 0;
    const vb = b.tiebreakers[i] ?? 0;
    if (va !== vb) {
      return va > vb ? 1 : -1;
    }
  }
  return 0;
}

/** Validates an Ayos arrangement against the Golden Rule (Bottom >= Middle >= Top). */
export function validateAyos(ayos: Ayos, _rules: HouseRules): AyosValidation {
  if (ayos.top.length !== 3 || ayos.middle.length !== 5 || ayos.bottom.length !== 5) {
    throw new Error('Ayos must have 3 top, 5 middle, and 5 bottom cards');
  }
  const allIds = new Set([
    ...ayos.top.map((c) => c.id),
    ...ayos.middle.map((c) => c.id),
    ...ayos.bottom.map((c) => c.id),
  ]);
  if (allIds.size !== 13) {
    throw new Error('Ayos must contain 13 distinct cards');
  }

  const topEval = evaluate3CardHand(ayos.top);
  const middleEval = evaluate5CardHand(ayos.middle);
  const bottomEval = evaluate5CardHand(ayos.bottom);

  if (compareEvaluatedHands(bottomEval, middleEval) < 0) {
    return {
      valid: false,
      isFoul: true,
      reason: 'Middle hand is stronger than Bottom hand',
      topEval,
      middleEval,
      bottomEval,
    };
  }
  if (compareEvaluatedHands(middleEval, topEval) < 0) {
    return {
      valid: false,
      isFoul: true,
      reason: 'Top hand is stronger than Middle hand',
      topEval,
      middleEval,
      bottomEval,
    };
  }

  return {
    valid: true,
    isFoul: false,
    topEval,
    middleEval,
    bottomEval,
  };
}
