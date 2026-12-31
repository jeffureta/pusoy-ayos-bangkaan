import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HouseRulesModal } from '../../src/client/components/HouseRulesModal.js';
import {
  canEnableDebugMode,
  shouldShowDebugHeaderPill,
  shouldShowDebugSection,
} from '../../src/shared/debugGuardrails.js';
import type { HouseRules } from '../../src/shared/types.js';

const DEFAULT_RULES: HouseRules = {
  preset: 'classic_bangkaan',
  luckEnabled: true,
  allowSurrender: true,
  pusoyEnabled: true,
  betAmount: 20,
  timerSeconds: 90,
};

function makeSeats(config: Array<{ occupied: boolean; isBot: boolean }>) {
  return config.map((seat, i) => ({
    seatIndex: i,
    occupied: seat.occupied,
    isBot: seat.isBot,
  }));
}

describe('debugGuardrails', () => {
  it('canEnableDebugMode returns true only when exactly 4 seats are occupied by bots', () => {
    expect(
      canEnableDebugMode(
        makeSeats([
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
        ])
      )
    ).toBe(true);

    expect(
      canEnableDebugMode(
        makeSeats([
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: false, isBot: false },
        ])
      )
    ).toBe(false);

    expect(
      canEnableDebugMode(
        makeSeats([
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: false },
        ])
      )
    ).toBe(false);

    expect(
      canEnableDebugMode(
        makeSeats([
          { occupied: true, isBot: false },
          { occupied: true, isBot: false },
          { occupied: true, isBot: false },
          { occupied: true, isBot: false },
        ])
      )
    ).toBe(false);

    expect(
      canEnableDebugMode(
        makeSeats([
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
        ])
      )
    ).toBe(false);
  });

  it('shouldShowDebugSection handles null state and mixed seats', () => {
    expect(shouldShowDebugSection(null)).toBe(false);
    expect(
      shouldShowDebugSection({
        seats: makeSeats([
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
        ]),
        debugOpenHands: false,
      })
    ).toBe(true);
    expect(
      shouldShowDebugSection({
        seats: makeSeats([
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: true },
          { occupied: true, isBot: false },
        ]),
        debugOpenHands: false,
      })
    ).toBe(false);
  });

  it('shouldShowDebugHeaderPill requires both 4 bots and debugOpenHands enabled', () => {
    const fourBots = makeSeats([
      { occupied: true, isBot: true },
      { occupied: true, isBot: true },
      { occupied: true, isBot: true },
      { occupied: true, isBot: true },
    ]);
    const threeBotsOneHuman = makeSeats([
      { occupied: true, isBot: true },
      { occupied: true, isBot: true },
      { occupied: true, isBot: true },
      { occupied: true, isBot: false },
    ]);

    expect(shouldShowDebugHeaderPill({ seats: fourBots, debugOpenHands: true })).toBe(true);
    expect(shouldShowDebugHeaderPill({ seats: fourBots, debugOpenHands: false })).toBe(false);
    expect(
      shouldShowDebugHeaderPill({ seats: threeBotsOneHuman, debugOpenHands: true })
    ).toBe(false);
  });
});

describe('HouseRulesModal debug section', () => {
  it('renders Developer / Debug section when canUseDebug is true', () => {
    const html = renderToStaticMarkup(
      React.createElement(HouseRulesModal, {
        isOpen: true,
        rules: DEFAULT_RULES,
        onClose: () => {},
        onSelectPreset: () => {},
        onUpdateRules: () => {},
        canUseDebug: true,
        debugOpenHands: true,
        onToggleDebugOpenHands: () => {},
      })
    );

    expect(html).toContain('Developer / Debug');
    expect(html).toContain('Open Hands (Debug)');
    expect(html).toContain('Reveals locked bot hands before showdown');
  });

  it('omits Developer / Debug section when canUseDebug is false', () => {
    const html = renderToStaticMarkup(
      React.createElement(HouseRulesModal, {
        isOpen: true,
        rules: DEFAULT_RULES,
        onClose: () => {},
        onSelectPreset: () => {},
        onUpdateRules: () => {},
        canUseDebug: false,
        debugOpenHands: false,
        onToggleDebugOpenHands: () => {},
      })
    );

    expect(html).not.toContain('Developer / Debug');
    expect(html).not.toContain('Open Hands (Debug)');
  });
});
