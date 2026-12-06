import type {
  Ayos,
  AyosValidation,
  Card,
  EvaluatedHand,
  HouseRules,
  MatchupResult,
  NaturalDetection,
  RoundResult,
  RoyaltyBreakdown,
  SeatIndex,
} from '../shared/types.js';

export function createDeck(): Card[] {
  throw new Error('Not implemented');
}

export function shuffleDeck(_deck: Card[], _rng?: () => number): Card[] {
  throw new Error('Not implemented');
}

export function dealHands(_rng?: () => number): [Card[], Card[], Card[], Card[]] {
  throw new Error('Not implemented');
}

export function evaluate3CardHand(_cards: Card[]): EvaluatedHand {
  throw new Error('Not implemented');
}

export function evaluate5CardHand(_cards: Card[]): EvaluatedHand {
  throw new Error('Not implemented');
}

export function compareEvaluatedHands(_a: EvaluatedHand, _b: EvaluatedHand): number {
  throw new Error('Not implemented');
}

export function validateAyos(_ayos: Ayos, _rules: HouseRules): AyosValidation {
  throw new Error('Not implemented');
}

export function detectNatural(_cards: Card[], _rules: HouseRules): NaturalDetection {
  throw new Error('Not implemented');
}

export function calculateHandRoyalties(
  _front: Card[],
  _middle: Card[],
  _back: Card[],
  _rules: HouseRules
): RoyaltyBreakdown {
  throw new Error('Not implemented');
}

export function scoreMatchup(_params: {
  mananayaSeat: SeatIndex;
  bangkaSeat: SeatIndex;
  mananayaAyos: Ayos | null;
  bangkaAyos: Ayos | null;
  mananayaNatural: NaturalDetection | null;
  bangkaNatural: NaturalDetection | null;
  surrendered: boolean;
  taya: number;
  rules: HouseRules;
}): MatchupResult {
  throw new Error('Not implemented');
}

export function scoreRound(_params: {
  roundNumber: number;
  bangkaSeat: SeatIndex;
  seats: Array<{
    seatIndex: SeatIndex;
    ayos: Ayos | null;
    natural: NaturalDetection | null;
    surrendered: boolean;
    taya: number;
  }>;
  rules: HouseRules;
}): RoundResult {
  throw new Error('Not implemented');
}

export function chooseBotAction(
  _cards: Card[],
  _rules: HouseRules,
  _isBangka: boolean
): {
  action: 'LOCK_AYOS' | 'SURRENDER' | 'DECLARE_NATURAL';
  ayos?: Ayos;
  taya: number;
} {
  throw new Error('Not implemented');
}
