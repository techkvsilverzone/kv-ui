import { describe, expect, it } from 'vitest';
import { amountInWords } from './amountInWords';

describe('amountInWords', () => {
  it('writes rupees in the Indian system', () => {
    expect(amountInWords(0)).toBe('Rupees Zero Only');
    expect(amountInWords(15)).toBe('Rupees Fifteen Only');
    expect(amountInWords(1030)).toBe('Rupees One Thousand Thirty Only');
    expect(amountInWords(31500)).toBe('Rupees Thirty One Thousand Five Hundred Only');
    expect(amountInWords(156000)).toBe('Rupees One Lakh Fifty Six Thousand Only');
    expect(amountInWords(2512345.6)).toBe('Rupees Twenty Five Lakh Twelve Thousand Three Hundred Forty Six Only');
    expect(amountInWords(123456789)).toBe('Rupees Twelve Crore Thirty Four Lakh Fifty Six Thousand Seven Hundred Eighty Nine Only');
  });
});
