import React, { useMemo, useState } from 'react';
import {
  evaluate3CardHand,
  evaluate5CardHand,
  validateAyos,
} from '../../engine/index.js';
import type { Card, PhoneViewState, Suit } from '../../shared/types.js';
import { PlayingCard } from '../components/PlayingCard.js';
import type { GameSocket } from '../hooks/useGameSocket.js';

type RowKey = 'front' | 'middle' | 'back';

const ROW_LIMITS: Record<RowKey, number> = {
  front: 3,
  middle: 5,
  back: 5,
};

const SUIT_ORDER: Record<Suit, number> = {
  S: 0,
  H: 1,
  C: 2,
  D: 3,
};

export interface CardArrangerProps {
  socket: GameSocket | null;
  phoneState: PhoneViewState;
  onError: (msg: string) => void;
}

export const CardArranger: React.FC<CardArrangerProps> = ({
  socket,
  phoneState,
  onError,
}) => {
  const [front, setFront] = useState<Card[]>([]);
  const [middle, setMiddle] = useState<Card[]>([]);
  const [back, setBack] = useState<Card[]>([]);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<'rank' | 'suit'>('rank');
  const [showFoulConfirm, setShowFoulConfirm] = useState(false);
  const [showSurrenderConfirm, setShowSurrenderConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const placedIds = useMemo(() => {
    const ids = new Set<string>();
    front.forEach((c) => ids.add(c.id));
    middle.forEach((c) => ids.add(c.id));
    back.forEach((c) => ids.add(c.id));
    return ids;
  }, [front, middle, back]);

  const trayCards = useMemo(() => {
    const remaining = phoneState.hand.filter((c) => !placedIds.has(c.id));
    return [...remaining].sort((a, b) => {
      if (sortMode === 'suit') {
        const suitDiff = SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
        if (suitDiff !== 0) return suitDiff;
        return b.rank - a.rank;
      }
      const rankDiff = b.rank - a.rank;
      if (rankDiff !== 0) return rankDiff;
      return SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
    });
  }, [phoneState.hand, placedIds, sortMode]);

  const allPlaced =
    front.length === 3 && middle.length === 5 && back.length === 5;

  const validation = useMemo(() => {
    if (!allPlaced) return null;
    try {
      return validateAyos({ front, middle, back }, phoneState.rules);
    } catch {
      return null;
    }
  }, [allPlaced, front, middle, back, phoneState.rules]);

  const frontLabel = useMemo(() => {
    if (validation) return validation.frontEval.label;
    if (front.length === 3) {
      try {
        return evaluate3CardHand(front).label;
      } catch {
        return null;
      }
    }
    return null;
  }, [validation, front]);

  const middleLabel = useMemo(() => {
    if (validation) return validation.middleEval.label;
    if (middle.length === 5) {
      try {
        return evaluate5CardHand(middle).label;
      } catch {
        return null;
      }
    }
    return null;
  }, [validation, middle]);

  const backLabel = useMemo(() => {
    if (validation) return validation.backEval.label;
    if (back.length === 5) {
      try {
        return evaluate5CardHand(back).label;
      } catch {
        return null;
      }
    }
    return null;
  }, [validation, back]);

  const getRowSetter = (row: RowKey) => {
    if (row === 'front') return setFront;
    if (row === 'middle') return setMiddle;
    return setBack;
  };

  const getRowCards = (row: RowKey): Card[] => {
    if (row === 'front') return front;
    if (row === 'middle') return middle;
    return back;
  };

  const handleTrayCardClick = (card: Card) => {
    setSelectedCardId((prev) => (prev === card.id ? null : card.id));
  };

  const handleRowClick = (row: RowKey) => {
    if (!selectedCardId) return;
    const card = trayCards.find((c) => c.id === selectedCardId);
    if (!card) return;
    const current = getRowCards(row);
    if (current.length >= ROW_LIMITS[row]) return;

    getRowSetter(row)((prev) => [...prev, card]);
    setSelectedCardId(null);
  };

  const handlePlacedCardClick = (
    e: React.MouseEvent,
    row: RowKey,
    card: Card
  ) => {
    e.stopPropagation();
    if (selectedCardId) {
      const trayCard = trayCards.find((c) => c.id === selectedCardId);
      if (trayCard) {
        getRowSetter(row)((prev) =>
          prev.map((c) => (c.id === card.id ? trayCard : c))
        );
        setSelectedCardId(null);
        return;
      }
    }
    getRowSetter(row)((prev) => prev.filter((c) => c.id !== card.id));
  };

  const handleClearAll = () => {
    setFront([]);
    setMiddle([]);
    setBack([]);
    setSelectedCardId(null);
  };

  const submitLockAyos = () => {
    if (!socket || busy || !allPlaced) return;
    setBusy(true);
    setShowFoulConfirm(false);
    socket.emit(
      'phone:lock_ayos',
      { ayos: { front, middle, back } },
      (res) => {
        setBusy(false);
        if (!res.ok) {
          onError(res.error ?? 'Failed to lock in Ayos.');
        }
      }
    );
  };

  const handleLockClick = () => {
    if (!allPlaced || busy) return;
    if (validation?.isFoul) {
      setShowFoulConfirm(true);
      return;
    }
    submitLockAyos();
  };

  const handleSurrender = () => {
    if (!socket || busy) return;
    setBusy(true);
    setShowSurrenderConfirm(false);
    socket.emit('phone:surrender', (res) => {
      setBusy(false);
      if (!res.ok) {
        onError(res.error ?? 'Could not surrender.');
      }
    });
  };

  const handleDeclareNatural = () => {
    if (!socket || busy) return;
    setBusy(true);
    socket.emit('phone:declare_natural', (res) => {
      setBusy(false);
      if (!res.ok) {
        onError(res.error ?? 'Could not declare natural.');
      }
    });
  };

  if (phoneState.roundStatus !== 'ARRANGING') {
    return (
      <div className="phone-card" style={{ textAlign: 'center', padding: 24 }}>
        <span className={`role-badge ${phoneState.isBangka ? 'bangka' : 'mananaya'}`}>
          {phoneState.isBangka ? '👑 BANGKA' : `MANANAYA • ${phoneState.taya}x`}
        </span>
        <h2 style={{ margin: '8px 0 4px', fontSize: 20 }}>
          {phoneState.roundStatus === 'LOCKED' && 'Ayos Locked In!'}
          {phoneState.roundStatus === 'SURRENDERED' && 'Surrendered (Sukô)'}
          {phoneState.roundStatus === 'NATURAL_DECLARED' && 'Natural Declared!'}
          {phoneState.roundStatus === 'WAITING' && 'Waiting for Round...'}
        </h2>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 14 }}>
          Waiting for the other players to finish arranging...
        </p>
      </div>
    );
  }

  const timerUrgent =
    phoneState.timerRemaining !== null && phoneState.timerRemaining <= 15;

  return (
    <>
      <div className="phone-card" style={{ padding: 10, gap: 8 }}>
        <div className="arranger-header">
          <span className={`role-badge ${phoneState.isBangka ? 'bangka' : 'mananaya'}`}>
            {phoneState.isBangka ? '👑 BANGKA' : `MANANAYA • ${phoneState.taya}x`}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {phoneState.timerRemaining !== null && (
              <span className={`timer-pill ${timerUrgent ? 'urgent' : ''}`}>
                {phoneState.timerRemaining}s
              </span>
            )}

            {!phoneState.isBangka && phoneState.rules.allowSurrender && (
              <button
                type="button"
                className="phone-btn phone-btn-danger phone-btn-sm"
                disabled={busy}
                onClick={() => setShowSurrenderConfirm(true)}
              >
                Sukô
              </button>
            )}
          </div>
        </div>
      </div>

      {phoneState.natural?.isNatural && (
        <div className="natural-banner">
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--gold)' }}>
              ✨ NATURAL: {phoneState.natural.label}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-primary)' }}>
              Instant +{phoneState.natural.points}u bonus
            </div>
          </div>
          <button
            type="button"
            className="phone-btn phone-btn-primary phone-btn-sm"
            disabled={busy}
            onClick={handleDeclareNatural}
          >
            Declare +{phoneState.natural.points}u
          </button>
        </div>
      )}

      {validation?.isFoul && (
        <div className="sunog-alert">
          🔥 SUNOG (Foul): {validation.reason ?? 'Back must be ≥ Middle ≥ Front'}
        </div>
      )}

      {(
        [
          { key: 'front' as const, title: 'Ulo (Front 3)', label: frontLabel, cards: front },
          { key: 'middle' as const, title: 'Gitna (Middle 5)', label: middleLabel, cards: middle },
          { key: 'back' as const, title: 'Paa (Back 5)', label: backLabel, cards: back },
        ]
      ).map(({ key, title, label, cards }) => {
        const limit = ROW_LIMITS[key];
        const canPlace = Boolean(selectedCardId) && cards.length < limit;
        const emptyCount = Math.max(0, limit - cards.length);

        return (
          <div
            key={key}
            className={`hand-row ${canPlace ? 'targetable' : ''} ${
              validation?.isFoul ? 'foul' : ''
            }`}
            onClick={() => handleRowClick(key)}
          >
            <div className="hand-row-head">
              <span className="hand-row-title">
                {title} ({cards.length}/{limit})
              </span>
              {label && <span className="hand-rank-pill">{label}</span>}
            </div>
            <div className="hand-slots">
              {cards.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="sm"
                  onClick={undefined}
                />
              )).map((el, idx) => (
                <div
                  key={cards[idx].id}
                  onClick={(e) => handlePlacedCardClick(e, key, cards[idx])}
                >
                  {el}
                </div>
              ))}
              {Array.from({ length: emptyCount }).map((_, idx) => (
                <div key={`empty-${key}-${idx}`} className="card-slot-empty">
                  +
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <div className="phone-card" style={{ padding: 10 }}>
        <div className="hand-row-head">
          <span className="phone-label" style={{ margin: 0 }}>
            Your Hand ({trayCards.length} left)
          </span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Tap card, then tap row
          </span>
        </div>
        <div className="tray-cards">
          {trayCards.map((card) => (
            <PlayingCard
              key={card.id}
              card={card}
              size="sm"
              selected={selectedCardId === card.id}
              onClick={() => handleTrayCardClick(card)}
            />
          ))}
        </div>

        <div className="action-bar">
          <button
            type="button"
            className="phone-btn phone-btn-secondary phone-btn-sm"
            onClick={() => setSortMode('rank')}
          >
            Sort Rank
          </button>
          <button
            type="button"
            className="phone-btn phone-btn-secondary phone-btn-sm"
            onClick={() => setSortMode('suit')}
          >
            Sort Suit
          </button>
          <button
            type="button"
            className="phone-btn phone-btn-secondary phone-btn-sm"
            onClick={handleClearAll}
          >
            Clear All
          </button>
          <button
            type="button"
            className="phone-btn phone-btn-primary phone-btn-sm"
            disabled={!allPlaced || busy}
            onClick={handleLockClick}
          >
            {busy ? 'Locking...' : 'Lock In Ayos'}
          </button>
        </div>
      </div>

      {showFoulConfirm && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <h3 style={{ margin: 0, color: '#fecaca' }}>🔥 Sunog (Foul) Warning</h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)' }}>
              Your hand violates Back ≥ Middle ≥ Front and will auto-lose all 3 rows.
              Are you sure you want to lock it in?
            </p>
            <div className="action-bar">
              <button
                type="button"
                className="phone-btn phone-btn-secondary"
                onClick={() => setShowFoulConfirm(false)}
              >
                Fix Hand
              </button>
              <button
                type="button"
                className="phone-btn phone-btn-danger"
                onClick={submitLockAyos}
              >
                Lock Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {showSurrenderConfirm && (
        <div className="modal-backdrop">
          <div className="modal-panel">
            <h3 style={{ margin: 0 }}>Confirm Sukô (Surrender)</h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-primary)' }}>
              Surrender this hand and forfeit {phoneState.taya}u to the Bangka?
            </p>
            <div className="action-bar">
              <button
                type="button"
                className="phone-btn phone-btn-secondary"
                onClick={() => setShowSurrenderConfirm(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="phone-btn phone-btn-danger"
                onClick={handleSurrender}
              >
                Surrender
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
