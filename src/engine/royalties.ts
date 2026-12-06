import type { Card, HouseRules, RoyaltyBreakdown } from '../shared/types.js';
import { evaluate3CardHand, evaluate5CardHand } from './handEvaluator.js';

/** Computes Front, Middle, and Back royalty bonus points per HouseRules. */
export function calculateHandRoyalties(
  front: Card[],
  middle: Card[],
  back: Card[],
  rules: HouseRules
): RoyaltyBreakdown {
  if (!rules.royaltiesEnabled) {
    return { front: 0, middle: 0, back: 0, total: 0, details: [] };
  }

  const frontEval = evaluate3CardHand(front);
  const middleEval = evaluate5CardHand(middle);
  const backEval = evaluate5CardHand(back);

  let frontPts = 0;
  let middlePts = 0;
  let backPts = 0;
  const details: string[] = [];

  if (frontEval.category === 'THREE_OF_A_KIND') {
    frontPts = 3;
    details.push(`Front Three of a Kind (+3)`);
  }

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

  if (backEval.category === 'ROYAL_FLUSH') {
    backPts = 10;
    details.push(`Back Royal Flush (+10)`);
  } else if (backEval.category === 'STRAIGHT_FLUSH') {
    backPts = 5;
    details.push(`Back Straight Flush (+5)`);
  } else if (backEval.category === 'FOUR_OF_A_KIND') {
    backPts = 4;
    details.push(`Back Four of a Kind (+4)`);
  }

  return {
    front: frontPts,
    middle: middlePts,
    back: backPts,
    total: frontPts + middlePts + backPts,
    details,
  };
}
