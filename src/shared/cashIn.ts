import {
  BANGKA_MAX_LOSS_MULTIPLIER,
  CASH_IN_DENOMINATIONS,
  MANANAYA_MAX_LOSS_MULTIPLIER,
  type CashInDenomination,
} from './constants.js';

export interface SeatCashStatus {
  requiredChips: number;
  shortfall: number;
  isShort: boolean;
}

export function isValidCashInAmount(amount: number): amount is CashInDenomination {
  return (
    typeof amount === 'number' &&
    Number.isFinite(amount) &&
    (CASH_IN_DENOMINATIONS as readonly number[]).includes(amount)
  );
}

export function getRequiredChipsForSeat(isBangka: boolean, betAmount: number): number {
  const multiplier = isBangka ? BANGKA_MAX_LOSS_MULTIPLIER : MANANAYA_MAX_LOSS_MULTIPLIER;
  return betAmount * multiplier;
}

export function getSeatCashStatus(
  chips: number,
  isBangka: boolean,
  betAmount: number
): SeatCashStatus {
  const requiredChips = getRequiredChipsForSeat(isBangka, betAmount);
  const shortfall = Math.max(0, requiredChips - chips);
  return {
    requiredChips,
    shortfall,
    isShort: shortfall > 0,
  };
}

export function getBotAutoCashInAmount(shortfall: number): CashInDenomination | null {
  if (shortfall <= 0) return null;
  for (const denom of CASH_IN_DENOMINATIONS) {
    if (denom >= shortfall) return denom;
  }
  return CASH_IN_DENOMINATIONS[CASH_IN_DENOMINATIONS.length - 1];
}
