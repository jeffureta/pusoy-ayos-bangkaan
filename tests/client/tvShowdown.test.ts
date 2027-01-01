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
  isCardsOpened,
  isSeatPusoyLoser,
  isSeatPusoyWinner,
  isSeatTabla,
  getSeatPusoyStatus,
  isSeatLuckWinner,
  isSeatLuckRow,
  getRowHandLabel,
  getBangkaPusoyWinLabel,
  getSeatPlainWinLabel,
  getSeatPlainLossLabel,
} from '../../src/client/tv/TvShowdown.js';

function makeSeat(
  overrides: Partial<PublicSeatView> & { seatIndex: PublicSeatView['seatIndex'] }
): PublicSeatView {
  return {
    occupied: true,
    playerId: `p-${overrides.seatIndex}`,
    name: `Player ${overrides.seatIndex}`,
    isBot: true,
    isConnected: true,
    isBangka: overrides.seatIndex === 0,
    chips: 0,
    totalCashIn: 0,
    netChips: 0,
    requiredChips: overrides.seatIndex === 0 ? 120 : 40,
    shortfall: 0,
    isShort: false,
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
    phase: stage === 'OPEN' ? 'ROUND_SUMMARY' : 'SHOWDOWN',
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

describe('TvShowdown isCardsOpened', () => {
  it('returns false when CLOSED in normal mode and true when OPEN', () => {
    expect(isCardsOpened(makeTvState('CLOSED', []))).toBe(false);
    expect(isCardsOpened(makeTvState('OPEN', []))).toBe(true);
  });

  it('returns true when debugOpenHands is true even if CLOSED', () => {
    const state = makeTvState('CLOSED', []);
    state.debugOpenHands = true;
    expect(isCardsOpened(state)).toBe(true);
  });
});

describe('TvShowdown isSeatPusoyLoser & isSeatPusoyWinner', () => {
  it('returns false / null when CLOSED even if roundResult has Pusoy matchups', () => {
    const state = makeTvState('CLOSED', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'FOUL'),
    ]);
    expect(isSeatPusoyLoser(state.seats[0], state)).toBe(false);
    expect(isSeatPusoyLoser(state.seats[1], state)).toBe(false);
    expect(isSeatPusoyWinner(state.seats[2], state)).toBe(false);
    expect(getSeatPusoyStatus(state.seats[1], state)).toBeNull();
  });

  it('identifies Mananaya seats that lost via SWEEP, FOUL, or LUCK when OPEN', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, 'BANGKA', 'LUCK'),
    ]);
    expect(isSeatPusoyLoser(state.seats[1], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[2], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[3], state)).toBe(true);
    expect(isSeatPusoyLoser(state.seats[0], state)).toBe(false);
    expect(isSeatPusoyWinner(state.seats[0], state)).toBe(true);
  });

  it('resolves mixed Bangka Pusoy win+loss using net roundDelta (> 0 => win, <= 0 => loss)', () => {
    const matchups = [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'SWEEP'),
      makeMatchup(3, null),
    ];

    const winState = makeTvState('OPEN', matchups);
    winState.roundResult!.seatDeltas[0] = 20;
    expect(getSeatPusoyStatus(winState.seats[0], winState)).toBe('win');

    const lossState = makeTvState('OPEN', matchups);
    lossState.roundResult!.seatDeltas[0] = -20;
    expect(getSeatPusoyStatus(lossState.seats[0], lossState)).toBe('loss');
  });
});

