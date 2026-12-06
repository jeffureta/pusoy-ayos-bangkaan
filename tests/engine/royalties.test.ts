import { describe, expect, it } from 'vitest';
import { calculateHandRoyalties } from '../../src/engine/royalties.js';
import { DEFAULT_HOUSE_RULES, HOUSE_RULES_PRESETS } from '../../src/shared/constants.js';
import type { Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

describe('royalties', () => {
  it('returns 0 for all rows when royaltiesEnabled is false', () => {
    const res = calculateHandRoyalties(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')],
      [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(4, 'C'), c(4, 'S')],
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
      HOUSE_RULES_PRESETS.base_rules
    );
    expect(res).toEqual({
      front: 0,
      middle: 0,
      back: 0,
      total: 0,
      details: [],
    });
  });

  it('computes front, middle, and back royalties when enabled', () => {
    const res = calculateHandRoyalties(
      [c(14, 'S'), c(14, 'H'), c(14, 'D')], // Front Trips (+3)
      [c(8, 'S'), c(8, 'H'), c(8, 'D'), c(4, 'C'), c(4, 'S')], // Middle Full House (+2)
      [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')], // Back Royal Flush (+10)
      DEFAULT_HOUSE_RULES
    );
    expect(res.front).toBe(3);
    expect(res.middle).toBe(2);
    expect(res.back).toBe(10);
    expect(res.total).toBe(15);
    expect(res.details).toHaveLength(3);
  });
});
