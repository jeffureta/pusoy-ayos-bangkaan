import React from 'react';
import type {
  Card,
  MatchupResult,
  PublicSeatView,
  ShowdownStage,
  TvViewState,
} from '../../shared/types.js';
import { PlayingCard } from '../components/PlayingCard.js';

export interface TvShowdownProps {
  state: TvViewState;
  onNextStage: () => void;
  onStartRound: () => void;
  onPassBangka: () => void;
  onOpenRules: () => void;
  onResetTable: () => void;
}

const STAGES: ShowdownStage[] = ['TOP', 'MIDDLE', 'BOTTOM', 'SUMMARY'];

export function isRowRevealed(
  stage: ShowdownStage | null,
  row: 'top' | 'middle' | 'bottom',
  debugOpenHands = false
): boolean {
  if (debugOpenHands) return true;
  if (!stage) return true;
  if (stage === 'TOP') return row === 'top';
  if (stage === 'MIDDLE') return row === 'top' || row === 'middle';
  return true; // BOTTOM or SUMMARY
}

export function getSeatPusoyStatus(
  seat: PublicSeatView,
  state: TvViewState
): 'win' | 'loss' | null {
  const stage = state.showdownStage ?? (state.phase === 'ROUND_SUMMARY' ? 'SUMMARY' : 'TOP');
  const isSummary = state.phase === 'ROUND_SUMMARY' || stage === 'SUMMARY';
  if (!isSummary || !state.roundResult) return null;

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

const renderRowCards = (cards: Card[] | undefined, count: number, revealed: boolean) => {
  if (!revealed || !cards) {
    return Array.from({ length: count }).map((_, idx) => (
      <PlayingCard key={idx} faceDown size="xs" />
    ));
  }
  return cards.map((card) => <PlayingCard key={card.id} card={card} size="xs" />);
};

export const TvShowdown: React.FC<TvShowdownProps> = ({
  state,
  onNextStage,
  onStartRound,
  onPassBangka,
  onOpenRules,
  onResetTable,
}) => {
  const stage = state.showdownStage ?? (state.phase === 'ROUND_SUMMARY' ? 'SUMMARY' : 'TOP');
  const stageIdx = STAGES.indexOf(stage);
  const isSummary = state.phase === 'ROUND_SUMMARY' || stage === 'SUMMARY';

  const getMatchupForSeat = (seat: PublicSeatView): MatchupResult | undefined =>
    state.roundResult?.matchups.find((m) => m.mananayaSeat === seat.seatIndex);

  const getRowClass = (seat: PublicSeatView, row: 'top' | 'middle' | 'bottom'): string => {
    if (seat.isBangka || !isRowRevealed(stage, row, state.debugOpenHands)) return 'tv-showdown-row';
    const matchup = getMatchupForSeat(seat);
    const comp = matchup?.rows.find((r) => r.row === row);
    if (!comp || comp.winner === 'TIE') return 'tv-showdown-row';
    return comp.winner === 'MANANAYA' ? 'tv-showdown-row row-win' : 'tv-showdown-row row-lose';
  };

  return (
    <div className="tv-showdown-main">
      {/* Stage Progress Bar */}
      <div className="tv-showdown-stage-bar">
        <div className="tv-stage-steps">
          {STAGES.map((s, idx) => (
            <span
              key={s}
              className={`tv-stage-step ${
                idx === stageIdx ? 'active' : idx < stageIdx ? 'done' : ''
              }`}
            >
              {s}
            </span>
          ))}
        </div>
        <span style={{ fontWeight: 800, color: 'var(--gold)' }}>
          Round {state.roundNumber}
        </span>
      </div>

      {/* 4-Seat Reveal Grid */}
      <div className="tv-showdown-grid">
        {state.seats.map((seat) => {
          const isBangka = seat.isBangka || seat.seatIndex === state.bangkaSeat;
          const matchup = !isBangka ? getMatchupForSeat(seat) : undefined;
          const pusoyStatus = getSeatPusoyStatus(seat, state);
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
                  <span className="tv-callout tv-callout-suko">SUKÔ</span>
                )}
                {isSummary && matchup?.pusoyWinner && (
                  <span className="tv-callout tv-callout-pusoy">
                    PUSOY! ({matchup.pusoyWinner === 'MANANAYA' ? 'WIN' : 'BANGKA'})
                  </span>
                )}
              </div>

              {pusoyStatus !== null && (
                <div
                  className="tv-pusoy-float-container"
                  aria-label={pusoyStatus === 'win' ? 'Won via Pusoy' : 'Lost via Pusoy'}
                >
                  <span
                    className={`tv-pusoy-float-text ${
                      pusoyStatus === 'win' ? 'is-win' : 'is-loss'
                    }`}
                  >
                    Pusoy
                  </span>
                </div>
              )}

              {/* 3 Rows: Top, Middle, Bottom */}
              <div className="tv-showdown-rows">
                <div className={getRowClass(seat, 'top')}>
                  <span className="tv-row-label">Top (Taas)</span>
                  <div className="tv-showdown-cards">
                    {renderRowCards(
                      seat.revealedAyos?.top,
                      3,
                      isRowRevealed(stage, 'top', state.debugOpenHands)
                    )}
                  </div>
                </div>

                <div className={getRowClass(seat, 'middle')}>
                  <span className="tv-row-label">Middle (Gitna)</span>
                  <div className="tv-showdown-cards">
                    {renderRowCards(
                      seat.revealedAyos?.middle,
                      5,
                      isRowRevealed(stage, 'middle', state.debugOpenHands)
                    )}
                  </div>
                </div>

                <div className={getRowClass(seat, 'bottom')}>
                  <span className="tv-row-label">Bottom (Baba)</span>
                  <div className="tv-showdown-cards">
                    {renderRowCards(
                      seat.revealedAyos?.bottom,
                      5,
                      isRowRevealed(stage, 'bottom', state.debugOpenHands)
                    )}
                  </div>
                </div>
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
                  Total: {seat.chips >= 0 ? `+${seat.chips}` : seat.chips}
                </span>
                {isSummary && (
                  <span
                    className={`tv-delta-pill ${
                      delta >= 0 ? 'tv-delta-pos' : 'tv-delta-neg'
                    }`}
                  >
                    {delta >= 0 ? `+${delta}` : delta}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Host Controls Footer */}
      <footer className="tv-showdown-footer">
        <div style={{ fontSize: '0.95rem', color: 'var(--text-muted)', fontWeight: 600 }}>
          {isSummary
            ? 'Round complete — review scores or deal the next round.'
            : `Revealing: ${stage}`}
        </div>

        <div className="tv-showdown-actions">
          {!isSummary ? (
            <button type="button" className="tv-btn tv-btn-gold" onClick={onNextStage}>
              Next Reveal →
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
              <button type="button" className="tv-btn tv-btn-gold" onClick={onStartRound}>
                Deal Next Round
              </button>
            </>
          )}
        </div>
      </footer>
    </div>
  );
};
