import React from 'react';
import { calculateRowStakes } from '../../engine/scoring.js';
import { BET_OPTIONS } from '../../shared/constants.js';
import type { HouseRules, HouseRulesPreset } from '../../shared/types.js';

export interface HouseRulesModalProps {
  isOpen: boolean;
  rules: HouseRules;
  onClose: () => void;
  onSelectPreset: (preset: HouseRulesPreset) => void;
  onUpdateRules: (partial: Partial<HouseRules>) => void;
  canUseDebug?: boolean;
  debugOpenHands?: boolean;
  onToggleDebugOpenHands?: (enabled: boolean) => void;
}

const PRESETS: { id: HouseRulesPreset; label: string; desc: string }[] = [
  {
    id: 'classic_bangkaan',
    label: 'Classic Bangkaan',
    desc: 'Luck, Sukô, Pusoy (2x), 90s timer',
  },
  {
    id: 'base_rules',
    label: 'Base Rules',
    desc: 'Pure 3-row comparison, no bonuses or timer',
  },
];

export const HouseRulesModal: React.FC<HouseRulesModalProps> = ({
  isOpen,
  rules,
  onClose,
  onSelectPreset,
  onUpdateRules,
  canUseDebug = false,
  debugOpenHands = false,
  onToggleDebugOpenHands,
}) => {
  if (!isOpen) return null;

  return (
    <div className="tv-modal-backdrop" onClick={onClose}>
      <div className="tv-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tv-modal-header">
          <h2 className="tv-modal-title">House Rules</h2>
          <button type="button" className="tv-btn tv-btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 8 }}>
            Presets
          </div>
          <div className="tv-presets-row">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`tv-preset-btn ${rules.preset === p.id ? 'active' : ''}`}
                onClick={() => onSelectPreset(p.id)}
              >
                <strong style={{ fontSize: '0.95rem' }}>{p.label}</strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{p.desc}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="tv-rules-grid">
          <label className="tv-rule-item">
            <span>Luck (Bonus)</span>
            <input
              type="checkbox"
              checked={rules.luckEnabled}
              onChange={(e) => onUpdateRules({ luckEnabled: e.target.checked })}
            />
          </label>

          <label className="tv-rule-item">
            <span>Surrender (Sukô)</span>
            <input
              type="checkbox"
              checked={rules.allowSurrender}
              onChange={(e) => onUpdateRules({ allowSurrender: e.target.checked })}
            />
          </label>

          <label className="tv-rule-item">
            <span>Pusoy (2x Sweep)</span>
            <input
              type="checkbox"
              checked={rules.pusoyEnabled}
              onChange={(e) => onUpdateRules({ pusoyEnabled: e.target.checked })}
            />
          </label>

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
