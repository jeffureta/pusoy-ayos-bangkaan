import { describe, expect, it } from 'vitest';
import {
  compareEvaluatedHands,
  evaluate3CardHand,
  evaluate5CardHand,
  formatConciseHandLabel,
  validateAyos,
} from '../../src/engine/handEvaluator.js';
import { DEFAULT_HOUSE_RULES } from '../../src/shared/constants.js';
import type { Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

describe('handEvaluator', () => {
  describe('evaluate3CardHand', () => {
    it('evaluates High Card, One Pair, and Three of a Kind only (no 3-card straight or flush)', () => {
      const suitedConnected = evaluate3CardHand([c(14, 'S'), c(13, 'S'), c(12, 'S')]);
      expect(suitedConnected.category).toBe('HIGH_CARD');
      expect(suitedConnected.categoryRank).toBe(0);
      expect(suitedConnected.tiebreakers).toEqual([14, 13, 12]);

      const pair = evaluate3CardHand([c(12, 'S'), c(12, 'H'), c(9, 'D')]);
      expect(pair.category).toBe('ONE_PAIR');
      expect(pair.categoryRank).toBe(1);
      expect(pair.tiebreakers).toEqual([12, 9]);

      const trips = evaluate3CardHand([c(7, 'S'), c(7, 'H'), c(7, 'C')]);
      expect(trips.category).toBe('THREE_OF_A_KIND');
      expect(trips.categoryRank).toBe(3);
      expect(trips.tiebreakers).toEqual([7]);
    });
  });

  describe('evaluate5CardHand', () => {
    it('evaluates all 5-card categories including Wheel Straight and Royal Flush', () => {
      const royal = evaluate5CardHand([c(14, 'S'), c(13, 'S'), c(12, 'S'), c(11, 'S'), c(10, 'S')]);
      expect(royal.category).toBe('ROYAL_FLUSH');
      expect(royal.categoryRank).toBe(9);

      const wheel = evaluate5CardHand([c(14, 'S'), c(2, 'H'), c(3, 'D'), c(4, 'C'), c(5, 'S')]);
      expect(wheel.category).toBe('STRAIGHT');
      expect(wheel.categoryRank).toBe(4);
      expect(wheel.tiebreakers).toEqual([5]);

      const broadway = evaluate5CardHand([c(14, 'S'), c(13, 'H'), c(12, 'D'), c(11, 'C'), c(10, 'S')]);
      expect(broadway.category).toBe('STRAIGHT');
      expect(broadway.tiebreakers).toEqual([14]);
      expect(compareEvaluatedHands(broadway, wheel)).toBe(1);

      const quads = evaluate5CardHand([c(9, 'S'), c(9, 'H'), c(9, 'D'), c(9, 'C'), c(2, 'S')]);
      expect(quads.category).toBe('FOUR_OF_A_KIND');
      expect(quads.categoryRank).toBe(7);
      expect(quads.tiebreakers).toEqual([9, 2]);

      const fullHouse = evaluate5CardHand([c(8, 'S'), c(8, 'H'), c(8, 'D'), c(4, 'C'), c(4, 'S')]);
      expect(fullHouse.category).toBe('FULL_HOUSE');
      expect(fullHouse.categoryRank).toBe(6);
      expect(fullHouse.tiebreakers).toEqual([8, 4]);

      const twoPair = evaluate5CardHand([c(13, 'S'), c(13, 'H'), c(5, 'D'), c(5, 'C'), c(14, 'S')]);
      expect(twoPair.category).toBe('TWO_PAIR');
      expect(twoPair.categoryRank).toBe(2);
      expect(twoPair.tiebreakers).toEqual([13, 5, 14]);
    });
  });

  describe('compareEvaluatedHands', () => {
    it('compares 3-card vs 5-card hands accurately with missing kickers = 0', () => {
      const fiveCardPair = evaluate5CardHand([c(12, 'S'), c(12, 'H'), c(9, 'D'), c(4, 'C'), c(2, 'S')]);
      const threeCardPair9 = evaluate3CardHand([c(12, 'D'), c(12, 'C'), c(9, 'S')]);
      expect(compareEvaluatedHands(fiveCardPair, threeCardPair9)).toBe(1);

      const fiveCardWeakKicker = evaluate5CardHand([c(12, 'S'), c(12, 'H'), c(11, 'D'), c(8, 'C'), c(2, 'S')]);
      const threeCardStrongKicker = evaluate3CardHand([c(12, 'D'), c(12, 'C'), c(13, 'S')]);
      expect(compareEvaluatedHands(threeCardStrongKicker, fiveCardWeakKicker)).toBe(1);
    });

    it('never breaks ties by suit', () => {
      const a = evaluate5CardHand([c(14, 'S'), c(13, 'S'), c(12, 'S'), c(11, 'S'), c(9, 'S')]);
      const b = evaluate5CardHand([c(14, 'D'), c(13, 'D'), c(12, 'D'), c(11, 'D'), c(9, 'D')]);
      expect(compareEvaluatedHands(a, b)).toBe(0);
    });
  });

  describe('validateAyos', () => {
    it('accepts valid Golden Rule arrangement Bottom >= Middle >= Top', () => {
      const res = validateAyos(
        {
          top: [c(10, 'H'), c(10, 'D'), c(9, 'D')],
          middle: [c(10, 'C'), c(11, 'H'), c(11, 'D'), c(4, 'C'), c(2, 'S')],
          bottom: [c(14, 'S'), c(13, 'S'), c(12, 'S'), c(11, 'S'), c(10, 'S')],
        },
        DEFAULT_HOUSE_RULES
      );
      expect(res.valid).toBe(true);
      expect(res.isFoul).toBe(false);
    });

    it('flags foul when Top > Middle or Middle > Bottom', () => {
      const foul = validateAyos(
        {
          top: [c(12, 'D'), c(12, 'C'), c(13, 'S')],
          middle: [c(12, 'S'), c(12, 'H'), c(11, 'D'), c(8, 'C'), c(2, 'S')],
          bottom: [c(14, 'H'), c(13, 'H'), c(11, 'H'), c(10, 'H'), c(9, 'H')],
        },
        DEFAULT_HOUSE_RULES
      );
      expect(foul.valid).toBe(false);
      expect(foul.isFoul).toBe(true);
      expect(foul.reason).toBeTruthy();
    });
  });

  describe('formatConciseHandLabel', () => {
    it('formats concise labels for all 3-card and 5-card hand categories', () => {
      expect(formatConciseHandLabel(evaluate3CardHand([c(13, 'S'), c(6, 'C'), c(12, 'C')]))).toBe('King High');
      expect(formatConciseHandLabel(evaluate3CardHand([c(14, 'S'), c(3, 'C'), c(2, 'C')]))).toBe('Ace High');
      expect(formatConciseHandLabel(evaluate3CardHand([c(12, 'S'), c(9, 'C'), c(6, 'H')]))).toBe('Queen High');
      expect(formatConciseHandLabel(evaluate3CardHand([c(11, 'D'), c(10, 'D'), c(7, 'H')]))).toBe('Jack High');
      expect(formatConciseHandLabel(evaluate3CardHand([c(10, 'D'), c(9, 'C'), c(6, 'H')]))).toBe('10 High');
      expect(formatConciseHandLabel(evaluate3CardHand([c(10, 'S'), c(10, 'H'), c(4, 'D')]))).toBe('Pair of 10s');
      expect(formatConciseHandLabel(evaluate3CardHand([c(7, 'S'), c(7, 'H'), c(7, 'C')]))).toBe('Three of a Kind');

      expect(formatConciseHandLabel(evaluate5CardHand([c(13, 'S'), c(13, 'H'), c(5, 'D'), c(5, 'C'), c(14, 'S')]))).toBe('Two Pair');
      expect(formatConciseHandLabel(evaluate5CardHand([c(10, 'S'), c(11, 'S'), c(12, 'S'), c(13, 'S'), c(14, 'H')]))).toBe('Straight');
      expect(formatConciseHandLabel(evaluate5CardHand([c(2, 'H'), c(5, 'H'), c(9, 'H'), c(12, 'H'), c(14, 'H')]))).toBe('Flush');
      expect(formatConciseHandLabel(evaluate5CardHand([c(8, 'S'), c(8, 'H'), c(8, 'D'), c(4, 'C'), c(4, 'S')]))).toBe('Full House');
      expect(formatConciseHandLabel(evaluate5CardHand([c(9, 'S'), c(9, 'H'), c(9, 'D'), c(9, 'C'), c(2, 'S')]))).toBe('Four of a Kind');
      expect(formatConciseHandLabel(evaluate5CardHand([c(5, 'S'), c(6, 'S'), c(7, 'S'), c(8, 'S'), c(9, 'S')]))).toBe('Straight Flush');
      expect(formatConciseHandLabel(evaluate5CardHand([c(10, 'S'), c(11, 'S'), c(12, 'S'), c(13, 'S'), c(14, 'S')]))).toBe('Royal Flush');
    });
  });
});
