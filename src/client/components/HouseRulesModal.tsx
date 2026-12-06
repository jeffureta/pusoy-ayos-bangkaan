import React from 'react';
import type { HouseRules, HouseRulesPreset } from '../../shared/types.js';

export interface HouseRulesModalProps {
  isOpen: boolean;
  rules: HouseRules;
  onClose: () => void;
  onSelectPreset: (preset: HouseRulesPreset) => void;
  onUpdateRules: (partial: Partial<HouseRules>) => void;
}

const PRESETS: { id: HouseRulesPreset; label: string; desc: string }[] = [
  {
    id: 'full_filipino',
    label: 'Full Filipino Bangkaan',
    desc: 'Naturals, Royalties, Sukô, Scoop +3, 90s timer',
  },
  {
    id: 'classic_bangkaan',
    label: 'Classic Bangkaan',
    desc: 'Royalties, Sukô, Scoop +3, 90s timer (no Naturals)',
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
            <span>Naturals (Especial)</span>
            <input
              type="checkbox"
              checked={rules.naturalsEnabled}
              onChange={(e) => onUpdateRules({ naturalsEnabled: e.target.checked })}
            />
          </label>

          <label className="tv-rule-item">
            <span>Royalties (Bonus)</span>
            <input
              type="checkbox"
              checked={rules.royaltiesEnabled}
              onChange={(e) => onUpdateRules({ royaltiesEnabled: e.target.checked })}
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

          <div className="tv-rule-item">
            <span>Scoop Bonus (Sapaw)</span>
            <select
              className="tv-rule-select"
              value={rules.scoopBonusPoints}
              onChange={(e) => onUpdateRules({ scoopBonusPoints: Number(e.target.value) })}
            >
              <option value={0}>Off (0)</option>
              <option value={3}>+3 pts</option>
              <option value={6}>+6 pts</option>
            </select>
          </div>

          <div className="tv-rule-item">
            <span>Base Stake (Taya)</span>
            <select
              className="tv-rule-select"
              value={rules.baseStake}
              onChange={(e) => onUpdateRules({ baseStake: Number(e.target.value) })}
            >
              <option value={1}>1 unit</option>
              <option value={2}>2 units</option>
              <option value={5}>5 units</option>
              <option value={10}>10 units</option>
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
      </div>
    </div>
  );
};
