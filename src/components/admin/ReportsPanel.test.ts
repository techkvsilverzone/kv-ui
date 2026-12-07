import { describe, expect, it } from 'vitest';
import { formatCell } from './ReportsPanel';

describe('formatCell', () => {
  it('formats each report column type', () => {
    expect(formatCell(125000.5, 'money')).toBe('₹1,25,000.50');
    expect(formatCell('12.3456', 'grams')).toBe('12.346 g');
    expect(formatCell(7, 'percent')).toBe('7%');
    expect(formatCell(1234, 'number')).toBe('1,234');
    expect(formatCell('Ring', 'text')).toBe('Ring');
  });

  it('shows a dash for missing values', () => {
    expect(formatCell(null, 'money')).toBe('—');
    expect(formatCell('', 'text')).toBe('—');
  });
});
