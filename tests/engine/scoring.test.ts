import { describe, expect, it } from 'vitest';
import { scoreMatchup, scoreRound } from '../../src/engine/scoring.js';
import { DEFAULT_HOUSE_RULES } from '../../src/shared/constants.js';
import type { Ayos, Card, Rank, Suit } from '../../src/shared/types.js';

const c = (rank: Rank, suit: Suit): Card => ({ id: `${rank}${suit}`, rank, suit });

const strongAyos: Ayos = {
  front: [c(14, 'S'), c(14, 'H'), c(13, 'D')],
  middle: [c(10, 'S'), c(10, 'H'), c(10, 'D'), c(4, 'C'), c(4, 'S')],
  back: [c(14, 'C'), c(13, 'C'), c(12, 'C'), c(11, 'C'), c(10, 'C')],
};

const weakAyos: Ayos = {
  front: [c(2, 'S'), c(3, 'H'), c(5, 'D')],
  middle: [c(6, 'S'), c(7, 'H'), c(8, 'D'), c(11, 'C'), c(12, 'S')],
  back: [c(9, 'C'), c(9, 'D'), c(4, 'H'), c(3, 'C'), c(2, 'C')],
};

describe('scoring', () => {
  it('scores surrender (Sukô) with taya multiplier', () => {
    const res = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: null,
      bangkaAyos: strongAyos,
      mananayaNatural: null,
      bangkaNatural: null,
      surrendered: true,
      taya: 2,
      rules: DEFAULT_HOUSE_RULES,
    });
    expect(res.surrendered).toBe(true);
    expect(res.netMananayaPoints).toBe(-2);
    expect(res.netBangkaPoints).toBe(2);
  });

  it('scores scoop (Sapaw) + royalties + taya', () => {
    const res = scoreMatchup({
      mananayaSeat: 1,
      bangkaSeat: 0,
      mananayaAyos: strongAyos,
      bangkaAyos: weakAyos,
      mananayaNatural: null,
      bangkaNatural: null,
      surrendered: false,
      taya: 2,
      rules: DEFAULT_HOUSE_RULES,
    });
    expect(res.scoopWinner).toBe('MANANAYA');
    // 3 rows + 3 scoopBonus + 12 royalties (2 middle FH + 10 back RF) = 18 * 2 = 36
    expect(res.netMananayaPoints).toBe(36);
    expect(res.netBangkaPoints).toBe(-36);
  });

  it('scoreRound evaluates only the 3 Mananaya vs Bangka matchups and is zero-sum', () => {
    const round = scoreRound({
      roundNumber: 1,
      bangkaSeat: 0,
      seats: [
        { seatIndex: 0, ayos: strongAyos, natural: null, surrendered: false, taya: 1 },
        { seatIndex: 1, ayos: weakAyos, natural: null, surrendered: false, taya: 1 },
        { seatIndex: 2, ayos: null, natural: null, surrendered: true, taya: 2 },
        { seatIndex: 3, ayos: weakAyos, natural: null, surrendered: false, taya: 3 },
      ],
      rules: DEFAULT_HOUSE_RULES,
    });

    expect(round.matchups).toHaveLength(3);
    expect(round.matchups.every((m) => m.bangkaSeat === 0)).toBe(true);
    const totalDelta =
      round.seatDeltas[0] + round.seatDeltas[1] + round.seatDeltas[2] + round.seatDeltas[3];
    expect(totalDelta).toBe(0);
  });
});
