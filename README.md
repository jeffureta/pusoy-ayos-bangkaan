# Pusoy Ayos Bangkaan

A local Wi-Fi **Pusoy Ayos Bangkaan** (Filipino 4-player 1-vs-3 Chinese Poker) party game built for **Apple TV AirPlay** and **mobile phones**.

- **Shared TV View (`/tv`)**: Displays the Bangkero, 3 players, live QR code to join, round scoring, and dramatic **Sunog / Sapaw** animations.
- **Private Mobile Controller (`/play`)**: Players scan the QR code on their phones over local Wi-Fi to arrange their 13 cards into **Front (3)**, **Middle (5)**, and **Back (5)** hands without anyone else seeing.

---

## 3-Step Quickstart

1. **Install & Build**
   ```bash
   npm install
   npm run build && npm start
   ```
2. **Screen Share to Apple TV**
   Open `http://localhost:3000/tv` on your Mac and AirPlay / screen-share it to your Apple TV.
3. **Friends Join on Wi-Fi**
   Have up to 4 players scan the QR code on the TV using their phones (connected to the same local Wi-Fi).

---

## Filipino Bangkaan House Rules

| Rule / Term | Description |
| :--- | :--- |
| **1-vs-3 Bangkaan** | One player is the **Bangkero** (Dealer/Banker); the other 3 players compete individually against the Bangkero's hands (no player-vs-player comparison). |
| **3-Hand Arrangement** | Each player arranges 13 cards into **Front** (3 cards), **Middle** (5 cards), and **Back** (5 cards), where `Back >= Middle >= Front`. |
| **Sapaw (Foul)** | Mis-setting hand strength (e.g., Front stronger than Middle, or Middle stronger than Back) results in an automatic loss against the opponent. |
| **Sunog (Scoop)** | Winning all 3 hands (Front, Middle, and Back) against an opponent doubles the base score for that matchup. |
| **Royalties (Bonus)** | Special high-ranking hands in specific slots (e.g., **Three of a Kind in Front**, **Full House in Middle**, **Four of a Kind / Straight Flush in Back**) award bonus points. |
| **Sukô (Surrender)** | A player may fold/surrender before showdown to concede a fixed penalty rather than risking a **Sunog**. |
| **Tabla (Tie)** | Identical hand ranks in a slot result in a tie (0 points for that slot). |
| **Pasa (Pass / Rotate)** | Players can pass the **Bangkero** role or rotate it according to table rules between rounds. |

---

## TDD & Architecture Overview

- **v2.0.0 Blood Lang Engine & Server (`blood/`)**:
  The game engine (`deck`, `hand_evaluator`, `luck`, `scoring`, `bot_ai`), `room_manager`, and HTTP/WebSocket gateway (`server`) are migrated to **Blood Lang** (`0.0.28`), with the React 19 + Vite UI connecting over native JSON WebSockets (`/ws`).
  ```bash
  cd blood && blood check && blood test
  ```
- **Test-Driven Development (Client & Integration)**: Run the automated Vitest suite with:
  ```bash
  npm test
  ```
- **Typecheck & Build**:
  ```bash
  npm run typecheck && npm run build
  ```
- **Ubiquitous Language & Domain Model**: See [`docs/ubiquitous-language.md`](docs/ubiquitous-language.md) for the exact domain terminology, hand-ranking rules, and Bangkaan scoring invariants.

---

## Installation

```bash
git clone https://github.com/jeffureta/pusoy-ayos-bangkaan.git
cd pusoy-ayos-bangkaan
npm install
```

## Usage

```bash
npm run build
npm start
```

Open `http://localhost:3000/tv` on your Mac to share the table view to Apple TV, and have players scan the QR code on their phones over the same Wi-Fi network (`/play`).

---

<!-- kat:coffee:start -->
### ☕ Buy Me a Coffee

- [Stripe](https://buy.stripe.com/fZu5kD4IrgmI6ss2Jt0Ba00)
- [PayPal](https://paypal.me/jeffureta)
<!-- kat:coffee:end -->
