import { formatNaira, formatPrice } from './format';

describe('formatPrice', () => {
  it('says Free for zero', () => {
    expect(formatPrice(0)).toBe('Free');
  });
  it('formats naira with thousands separators', () => {
    expect(formatNaira(25000)).toBe('₦25,000');
    expect(formatPrice(10000)).toBe('₦10,000');
  });
  it('shows "From" when there is a price range', () => {
    expect(formatPrice(25000, 150000)).toBe('From ₦25,000');
  });
});