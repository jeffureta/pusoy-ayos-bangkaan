import React from 'react';
import type {
  Card,
  MatchupResult,
  PublicSeatView,
  SeatIndex,
  TvViewState,
} from '../../shared/types.js';
import { CASH_IN_DENOMINATIONS } from '../../shared/constants.js';
import { PlayingCard } from '../components/PlayingCard.js';
import {
  evaluate3CardHand,
  evaluate5CardHand,
  formatConciseHandLabel,
} from '../../engine/handEvaluator.js';

export interface TvShowdownProps {
  state: TvViewState;
  onOpen: () => void;
  onStartRound: () => void;
  onPassBangka: () => void;
  onCashIn?: (seatIndex: SeatIndex, amount: number) => void;
  onOpenRules: () => void;
  onResetTable: () => void;
}

export function isCardsOpened(state: TvViewState): boolean {
  if (state.debugOpenHands) return true;
  return state.phase === 'ROUND_SUMMARY' || state.showdownStage === 'OPEN';
}

export function getSeatPusoyStatus(
  seat: PublicSeatView,
  state: TvViewState
): 'win' | 'loss' | null {
  const isOpen = state.phase === 'ROUND_SUMMARY' || state.showdownStage === 'OPEN';
  if (!isOpen || !state.roundResult) return null;

  const isBangka = seat.isBangka || seat.seatIndex === state.bangkaSeat;
  if (isBangka) {
    const hasWin = state.roundResult.matchups.some((m) => m.pusoyWinner === 'BANGKA');
    const hasLoss = state.roundResult.matchups.some((m) => m.pusoyWinner === 'MANANAYA');
    if (hasWin && hasLoss) {
      const delta = seat.roundDelta ?? state.roundResult.seatDeltas[seat.seatIndex] ?? 0;
      return delta > 0 ? 'win' : 'loss';
    }
    if (hasWin) return 'win';
    if (hasLoss) return 'loss';
    return null;
  }

  const matchup = state.roundResult.matchups.find((m) => m.mananayaSeat === seat.seatIndex);
  if (matchup?.pusoyWinner === 'MANANAYA') return 'win';
  if (matchup?.pusoyWinner === 'BANGKA') return 'loss';
  return null;
}

export function isSeatPusoyLoser(seat: PublicSeatView, state: TvViewState): boolean {
  return getSeatPusoyStatus(seat, state) === 'loss';
}

export function isSeatPusoyWinner(seat: PublicSeatView, state: TvViewState): boolean {
  return getSeatPusoyStatus(seat, state) === 'win';
}

export function isSeatLuckWinner(seat: PublicSeatView, state: TvViewState): boolean {
  if (getSeatPusoyStatus(seat, state) !== 'win' || !state.roundResult) return false;
  const isBangka = seat.isBangka || seat.seatIndex === state.bangkaSeat;
  if (isBangka) {
    return state.roundResult.matchups.some(
      (m) => m.pusoyWinner === 'BANGKA' && m.pusoyReason === 'LUCK'
    );
  }
  const matchup = state.roundResult.matchups.find((m) => m.mananayaSeat === seat.seatIndex);
  return matchup?.pusoyWinner === 'MANANAYA' && matchup.pusoyReason === 'LUCK';
}

export function isSeatLuckRow(
  seat: PublicSeatView,
  row: 'top' | 'middle' | 'bottom',
  state: TvViewState
): boolean {
  if (!isSeatLuckWinner(seat, state)) return false;
  if (row === 'top') return false;
  return Boolean(seat.luck?.[row]);
}

export function isSeatTabla(seat: PublicSeatView, state: TvViewState): boolean {
  const isOpen = state.phase === 'ROUND_SUMMARY' || state.showdownStage === 'OPEN';
  if (!isOpen || !state.roundResult) return false;
  if (getSeatPusoyStatus(seat, state) !== null) return false;

  const isBangka = seat.isBangka || seat.seatIndex === state.bangkaSeat;
  if (isBangka) {
    if (state.roundResult.matchups.length === 0) return false;
    const delta = seat.roundDelta ?? state.roundResult.seatDeltas[seat.seatIndex] ?? 0;
    return delta === 0;
  }

  if (seat.roundStatus === 'SURRENDERED') return false;
  const matchup = state.roundResult.matchups.find((m) => m.mananayaSeat === seat.seatIndex);
  if (!matchup || matchup.surrendered) return false;
  return matchup.netMananayaPoints === 0;
}

