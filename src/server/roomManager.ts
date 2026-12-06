import crypto from 'node:crypto';
import {
  DEFAULT_HOUSE_RULES,
  HOUSE_RULES_PRESETS,
  TAYA_MULTIPLIERS,
} from '../shared/constants.js';
import type {
  Ayos,
  Card,
  GamePhase,
  HouseRules,
  HouseRulesPreset,
  NaturalDetection,
  PhoneViewState,
  PlayerRoundStatus,
  PublicSeatView,
  RoundResult,
  RoyaltyBreakdown,
  SeatIndex,
  ShowdownStage,
  TvViewState,
} from '../shared/types.js';
import type { AckResult, JoinAckResult } from '../shared/protocol.js';
import {
  calculateHandRoyalties,
  chooseBotAction,
  dealHands,
  detectNatural,
  scoreRound,
  validateAyos,
} from '../engine/index.js';

const BOT_NAMES = ['Bot Juan', 'Bot Maria', 'Bot Carlo', 'Bot Pedro'] as const;

interface InternalSeat {
  seatIndex: SeatIndex;
  occupied: boolean;
  playerId: string | null;
  token: string | null;
  name: string;
  isBot: boolean;
  isConnected: boolean;
  chips: number;
  taya: number;
  roundStatus: PlayerRoundStatus;
  hand: Card[];
  lockedAyos: Ayos | null;
  isFoul: boolean;
  natural: NaturalDetection | null;
  royalties: RoyaltyBreakdown | null;
  roundDelta: number;
}

export interface RoomManagerOptions {
  roomCode?: string;
  joinUrl?: string;
  qrDataUrl?: string;
  botDelayMs?: number;
  onStateChange?: () => void;
}

export class RoomManager {
  readonly roomCode: string;
  private joinUrl: string;
  private qrDataUrl: string;
  private botDelayMs: number;
  private onStateChange?: () => void;

  private phase: GamePhase = 'LOBBY';
  private showdownStage: ShowdownStage | null = null;
  private roundNumber = 0;
  private bangkaSeat: SeatIndex = 0;
  private rules: HouseRules = { ...DEFAULT_HOUSE_RULES };
  private timerRemaining: number | null = null;
  private roundResult: RoundResult | null = null;
  private deltasApplied = false;

  private seats: InternalSeat[];
  private arrangeInterval: ReturnType<typeof setInterval> | null = null;
  private botTimeouts: Array<ReturnType<typeof setTimeout>> = [];

  constructor(options: RoomManagerOptions = {}) {
    this.roomCode = (options.roomCode ?? this.generateRoomCode()).toUpperCase();
    this.joinUrl = options.joinUrl ?? `http://localhost:3000/play?room=${this.roomCode}`;
    this.qrDataUrl = options.qrDataUrl ?? '';
    this.botDelayMs = options.botDelayMs ?? 1200;
    this.onStateChange = options.onStateChange;

    this.seats = ([0, 1, 2, 3] as SeatIndex[]).map((seatIndex) => ({
      seatIndex,
      occupied: false,
      playerId: null,
      token: null,
      name: `Seat ${seatIndex + 1}`,
      isBot: false,
      isConnected: false,
      chips: 0,
      taya: 1,
      roundStatus: 'WAITING',
      hand: [],
      lockedAyos: null,
      isFoul: false,
      natural: null,
      royalties: null,
      roundDelta: 0,
    }));
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }

  setNetworkInfo(joinUrl: string, qrDataUrl: string): void {
    this.joinUrl = joinUrl;
    this.qrDataUrl = qrDataUrl;
  }

  destroy(): void {
    this.clearTimers();
  }

  private clearTimers(): void {
    if (this.arrangeInterval) {
      clearInterval(this.arrangeInterval);
      this.arrangeInterval = null;
    }
    for (const t of this.botTimeouts) {
      clearTimeout(t);
    }
    this.botTimeouts = [];
  }

  private notify(): void {
    this.onStateChange?.();
  }

  joinPlayer(name: string, existingToken?: string): JoinAckResult {
    if (existingToken) {
      const recon = this.reconnectPlayer(existingToken);
      if (recon.ok) return recon;
    }

    const trimmed = name.trim();
    if (!trimmed) {
      return { ok: false, error: 'Name is required' };
    }

    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Cannot join after game has started' };
    }

