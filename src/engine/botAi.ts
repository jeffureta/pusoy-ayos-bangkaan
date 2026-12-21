import type { Ayos, Card, HouseRules } from '../shared/types.js';
import {
  compareEvaluatedHands,
  evaluate3CardHand,
  evaluate5CardHand,
} from './handEvaluator.js';
import { detectNatural } from './naturals.js';
import { calculateHandLuck } from './luck.js';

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

  // Evaluate all C(13, 5) = 1287 possible Bottom hands and pick top 25 candidates.
  const bottomCandidates = combinations(cards, 5)
    .map((bottom) => ({ bottom, eval: evaluate5CardHand(bottom) }))
    .sort((a, b) => compareEvaluatedHands(b.eval, a.eval))
    .slice(0, 25);

  let bestAyos: Ayos | null = null;
  let bestScore = -Infinity;
  let bestBottomCategory = 0;

  for (const { bottom, eval: bottomEval } of bottomCandidates) {
    const bottomIds = new Set(bottom.map((c) => c.id));
    const remaining = cards.filter((c) => !bottomIds.has(c.id));
    const middleCandidates = combinations(remaining, 5);

    for (const middle of middleCandidates) {
      const middleIds = new Set(middle.map((c) => c.id));
      const top = remaining.filter((c) => !middleIds.has(c.id));

      const middleEval = evaluate5CardHand(middle);
      if (compareEvaluatedHands(bottomEval, middleEval) < 0) continue;

      const topEval = evaluate3CardHand(top);
      if (compareEvaluatedHands(middleEval, topEval) < 0) continue;

      const luck = calculateHandLuck(top, middle, bottom, rules);
      const score =
        bottomEval.categoryRank * 100 +
        middleEval.categoryRank * 80 +
        topEval.categoryRank * 60 +
        luck.total * 50 +
        (bottomEval.tiebreakers[0] ?? 0) +
        (middleEval.tiebreakers[0] ?? 0) +
        (topEval.tiebreakers[0] ?? 0);

      if (score > bestScore) {
        bestScore = score;
        bestAyos = { top, middle, bottom };
        bestBottomCategory = bottomEval.categoryRank;
      }
    }
  }

  if (!bestAyos) {
    // Fallback: sort descending by rank so Bottom >= Middle >= Top
    const sorted = [...cards].sort((a, b) => b.rank - a.rank);
    bestAyos = {
      bottom: sorted.slice(0, 5),
      middle: sorted.slice(5, 10),
      top: sorted.slice(10, 13),
    };
  }

  if (!isBangka && rules.allowSurrender && bestBottomCategory === 0) {
    return { action: 'SURRENDER', taya: 1 };
  }

  return {
    action: 'LOCK_AYOS',
    ayos: bestAyos,
    taya: bestBottomCategory >= 3 ? 2 : 1,
  };
}
