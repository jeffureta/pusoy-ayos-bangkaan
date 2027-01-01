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
  hasLuck: boolean;
  middle: boolean;
  bottom: boolean;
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

export type HouseRulesPreset =
  | 'classic_bangkaan'
  | 'base_rules';

export interface RowStakes {
  top: number;
  middle: number;
  bottom: number;
}

export interface HouseRules {
  preset: HouseRulesPreset;
  allowSurrender: boolean;
  luckEnabled: boolean;
  pusoyEnabled: boolean;
  timerSeconds: number; // 0 = no timer
  betAmount: number; // 5..100, step 5, default 20
}

export type GamePhase =
  | 'LOBBY'
  | 'ARRANGING'
  | 'SHOWDOWN'
  | 'ROUND_SUMMARY';

export type ShowdownStage = 'CLOSED' | 'OPEN';

export type PlayerRoundStatus =
  | 'WAITING'
  | 'ARRANGING'
  | 'LOCKED'
  | 'SURRENDERED';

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
  rows: RowComparison[];
  pusoyWinner: 'BANGKA' | 'MANANAYA' | null;
  pusoyReason?: 'SWEEP' | 'LUCK' | 'FOUL' | null;
  netMananayaPoints: number;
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
  totalCashIn: number;
  netChips: number;
  requiredChips: number;
  shortfall: number;
  isShort: boolean;
  taya: number;
  roundStatus: PlayerRoundStatus;
  openedAyos?: Ayos;
  isFoul?: boolean;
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
  debugOpenHands: boolean;
}

export interface PhoneViewState {
  roomCode: string;
  playerId: string;
  seatIndex: SeatIndex;
  name: string;
  isBangka: boolean;
  chips: number;
  totalCashIn: number;
  netChips: number;
  requiredChips: number;
  shortfall: number;
  isShort: boolean;
  taya: number;
  phase: GamePhase;
  showdownStage: ShowdownStage | null;
  roundNumber: number;
  rules: HouseRules;
  timerRemaining: number | null;
  roundStatus: PlayerRoundStatus;
  hand: Card[];
  lockedAyos: Ayos | null;
  seats: PublicSeatView[];
  roundResult: RoundResult | null;
}