describe('TvShowdown Open flow, X2 win text, and no golden Pusoy badge', () => {
  const noop = () => {};

  it('renders Open button and no stage bar when CLOSED', () => {
    const state = makeTvState('CLOSED', []);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Open<');
    expect(html).not.toContain('Next Reveal');
    expect(html).not.toContain('tv-stage-steps');
    expect(html).not.toContain('Deal Next Round');
  });

  it('renders is-pusoy-winner, green floating X2 text, Deal Next Round, and NO golden PUSOY! badge when OPEN', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'MANANAYA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'SWEEP'),
      makeMatchup(3, null),
    ]);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('is-pusoy-winner');
    expect(html).toContain('tv-pusoy-float-text is-win');
    expect(html).toContain('aria-label="Won X2"');
    expect(html).toContain('>X2<');
    expect(html).toContain('is-pusoy-loser');
    expect(html).toContain('>Pusoy<');
    expect(html).toContain('Deal Next Round');
    expect(html).not.toContain('PUSOY! (WIN)');
    expect(html).not.toContain('PUSOY! (BANGKA)');
    expect(html).not.toContain('tv-callout-pusoy');
  });

  it('positions floating PUSOY/X2 absolutely and centers card rows vertically in CSS', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('position: absolute;');
    expect(css).toContain('margin: auto 0;');
    expect(css).not.toContain('.tv-callout-pusoy');
    expect(css).toContain('--pusoy-anim-duration: 2s');
    expect(css).toContain('prefers-reduced-motion');
  });
});

describe('TvShowdown Luck win label & neon green snake-border highlight', () => {
  const noop = () => {};

  it('renders "Luck" with aria-label="Won via Luck" and .is-win when Bangka wins via LUCK', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'LUCK'),
      makeMatchup(2, 'BANGKA', 'LUCK'),
      makeMatchup(3, 'BANGKA', 'LUCK'),
    ]);
    state.seats[0].luck = { hasLuck: true, middle: false, bottom: true, details: ['Bottom: Straight Flush'] };
    state.seats[1].luck = { hasLuck: true, middle: false, bottom: true, details: ['Bottom: Four of a Kind'] };

    expect(isSeatLuckWinner(state.seats[0], state)).toBe(true);
    expect(isSeatLuckWinner(state.seats[1], state)).toBe(false);
    expect(isSeatLuckRow(state.seats[0], 'bottom', state)).toBe(true);
    expect(isSeatLuckRow(state.seats[0], 'middle', state)).toBe(false);
    expect(isSeatLuckRow(state.seats[0], 'top', state)).toBe(false);
    // Losing player's Luck row is NOT highlighted
    expect(isSeatLuckRow(state.seats[1], 'bottom', state)).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );

    expect(html).toContain('aria-label="Won via Luck"');
    expect(html).toContain('>Luck<');
    expect(html).not.toContain('>X2<');
    expect(html).toContain('>Pusoy<');
    expect(html).toContain('row-luck-neon');
    expect(html).not.toContain('luck-snake-edge');
  });

  it('renders "Luck" for a Mananaya winning via LUCK and highlights only their Luck row', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'MANANAYA', 'LUCK'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.seats[1].luck = { hasLuck: true, middle: true, bottom: true, details: ['Middle: 4K', 'Bottom: SF'] };
    state.roundResult!.seatDeltas = { 0: -40, 1: 40, 2: 0, 3: 0 };

    expect(isSeatLuckWinner(state.seats[1], state)).toBe(true);
    expect(isSeatLuckRow(state.seats[1], 'middle', state)).toBe(true);
    expect(isSeatLuckRow(state.seats[1], 'bottom', state)).toBe(true);
    expect(isSeatLuckRow(state.seats[1], 'top', state)).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('aria-label="Won via Luck"');
    expect(html).toContain('>Luck<');
  });

  it('keeps "X2" for SWEEP and FOUL wins', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'FOUL'),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 0, 1: -40, 2: 40, 3: 0 };

    expect(isSeatLuckWinner(state.seats[2], state)).toBe(false);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('aria-label="Won X2"');
    expect(html).toContain('>X2<');
    expect(html).not.toContain('row-luck-neon');
  });

  it('renders "Luck" for mixed Bangka win (LUCK + FOUL)', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'LUCK'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 80, 1: -40, 2: -40, 3: 0 };
    expect(isSeatLuckWinner(state.seats[0], state)).toBe(true);
  });

  it('defines curved conic-gradient neon green snake-border CSS and prefers-reduced-motion override', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('@property --luck-snake-angle');
    expect(css).toContain('.tv-showdown-row.row-luck-neon::before');
    expect(css).toContain('conic-gradient(');
    expect(css).toContain('border-radius: inherit;');
    expect(css).toContain('mask-composite: exclude;');
    expect(css).toContain('@keyframes luckSnakeOrbit');
    expect(css).toContain('#39ff14');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).not.toContain('.luck-snake-edge');
    expect(css).not.toContain('luckSnakeTop');
  });
});

