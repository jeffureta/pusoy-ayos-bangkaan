import { describe, it, expect } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { MatchupResult, PhoneViewState, PublicSeatView } from '../../src/shared/types.js';
import { PhoneResult, getMatchupMultiplierLabel } from '../../src/client/phone/PhoneResult.js';

function makeSeat(seatIndex: PublicSeatView['seatIndex']): PublicSeatView {
  return {
    seatIndex,
    occupied: true,
    playerId: `p-${seatIndex}`,
    name: `Player ${seatIndex}`,
    isBot: false,
    isConnected: true,
    isBangka: seatIndex === 0,
    chips: 0,
    totalCashIn: 0,
    netChips: 0,
    requiredChips: seatIndex === 0 ? 120 : 40,
    shortfall: seatIndex === 0 ? 120 : 40,
    isShort: true,
    taya: 20,
    roundStatus: 'LOCKED',
  };
}

function makeMatchup(
  mananayaSeat: MatchupResult['mananayaSeat'],
  pusoyWinner: MatchupResult['pusoyWinner'],
  pusoyReason: MatchupResult['pusoyReason']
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

function makePhoneState(
  seatIndex: PhoneViewState['seatIndex'],
  isBangka: boolean,
  matchups: MatchupResult[]
): PhoneViewState {
  return {
    roomCode: 'TEST',
    playerId: `p-${seatIndex}`,
    seatIndex,
    name: `Player ${seatIndex}`,
    isBangka,
    chips: 0,
    totalCashIn: 0,
    netChips: 0,
    requiredChips: isBangka ? 120 : 40,
    shortfall: isBangka ? 120 : 40,
    isShort: true,
    taya: 20,
    phase: 'ROUND_SUMMARY',
    showdownStage: 'OPEN',
    roundNumber: 1,
    rules: {
      preset: 'classic_bangkaan',
      allowSurrender: true,
      luckEnabled: true,
      pusoyEnabled: true,
      timerSeconds: 0,
      betAmount: 20,
    },
    timerRemaining: null,
    roundStatus: 'LOCKED',
    hand: [],
    lockedAyos: null,
    seats: [makeSeat(0), makeSeat(1), makeSeat(2), makeSeat(3)],
    roundResult: {
      roundNumber: 1,
      bangkaSeat: 0,
      matchups,
      seatDeltas: { 0: 0, 1: 0, 2: 0, 3: 0 },
    },
  };
}

describe('PhoneResult Luck multiplier label', () => {
  it('returns LUCK for winning Luck matchups, X2 for Sweep/Foul wins, and PUSOY for losses', () => {
    expect(getMatchupMultiplierLabel(makeMatchup(1, 'BANGKA', 'LUCK'), true)).toBe('LUCK');
    expect(getMatchupMultiplierLabel(makeMatchup(1, 'BANGKA', 'LUCK'), false)).toBe('PUSOY');
    expect(getMatchupMultiplierLabel(makeMatchup(1, 'MANANAYA', 'LUCK'), false)).toBe('LUCK');
    expect(getMatchupMultiplierLabel(makeMatchup(1, 'MANANAYA', 'LUCK'), true)).toBe('PUSOY');
    expect(getMatchupMultiplierLabel(makeMatchup(1, 'BANGKA', 'SWEEP'), true)).toBe('X2');
    expect(getMatchupMultiplierLabel(makeMatchup(1, 'MANANAYA', 'FOUL'), false)).toBe('X2');
  });

  it('renders LUCK on Bangka scorecard when winning via LUCK', () => {
    const html = renderToStaticMarkup(
      React.createElement(PhoneResult, {
        phoneState: makePhoneState(0, true, [makeMatchup(1, 'BANGKA', 'LUCK')]),
      })
    );
    expect(html).toContain('>LUCK<');
    expect(html).not.toContain('>X2<');
  });

  it('renders LUCK on Mananaya scorecard when winning via LUCK and PUSOY when losing to Luck', () => {
    const winHtml = renderToStaticMarkup(
      React.createElement(PhoneResult, {
        phoneState: makePhoneState(1, false, [makeMatchup(1, 'MANANAYA', 'LUCK')]),
      })
    );
    expect(winHtml).toContain('>LUCK<');

    const loseHtml = renderToStaticMarkup(
      React.createElement(PhoneResult, {
        phoneState: makePhoneState(1, false, [makeMatchup(1, 'BANGKA', 'LUCK')]),
      })
    );
    expect(loseHtml).toContain('>PUSOY<');
    expect(loseHtml).not.toContain('>LUCK<');
  });
});
