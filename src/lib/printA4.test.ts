import { describe, expect, it } from 'vitest';
import { fitScale, A4_CONTENT_HEIGHT_PX } from './printA4';

describe('fitScale', () => {
  it('keeps a bill that fits, shrinks one a little too tall, and lets a very long one run on', () => {
    expect(fitScale(900)).toBe(1);
    expect(fitScale(A4_CONTENT_HEIGHT_PX * 1.5)).toBeCloseTo(1 / 1.5);
    expect(fitScale(A4_CONTENT_HEIGHT_PX * 3)).toBeNull();
  });
});