describe('TvShowdown Bangka Pusoy victim labels and plain Panalo ng [amount]', () => {
  const noop = () => {};

  it('renders "Pusoy si [Name]" when Bangka pusoys 1 Mananaya (Sweep/Foul)', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.seats[1].name = 'Bot Pedro';
    state.roundResult!.seatDeltas = { 0: 40, 1: -40, 2: 0, 3: 0 };

    expect(getBangkaPusoyWinLabel(state)).toBe('Pusoy si Bot Pedro');
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Pusoy si Bot Pedro<');
    expect(html).toContain('is-bangka-pusoy');
    expect(html).not.toContain('>X2<');
  });

  it('renders "Pusoy sina [Name1] & [Name2]" when Bangka pusoys 2 of 3 Mananaya', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, null),
    ]);
    state.seats[1].name = 'Bot Maria';
    state.seats[2].name = 'Bot Pedro';
    state.roundResult!.seatDeltas = { 0: 80, 1: -40, 2: -40, 3: 0 };

    expect(getBangkaPusoyWinLabel(state)).toBe('Pusoy sina Bot Maria & Bot Pedro');
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Pusoy sina Bot Maria &amp; Bot Pedro<');
    expect(html).not.toContain('>X2<');
  });

  it('renders "Pusoy lahat" when Bangka pusoys all Mananaya at the table', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, 'BANGKA', 'SWEEP'),
    ]);
    state.roundResult!.seatDeltas = { 0: 120, 1: -40, 2: -40, 3: -40 };

    expect(getBangkaPusoyWinLabel(state)).toBe('Pusoy lahat');
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Pusoy lahat<');
    expect(html).not.toContain('>X2<');
  });

  it('renders plain-text "Panalo ng [amount]" with no animation for normal wins (Mananaya & Bangka)', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 20, 1: 10, 2: -20, 3: -10 };

    expect(getSeatPlainWinLabel(state.seats[0], state)).toBe('Panalo ng 20');
    expect(getSeatPlainWinLabel(state.seats[1], state)).toBe('Panalo ng 10');
    expect(getSeatPlainWinLabel(state.seats[2], state)).toBeNull();
    expect(getSeatPlainWinLabel(state.seats[3], state)).toBeNull();

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('tv-plain-win-text');
    expect(html).toContain('>Panalo ng 20<');
    expect(html).toContain('>Panalo ng 10<');
    expect(html).not.toContain('Panalo ng -');
  });

  it('defines .tv-plain-win-text with animation: none and .is-bangka-pusoy in CSS', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('.tv-plain-win-text');
    expect(css).toContain('animation: none;');
    expect(css).toContain('.tv-pusoy-float-text.is-bangka-pusoy');
  });
});

