import { describe, expect, it } from 'vitest';
import { createDeck, dealHands, shuffleDeck } from '../../src/engine/deck.js';

describe('deck', () => {
  it('createDeck returns 52 unique cards', () => {
    const deck = createDeck();
    expect(deck).toHaveLength(52);
    const ids = new Set(deck.map((c) => c.id));
    expect(ids.size).toBe(52);
  });

  it('shuffleDeck is deterministic with injectable rng and does not mutate input', () => {
    const deck = createDeck();
    const copy = [...deck];
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const shuffled1 = shuffleDeck(deck, rng);
    expect(deck).toEqual(copy);
    expect(shuffled1).toHaveLength(52);
    expect(new Set(shuffled1.map((c) => c.id)).size).toBe(52);

    seed = 42;
    const shuffled2 = shuffleDeck(deck, rng);
    expect(shuffled1).toEqual(shuffled2);
  });

  it('dealHands returns 4 hands of 13 distinct cards covering all 52 cards', () => {
    const hands = dealHands();
    expect(hands).toHaveLength(4);
    const allIds = new Set<string>();
    for (const hand of hands) {
      expect(hand).toHaveLength(13);
      for (const card of hand) {
        allIds.add(card.id);
      }
    }
    expect(allIds.size).toBe(52);
  });
});
