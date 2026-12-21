import { describe, expect, it } from 'vitest';
import { calculateHandLuck } from '../../src/engine/luck.js';
import { DEFAULT_HOUSE_RULES, HOUSE_RULES_PRESETS } from '../../src/shared/constants.js';
import type { Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

describe('luck', () => {
  it('returns 0 for all rows when luckEnabled is false', () => {
    const res = calculateHandLuck(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')],
      [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(4, 'C'), c(4, 'S')],
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
      HOUSE_RULES_PRESETS.base_rules
    );
    expect(res).toEqual({
      top: 0,
      middle: 0,
      bottom: 0,
      total: 0,
      details: [],
    });
  });

  it('does not award a Luck bonus for Three of a Kind on Top', () => {
    const res = calculateHandLuck(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')], // Top Trips (no bonus)
      [c(9, 'S'), c(8, 'H'), c(7, 'D'), c(4, 'C'), c(2, 'S')],
      [c(10, 'C'), c(10, 'D'), c(5, 'H'), c(5, 'S'), c(2, 'C')],
      DEFAULT_HOUSE_RULES
    );
    expect(res.top).toBe(0);
    expect(res.middle).toBe(0);
    expect(res.bottom).toBe(0);
    expect(res.total).toBe(0);
    expect(res.details).toEqual([]);
  });

  it('computes middle and bottom luck bonuses when enabled', () => {
    const res = calculateHandLuck(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')], // Top Trips (0 bonus)
      [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(4, 'C'), c(4, 'S')], // Middle Full House (+2)
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')], // Bottom Royal Flush (+10)
      DEFAULT_HOUSE_RULES
    );
    expect(res.top).toBe(0);
    expect(res.middle).toBe(2);
    expect(res.bottom).toBe(10);
    expect(res.total).toBe(12);
    expect(res.details).toEqual([
      'Middle Full House (+2)',
      'Bottom Royal Flush (+10)',
    ]);
  });
});
