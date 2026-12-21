import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type {
  MatchupResult,
  PublicSeatView,
  ShowdownStage,
  TvViewState,
} from '../../src/shared/types.js';
import {
  TvShowdown,
  isRowRevealed,
  isSeatPusoyLoser,
  isSeatPusoyWinner,
  getSeatPusoyStatus,
} from '../../src/client/tv/TvShowdown.js';

function makeSeat(overrides: Partial<PublicSeatView> & { seatIndex: PublicSeatView['seatIndex'] }): PublicSeatView {
  return {
    occupied: true,
    playerId: `p-${overrides.seatIndex}`,
    name: `Player ${overrides.seatIndex}`,
    isBot: true,
    isConnected: true,
    isBangka: overrides.seatIndex === 0,
    chips: 0,
    taya: 20,
    roundStatus: 'LOCKED',
    ...overrides,
  };
}

function makeMatchup(
  mananayaSeat: MatchupResult['mananayaSeat'],
  pusoyWinner: MatchupResult['pusoyWinner'],
  pusoyReason: MatchupResult['pusoyReason'] = pusoyWinner ? 'SWEEP' : null
): MatchupResult {
  return {
    mananayaSeat,
    bangkaSeat: 0,
    taya: 20,
    surrendered: false,
    mananayaFoul: pusoyReason === 'FOUL' && pusoyWinner === 'BANGKA',
    bangkaFoul: pusoyReason === 'FOUL' && pusoyWinner === 'MANANAYA',
    rows: [],
    pusoyWinner,
    pusoyReason,
    luckDiff: 0,
    netMananayaPoints: pusoyWinner === 'MANANAYA' ? 40 : pusoyWinner === 'BANGKA' ? -40 : 0,
    netBangkaPoints: pusoyWinner === 'MANANAYA' ? -40 : pusoyWinner === 'BANGKA' ? 40 : 0,
  };
}

function makeTvState(
  stage: ShowdownStage,
  matchups: MatchupResult[]
): TvViewState {
  return {
    roomCode: 'TEST',
    joinUrl: 'http://localhost:3000',
    qrDataUrl: '',
    phase: stage === 'SUMMARY' ? 'ROUND_SUMMARY' : 'SHOWDOWN',
    showdownStage: stage,
    roundNumber: 1,
    bangkaSeat: 0,
    rules: {
      preset: 'classic_bangkaan',
      allowSurrender: true,
      luckEnabled: true,
      pusoyEnabled: true,
      timerSeconds: 0,
      betAmount: 20,
    },
    timerRemaining: null,
    seats: [
      makeSeat({ seatIndex: 0, name: 'Bangka', isBangka: true }),
      makeSeat({ seatIndex: 1, name: 'Mananaya 1', isBangka: false }),
      makeSeat({ seatIndex: 2, name: 'Mananaya 2', isBangka: false }),
      makeSeat({ seatIndex: 3, name: 'Mananaya 3', isBangka: false }),
    ],
    roundResult: {
      roundNumber: 1,
      bangkaSeat: 0,
      matchups,
      seatDeltas: { 0: 0, 1: 0, 2: 0, 3: 0 },
    },
    debugOpenHands: false,
  };
}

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

describe('TvShowdown isSeatPusoyLoser', () => {
  it('returns false before SUMMARY stage even if roundResult has Pusoy matchups', () => {
    const matchups = [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'FOUL'),
    ];
    for (const stage of ['TOP', 'MIDDLE', 'BOTTOM'] as ShowdownStage[]) {
      const state = makeTvState(stage, matchups);
      expect(isSeatPusoyLoser(state.seats[0], state)).toBe(false);
      expect(isSeatPusoyLoser(state.seats[1], state)).toBe(false);
      expect(isSeatPusoyLoser(state.seats[2], state)).toBe(false);
    }
  });

  it('identifies Mananaya seats that lost via SWEEP, FOUL, or LUCK on SUMMARY', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, 'BANGKA', 'LUCK'),
    ]);
    expect(isSeatPusoyLoser(state.seats[1], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[2], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[3], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[0], state)).toBe(false);
  });

  it('returns false for Mananaya seats that won via Pusoy or had no Pusoy', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'MANANAYA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, 'BANGKA', 'SWEEP'),
    ]);
    expect(isSeatPusoyLoser(state.seats[1], state)).toBe(false);
    expect(isSeatPusoyLoser(state.seats[2], state)).toBe(false);
    expect(isSeatPusoyLoser(state.seats[3], state)).toBe(true);
  });

  it('identifies Bangka seat when at least one Mananaya won via Pusoy on SUMMARY', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'MANANAYA', 'LUCK'),
      makeMatchup(2, 'BANGKA', 'SWEEP'),
      makeMatchup(3, null),
    ]);
    // With default seatDeltas[0] === 0 (not positive), mixed Bangka resolves to loss
    expect(isSeatPusoyLoser(state.seats[0], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[1], state)).toBe(false);
    expect(isSeatPusoyLoser(state.seats[2], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[3], state)).toBe(false);
  });
});

