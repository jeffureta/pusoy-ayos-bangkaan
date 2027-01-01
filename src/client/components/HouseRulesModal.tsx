import React, { useEffect } from 'react';
import { calculateRowStakes } from '../../engine/scoring.js';
import { BET_OPTIONS } from '../../shared/constants.js';
import type { HouseRules } from '../../shared/types.js';

export interface HouseRulesModalProps {
  isOpen: boolean;
  rules: HouseRules;
  onClose: () => void;
  onUpdateRules: (partial: Partial<HouseRules>) => void;
  canUseDebug?: boolean;
  debugOpenHands?: boolean;
  onToggleDebugOpenHands?: (enabled: boolean) => void;
}

export const HouseRulesModal: React.FC<HouseRulesModalProps> = ({
  isOpen,
  rules,
  onClose,
  onUpdateRules,
  canUseDebug = false,
  debugOpenHands = false,
  onToggleDebugOpenHands,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="tv-modal-backdrop" onClick={onClose}>
      <div
        className="tv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="house-rules-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tv-modal-header">
          <h2 id="house-rules-title" className="tv-modal-title">
            House Rules
          </h2>
          <button type="button" className="tv-btn tv-btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Luck, Pusoy (2x Sweep), and Talo nalang are always enabled.
        </p>

        <div className="tv-rules-grid">
          <div className="tv-rule-item">
            <span>Bet Amount (Taya)</span>
            <select
              className="tv-rule-select"
              value={rules.betAmount}
              onChange={(e) => onUpdateRules({ betAmount: Number(e.target.value) })}
            >
              {BET_OPTIONS.map((amt) => {
                const s = calculateRowStakes(amt);
                return (
                  <option key={amt} value={amt}>
                    {amt} ({s.top} / {s.middle} / {s.bottom})
                  </option>
                );
              })}
            </select>
          </div>

          <div className="tv-rule-item">
            <span>Arrange Timer</span>
            <select
              className="tv-rule-select"
              value={rules.timerSeconds}
              onChange={(e) => onUpdateRules({ timerSeconds: Number(e.target.value) })}
            >
              <option value={0}>No Timer</option>
              <option value={60}>60s</option>
              <option value={90}>90s</option>
              <option value={120}>120s</option>
            </select>
          </div>
        </div>

        {canUseDebug && onToggleDebugOpenHands && (
          <div className="tv-debug-section">
            <div className="tv-debug-section-label">Developer / Debug</div>
            <label className="tv-rule-item">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span>Open Hands (Debug)</span>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Reveals locked bot hands before showdown
                </span>
              </div>
              <input
                type="checkbox"
                checked={debugOpenHands}
                onChange={(e) => onToggleDebugOpenHands(e.target.checked)}
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