    const openSeat = this.seats.find((s) => !s.occupied);
    if (!openSeat) {
      return { ok: false, error: 'Table is full' };
    }

    const playerId = crypto.randomUUID();
    const token = crypto.randomUUID();

    openSeat.occupied = true;
    openSeat.playerId = playerId;
    openSeat.token = token;
    openSeat.name = trimmed.slice(0, 20);
    openSeat.isBot = false;
    openSeat.isConnected = true;
    openSeat.roundStatus = 'WAITING';

    this.notify();
    return { ok: true, playerId, token, seatIndex: openSeat.seatIndex };
  }

  reconnectPlayer(token: string): JoinAckResult {
    const seat = this.seats.find((s) => s.occupied && !s.isBot && s.token === token);
    if (!seat || !seat.playerId) {
      return { ok: false, error: 'Invalid or expired session token' };
    }
    seat.isConnected = true;
    this.notify();
    return {
      ok: true,
      playerId: seat.playerId,
      token: seat.token!,
      seatIndex: seat.seatIndex,
    };
  }

  disconnectPlayer(seatIndex: SeatIndex): void {
    const seat = this.seats[seatIndex];
    if (seat && seat.occupied && !seat.isBot) {
      seat.isConnected = false;
      this.notify();
    }
  }

  leavePlayer(seatIndex: SeatIndex): AckResult {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied || seat.isBot) {
      return { ok: false, error: 'No human player at seat' };
    }
    if (this.phase !== 'LOBBY') {
      seat.isConnected = false;
      this.notify();
      return { ok: true };
    }
    this.clearSeat(seat);
    this.notify();
    return { ok: true };
  }

  addBot(preferredSeat?: SeatIndex): AckResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Can only add bots in lobby' };
    }
    const target =
      preferredSeat !== undefined
        ? this.seats[preferredSeat]
        : this.seats.find((s) => !s.occupied);

    if (!target || target.occupied) {
      return { ok: false, error: 'No available seat for bot' };
    }

    const usedNames = new Set(this.seats.filter((s) => s.isBot).map((s) => s.name));
    const botName =
      BOT_NAMES.find((n) => !usedNames.has(n)) ?? `Bot ${target.seatIndex + 1}`;

    target.occupied = true;
    target.playerId = `bot-${target.seatIndex}-${crypto.randomUUID().slice(0, 8)}`;
    target.token = null;
    target.name = botName;
    target.isBot = true;
    target.isConnected = true;
    target.roundStatus = 'WAITING';

    this.notify();
    return { ok: true };
  }

  removeBot(seatIndex: SeatIndex): AckResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Can only remove bots in lobby' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied || !seat.isBot) {
      return { ok: false, error: 'No bot at that seat' };
    }
    this.clearSeat(seat);
    this.notify();
    return { ok: true };
  }

  kickSeat(seatIndex: SeatIndex): AckResult {
    if (this.phase !== 'LOBBY') {
      return { ok: false, error: 'Can only kick seats in lobby' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) {
      return { ok: false, error: 'Seat is empty' };
    }
    this.clearSeat(seat);
    this.notify();
    return { ok: true };
  }

  private clearSeat(seat: InternalSeat): void {
    seat.occupied = false;
    seat.playerId = null;
    seat.token = null;
    seat.name = `Seat ${seat.seatIndex + 1}`;
    seat.isBot = false;
    seat.isConnected = false;
    seat.taya = 1;
    seat.roundStatus = 'WAITING';
    seat.hand = [];
    seat.lockedAyos = null;
    seat.isFoul = false;
    seat.natural = null;
    seat.royalties = null;
    seat.roundDelta = 0;
  }

  setRules(payload: {
    preset?: HouseRulesPreset;
    rules?: Partial<HouseRules>;
  }): AckResult {
    if (this.phase !== 'LOBBY' && this.phase !== 'ROUND_SUMMARY') {
      return { ok: false, error: 'Cannot change rules during an active round' };
    }
    let nextRules = { ...this.rules };
    if (payload.preset && HOUSE_RULES_PRESETS[payload.preset]) {
      nextRules = { ...HOUSE_RULES_PRESETS[payload.preset] };
    }
    if (payload.rules) {
      nextRules = { ...nextRules, ...payload.rules };
    }
    this.rules = nextRules;
    this.notify();
    return { ok: true };
  }

  setTaya(seatIndex: SeatIndex, taya: number): AckResult {
    if (this.phase !== 'ARRANGING') {
      return { ok: false, error: 'Taya can only be set while arranging' };
    }
    if (seatIndex === this.bangkaSeat) {
      return { ok: false, error: 'Bangka does not set Taya' };
    }
    if (!TAYA_MULTIPLIERS.includes(taya)) {
      return { ok: false, error: 'Invalid Taya multiplier' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) {
      return { ok: false, error: 'Seat not occupied' };
    }
    seat.taya = taya;
    this.notify();
    return { ok: true };
  }

  startRound(): AckResult {
    if (this.phase !== 'LOBBY' && this.phase !== 'ROUND_SUMMARY') {
      return { ok: false, error: 'Round already in progress' };
    }
    if (this.seats.some((s) => !s.occupied)) {
      return { ok: false, error: 'All 4 seats must be occupied to start' };
    }

    this.clearTimers();
    this.roundNumber += 1;
    this.phase = 'ARRANGING';
    this.showdownStage = null;
    this.roundResult = null;
    this.deltasApplied = false;

    const hands = dealHands();
    for (let i = 0; i < 4; i++) {
      const seat = this.seats[i];
      seat.hand = hands[i];
      seat.lockedAyos = null;
      seat.isFoul = false;
      seat.royalties = null;
      seat.roundDelta = 0;
      seat.roundStatus = 'ARRANGING';
      seat.taya = seat.seatIndex === this.bangkaSeat ? 1 : seat.taya;
      const nat = detectNatural(seat.hand, this.rules);
      seat.natural = nat.isNatural ? nat : null;
    }

    if (this.rules.timerSeconds > 0) {
      this.timerRemaining = this.rules.timerSeconds;
      this.arrangeInterval = setInterval(() => {
        if (this.timerRemaining === null) return;
        this.timerRemaining -= 1;
        if (this.timerRemaining <= 0) {
          this.timerRemaining = 0;
          this.autoLockRemainingSeats();
        } else {
          this.notify();
        }
      }, 1000);
    } else {
      this.timerRemaining = null;
    }

    this.scheduleBots();
    this.notify();
    return { ok: true };
  }

  private scheduleBots(): void {
    for (const seat of this.seats) {
      if (!seat.isBot) continue;
      const delay = this.botDelayMs === 0 ? 0 : this.botDelayMs + seat.seatIndex * 250;
      const t = setTimeout(() => {
        if (this.phase !== 'ARRANGING' || seat.roundStatus !== 'ARRANGING') return;
        const action = chooseBotAction(
          seat.hand,
          this.rules,
          seat.seatIndex === this.bangkaSeat
        );
        if (seat.seatIndex !== this.bangkaSeat && TAYA_MULTIPLIERS.includes(action.taya)) {
          seat.taya = action.taya;
        }
        if (action.action === 'DECLARE_NATURAL') {
          this.declareNatural(seat.seatIndex);
        } else if (action.action === 'SURRENDER') {
          this.surrender(seat.seatIndex);
        } else if (action.ayos) {
          this.lockAyos(seat.seatIndex, action.ayos);
        }
      }, delay);
      this.botTimeouts.push(t);
    }
  }

  private autoLockRemainingSeats(): void {
    this.clearTimers();
    for (const seat of this.seats) {
      if (seat.roundStatus === 'ARRANGING') {
        const autoAyos: Ayos = {
          front: seat.hand.slice(0, 3),
          middle: seat.hand.slice(3, 8),
          back: seat.hand.slice(8, 13),
        };
        this.applyLockedAyos(seat, autoAyos);
      }
    }
    this.checkAllLocked();
    this.notify();
  }

  lockAyos(seatIndex: SeatIndex, ayos: Ayos): AckResult {
    if (this.phase !== 'ARRANGING') {
      return { ok: false, error: 'Not in arranging phase' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) {
      return { ok: false, error: 'Seat not occupied' };
    }
    if (seat.roundStatus !== 'ARRANGING') {
      return { ok: false, error: 'Seat already locked' };
    }

    if (
      !ayos ||
      ayos.front?.length !== 3 ||
      ayos.middle?.length !== 5 ||
      ayos.back?.length !== 5
    ) {
      return { ok: false, error: 'Ayos must have 3 front, 5 middle, and 5 back cards' };
    }

    const submitted = [...ayos.front, ...ayos.middle, ...ayos.back];
    const submittedIds = new Set(submitted.map((c) => c.id));
    const handIds = new Set(seat.hand.map((c) => c.id));

    if (submittedIds.size !== 13 || handIds.size !== 13) {
      return { ok: false, error: 'Duplicate cards in Ayos' };
    }
    for (const id of submittedIds) {
      if (!handIds.has(id)) {
        return { ok: false, error: 'Ayos contains cards not in dealt hand' };
      }
    }

    this.applyLockedAyos(seat, ayos);
    this.checkAllLocked();
    this.notify();
    return { ok: true };
  }

  private applyLockedAyos(seat: InternalSeat, ayos: Ayos): void {
    const validation = validateAyos(ayos, this.rules);
    seat.lockedAyos = ayos;
    seat.isFoul = validation.isFoul;
    seat.royalties = validation.isFoul
      ? { front: 0, middle: 0, back: 0, total: 0, details: [] }
      : calculateHandRoyalties(ayos.front, ayos.middle, ayos.back, this.rules);
    seat.roundStatus = 'LOCKED';
  }

  declareNatural(seatIndex: SeatIndex): AckResult {
    if (this.phase !== 'ARRANGING') {
      return { ok: false, error: 'Not in arranging phase' };
    }
    if (!this.rules.naturalsEnabled) {
      return { ok: false, error: 'Naturals are disabled' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) {
      return { ok: false, error: 'Seat not occupied' };
    }
    if (seat.roundStatus !== 'ARRANGING') {
      return { ok: false, error: 'Seat already locked' };
    }

    const nat = detectNatural(seat.hand, this.rules);
    if (!nat.isNatural) {
      return { ok: false, error: 'No natural hand detected' };
    }

    seat.natural = nat;
    seat.lockedAyos = {
      front: seat.hand.slice(0, 3),
      middle: seat.hand.slice(3, 8),
      back: seat.hand.slice(8, 13),
    };
    seat.isFoul = false;
    seat.roundStatus = 'NATURAL_DECLARED';

    this.checkAllLocked();
    this.notify();
    return { ok: true };
  }

  surrender(seatIndex: SeatIndex): AckResult {
    if (this.phase !== 'ARRANGING') {
      return { ok: false, error: 'Not in arranging phase' };
    }
    if (!this.rules.allowSurrender) {
      return { ok: false, error: 'Surrender is disabled' };
    }
    if (seatIndex === this.bangkaSeat) {
      return { ok: false, error: 'Bangka cannot surrender' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) {
      return { ok: false, error: 'Seat not occupied' };
    }
    if (seat.roundStatus !== 'ARRANGING') {
      return { ok: false, error: 'Seat already locked' };
    }

    seat.roundStatus = 'SURRENDERED';
    seat.lockedAyos = null;
    seat.isFoul = false;
    seat.natural = null;
    seat.royalties = null;

    this.checkAllLocked();
    this.notify();
    return { ok: true };
  }

  private checkAllLocked(): void {
    const allLocked = this.seats.every((s) => s.roundStatus !== 'ARRANGING');
    if (!allLocked) return;

    this.clearTimers();
    this.timerRemaining = null;

    this.roundResult = scoreRound({
      roundNumber: this.roundNumber,
      bangkaSeat: this.bangkaSeat,
      seats: this.seats.map((s) => ({
        seatIndex: s.seatIndex,
        ayos: s.lockedAyos,
        natural: s.roundStatus === 'NATURAL_DECLARED' ? s.natural : null,
        surrendered: s.roundStatus === 'SURRENDERED',
        taya: s.taya,
      })),
      rules: this.rules,
    });

    for (const s of this.seats) {
      s.roundDelta = this.roundResult.seatDeltas[s.seatIndex] ?? 0;
    }

    const hasNatural = this.seats.some((s) => s.roundStatus === 'NATURAL_DECLARED');
    this.phase = 'SHOWDOWN';
    this.showdownStage = hasNatural ? 'NATURALS' : 'FRONT';
  }

  nextShowdownStage(): AckResult {
    if (this.phase !== 'SHOWDOWN' || !this.showdownStage) {
      return { ok: false, error: 'Not in showdown phase' };
    }

    const order: ShowdownStage[] = ['NATURALS', 'FRONT', 'MIDDLE', 'BACK', 'SUMMARY'];
    const idx = order.indexOf(this.showdownStage);
    if (idx < order.length - 1) {
      this.showdownStage = order[idx + 1];
      if (this.showdownStage === 'SUMMARY') {
        this.finalizeRoundSummary();
      }
    } else {
      this.finalizeRoundSummary();
    }

    this.notify();
    return { ok: true };
  }

  private finalizeRoundSummary(): void {
    if (!this.deltasApplied && this.roundResult) {
      for (const s of this.seats) {
        s.chips += this.roundResult.seatDeltas[s.seatIndex] ?? 0;
      }
      this.deltasApplied = true;
    }
    this.phase = 'ROUND_SUMMARY';
    this.showdownStage = 'SUMMARY';
  }

  passBangka(targetSeat?: SeatIndex): AckResult {
    if (this.phase !== 'LOBBY' && this.phase !== 'ROUND_SUMMARY') {
      return { ok: false, error: 'Can only pass Bangka between rounds' };
    }
    if (targetSeat !== undefined) {
      if (!this.seats[targetSeat]?.occupied) {
        return { ok: false, error: 'Target seat is not occupied' };
      }
      this.bangkaSeat = targetSeat;
    } else {
      this.bangkaSeat = ((this.bangkaSeat + 1) % 4) as SeatIndex;
    }
    this.notify();
    return { ok: true };
  }

  resetTable(): AckResult {
    this.clearTimers();
    this.phase = 'LOBBY';
    this.showdownStage = null;
    this.roundNumber = 0;
    this.bangkaSeat = 0;
    this.timerRemaining = null;
    this.roundResult = null;
    this.deltasApplied = false;

    for (const s of this.seats) {
      s.chips = 0;
      s.taya = 1;
      s.roundStatus = 'WAITING';
      s.hand = [];
      s.lockedAyos = null;
      s.isFoul = false;
      s.natural = null;
      s.royalties = null;
      s.roundDelta = 0;
    }

    this.notify();
    return { ok: true };
  }

  private toPublicSeat(seat: InternalSeat): PublicSeatView {
    const revealCards = this.phase === 'SHOWDOWN' || this.phase === 'ROUND_SUMMARY';
    return {
      seatIndex: seat.seatIndex,
      occupied: seat.occupied,
      playerId: seat.playerId,
      name: seat.name,
      isBot: seat.isBot,
      isConnected: seat.isConnected,
      isBangka: seat.seatIndex === this.bangkaSeat,
      chips: seat.chips,
      taya: seat.taya,
      roundStatus: seat.roundStatus,
      ...(revealCards && seat.lockedAyos ? { revealedAyos: seat.lockedAyos } : {}),
      ...(revealCards ? { isFoul: seat.isFoul } : {}),
      ...(revealCards && seat.natural ? { natural: seat.natural } : {}),
      ...(revealCards && seat.royalties ? { royalties: seat.royalties } : {}),
      ...(revealCards ? { roundDelta: seat.roundDelta } : {}),
    };
  }

  getTvView(): TvViewState {
    return {
      roomCode: this.roomCode,
      joinUrl: this.joinUrl,
      qrDataUrl: this.qrDataUrl,
      phase: this.phase,
      showdownStage: this.showdownStage,
      roundNumber: this.roundNumber,
      bangkaSeat: this.bangkaSeat,
      rules: { ...this.rules },
      timerRemaining: this.timerRemaining,
      seats: this.seats.map((s) => this.toPublicSeat(s)),
      roundResult:
        this.phase === 'SHOWDOWN' || this.phase === 'ROUND_SUMMARY'
          ? this.roundResult
          : null,
    };
  }

  getPhoneView(seatIndex: SeatIndex): PhoneViewState | null {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) return null;

    return {
      roomCode: this.roomCode,
      playerId: seat.playerId!,
      seatIndex: seat.seatIndex,
      name: seat.name,
      isBangka: seat.seatIndex === this.bangkaSeat,
      chips: seat.chips,
      taya: seat.taya,
      phase: this.phase,
      showdownStage: this.showdownStage,
      roundNumber: this.roundNumber,
      rules: { ...this.rules },
      timerRemaining: this.timerRemaining,
      roundStatus: seat.roundStatus,
      hand: [...seat.hand],
      lockedAyos: seat.lockedAyos,
      natural: seat.natural,
      seats: this.seats.map((s) => this.toPublicSeat(s)),
      roundResult:
        this.phase === 'SHOWDOWN' || this.phase === 'ROUND_SUMMARY'
          ? this.roundResult
          : null,
    };
  }
}
