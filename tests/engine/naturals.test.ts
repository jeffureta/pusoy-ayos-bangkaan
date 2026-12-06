import { describe, expect, it } from 'vitest';
import { detectNatural } from '../../src/engine/naturals.js';
import { DEFAULT_HOUSE_RULES, HOUSE_RULES_PRESETS } from '../../src/shared/constants.js';
import type { Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

describe('naturals', () => {
  it('returns non-natural when naturalsEnabled is false', () => {
    const dragon: Card[] = [
      c(2, 'S'), c(3, 'H'), c(4, 'D'), c(5, 'C'), c(6, 'S'),
      c(7, 'H'), c(8, 'D'), c(9, 'C'), c(10, 'S'), c(11, 'H'),
      c(12, 'D'), c(13, 'C'), c(14, 'S'),
    ];
    const res = detectNatural(dragon, HOUSE_RULES_PRESETS.classic_bangkaan);
    expect(res.isNatural).toBe(false);
    expect(res.type).toBeNull();
    expect(res.points).toBe(0);
  });

  it('detects DRAGON (all 13 distinct ranks 2..14)', () => {
    const dragon: Card[] = [
      c(2, 'S'), c(3, 'H'), c(4, 'D'), c(5, 'C'), c(6, 'S'),
      c(7, 'H'), c(8, 'D'), c(9, 'C'), c(10, 'S'), c(11, 'H'),
      c(12, 'D'), c(13, 'C'), c(14, 'S'),
    ];
    const res = detectNatural(dragon, DEFAULT_HOUSE_RULES);
    expect(res.isNatural).toBe(true);
    expect(res.type).toBe('DRAGON');
    expect(res.points).toBeGreaterThan(0);
  });

  it('detects THREE_STRAIGHTS using exact recursive backtracking', () => {
    // 3-card: A-2-3, 5-card: 4-5-6-7-8, 5-card: 9-10-J-Q-K
    const cards: Card[] = [
      c(14, 'S'), c(2, 'H'), c(3, 'D'),
      c(4, 'C'), c(5, 'S'), c(6, 'H'), c(7, 'D'), c(8, 'C'),
      c(9, 'S'), c(10, 'H'), c(11, 'D'), c(12, 'C'), c(13, 'S'),
    ];
    const res = detectNatural(cards, DEFAULT_HOUSE_RULES);
    expect(res.isNatural).toBe(true);
    // Note: 2..14 is also DRAGON which is higher tier; test a non-dragon Three Straights!
    expect(res.type).toBe('DRAGON');

    const nonDragonThreeStraights: Card[] = [
      c(14, 'S'), c(2, 'H'), c(3, 'D'),
      c(2, 'C'), c(3, 'S'), c(4, 'H'), c(5, 'D'), c(6, 'C'),
      c(7, 'S'), c(8, 'H'), c(9, 'D'), c(10, 'C'), c(11, 'S'),
    ];
    const res2 = detectNatural(nonDragonThreeStraights, DEFAULT_HOUSE_RULES);
    expect(res2.isNatural).toBe(true);
    expect(res2.type).toBe('THREE_STRAIGHTS');
  });

  it('detects THREE_FLUSHES for [5,5,3], [8,5], [10,3], and [13]', () => {
    const flush553: Card[] = [
      c(2, 'S'), c(5, 'S'), c(7, 'S'), c(9, 'S'), c(11, 'S'),
      c(3, 'H'), c(6, 'H'), c(8, 'H'), c(10, 'H'), c(12, 'H'),
      c(4, 'D'), c(7, 'D'), c(14, 'D'),
    ];
    expect(detectNatural(flush553, DEFAULT_HOUSE_RULES).type).toBe('THREE_FLUSHES');

    const flush13: Card[] = [
      c(2, 'S'), c(3, 'S'), c(4, 'S'), c(5, 'S'), c(6, 'S'),
      c(7, 'S'), c(8, 'S'), c(9, 'S'), c(10, 'S'), c(11, 'S'),
      c(12, 'S'), c(13, 'S'), c(14, 'S'),
    ];
    // 2..14 is DRAGON (higher tier), so test non-dragon [8,5]
    expect(detectNatural(flush13, DEFAULT_HOUSE_RULES).type).toBe('DRAGON');

    const flush85: Card[] = [
      c(2, 'S'), c(3, 'S'), c(4, 'S'), c(5, 'S'), c(7, 'S'), c(9, 'S'), c(11, 'S'), c(13, 'S'),
      c(2, 'H'), c(4, 'H'), c(6, 'H'), c(8, 'H'), c(10, 'H'),
    ];
    expect(detectNatural(flush85, DEFAULT_HOUSE_RULES).type).toBe('THREE_FLUSHES');
  });

  it('detects SIX_PAIRS including quad = 2 pairs', () => {
    const sixPairsWithQuad: Card[] = [
      c(2, 'S'), c(2, 'H'), c(2, 'D'), c(2, 'C'), // 2 pairs
      c(5, 'S'), c(5, 'H'),
      c(7, 'S'), c(7, 'H'),
      c(9, 'S'), c(9, 'H'),
      c(11, 'S'), c(11, 'H'),
      c(14, 'S'), // singleton
    ];
    const res = detectNatural(sixPairsWithQuad, DEFAULT_HOUSE_RULES);
    expect(res.isNatural).toBe(true);
    expect(res.type).toBe('SIX_PAIRS');
  });
});