export function getBangkaPusoyWinLabel(state: TvViewState): string | null {
  if (!state.roundResult) return null;
  const pusoyedMatchups = state.roundResult.matchups.filter(
    (m) => m.pusoyWinner === 'BANGKA'
  );
  if (pusoyedMatchups.length === 0) return null;

  const mananayaSeats = state.seats.filter(
    (s) => !(s.isBangka || s.seatIndex === state.bangkaSeat)
  );
  if (mananayaSeats.length > 0 && pusoyedMatchups.length === mananayaSeats.length) {
    return 'Pusoy lahat';
  }

  const pusoyedSeatSet = new Set(pusoyedMatchups.map((m) => m.mananayaSeat));
  const names = state.seats
    .filter((s) => pusoyedSeatSet.has(s.seatIndex))
    .map((s) => s.name);

  if (names.length === 0) return null;
  if (names.length === 1) return `Pusoy si ${names[0]}`;
  return `Pusoy sina ${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function getSeatPlainWinLabel(
  seat: PublicSeatView,
  state: TvViewState
): string | null {
  const isOpen = state.phase === 'ROUND_SUMMARY' || state.showdownStage === 'OPEN';
  if (!isOpen || !state.roundResult) return null;
  if (getSeatPusoyStatus(seat, state) !== null) return null;

  const delta = seat.roundDelta ?? state.roundResult.seatDeltas[seat.seatIndex] ?? 0;
  if (delta > 0) return `Panalo ng ${delta}`;
  return null;
}

export function getSeatPlainLossLabel(
  seat: PublicSeatView,
  state: TvViewState
): string | null {
  const isOpen = state.phase === 'ROUND_SUMMARY' || state.showdownStage === 'OPEN';
  if (!isOpen || !state.roundResult) return null;
  if (getSeatPusoyStatus(seat, state) !== null) return null;
  if (seat.roundStatus === 'SURRENDERED') return null;

  const delta = seat.roundDelta ?? state.roundResult.seatDeltas[seat.seatIndex] ?? 0;
  if (delta < 0) return `Talo ng ${Math.abs(delta)}`;
  return null;
}

export function getRowHandLabel(
  seat: PublicSeatView,
  row: 'top' | 'middle' | 'bottom',
  cardsOpened: boolean
): string | null {
  if (!cardsOpened || seat.roundStatus === 'SURRENDERED' || !seat.openedAyos) {
    return null;
  }
  const cards = seat.openedAyos[row];
  if (!cards) return null;
  if (row === 'top') {
    if (cards.length !== 3) return null;
    return formatConciseHandLabel(evaluate3CardHand(cards));
  }
  if (cards.length !== 5) return null;
  return formatConciseHandLabel(evaluate5CardHand(cards));
}

const renderRowCards = (cards: Card[] | undefined, count: number, opened: boolean) => {
  if (!opened || !cards) {
    return Array.from({ length: count }).map((_, idx) => (
      <PlayingCard key={idx} faceDown size="xs" />
    ));
  }
  return cards.map((card) => <PlayingCard key={card.id} card={card} size="xs" />);
};

export const TvShowdown: React.FC<TvShowdownProps> = ({
  state,
  onOpen,
  onStartRound,
  onPassBangka,
  onCashIn,
  onOpenRules,
  onResetTable,
}) => {
  const isOpen = state.phase === 'ROUND_SUMMARY' || state.showdownStage === 'OPEN';
  const anyShort = isOpen && state.seats.some((s) => s.occupied && s.isShort);
  const cardsOpened = isCardsOpened(state);

  const getMatchupForSeat = (seat: PublicSeatView): MatchupResult | undefined =>
    state.roundResult?.matchups.find((m) => m.mananayaSeat === seat.seatIndex);

  const getRowClass = (seat: PublicSeatView, row: 'top' | 'middle' | 'bottom'): string => {
    if (seat.isBangka || !cardsOpened) return 'tv-showdown-row';
    const matchup = getMatchupForSeat(seat);
    const comp = matchup?.rows.find((r) => r.row === row);
    if (!comp || comp.winner === 'TIE') return 'tv-showdown-row';
    return comp.winner === 'MANANAYA' ? 'tv-showdown-row row-win' : 'tv-showdown-row row-lose';
  };

  return (
    <div className="tv-showdown-main">
      {/* Round Header */}
      <div className="tv-showdown-stage-bar">
        <span style={{ fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.06em', textTransform: 'uppercase', fontSize: '0.85rem' }}>
          {isOpen ? 'Showdown Open' : 'Hands Locked'}
        </span>
        <span style={{ fontWeight: 800, color: 'var(--gold)' }}>
          Round {state.roundNumber}
        </span>
      </div>

      {/* 4-Seat Showdown Grid */}
      <div className="tv-showdown-grid">
        {state.seats.map((seat) => {
          const isBangka = seat.isBangka || seat.seatIndex === state.bangkaSeat;
          const pusoyStatus = getSeatPusoyStatus(seat, state);
          const isLuckWin = isSeatLuckWinner(seat, state);
          const bangkaPusoyLabel =
            isBangka && pusoyStatus === 'win' && !isLuckWin
              ? getBangkaPusoyWinLabel(state)
              : null;
          const plainWinLabel = getSeatPlainWinLabel(seat, state);
          const plainLossLabel = getSeatPlainLossLabel(seat, state);
          const isTabla = isSeatTabla(seat, state);
          const delta = seat.roundDelta ?? state.roundResult?.seatDeltas[seat.seatIndex] ?? 0;

          return (
            <div
              key={seat.seatIndex}
              className={`tv-showdown-seat ${isBangka ? 'is-bangka' : ''} ${
                pusoyStatus === 'loss'
                  ? 'is-pusoy-loser'
                  : pusoyStatus === 'win'
                    ? 'is-pusoy-winner'
                    : ''
              }`.trim()}
            >
              <div className="tv-player-header">
                <div className="tv-seat-identity">
                  <span className="tv-player-name">{seat.name}</span>
                </div>
                {isBangka ? (
                  <span className="tv-badge tv-badge-gold">👑 Bangka</span>
                ) : (
                  <span className="tv-badge tv-badge-taya">Bet {seat.taya}</span>
                )}
              </div>

              {/* Callout Badges */}
              <div className="tv-callout-badges">
                {seat.isFoul && <span className="tv-callout tv-callout-sunog">SUNOG!</span>}
                {seat.roundStatus === 'SURRENDERED' && (
                  <span className="tv-callout tv-callout-suko">TALO NALANG</span>
                )}
              </div>

              {pusoyStatus !== null ? (
                <div
                  className="tv-pusoy-float-container"
                  aria-label={
                    pusoyStatus === 'win'
                      ? isLuckWin
                        ? 'Won via Luck'
                        : bangkaPusoyLabel ?? 'Won X2'
                      : 'Lost via Pusoy'
                  }
                >
                  <span
                    className={`tv-pusoy-float-text ${
                      pusoyStatus === 'win' ? 'is-win' : 'is-loss'
                    }${bangkaPusoyLabel ? ' is-bangka-pusoy' : ''}`}
                  >
                    {pusoyStatus === 'win'
                      ? isLuckWin
                        ? 'Luck'
                        : bangkaPusoyLabel ?? 'X2'
                      : 'Pusoy'}
                  </span>
                </div>
              ) : plainWinLabel ? (
                <div
                  key={`outcome-${state.roundNumber}-${seat.seatIndex}`}
                  className="tv-pusoy-float-container tv-outcome-reveal"
                  aria-label={plainWinLabel}
                >
                  <span className="tv-outcome-emoji" aria-hidden="true">
                    👍🏼
                  </span>
                  <span className="tv-plain-win-text tv-outcome-text is-win">
                    {plainWinLabel}
                  </span>
                </div>
              ) : plainLossLabel ? (
                <div
                  key={`outcome-${state.roundNumber}-${seat.seatIndex}`}
                  className="tv-pusoy-float-container tv-outcome-reveal"
                  aria-label={plainLossLabel}
                >
                  <span className="tv-outcome-emoji" aria-hidden="true">
                    👎🏼
                  </span>
                  <span className="tv-outcome-text is-loss">
                    {plainLossLabel}
                  </span>
                </div>
              ) : isTabla ? (
                <div className="tv-pusoy-float-container" aria-label="Tabla (Tie)">
                  <span className="tv-pusoy-float-text is-tabla" data-text="Tabla">
                    Tabla
                  </span>
                </div>
              ) : null}

              {/* 3 Rows: Top, Middle, Bottom */}
              <div className="tv-showdown-rows">
                {(['top', 'middle', 'bottom'] as const).map((row) => {
                  const rowTitle =
                    row === 'top' ? 'Top (Taas)' : row === 'middle' ? 'Middle (Gitna)' : 'Bottom (Baba)';
                  const cardCount = row === 'top' ? 3 : 5;
                  const isLuckRow = isSeatLuckRow(seat, row, state);
                  const label = getRowHandLabel(seat, row, cardsOpened);
                  return (
                    <div
                      key={row}
                      className={`${getRowClass(seat, row)}${isLuckRow ? ' row-luck-neon' : ''}`}
                    >
                      <span className="tv-row-label">{rowTitle}</span>
                      <div className="tv-showdown-cards">
                        {renderRowCards(seat.openedAyos?.[row], cardCount, cardsOpened)}
                      </div>
                      {label ? <span className="tv-row-hand-label">{label}</span> : null}
                    </div>
                  );
                })}
              </div>

              {/* Scoreboard & Delta */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  borderTop: '1px solid rgba(255,255,255,0.1)',
                  paddingTop: 6,
                }}
              >
                <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                  Balance: {seat.chips}
                  {seat.totalCashIn > 0
                    ? ` • Net: ${seat.netChips >= 0 ? `+${seat.netChips}` : seat.netChips}`
                    : ''}
                </span>
                {isOpen && (
                  <span
                    className={`tv-delta-pill ${
                      delta >= 0 ? 'tv-delta-pos' : 'tv-delta-neg'
                    }`}
                  >
                    {delta >= 0 ? `+${delta}` : delta}
                  </span>
                )}
              </div>

              {isOpen && seat.occupied && seat.isShort && (
                <div className="tv-short-alert" role="alert">
                  Short by {seat.shortfall} (need {seat.requiredChips})
                </div>
              )}

              {isOpen && seat.occupied && onCashIn && seat.isShort && (
                <div className="tv-cashin-row" aria-label={`Cash in for ${seat.name}`}>
                  {CASH_IN_DENOMINATIONS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="tv-cashin-btn"
                      onClick={() => onCashIn(seat.seatIndex, amt)}
                    >
                      +{amt}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Host Controls Footer */}
      <footer className="tv-showdown-footer">
        <div style={{ fontSize: '0.95rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          {isOpen
            ? 'Round complete — review scores or deal the next round.'
            : 'All hands ready — press Open to show cards.'}
        </div>

        <div className="tv-showdown-actions">
          {!isOpen ? (
            <button type="button" className="tv-btn tv-btn-gold" onClick={onOpen}>
              Open
            </button>
          ) : (
            <>
              <button type="button" className="tv-btn" onClick={onResetTable}>
                Back to Lobby
              </button>
              <button type="button" className="tv-btn" onClick={onOpenRules}>
                House Rules
              </button>
              <button type="button" className="tv-btn" onClick={onPassBangka}>
                Pass Bangka
              </button>
              <button
                type="button"
                className="tv-btn tv-btn-gold"
                disabled={anyShort}
                onClick={onStartRound}
              >
                {anyShort ? 'Waiting for Cash-In' : 'Deal Next Round'}
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
};
