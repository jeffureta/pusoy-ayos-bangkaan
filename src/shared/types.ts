export type Suit = 'S' | 'H' | 'C' | 'D';

/**
 * 2..10 = 2..10, 11 = J, 12 = Q, 13 = K, 14 = A
 */
export type Rank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
}

export type SeatIndex = 0 | 1 | 2 | 3;

export type HandCategory =
  | 'HIGH_CARD'
  | 'ONE_PAIR'
  | 'TWO_PAIR'
  | 'THREE_OF_A_KIND'
  | 'STRAIGHT'
  | 'FLUSH'
  | 'FULL_HOUSE'
  | 'FOUR_OF_A_KIND'
  | 'STRAIGHT_FLUSH'
  | 'ROYAL_FLUSH';

export interface EvaluatedHand {
  category: HandCategory;
  categoryRank: number;
  tiebreakers: number[];
  label: string;
}

export interface Ayos {
  top: Card[]; // 3 cards (Taas)
  middle: Card[]; // 5 cards (Gitna)
  bottom: Card[]; // 5 cards (Baba)
}

export interface LuckBreakdown {
  top: number;
  middle: number;
  bottom: number;
  total: number;
  details: string[];
}

export interface AyosValidation {
  valid: boolean;
  isFoul: boolean;
  reason?: string;
  topEval: EvaluatedHand;
  middleEval: EvaluatedHand;
  bottomEval: EvaluatedHand;
}

export type NaturalType =
  | 'DRAGON'
  | 'THREE_STRAIGHTS'
  | 'THREE_FLUSHES'
  | 'SIX_PAIRS';

export interface NaturalDetection {
  isNatural: boolean;
  type: NaturalType | null;
  label: string | null;
  points: number;
}

export type HouseRulesPreset =
  | 'full_filipino'
  | 'classic_bangkaan'
  | 'base_rules';

export interface HouseRules {
  preset: HouseRulesPreset;
  allowSurrender: boolean;
  naturalsEnabled: boolean;
  luckEnabled: boolean;
  scoopBonusPoints: number;
  scoopMultiplier: number;
  timerSeconds: number; // 0 = no timer
  baseStake: number;
}

export type GamePhase =
  | 'LOBBY'
  | 'ARRANGING'
  | 'SHOWDOWN'
  | 'ROUND_SUMMARY';

export type ShowdownStage =
  | 'NATURALS'
  | 'TOP'
  | 'MIDDLE'
  | 'BOTTOM'
  | 'SUMMARY';

export type PlayerRoundStatus =
  | 'WAITING'
  | 'ARRANGING'
  | 'LOCKED'
  | 'SURRENDERED'
  | 'NATURAL_DECLARED';

export interface RowComparison {
  row: 'top' | 'middle' | 'bottom';
  bangkaEval: EvaluatedHand;
  mananayaEval: EvaluatedHand;
  winner: 'BANGKA' | 'MANANAYA' | 'TIE';
  points: number;
}

export interface MatchupResult {
  mananayaSeat: SeatIndex;
  bangkaSeat: SeatIndex;
  taya: number;
  surrendered: boolean;
  mananayaFoul: boolean;
  bangkaFoul: boolean;
  mananayaNatural: NaturalDetection | null;
  bangkaNatural: NaturalDetection | null;
  rows: RowComparison[];
  scoopWinner: 'BANGKA' | 'MANANAYA' | null;
  luckDiff: number; // positive = Mananaya net gain, negative = Bangka net gain
  netMananayaPoints: number; // after taya multiplier
  netBangkaPoints: number;
}

export interface RoundResult {
  roundNumber: number;
  bangkaSeat: SeatIndex;
  matchups: MatchupResult[];
  seatDeltas: Record<SeatIndex, number>;
}

export interface PublicSeatView {
  seatIndex: SeatIndex;
  occupied: boolean;
  playerId: string | null;
  name: string;
  isBot: boolean;
  isConnected: boolean;
  isBangka: boolean;
  chips: number;
  taya: number;
  roundStatus: PlayerRoundStatus;
  revealedAyos?: Ayos;
  isFoul?: boolean;
  natural?: NaturalDetection | null;
  luck?: LuckBreakdown | null;
  roundDelta?: number;
}

export interface TvViewState {
  roomCode: string;
  joinUrl: string;
  qrDataUrl: string;
  phase: GamePhase;
  showdownStage: ShowdownStage | null;
  roundNumber: number;
  bangkaSeat: SeatIndex;
  rules: HouseRules;
  timerRemaining: number | null;
  seats: PublicSeatView[];
  roundResult: RoundResult | null;
}

export interface PhoneViewState {
  roomCode: string;
  playerId: string;
  seatIndex: SeatIndex;
  name: string;
  isBangka: boolean;
  chips: number;
  taya: number;
  phase: GamePhase;
  showdownStage: ShowdownStage | null;
  roundNumber: number;
  rules: HouseRules;
  timerRemaining: number | null;
  roundStatus: PlayerRoundStatus;
  hand: Card[];
  lockedAyos: Ayos | null;
  natural: NaturalDetection | null;
  seats: PublicSeatView[];
  roundResult: RoundResult | null;
}
