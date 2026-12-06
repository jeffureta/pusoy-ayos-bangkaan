# Pusoy Ayos (Bangkaan) — Ubiquitous Language

This document defines the canonical domain vocabulary used across the game engine, server, TV display, and mobile phone controller.

## Roles & Table Structure
- **Bangka** (Banker / House): The single seat acting as the house for the round. Every **Mananaya** plays head-to-head against the Bangka (not against each other).
- **Mananaya** (also **Pintor**): A non-banker player at the table (up to 3 Mananaya against 1 Bangka) who bets against the Bangka.
- **Taya** (Bet / Stake Multiplier): The stake multiplier chosen by a Mananaya (e.g., `1x`, `2x`, `3x`, `5x` of the base unit) before locking in their hand.

## Hand Arrangement
- **Ayos** (Arrangement): The 13-card split into three poker hands:
  - **Ulo** (Front): 3-card hand (highest rank: Three of a Kind). Must be weaker than or equal to **Gitna**.
  - **Gitna** (Middle): 5-card hand. Must be weaker than or equal to **Paa**, and stronger than or equal to **Ulo**.
  - **Paa** (Back): 5-card hand. Must be the strongest of the three rows.

## Outcomes & Special Rules
- **Sunog** / **Baliktad** (Foul / Mis-set): An invalid **Ayos** where `Ulo > Gitna` or `Gitna > Paa`. A fouled hand automatically loses all 3 rows (and forfeits royalties) against a non-fouled opponent.
- **Sapaw** (Scoop): Winning all 3 rows (`Ulo`, `Gitna`, and `Paa`) against an opponent. Awards a Scoop bonus (typically +3 or 2x depending on house rules).
- **Especial** (Royalties & 13-Card Naturals):
  - **Row Royalties**: Bonus points awarded for premium hands in specific rows (e.g., Three of a Kind in Ulo, Full House/Four of a Kind/Straight Flush/Royal Flush in Gitna or Paa).
  - **13-Card Naturals**: Instant-win special hands across all 13 cards (`DRAGON`, `THREE_STRAIGHTS`, `THREE_FLUSHES`, `SIX_PAIRS`) that bypass normal row-by-row comparison.
- **Sukô** (Surrender): A Mananaya option (when enabled by house rules) to fold their 13-card hand before showdown, forfeiting half their **Taya** (`0.5x`) instead of risking a full loss or **Sapaw**.
- **Tabla** (Tie / Push): An exact tie on a row between two players, resulting in 0 net points for that row.
- **Pasa** (Pass Bangka): Passing the **Bangka** role to the next seat clockwise (either voluntarily or on rotation).
