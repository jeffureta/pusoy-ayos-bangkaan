import { describe, expect, it } from 'vitest';
import {
  BANGKA_MAX_LOSS_MULTIPLIER,
  CASH_IN_DENOMINATIONS,
  MANANAYA_MAX_LOSS_MULTIPLIER,
} from '../../src/shared/constants.js';
import {
  getBotAutoCashInAmount,
  getRequiredChipsForSeat,
  getSeatCashStatus,
  isValidCashInAmount,
} from '../../src/shared/cashIn.js';

describe('cashIn shared domain', () => {
  it('defines exact cash-in denominations and loss multipliers', () => {
    expect(CASH_IN_DENOMINATIONS).toEqual([50, 100, 200, 500, 1000]);
    expect(MANANAYA_MAX_LOSS_MULTIPLIER).toBe(2);
    expect(BANGKA_MAX_LOSS_MULTIPLIER).toBe(6);
  });

  it('validates cash-in amounts strictly against allowed denominations', () => {
    for (const amount of [50, 100, 200, 500, 1000]) {
      expect(isValidCashInAmount(amount)).toBe(true);
    }
    for (const invalid of [0, -50, 10, 20, 25, 75, 150, 250, 750, 2000, NaN, Infinity]) {
      expect(isValidCashInAmount(invalid)).toBe(false);
    }
  });

  it('calculates required chips as 2x bet for Mananaya and 6x bet for Bangka', () => {
    expect(getRequiredChipsForSeat(false, 20)).toBe(40);
    expect(getRequiredChipsForSeat(true, 20)).toBe(120);
    expect(getRequiredChipsForSeat(false, 50)).toBe(100);
    expect(getRequiredChipsForSeat(true, 50)).toBe(300);
  });

  it('computes seat cash status including shortfall and isShort', () => {
    expect(getSeatCashStatus(0, false, 20)).toEqual({
      requiredChips: 40,
      shortfall: 40,
      isShort: true,
    });
    expect(getSeatCashStatus(39, false, 20)).toEqual({
      requiredChips: 40,
      shortfall: 1,
      isShort: true,
    });
    expect(getSeatCashStatus(40, false, 20)).toEqual({
      requiredChips: 40,
      shortfall: 0,
      isShort: false,
    });
    expect(getSeatCashStatus(100, true, 20)).toEqual({
      requiredChips: 120,
      shortfall: 20,
      isShort: true,
    });
    expect(getSeatCashStatus(120, true, 20)).toEqual({
      requiredChips: 120,
      shortfall: 0,
      isShort: false,
    });
  });

  it('picks the smallest denomination covering the shortfall for bot auto cash-in', () => {
    expect(getBotAutoCashInAmount(0)).toBeNull();
    expect(getBotAutoCashInAmount(-10)).toBeNull();
    expect(getBotAutoCashInAmount(1)).toBe(50);
    expect(getBotAutoCashInAmount(40)).toBe(50);
    expect(getBotAutoCashInAmount(50)).toBe(50);
    expect(getBotAutoCashInAmount(51)).toBe(100);
    expect(getBotAutoCashInAmount(120)).toBe(200);
    expect(getBotAutoCashInAmount(201)).toBe(500);
    expect(getBotAutoCashInAmount(501)).toBe(1000);
    expect(getBotAutoCashInAmount(1500)).toBe(1000);
  });
});
