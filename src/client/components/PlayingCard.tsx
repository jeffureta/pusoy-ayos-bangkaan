import React from 'react';
import { RANK_LABELS, SUIT_SYMBOLS } from '../../shared/constants.js';
import type { Card } from '../../shared/types.js';

export interface PlayingCardProps {
  card?: Card;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  faceDown?: boolean;
  highlight?: boolean;
  onClick?: () => void;
}

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  size = 'md',
  selected = false,
  faceDown = false,
  highlight = false,
  onClick,
}) => {
  const isRed = card ? card.suit === 'H' || card.suit === 'D' : false;
  const classes = [
    'playing-card',
    `size-${size}`,
    faceDown || !card ? 'face-down' : isRed ? 'red' : 'black',
    selected ? 'selected' : '',
    highlight ? 'highlight' : '',
  ]
    .filter(Boolean)
    .join(' ');

  if (faceDown || !card) {
    return (
      <div
        className={classes}
        onClick={onClick}
        role={onClick ? 'button' : undefined}
        aria-label="Face-down card"
      />
    );
  }

  const rankLabel = RANK_LABELS[card.rank];
  const suitSymbol = SUIT_SYMBOLS[card.suit];

  return (
    <div
      className={classes}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      aria-label={`${rankLabel}${suitSymbol}`}
    >
      <span style={{ lineHeight: 1 }}>{rankLabel}</span>
      <span style={{ alignSelf: 'center', fontSize: '1.25em', lineHeight: 1 }}>
        {suitSymbol}
      </span>
      <span style={{ alignSelf: 'flex-end', lineHeight: 1, transform: 'rotate(180deg)' }}>
        {rankLabel}
      </span>
    </div>
  );
};
