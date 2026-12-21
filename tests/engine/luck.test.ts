import { describe, expect, it } from 'vitest';
import {
  calculateHandLuck,
  compareLuckHands,
  getBestLuckHand,
} from '../../src/engine/luck.js';
import { DEFAULT_HOUSE_RULES, HOUSE_RULES_PRESETS } from '../../src/shared/constants.js';
import type { Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

describe('luck', () => {
  it('returns no luck when luckEnabled is false', () => {
    const res = calculateHandLuck(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')],
      [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(8, 'C'), c(4, 'S')],
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
      HOUSE_RULES_PRESETS.base_rules
    );
    expect(res).toEqual({
      hasLuck: false,
      middle: false,
      bottom: false,
      details: [],
    });
  });

  it('does not treat Full House or Three of a Kind on Top as Luck', () => {
    const res = calculateHandLuck(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')], // Top Trips (not Luck)
      [c(6, 'S'), c(6, 'H'), c(2, 'C'), c(2, 'S'), c(2, 'H')], // Middle Full House (not Luck)
      [c(8, 'S'), c(8, 'D'), c(12, 'C'), c(12, 'H'), c(8, 'H')], // Bottom Full House (not Luck)
      DEFAULT_HOUSE_RULES
    );
    expect(res).toEqual({
      hasLuck: false,
      middle: false,
      bottom: false,
      details: [],
    });
  });

  it('detects Four of a Kind, Straight Flush, and Royal Flush in middle and bottom', () => {
    const res = calculateHandLuck(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')],
      [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(8, 'C'), c(4, 'S')], // Middle Four of a Kind
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')], // Bottom Royal Flush
      DEFAULT_HOUSE_RULES
    );
    expect(res.hasLuck).toBe(true);
    expect(res.middle).toBe(true);
    expect(res.bottom).toBe(true);
    expect(res.details).toEqual([
      'Middle Four of a Kind, 8s',
      'Bottom Royal Flush',
    ]);
  });

  it('compares Luck hands by poker rank and breaks Royal Flush ties by suit (S > H > D > C)', () => {
    const fourKinds = getBestLuckHand(
      [c(9, 'S'), c(9, 'H'), c(9, 'D'), c(9, 'C'), c(4, 'S')],
      [c(10, 'C'), c(10, 'D'), c(5, 'H'), c(5, 'S'), c(2, 'C')],
      DEFAULT_HOUSE_RULES
    )!;
    const straightFlush = getBestLuckHand(
      [c(9, 'S'), c(8, 'H'), c(7, 'D'), c(4, 'C'), c(2, 'S')],
      [c(9, 'H'), c(8, 'H'), c(7, 'H'), c(6, 'H'), c(5, 'H')],
      DEFAULT_HOUSE_RULES
    )!;
    const rfClubs = getBestLuckHand(
      [c(9, 'S'), c(8, 'H'), c(7, 'D'), c(4, 'C'), c(2, 'S')],
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
      DEFAULT_HOUSE_RULES
    )!;
    const rfSpades = getBestLuckHand(
      [c(9, 'S'), c(8, 'H'), c(7, 'D'), c(4, 'C'), c(2, 'S')],
      [c(14, 'S'), c(13, 'S'), c(12, 'S'), c(11, 'S'), c(10, 'S')],
      DEFAULT_HOUSE_RULES
    )!;

    expect(compareLuckHands(straightFlush, fourKinds)).toBe(1);
    expect(compareLuckHands(rfClubs, straightFlush)).toBe(1);
    expect(compareLuckHands(rfSpades, rfClubs)).toBe(1);
    expect(compareLuckHands(rfClubs, rfSpades)).toBe(-1);
  });
});
