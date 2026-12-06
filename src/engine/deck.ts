import type { Card, Rank, Suit } from '../shared/types.js';

const SUITS: readonly Suit[] = ['S', 'H', 'C', 'D'];
const RANKS: readonly Rank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

/** Creates a standard 52-card deck. */
export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({
        id: `${rank}${suit}`,
        rank,
        suit,
      });
    }
  }
  return deck;
}

/** Returns a new shuffled copy of the deck using Fisher-Yates. */
export function shuffleDeck(deck: Card[], rng: () => number = Math.random): Card[] {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

/** Deals 4 hands of 13 cards from a freshly shuffled 52-card deck. */
export function dealHands(rng: () => number = Math.random): [Card[], Card[], Card[], Card[]] {
  const deck = shuffleDeck(createDeck(), rng);
  return [
    deck.slice(0, 13),
    deck.slice(13, 26),
    deck.slice(26, 39),
    deck.slice(39, 52),
  ];
}
