import { describe, it, expect } from 'vitest';
import { isRowRevealed } from '../../src/client/tv/TvShowdown.js';

describe('TvShowdown isRowRevealed', () => {
  it('reveals top, middle, and bottom progressively in normal mode', () => {
    expect(isRowRevealed('TOP', 'top')).toBe(true);
    expect(isRowRevealed('TOP', 'middle')).toBe(false);
    expect(isRowRevealed('TOP', 'bottom')).toBe(false);

    expect(isRowRevealed('MIDDLE', 'top')).toBe(true);
    expect(isRowRevealed('MIDDLE', 'middle')).toBe(true);
    expect(isRowRevealed('MIDDLE', 'bottom')).toBe(false);

    expect(isRowRevealed('BOTTOM', 'top')).toBe(true);
    expect(isRowRevealed('BOTTOM', 'middle')).toBe(true);
    expect(isRowRevealed('BOTTOM', 'bottom')).toBe(true);

    expect(isRowRevealed('SUMMARY', 'top')).toBe(true);
    expect(isRowRevealed('SUMMARY', 'middle')).toBe(true);
    expect(isRowRevealed('SUMMARY', 'bottom')).toBe(true);
  });

  it('reveals all three rows immediately when debugOpenHands is true', () => {
    expect(isRowRevealed('TOP', 'top', true)).toBe(true);
    expect(isRowRevealed('TOP', 'middle', true)).toBe(true);
    expect(isRowRevealed('TOP', 'bottom', true)).toBe(true);

    expect(isRowRevealed('MIDDLE', 'bottom', true)).toBe(true);
  });
});