describe('TvShowdown normal win & loss emoji-to-text animations', () => {
  const noop = () => {};

  it('returns "Talo ng [amount]" for normal losses (Bangka and Mananaya), excluding SUKÔ, Pusoy, Tabla, and wins', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: -30, 1: 20, 2: 0, 3: -10 };
    state.seats[0].roundDelta = -30;
    state.seats[1].roundDelta = 20;
    state.seats[2].roundDelta = 0;
    state.seats[3].roundDelta = -10;

    // Bangka normal loss
    expect(getSeatPlainLossLabel(state.seats[0], state)).toBe('Talo ng 30');
    // Normal win
    expect(getSeatPlainLossLabel(state.seats[1], state)).toBeNull();
    // Tabla
    expect(getSeatPlainLossLabel(state.seats[2], state)).toBeNull();
    // Mananaya normal loss
    expect(getSeatPlainLossLabel(state.seats[3], state)).toBe('Talo ng 10');

    // SUKÔ excluded
    state.seats[3].roundStatus = 'SURRENDERED';
    expect(getSeatPlainLossLabel(state.seats[3], state)).toBeNull();

    // Pusoy loss excluded
    const pusoyState = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    pusoyState.roundResult!.seatDeltas = { 0: 40, 1: -40, 2: 0, 3: 0 };
    expect(getSeatPlainLossLabel(pusoyState.seats[1], pusoyState)).toBeNull();
  });

  it('renders 👍🏼 flash before "Panalo ng [amount]" and 👎🏼 flash before red "Talo ng [amount]"', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 20, 1: 10, 2: -20, 3: -10 };
    state.seats[3].roundStatus = 'SURRENDERED';

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );

    expect(html).toContain('tv-outcome-reveal');
    expect(html).toContain('👍🏼');
    expect(html).toContain('>Panalo ng 20<');
    expect(html).toContain('>Panalo ng 10<');
    expect(html).toContain('👎🏼');
    expect(html).toContain('>Talo ng 20<');
    expect(html).toContain('tv-outcome-text is-loss');
    // SUKÔ player should not get Talo ng 10
    expect(html).not.toContain('>Talo ng 10<');
  });

  it('defines outcomeEmojiFlash, outcomeTextReveal, and .tv-outcome-text.is-loss with reduced motion support in CSS', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('@keyframes outcomeEmojiFlash');
    expect(css).toContain('@keyframes outcomeTextReveal');
    expect(css).toContain('.tv-outcome-text.is-loss');
    expect(css).toContain('.tv-outcome-text.is-win');
    expect(css).toContain('.tv-outcome-emoji');
  });
});

describe('TvShowdown row hand labels', () => {
  const c = (rank: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14, suit: 'S' | 'H' | 'C' | 'D') => ({
    id: `${rank}${suit}`,
    rank,
    suit,
  });

  const sampleAyos = {
    top: [c(13, 'S'), c(6, 'C'), c(12, 'C')],
    middle: [c(5, 'C'), c(4, 'H'), c(10, 'H'), c(3, 'H'), c(10, 'C')],
    bottom: [c(14, 'H'), c(3, 'D'), c(2, 'H'), c(4, 'D'), c(12, 'D')],
  };

  it('returns concise labels for face-up seats (including fouled seats) and null when hidden or surrendered', () => {
    const normalSeat = makeSeat({ seatIndex: 1, isBangka: false, openedAyos: sampleAyos });
    expect(getRowHandLabel(normalSeat, 'top', true)).toBe('King High');
    expect(getRowHandLabel(normalSeat, 'middle', true)).toBe('Pair of 10s');
    expect(getRowHandLabel(normalSeat, 'bottom', true)).toBe('Ace High');

    expect(getRowHandLabel(normalSeat, 'top', false)).toBeNull();

    const foulSeat = makeSeat({ seatIndex: 2, isBangka: false, isFoul: true, openedAyos: sampleAyos });
    expect(getRowHandLabel(foulSeat, 'top', true)).toBe('King High');

    const surrenderedSeat = makeSeat({
      seatIndex: 3,
      isBangka: false,
      roundStatus: 'SURRENDERED',
      openedAyos: sampleAyos,
    });
    expect(getRowHandLabel(surrenderedSeat, 'top', true)).toBeNull();
  });

  it('renders tv-row-hand-label pills for all face-up seats when OPEN and hides them when CLOSED', () => {
    const noop = () => {};
    const openState = makeTvState('OPEN', []);
    openState.seats = openState.seats.map((s) => ({ ...s, openedAyos: sampleAyos }));

    const openHtml = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state: openState,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(openHtml).toContain('tv-row-hand-label');
    expect(openHtml).toContain('>King High<');
    expect(openHtml).toContain('>Pair of 10s<');
    expect(openHtml).toContain('>Ace High<');

    const closedState = makeTvState('CLOSED', []);
    closedState.seats = closedState.seats.map((s) => ({ ...s, openedAyos: sampleAyos }));
    const closedHtml = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state: closedState,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(closedHtml).not.toContain('tv-row-hand-label');
  });
});

