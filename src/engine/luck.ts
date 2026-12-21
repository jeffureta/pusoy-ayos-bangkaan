import type {
  Card,
  EvaluatedHand,
  HandCategory,
  HouseRules,
  LuckBreakdown,
  Suit,
} from '../shared/types.js';
import { compareEvaluatedHands, evaluate5CardHand } from './handEvaluator.js';

/** Suit hierarchy for breaking Royal Flush ties (Spades > Hearts > Diamonds > Clubs). */
export const SUIT_RANK: Record<Suit, number> = {
  S: 4,
  H: 3,
  D: 2,
  C: 1,
};

export interface LuckHand {
  row: 'middle' | 'bottom';
  eval: EvaluatedHand;
  suit: Suit;
}

/** Only Four of a Kind, Straight Flush, and Royal Flush qualify as Luck hands. */
export function isLuckCategory(category: HandCategory): boolean {
  return (
    category === 'FOUR_OF_A_KIND' ||
    category === 'STRAIGHT_FLUSH' ||
    category === 'ROYAL_FLUSH'
  );
}

/** Returns all qualifying 5-card Luck hands from Middle and Bottom rows. */
export function getLuckHands(
  middle: Card[],
  bottom: Card[],
  rules: HouseRules
): LuckHand[] {
  if (!rules.luckEnabled) return [];

  const hands: LuckHand[] = [];
  const middleEval = evaluate5CardHand(middle);
  if (isLuckCategory(middleEval.category)) {
    hands.push({ row: 'middle', eval: middleEval, suit: middle[0]!.suit });
  }

  const bottomEval = evaluate5CardHand(bottom);
  if (isLuckCategory(bottomEval.category)) {
    hands.push({ row: 'bottom', eval: bottomEval, suit: bottom[0]!.suit });
  }

  return hands;
}

/**
 * Compares two qualifying Luck hands using poker hand rankings.
 * Returns 1 if a > b, -1 if a < b, 0 if tied.
 * Royal Flush ties are broken by suit hierarchy (S > H > D > C).
 */
export function compareLuckHands(a: LuckHand, b: LuckHand): number {
  const cmp = compareEvaluatedHands(a.eval, b.eval);
  if (cmp !== 0) return cmp;
  if (a.eval.category === 'ROYAL_FLUSH' && b.eval.category === 'ROYAL_FLUSH') {
    const sa = SUIT_RANK[a.suit];
    const sb = SUIT_RANK[b.suit];
    if (sa !== sb) return sa > sb ? 1 : -1;
  }
  return 0;
}

/** Returns the strongest qualifying Luck hand across Middle and Bottom, or null if none. */
export function getBestLuckHand(
  middle: Card[],
  bottom: Card[],
  rules: HouseRules
): LuckHand | null {
  const hands = getLuckHands(middle, bottom, rules);
  if (hands.length === 0) return null;
  return hands.reduce((best, curr) =>
    compareLuckHands(curr, best) > 0 ? curr : best
  );
}

/** Computes which rows hold qualifying Luck hands per HouseRules (no luck points). */
export function calculateHandLuck(
  _top: Card[],
  middle: Card[],
  bottom: Card[],
  rules: HouseRules
): LuckBreakdown {
  const hands = getLuckHands(middle, bottom, rules);
  if (hands.length === 0) {
    return { hasLuck: false, middle: false, bottom: false, details: [] };
  }

  const hasMiddle = hands.some((h) => h.row === 'middle');
  const hasBottom = hands.some((h) => h.row === 'bottom');
  const details = hands.map((h) =>
    h.row === 'middle' ? `Middle ${h.eval.label}` : `Bottom ${h.eval.label}`
  );

  return {
    hasLuck: true,
    middle: hasMiddle,
    bottom: hasBottom,
    details,
  };
}
