import type { Card, HouseRules, LuckBreakdown } from '../shared/types.js';
import { evaluate5CardHand } from './handEvaluator.js';

/** Computes Top, Middle, and Bottom Luck bonus points per HouseRules. */
export function calculateHandLuck(
  _top: Card[],
  middle: Card[],
  bottom: Card[],
  rules: HouseRules
): LuckBreakdown {
  if (!rules.luckEnabled) {
    return { top: 0, middle: 0, bottom: 0, total: 0, details: [] };
  }

  const middleEval = evaluate5CardHand(middle);
  const bottomEval = evaluate5CardHand(bottom);

  const topPts = 0;
  let middlePts = 0;
  let bottomPts = 0;
  const details: string[] = [];

  if (middleEval.category === 'ROYAL_FLUSH') {
    middlePts = 20;
    details.push(`Middle Royal Flush (+20)`);
  } else if (middleEval.category === 'STRAIGHT_FLUSH') {
    middlePts = 10;
    details.push(`Middle Straight Flush (+10)`);
  } else if (middleEval.category === 'FOUR_OF_A_KIND') {
    middlePts = 8;
    details.push(`Middle Four of a Kind (+8)`);
  } else if (middleEval.category === 'FULL_HOUSE') {
    middlePts = 2;
    details.push(`Middle Full House (+2)`);
  }

  if (bottomEval.category === 'ROYAL_FLUSH') {
    bottomPts = 10;
    details.push(`Bottom Royal Flush (+10)`);
  } else if (bottomEval.category === 'STRAIGHT_FLUSH') {
    bottomPts = 5;
    details.push(`Bottom Straight Flush (+5)`);
  } else if (bottomEval.category === 'FOUR_OF_A_KIND') {
    bottomPts = 4;
    details.push(`Bottom Four of a Kind (+4)`);
  }

  return {
    top: topPts,
    middle: middlePts,
    bottom: bottomPts,
    total: topPts + middlePts + bottomPts,
    details,
  };
}