describe('TvShowdown getSeatPusoyStatus & isSeatPusoyWinner', () => {
  it('returns null / false before SUMMARY stage', () => {
    const matchups = [
      makeMatchup(1, 'MANANAYA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
    ];
    for (const stage of ['TOP', 'MIDDLE', 'BOTTOM'] as ShowdownStage[]) {
      const state = makeTvState(stage, matchups);
      expect(getSeatPusoyStatus(state.seats[0], state)).toBeNull();
      expect(getSeatPusoyStatus(state.seats[1], state)).toBeNull();
      expect(isSeatPusoyWinner(state.seats[0], state)).toBe(false);
      expect(isSeatPusoyWinner(state.seats[1], state)).toBe(false);
    }
  });

  it('identifies Mananaya seats that won via SWEEP, FOUL, or LUCK on SUMMARY', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'MANANAYA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'FOUL'),
      makeMatchup(3, 'MANANAYA', 'LUCK'),
    ]);
    expect(getSeatPusoyStatus(state.seats[1], state)).toBe('win');
    expect(getSeatPusoyStatus(state.seats[2], state)).toBe('win');
    expect(getSeatPusoyStatus(state.seats[3], state)).toBe('win');
    expect(isSeatPusoyWinner(state.seats[1], state)).toBe(true);
    expect(getSeatPusoyStatus(state.seats[0], state)).toBe('loss');
    expect(isSeatPusoyWinner(state.seats[0], state)).toBe(false);
  });

  it('identifies Bangka as win when Bangka only has Pusoy wins', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    expect(getSeatPusoyStatus(state.seats[0], state)).toBe('win');
    expect(isSeatPusoyWinner(state.seats[0], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[0], state)).toBe(false);
  });

  it('resolves mixed Bangka Pusoy win+loss using net roundDelta (> 0 => win, <= 0 => loss)', () => {
    const matchups = [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'SWEEP'),
      makeMatchup(3, null),
    ];

    const winState = makeTvState('SUMMARY', matchups);
    winState.roundResult!.seatDeltas[0] = 20;
    expect(getSeatPusoyStatus(winState.seats[0], winState)).toBe('win');
    expect(isSeatPusoyWinner(winState.seats[0], winState)).toBe(true);
    expect(isSeatPusoyLoser(winState.seats[0], winState)).toBe(false);

    const zeroState = makeTvState('SUMMARY', matchups);
    zeroState.roundResult!.seatDeltas[0] = 0;
    expect(getSeatPusoyStatus(zeroState.seats[0], zeroState)).toBe('loss');
    expect(isSeatPusoyLoser(zeroState.seats[0], zeroState)).toBe(true);

    const lossState = makeTvState('SUMMARY', matchups);
    lossState.roundResult!.seatDeltas[0] = -20;
    expect(getSeatPusoyStatus(lossState.seats[0], lossState)).toBe('loss');
    expect(isSeatPusoyLoser(lossState.seats[0], lossState)).toBe(true);
  });
});

describe('TvShowdown Pusoy win markup & synced CSS contract', () => {
  const noop = () => {};

  it('renders is-pusoy-winner, green floating Pusoy text, and preserves PUSOY! (WIN) badge on SUMMARY', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'MANANAYA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onNextStage: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('is-pusoy-winner');
    expect(html).toContain('tv-pusoy-float-text is-win');
    expect(html).toContain('aria-label="Won via Pusoy"');
    expect(html).toContain('PUSOY! (WIN)');
    expect(html).toContain('>Pusoy<');
  });

  it('defines green pulse, synced outward ripples, shared duration token, and reduced-motion fallback', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('--pusoy-anim-duration: 2s');
    expect(css).toContain('@keyframes pusoyPulseRed');
    expect(css).toContain('@keyframes pusoyPulseGreen');
    expect(css).toContain('@keyframes pusoyRippleRed');
    expect(css).toContain('@keyframes pusoyRippleGreen');
    expect(css).toContain('@keyframes pusoyFloatText');
    expect(css).toContain('@keyframes pusoyFloatTextGreen');
    expect(css).toContain('.tv-showdown-seat.is-pusoy-winner');
    expect(css).toContain('.tv-showdown-seat.is-pusoy-loser::after');
    expect(css).toContain('.tv-showdown-seat.is-pusoy-winner::after');
    expect(css).toContain('.tv-pusoy-float-text.is-win');
    expect(css).toContain('prefers-reduced-motion');
  });
});

describe('TvShowdown Pusoy loss markup & CSS contract', () => {
  const noop = () => {};

  it('renders is-pusoy-loser class and floating Pusoy text on SUMMARY for losing seats', () => {
    const state = makeTvState('SUMMARY', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onNextStage: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('is-pusoy-loser');
    expect(html).toContain('tv-pusoy-float-text');
    expect(html).toContain('>Pusoy<');
  });

  it('does not render is-pusoy-loser or floating Pusoy text before SUMMARY', () => {
    const state = makeTvState('BOTTOM', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'FOUL'),
      makeMatchup(3, 'BANGKA', 'LUCK'),
    ]);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onNextStage: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).not.toContain('is-pusoy-loser');
    expect(html).not.toContain('tv-pusoy-float-text');
  });

  it('defines red pulse and floating Pusoy CSS keyframes with reduced-motion fallback', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('@keyframes pusoyPulseRed');
    expect(css).toContain('@keyframes pusoyFloatText');
    expect(css).toContain('.tv-showdown-seat.is-pusoy-loser');
    expect(css).toContain('.tv-pusoy-float-text');
    expect(css).toContain('prefers-reduced-motion');
  });
});