describe('TvShowdown Tabla (tie) indicator', () => {
  const noop = () => {};

  it('returns false when CLOSED even if matchups have 0 net points', () => {
    const state = makeTvState('CLOSED', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    expect(isSeatTabla(state.seats[0], state)).toBe(false);
    expect(isSeatTabla(state.seats[1], state)).toBe(false);
  });

  it('returns true for Mananaya with net 0 (not surrendered, not Pusoy) and false otherwise', () => {
    const m1 = makeMatchup(1, null);
    const m2 = makeMatchup(2, null);
    m2.surrendered = true;
    const m3 = makeMatchup(3, null);
    m3.netMananayaPoints = 20;
    m3.netBangkaPoints = -20;

    const state = makeTvState('OPEN', [m1, m2, m3]);
    state.seats[2].roundStatus = 'SURRENDERED';
    state.roundResult!.seatDeltas = { 0: -20, 1: 0, 2: -10, 3: 20 };

    expect(isSeatTabla(state.seats[1], state)).toBe(true);
    expect(isSeatTabla(state.seats[2], state)).toBe(false);
    expect(isSeatTabla(state.seats[3], state)).toBe(false);
    expect(isSeatTabla(state.seats[0], state)).toBe(false);
  });

  it('returns true for Bangka when net delta is 0 with no Pusoy win/loss', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 0, 1: 0, 2: 0, 3: 0 };
    expect(isSeatTabla(state.seats[0], state)).toBe(true);

    const pusoyState = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'SWEEP'),
      makeMatchup(3, null),
    ]);
    pusoyState.roundResult!.seatDeltas = { 0: 0, 1: 40, 2: -40, 3: 0 };
    expect(isSeatTabla(pusoyState.seats[0], pusoyState)).toBe(false);
    expect(isSeatTabla(pusoyState.seats[3], pusoyState)).toBe(true);
  });

  it('renders silver floating Tabla text with data-text and calm seat border when OPEN', () => {
    const m1 = makeMatchup(1, null);
    const state = makeTvState('OPEN', [m1]);
    state.roundResult!.seatDeltas = { 0: 0, 1: 0, 2: 0, 3: 0 };

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('tv-pusoy-float-text is-tabla');
    expect(html).toContain('data-text="Tabla"');
    expect(html).toContain('aria-label="Tabla (Tie)"');
    expect(html).toContain('>Tabla<');
    expect(html).not.toContain('is-pusoy-winner');
    expect(html).not.toContain('is-pusoy-loser');
  });

  it('defines Tabla CSS reflection animation and reduced-motion override', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('.tv-pusoy-float-text.is-tabla');
    expect(css).toContain('.tv-pusoy-float-text.is-tabla::after');
    expect(css).toContain('content: attr(data-text);');
    expect(css).toContain('transform: scaleY(-1);');
    expect(css).toContain('prefers-reduced-motion');
  });
});

