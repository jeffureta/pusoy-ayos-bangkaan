import crypto from 'node:crypto';
import {
  BET_MAX,
  BET_MIN,
  BET_STEP,
  DEFAULT_HOUSE_RULES,
  HOUSE_RULES_PRESETS,
} from '../shared/constants.js';
import type {
  Ayos,
  Card,
  GamePhase,
  HouseRules,
  HouseRulesPreset,
  PhoneViewState,
  PlayerRoundStatus,
  PublicSeatView,
  RoundResult,
  LuckBreakdown,
  SeatIndex,
  ShowdownStage,
  TvViewState,
} from '../shared/types.js';
import {
  getBotAutoCashInAmount,
  getSeatCashStatus,
  isValidCashInAmount,
} from '../shared/cashIn.js';
import { canEnableDebugMode } from '../shared/debugGuardrails.js';
import type { AckResult, JoinAckResult } from '../shared/protocol.js';
import {
  calculateHandLuck,
  chooseBotAction,
  dealHands,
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
  totalCashIn: number;
  taya: number;
  roundStatus: PlayerRoundStatus;
  hand: Card[];
  lockedAyos: Ayos | null;
  isFoul: boolean;
  luck: LuckBreakdown | null;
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
  private debugOpenHands = false;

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
      totalCashIn: 0,
      taya: 1,
      roundStatus: 'WAITING',
      hand: [],
      lockedAyos: null,
      isFoul: false,
      luck: null,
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
    this.debugOpenHands = false;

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
    this.autoCashInBots();

    this.notify();
    return { ok: true };
  }

  cashIn(seatIndex: SeatIndex, amount: number): AckResult {
    if (this.phase !== 'LOBBY' && this.phase !== 'ROUND_SUMMARY') {
      return { ok: false, error: 'Can only cash in between rounds' };
    }
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) {
      return { ok: false, error: 'Seat is empty' };
    }
    if (!isValidCashInAmount(amount)) {
      return {
        ok: false,
        error: 'Cash-in amount must be 50, 100, 200, 500, or 1000',
      };
    }
    seat.chips += amount;
    seat.totalCashIn += amount;
    this.notify();
    return { ok: true };
  }

  private autoCashInBots(): void {
    for (const seat of this.seats) {
      if (!seat.occupied || !seat.isBot) continue;
      const isBangka = seat.seatIndex === this.bangkaSeat;
      let status = getSeatCashStatus(seat.chips, isBangka, this.rules.betAmount);
      while (status.isShort) {
        const amount = getBotAutoCashInAmount(status.shortfall);
        if (amount === null) break;
        seat.chips += amount;
        seat.totalCashIn += amount;
        status = getSeatCashStatus(seat.chips, isBangka, this.rules.betAmount);
      }
    }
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
    this.debugOpenHands = false;
    this.notify();
    return { ok: true };
  }

  private areAllSeatsBots(): boolean {
    return canEnableDebugMode(this.seats);
  }

  setDebugOpenHands(enabled: boolean): AckResult {
    if (enabled && !this.areAllSeatsBots()) {
      return { ok: false, error: 'Debug open hands requires 4 bots' };
    }
    this.debugOpenHands = enabled;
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
    this.debugOpenHands = false;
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
    seat.chips = 0;
    seat.totalCashIn = 0;
    seat.taya = 1;
    seat.roundStatus = 'WAITING';
    seat.hand = [];
    seat.lockedAyos = null;
    seat.isFoul = false;
    seat.luck = null;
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
      nextRules = { ...HOUSE_RULES_PRESETS[payload.preset], betAmount: this.rules.betAmount };
    }
    if (payload.rules) {
      nextRules = { ...nextRules, ...payload.rules };
    }
    if (
      typeof nextRules.betAmount !== 'number' ||
      nextRules.betAmount < BET_MIN ||
      nextRules.betAmount > BET_MAX ||
      nextRules.betAmount % BET_STEP !== 0
    ) {
      return {
        ok: false,
        error: `Bet amount must be between ${BET_MIN} and ${BET_MAX} in increments of ${BET_STEP}`,
      };
    }
    this.rules = nextRules;
    for (const seat of this.seats) {
      seat.taya = this.rules.betAmount;
    }
    this.autoCashInBots();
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
    const shortSeats = this.seats.filter((s) =>
      getSeatCashStatus(s.chips, s.seatIndex === this.bangkaSeat, this.rules.betAmount).isShort
    );
    if (shortSeats.length > 0) {
      const names = shortSeats.map((s) => s.name).join(', ');
      return {
        ok: false,
        error: `Short on chips: ${names} must cash in before dealing`,
      };
    }

    this.clearTimers();
    this.roundNumber += 1;
    this.phase = 'ARRANGING';
    this.showdownStage = null;
    this.roundResult = null;
    this.deltasApplied = false;
    this.debugOpenHands = false;

    const hands = dealHands();
    for (let i = 0; i < 4; i++) {
      const seat = this.seats[i];
      seat.hand = hands[i];
      seat.lockedAyos = null;
      seat.isFoul = false;
      seat.luck = null;
      seat.roundDelta = 0;
      seat.roundStatus = 'ARRANGING';
      seat.taya = this.rules.betAmount;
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
        seat.taya = this.rules.betAmount;
        if (action.action === 'SURRENDER') {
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
          top: seat.hand.slice(0, 3),
          middle: seat.hand.slice(3, 8),
          bottom: seat.hand.slice(8, 13),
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
      ayos.top?.length !== 3 ||
      ayos.middle?.length !== 5 ||
      ayos.bottom?.length !== 5
    ) {
      return { ok: false, error: 'Ayos must have 3 top, 5 middle, and 5 bottom cards' };
    }

    const submitted = [...ayos.top, ...ayos.middle, ...ayos.bottom];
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
    seat.luck = validation.isFoul
      ? { hasLuck: false, middle: false, bottom: false, details: [] }
      : calculateHandLuck(ayos.top, ayos.middle, ayos.bottom, this.rules);
    seat.roundStatus = 'LOCKED';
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
    seat.luck = null;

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
        surrendered: s.roundStatus === 'SURRENDERED',
        taya: s.taya,
      })),
      rules: this.rules,
    });

    for (const s of this.seats) {
      s.roundDelta = this.roundResult.seatDeltas[s.seatIndex] ?? 0;
    }

    this.phase = 'SHOWDOWN';
    this.showdownStage = 'CLOSED';
  }

  openShowdown(): AckResult {
    if (this.phase !== 'SHOWDOWN') {
      return { ok: false, error: 'Not in showdown phase' };
    }

    this.finalizeRoundSummary();
    this.notify();
    return { ok: true };
  }

  private finalizeRoundSummary(): void {
    if (!this.deltasApplied && this.roundResult) {
      for (const s of this.seats) {
        s.chips += this.roundResult.seatDeltas[s.seatIndex] ?? 0;
      }
      this.deltasApplied = true;
      this.autoCashInBots();
    }
    this.phase = 'ROUND_SUMMARY';
    this.showdownStage = 'OPEN';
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
    this.autoCashInBots();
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
    this.debugOpenHands = false;

    for (const s of this.seats) {
      s.chips = 0;
      s.totalCashIn = 0;
      s.taya = 1;
      s.roundStatus = 'WAITING';
      s.hand = [];
      s.lockedAyos = null;
      s.isFoul = false;
      s.luck = null;
      s.roundDelta = 0;
    }
    this.autoCashInBots();

    this.notify();
    return { ok: true };
  }

  private toPublicSeat(seat: InternalSeat): PublicSeatView {
    const isBangka = seat.seatIndex === this.bangkaSeat;
    const cashStatus = getSeatCashStatus(seat.chips, isBangka, this.rules.betAmount);
    const openCards =
      this.phase === 'ROUND_SUMMARY' ||
      (this.debugOpenHands &&
        this.areAllSeatsBots() &&
        (this.phase === 'ARRANGING' || this.phase === 'SHOWDOWN') &&
        seat.roundStatus === 'LOCKED');
    return {
      seatIndex: seat.seatIndex,
      occupied: seat.occupied,
      playerId: seat.playerId,
      name: seat.name,
      isBot: seat.isBot,
      isConnected: seat.isConnected,
      isBangka,
      chips: seat.chips,
      totalCashIn: seat.totalCashIn,
      netChips: seat.chips - seat.totalCashIn,
      requiredChips: cashStatus.requiredChips,
      shortfall: cashStatus.shortfall,
      isShort: cashStatus.isShort,
      taya: seat.taya,
      roundStatus: seat.roundStatus,
      ...(openCards && seat.lockedAyos ? { openedAyos: seat.lockedAyos } : {}),
      ...(openCards ? { isFoul: seat.isFoul } : {}),
      ...(openCards && seat.luck ? { luck: seat.luck } : {}),
      ...(openCards ? { roundDelta: seat.roundDelta } : {}),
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
      debugOpenHands: this.debugOpenHands,
    };
  }

  getPhoneView(seatIndex: SeatIndex): PhoneViewState | null {
    const seat = this.seats[seatIndex];
    if (!seat || !seat.occupied) return null;
    const isBangka = seat.seatIndex === this.bangkaSeat;
    const cashStatus = getSeatCashStatus(seat.chips, isBangka, this.rules.betAmount);

    return {
      roomCode: this.roomCode,
      playerId: seat.playerId!,
      seatIndex: seat.seatIndex,
      name: seat.name,
      isBangka,
      chips: seat.chips,
      totalCashIn: seat.totalCashIn,
      netChips: seat.chips - seat.totalCashIn,
      requiredChips: cashStatus.requiredChips,
      shortfall: cashStatus.shortfall,
      isShort: cashStatus.isShort,
      taya: seat.taya,
      phase: this.phase,
      showdownStage: this.showdownStage,
      roundNumber: this.roundNumber,
      rules: { ...this.rules },
      timerRemaining: this.timerRemaining,
      roundStatus: seat.roundStatus,
      hand: [...seat.hand],
      lockedAyos: seat.lockedAyos,
      seats: this.seats.map((s) => this.toPublicSeat(s)),
      roundResult:
        this.phase === 'SHOWDOWN' || this.phase === 'ROUND_SUMMARY'
          ? this.roundResult
          : null,
    };
  }
}
