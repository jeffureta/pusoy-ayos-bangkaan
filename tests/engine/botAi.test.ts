import { describe, expect, it } from 'vitest';
import { chooseBotAction } from '../../src/engine/botAi.js';
import { dealHands } from '../../src/engine/deck.js';
import { validateAyos } from '../../src/engine/handEvaluator.js';
import { DEFAULT_HOUSE_RULES } from '../../src/shared/constants.js';
import type { Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

describe('botAi', () => {
  it('arranges a 13-card Dragon hand normally instead of declaring a natural', () => {
    const dragon: Card[] = [
      c(2, 'S'), c(3, 'H'), c(4, 'D'), c(5, 'C'), c(6, 'S'),
      c(7, 'H'), c(8, 'D'), c(9, 'C'), c(10, 'S'), c(11, 'H'),
      c(12, 'D'), c(13, 'C'), c(14, 'S'),
    ];
    const res = chooseBotAction(dragon, DEFAULT_HOUSE_RULES, false);
    expect(res.action).toBe('LOCK_AYOS');
    expect(res.ayos).toBeDefined();
  });

  it('never produces a fouled hand or drops/duplicates a card across 100 random dealt hands', () => {
    let seed = 12345;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < 25; i++) {
      const hands = dealHands(rng);
      for (const hand of hands) {
        const res = chooseBotAction(hand, DEFAULT_HOUSE_RULES, true);
        if (res.action === 'LOCK_AYOS') {
          expect(res.ayos).toBeDefined();
          const ayos = res.ayos!;
          const validation = validateAyos(ayos, DEFAULT_HOUSE_RULES);
          expect(validation.isFoul).toBe(false);
          expect(validation.valid).toBe(true);

          const origIds = new Set(hand.map((x) => x.id));
          const ayosIds = new Set([
            ...ayos.top.map((x) => x.id),
            ...ayos.middle.map((x) => x.id),
            ...ayos.bottom.map((x) => x.id),
          ]);
          expect(ayosIds.size).toBe(13);
          for (const id of origIds) {
            expect(ayosIds.has(id)).toBe(true);
          }
        }
      }
    }
  });
});
