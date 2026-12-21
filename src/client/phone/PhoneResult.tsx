import React from 'react';
import type { MatchupResult, PhoneViewState } from '../../shared/types.js';

export interface PhoneResultProps {
  phoneState: PhoneViewState;
}

const ROW_NAMES: Record<'top' | 'middle' | 'bottom', string> = {
  top: 'Top (Taas)',
  middle: 'Middle (Gitna)',
  bottom: 'Bottom (Baba)',
};

export function getMatchupMultiplierLabel(
  m: MatchupResult,
  isBangka: boolean
): 'LUCK' | 'X2' | 'PUSOY' {
  if (m.pusoyWinner === (isBangka ? 'BANGKA' : 'MANANAYA')) {
    return m.pusoyReason === 'LUCK' ? 'LUCK' : 'X2';
  }
  return 'PUSOY';
}

export const PhoneResult: React.FC<PhoneResultProps> = ({ phoneState }) => {
  const { roundResult, seatIndex, isBangka, seats, chips, showdownStage } =
    phoneState;

  if (!roundResult) {
    return (
      <div className="phone-card" style={{ textAlign: 'center', padding: 20 }}>
        <span className="phone-label">
          Showdown {showdownStage ? `• ${showdownStage}` : ''}
        </span>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          Waiting for TV to open hands...
        </p>
      </div>
    );
  }

  const relevantMatchups: MatchupResult[] = isBangka
    ? roundResult.matchups
    : roundResult.matchups.filter((m) => m.mananayaSeat === seatIndex);

  const myDelta = roundResult.seatDeltas[seatIndex] ?? 0;

  const getSeatName = (idx: number) =>
    seats.find((s) => s.seatIndex === idx)?.name ?? `Seat ${idx + 1}`;

  return (
    <div className="phone-card">
      <div className="arranger-header">
        <div>
          <span className="phone-label">
            Round {roundResult.roundNumber} Scorecard
          </span>
          <div style={{ fontSize: 18, fontWeight: 800 }}>
            {isBangka ? '👑 Bangka Summary' : 'Head-to-Head vs Bangka'}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className={myDelta >= 0 ? 'delta-pos' : 'delta-neg'} style={{ fontSize: 20 }}>
            {myDelta >= 0 ? `+${myDelta}` : myDelta}u
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            Total: {chips >= 0 ? `+${chips}` : chips}u
          </div>
        </div>
      </div>

      {relevantMatchups.map((m) => {
        const net = isBangka ? m.netBangkaPoints : m.netMananayaPoints;
        const opponentName = isBangka
          ? getSeatName(m.mananayaSeat)
          : getSeatName(m.bangkaSeat);

        return (
          <div key={`${m.bangkaSeat}-${m.mananayaSeat}`} className="matchup-card">
            <div className="arranger-header">
              <div style={{ fontWeight: 700, fontSize: 14 }}>
                vs {opponentName} (Bet {m.taya})
              </div>
              <div className={net >= 0 ? 'delta-pos' : 'delta-neg'}>
                {net >= 0 ? `+${net}` : net}u
              </div>
            </div>

            {m.surrendered && (
              <div style={{ fontSize: 12, color: '#fecaca' }}>
                Surrendered (Sukô)
              </div>
            )}

            {(m.mananayaFoul || m.bangkaFoul) && (
              <div style={{ fontSize: 12, color: '#fecaca' }}>
                {m.mananayaFoul && 'Mananaya Sunog (Foul) '}
                {m.bangkaFoul && 'Bangka Sunog (Foul)'}
              </div>
            )}

            {m.rows.map((r) => {
              const won = isBangka ? r.winner === 'BANGKA' : r.winner === 'MANANAYA';
              const tied = r.winner === 'TIE';
              return (
                <div key={r.row} className="matchup-row">
                  <span>{ROW_NAMES[r.row]}</span>
                  <span
                    className={
                      tied ? '' : won ? 'delta-pos' : 'delta-neg'
                    }
                  >
                    {tied ? 'TIE (0)' : won ? `WIN (+${r.points})` : `LOSS (-${r.points})`}
                  </span>
                </div>
              );
            })}

            {m.luckDiff !== 0 && (
              <div className="matchup-row">
                <span>Luck</span>
                <span
                  className={
                    (isBangka ? -m.luckDiff : m.luckDiff) >= 0
                      ? 'delta-pos'
                      : 'delta-neg'
                  }
                >
                  {(() => {
                    const rNet = isBangka ? -m.luckDiff : m.luckDiff;
                    return rNet >= 0 ? `+${rNet}` : rNet;
                  })()}
                </span>
              </div>
            )}

            {m.pusoyWinner && (
              <div className="matchup-row">
                <span>Multiplier</span>
                <span
                  className={
                    (isBangka ? m.pusoyWinner === 'BANGKA' : m.pusoyWinner === 'MANANAYA')
                      ? 'delta-pos'
                      : 'delta-neg'
                  }
                >
                  {getMatchupMultiplierLabel(m, isBangka)}
                </span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
