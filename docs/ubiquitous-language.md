# Pusoy Ayos (Bangkaan) — Ubiquitous Language

This document defines the canonical domain vocabulary used across the game engine, server, TV display, and mobile phone controller.

## Roles & Table Structure
- **Bangka** (Banker / House): The single seat acting as the house for the round. Every **Mananaya** plays head-to-head against the Bangka (not against each other).
- **Mananaya** (also **Pintor**): A non-banker player at the table (up to 3 Mananaya against 1 Bangka) who bets against the Bangka.
- **Taya** (Bet / Stake Multiplier): The stake multiplier chosen by a Mananaya (e.g., `1x`, `2x`, `3x`, `5x` of the base unit) before locking in their hand.

## Hand Arrangement
- **Ayos** (Arrangement): The 13-card split into three poker hands:
  - **Top (Taas)**: 3-card hand (highest rank: Three of a Kind). Must be weaker than or equal to **Middle (Gitna)**.
  - **Middle (Gitna)**: 5-card hand. Must be weaker than or equal to **Bottom (Baba)**, and stronger than or equal to **Top (Taas)**.
  - **Bottom (Baba)**: 5-card hand. Must be the strongest of the three rows.

## Outcomes & Special Rules
- **Sunog** / **Baliktad** (Foul / Mis-set): An invalid **Ayos** where `Top > Middle` or `Middle > Bottom`. A fouled hand automatically loses all 3 rows (and forfeits Luck bonuses) against a non-fouled opponent.
- **Sapaw** (Scoop): Winning all 3 rows (`Top`, `Middle`, and `Bottom`) against an opponent. Awards a Scoop bonus (typically +3 or 2x depending on house rules).
- **Luck**: Automatic Pusoy win awarded only when a player holds a **Four of a Kind**, **Straight Flush**, or **Royal Flush** in a 5-card row (Middle or Bottom). There are no Luck points; if both the Bangka and a Mananaya hold Luck hands, the superior 5-card hand wins (and Royal Flush ties are broken by suit hierarchy: Spades > Hearts > Diamonds > Clubs). Full House and Three of a Kind on Top do not qualify as Luck.
- **Sukô** (Surrender): A Mananaya option (when enabled by house rules) to fold their 13-card hand before showdown, forfeiting half their **Taya** (`0.5x`) instead of risking a full loss or **Sapaw**.
- **Tabla** (Tie / Push): An exact tie on a row or an even head-to-head matchup (`+0` net points) between a player and the Bangka, displayed with a `"Tabla"` callout on the TV Showdown when the round ends with `+0` (and no Pusoy win/loss or surrender).
- **Pasa** (Pass Bangka): Passing the **Bangka** role to the next seat clockwise (either voluntarily or on rotation).
- **Open**: The TV host action after all players lock their arrangements that opens all 4 seats' hands simultaneously, displays scores/deltas, and unlocks **Deal Next Round**.
- **X2**: The double-payout indicator shown when a Mananaya wins a matchup via Pusoy Sweep or Foul. When the **Bangka** wins via Pusoy Sweep or Foul on TV Showdown, the UI displays **"Pusoy si [Name]"** (1 victim), **"Pusoy sina [Name1] & [Name2]"** (2+ victims, not all), or **"Pusoy lahat"** (all Mananaya). When a player wins via **Luck**, the UI displays **Luck** (on TV Showdown, with a neon green snake-border highlight on the winning Luck row) / **LUCK** (on Phone Scorecard) instead of **X2**.
- **Panalo ng [amount]**: Plain-text, non-animated callout shown on TV Showdown for any seat (Mananaya or Bangka) that finishes a round with a normal win (`delta > 0` and no Pusoy win/loss status).
