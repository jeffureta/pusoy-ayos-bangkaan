import type { Ayos, Card, HouseRules } from '../shared/types.js';
import {
  compareEvaluatedHands,
  evaluate3CardHand,
  evaluate5CardHand,
} from './handEvaluator.js';
import { detectNatural } from './naturals.js';
import { calculateHandRoyalties } from './royalties.js';

function combinations<T>(arr: T[], k: number): T[][] {
  const result: T[][] = [];
  const current: T[] = [];

  function backtrack(start: number): void {
    if (current.length === k) {
      result.push([...current]);
      return;
    }
    for (let i = start; i <= arr.length - (k - current.length); i++) {
      current.push(arr[i]!);
      backtrack(i + 1);
      current.pop();
    }
  }

  backtrack(0);
  return result;
}

/** Chooses the best Bot action for a 13-card hand. */
export function chooseBotAction(
  cards: Card[],
  rules: HouseRules,
  isBangka: boolean
): {
  action: 'LOCK_AYOS' | 'SURRENDER' | 'DECLARE_NATURAL';
  ayos?: Ayos;
  taya: number;
} {
  const natural = detectNatural(cards, rules);
  if (natural.isNatural) {
    return { action: 'DECLARE_NATURAL', taya: 1 };
  }

  // Evaluate all C(13, 5) = 1287 possible Back hands and pick top 25 candidates.
  const backCandidates = combinations(cards, 5)
    .map((back) => ({ back, eval: evaluate5CardHand(back) }))
    .sort((a, b) => compareEvaluatedHands(b.eval, a.eval))
    .slice(0, 25);

  let bestAyos: Ayos | null = null;
  let bestScore = -Infinity;
  let bestBackCategory = 0;

  for (const { back, eval: backEval } of backCandidates) {
    const backIds = new Set(back.map((c) => c.id));
    const remaining = cards.filter((c) => !backIds.has(c.id));
    const middleCandidates = combinations(remaining, 5);

    for (const middle of middleCandidates) {
      const middleIds = new Set(middle.map((c) => c.id));
      const front = remaining.filter((c) => !middleIds.has(c.id));

      const middleEval = evaluate5CardHand(middle);
      if (compareEvaluatedHands(backEval, middleEval) < 0) continue;

      const frontEval = evaluate3CardHand(front);
      if (compareEvaluatedHands(middleEval, frontEval) < 0) continue;

      const royalties = calculateHandRoyalties(front, middle, back, rules);
      const score =
        backEval.categoryRank * 100 +
        middleEval.categoryRank * 80 +
        frontEval.categoryRank * 60 +
        royalties.total * 50 +
        (backEval.tiebreakers[0] ?? 0) +
        (middleEval.tiebreakers[0] ?? 0) +
        (frontEval.tiebreakers[0] ?? 0);

      if (score > bestScore) {
        bestScore = score;
        bestAyos = { front, middle, back };
        bestBackCategory = backEval.categoryRank;
      }
    }
  }

  if (!bestAyos) {
    // Fallback: sort descending by rank so Back >= Middle >= Front
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    bestAyos = {
      back: sorted.slice(0, 5),
      middle: sorted.slice(5, 10),
      front: sorted.slice(10, 13),
    };
  }

  if (!isBangka && rules.allowSurrender && bestBackCategory === 0) {
    return { action: 'SURRENDER', taya: 1 };
  }

  return {
    action: 'LOCK_AYOS',
    ayos: bestAyos,
    taya: bestBackCategory >= 3 ? 2 : 1,
  };
}
