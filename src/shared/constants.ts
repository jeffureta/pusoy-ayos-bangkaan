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

export const BET_MIN = 5;
export const BET_MAX = 100;
export const BET_STEP = 5;
export const DEFAULT_BET = 20;

export const BET_OPTIONS: readonly number[] = Array.from(
  { length: (BET_MAX - BET_MIN) / BET_STEP + 1 },
  (_, i) => BET_MIN + i * BET_STEP
);

export const HOUSE_RULES_PRESETS: Record<HouseRulesPreset, HouseRules> = {
  classic_bangkaan: {
    preset: 'classic_bangkaan',
    allowSurrender: true,
    luckEnabled: true,
    pusoyEnabled: true,
    timerSeconds: 90,
    betAmount: DEFAULT_BET,
  },
  base_rules: {
    preset: 'base_rules',
    allowSurrender: false,
    luckEnabled: false,
    pusoyEnabled: false,
    timerSeconds: 0,
    betAmount: DEFAULT_BET,
  },
};

export const DEFAULT_HOUSE_RULES: HouseRules = HOUSE_RULES_PRESETS.classic_bangkaan;

export const CASH_IN_DENOMINATIONS = [50, 100, 200, 500, 1000] as const;
export type CashInDenomination = (typeof CASH_IN_DENOMINATIONS)[number];

export const MANANAYA_MAX_LOSS_MULTIPLIER = 2;
export const BANGKA_MAX_LOSS_MULTIPLIER = 6;
