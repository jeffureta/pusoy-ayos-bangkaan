import type { HouseRules, HouseRulesPreset, Rank, Suit } from './types.js';

export const SUIT_SYMBOLS: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  C: '♣',
  D: '♦',
};

export const RANK_LABELS: Record<Rank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export const TAYA_MULTIPLIERS: readonly number[] = [1, 2, 3, 5];

export const HOUSE_RULES_PRESETS: Record<HouseRulesPreset, HouseRules> = {
  full_filipino: {
    preset: 'full_filipino',
    allowSurrender: true,
    naturalsEnabled: true,
    royaltiesEnabled: true,
    scoopBonusPoints: 3,
    scoopMultiplier: 1,
    timerSeconds: 90,
    baseStake: 1,
  },
  classic_bangkaan: {
    preset: 'classic_bangkaan',
    allowSurrender: true,
    naturalsEnabled: false,
    royaltiesEnabled: true,
    scoopBonusPoints: 3,
    scoopMultiplier: 1,
    timerSeconds: 90,
    baseStake: 1,
  },
  base_rules: {
    preset: 'base_rules',
    allowSurrender: false,
    naturalsEnabled: false,
    royaltiesEnabled: false,
    scoopBonusPoints: 0,
    scoopMultiplier: 1,
    timerSeconds: 0,
    baseStake: 1,
  },
};

export const DEFAULT_HOUSE_RULES: HouseRules = HOUSE_RULES_PRESETS.full_filipino;