describe('TvShowdown Luck win label & neon green snake-border highlight', () => {
  const noop = () => {};

  it('renders "Luck" with aria-label="Won via Luck" and .is-win when Bangka wins via LUCK', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'LUCK'),
      makeMatchup(2, 'BANGKA', 'LUCK'),
      makeMatchup(3, 'BANGKA', 'LUCK'),
    ]);
    state.seats[0].luck = { hasLuck: true, middle: false, bottom: true, details: ['Bottom: Straight Flush'] };
    state.seats[1].luck = { hasLuck: true, middle: false, bottom: true, details: ['Bottom: Four of a Kind'] };

    expect(isSeatLuckWinner(state.seats[0], state)).toBe(true);
    expect(isSeatLuckWinner(state.seats[1], state)).toBe(false);
    expect(isSeatLuckRow(state.seats[0], 'bottom', state)).toBe(true);
    expect(isSeatLuckRow(state.seats[0], 'middle', state)).toBe(false);
    expect(isSeatLuckRow(state.seats[0], 'top', state)).toBe(false);
    // Losing player's Luck row is NOT highlighted
    expect(isSeatLuckRow(state.seats[1], 'bottom', state)).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );

    expect(html).toContain('aria-label="Won via Luck"');
    expect(html).toContain('>Luck<');
    expect(html).not.toContain('>X2<');
    expect(html).toContain('>Pusoy<');
    expect(html).toContain('row-luck-neon');
    expect(html).not.toContain('luck-snake-edge');
  });

  it('renders "Luck" for a Mananaya winning via LUCK and highlights only their Luck row', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'MANANAYA', 'LUCK'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.seats[1].luck = { hasLuck: true, middle: true, bottom: true, details: ['Middle: 4K', 'Bottom: SF'] };
    state.roundResult!.seatDeltas = { 0: -40, 1: 40, 2: 0, 3: 0 };

    expect(isSeatLuckWinner(state.seats[1], state)).toBe(true);
    expect(isSeatLuckRow(state.seats[1], 'middle', state)).toBe(true);
    expect(isSeatLuckRow(state.seats[1], 'bottom', state)).toBe(true);
    expect(isSeatLuckRow(state.seats[1], 'top', state)).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('aria-label="Won via Luck"');
    expect(html).toContain('>Luck<');
  });

  it('keeps "X2" for SWEEP and FOUL wins', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'MANANAYA', 'FOUL'),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 0, 1: -40, 2: 40, 3: 0 };

    expect(isSeatLuckWinner(state.seats[2], state)).toBe(false);
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('aria-label="Won X2"');
    expect(html).toContain('>X2<');
    expect(html).not.toContain('row-luck-neon');
  });

  it('renders "Luck" for mixed Bangka win (LUCK + FOUL)', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'LUCK'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 80, 1: -40, 2: -40, 3: 0 };
    expect(isSeatLuckWinner(state.seats[0], state)).toBe(true);
  });

  it('defines curved conic-gradient neon green snake-border CSS and prefers-reduced-motion override', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('@property --luck-snake-angle');
    expect(css).toContain('.tv-showdown-row.row-luck-neon::before');
    expect(css).toContain('conic-gradient(');
    expect(css).toContain('border-radius: inherit;');
    expect(css).toContain('mask-composite: exclude;');
    expect(css).toContain('@keyframes luckSnakeOrbit');
    expect(css).toContain('#39ff14');
    expect(css).toContain('prefers-reduced-motion');
    expect(css).not.toContain('.luck-snake-edge');
    expect(css).not.toContain('luckSnakeTop');
  });
});

describe('TvShowdown Bangka Pusoy victim labels and plain Panalo ng [amount]', () => {
  const noop = () => {};

  it('renders "Pusoy si [Name]" when Bangka pusoys 1 Mananaya (Sweep/Foul)', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.seats[1].name = 'Bot Pedro';
    state.roundResult!.seatDeltas = { 0: 40, 1: -40, 2: 0, 3: 0 };

    expect(getBangkaPusoyWinLabel(state)).toBe('Pusoy si Bot Pedro');
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Pusoy si Bot Pedro<');
    expect(html).toContain('is-bangka-pusoy');
    expect(html).not.toContain('>X2<');
  });

  it('renders "Pusoy sina [Name1] & [Name2]" when Bangka pusoys 2 of 3 Mananaya', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, null),
    ]);
    state.seats[1].name = 'Bot Maria';
    state.seats[2].name = 'Bot Pedro';
    state.roundResult!.seatDeltas = { 0: 80, 1: -40, 2: -40, 3: 0 };

    expect(getBangkaPusoyWinLabel(state)).toBe('Pusoy sina Bot Maria & Bot Pedro');
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Pusoy sina Bot Maria &amp; Bot Pedro<');
    expect(html).not.toContain('>X2<');
  });

  it('renders "Pusoy lahat" when Bangka pusoys all Mananaya at the table', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, 'BANGKA', 'FOUL'),
      makeMatchup(3, 'BANGKA', 'SWEEP'),
    ]);
    state.roundResult!.seatDeltas = { 0: 120, 1: -40, 2: -40, 3: -40 };

    expect(getBangkaPusoyWinLabel(state)).toBe('Pusoy lahat');
    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('>Pusoy lahat<');
    expect(html).not.toContain('>X2<');
  });

  it('renders plain-text "Panalo ng [amount]" with no animation for normal wins (Mananaya & Bangka)', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 20, 1: 10, 2: -20, 3: -10 };

    expect(getSeatPlainWinLabel(state.seats[0], state)).toBe('Panalo ng 20');
    expect(getSeatPlainWinLabel(state.seats[1], state)).toBe('Panalo ng 10');
    expect(getSeatPlainWinLabel(state.seats[2], state)).toBeNull();
    expect(getSeatPlainWinLabel(state.seats[3], state)).toBeNull();

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );
    expect(html).toContain('tv-plain-win-text');
    expect(html).toContain('>Panalo ng 20<');
    expect(html).toContain('>Panalo ng 10<');
    expect(html).not.toContain('Panalo ng -');
  });

  it('defines .tv-plain-win-text with animation: none and .is-bangka-pusoy in CSS', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('.tv-plain-win-text');
    expect(css).toContain('animation: none;');
    expect(css).toContain('.tv-pusoy-float-text.is-bangka-pusoy');
  });
});

describe('TvShowdown normal win & loss emoji-to-text animations', () => {
  const noop = () => {};

  it('returns "Talo ng [amount]" for normal losses (Bangka and Mananaya), excluding SUKÔ, Pusoy, Tabla, and wins', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: -30, 1: 20, 2: 0, 3: -10 };
    state.seats[0].roundDelta = -30;
    state.seats[1].roundDelta = 20;
    state.seats[2].roundDelta = 0;
    state.seats[3].roundDelta = -10;

    // Bangka normal loss
    expect(getSeatPlainLossLabel(state.seats[0], state)).toBe('Talo ng 30');
    // Normal win
    expect(getSeatPlainLossLabel(state.seats[1], state)).toBeNull();
    // Tabla
    expect(getSeatPlainLossLabel(state.seats[2], state)).toBeNull();
    // Mananaya normal loss
    expect(getSeatPlainLossLabel(state.seats[3], state)).toBe('Talo ng 10');

    // SUKÔ excluded
    state.seats[3].roundStatus = 'SURRENDERED';
    expect(getSeatPlainLossLabel(state.seats[3], state)).toBeNull();

    // Pusoy loss excluded
    const pusoyState = makeTvState('OPEN', [
      makeMatchup(1, 'BANGKA', 'SWEEP'),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    pusoyState.roundResult!.seatDeltas = { 0: 40, 1: -40, 2: 0, 3: 0 };
    expect(getSeatPlainLossLabel(pusoyState.seats[1], pusoyState)).toBeNull();
  });

  it('renders 👍🏼 flash before "Panalo ng [amount]" and 👎🏼 flash before red "Talo ng [amount]"', () => {
    const state = makeTvState('OPEN', [
      makeMatchup(1, null),
      makeMatchup(2, null),
      makeMatchup(3, null),
    ]);
    state.roundResult!.seatDeltas = { 0: 20, 1: 10, 2: -20, 3: -10 };
    state.seats[3].roundStatus = 'SURRENDERED';

    const html = renderToStaticMarkup(
      React.createElement(TvShowdown, {
        state,
        onOpen: noop,
        onStartRound: noop,
        onPassBangka: noop,
        onOpenRules: noop,
        onResetTable: noop,
      })
    );

    expect(html).toContain('tv-outcome-reveal');
    expect(html).toContain('👍🏼');
    expect(html).toContain('>Panalo ng 20<');
    expect(html).toContain('>Panalo ng 10<');
    expect(html).toContain('👎🏼');
    expect(html).toContain('>Talo ng 20<');
    expect(html).toContain('tv-outcome-text is-loss');
    // SUKÔ player should not get Talo ng 10
    expect(html).not.toContain('>Talo ng 10<');
  });

  it('defines outcomeEmojiFlash, outcomeTextReveal, and .tv-outcome-text.is-loss with reduced motion support in CSS', () => {
    const css = readFileSync(resolve('src/client/styles/tv.css'), 'utf-8');
    expect(css).toContain('@keyframes outcomeEmojiFlash');
    expect(css).toContain('@keyframes outcomeTextReveal');
    expect(css).toContain('.tv-outcome-text.is-loss');
    expect(css).toContain('.tv-outcome-text.is-win');
    expect(css).toContain('.tv-outcome-emoji');
  });
});
