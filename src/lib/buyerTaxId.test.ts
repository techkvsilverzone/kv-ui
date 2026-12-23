import { describe, expect, it } from 'vitest';
import { buyerTaxIdErrors, toBuyerPayload, EMPTY_BUYER } from './buyerTaxId';

describe('buyer PAN / GSTIN', () => {
  it('is optional below the threshold and required above it', () => {
    expect(buyerTaxIdErrors(EMPTY_BUYER, false)).toEqual({});
    expect(buyerTaxIdErrors(EMPTY_BUYER, true)).toHaveProperty('pan');
    expect(buyerTaxIdErrors({ ...EMPTY_BUYER, type: 'COMPANY' }, true)).toMatchObject({ gstin: expect.any(String), company: expect.any(String) });
  });

  it('accepts a PAN typed in lower case with spaces and sends it cleaned', () => {
    const form = { ...EMPTY_BUYER, pan: 'abcde 1234f' };
    expect(buyerTaxIdErrors(form, true)).toEqual({});
    expect(toBuyerPayload(form)).toEqual({ type: 'INDIVIDUAL', pan: 'ABCDE1234F' });
  });

  it('checks the GSTIN shape for a company', () => {
    const form = { ...EMPTY_BUYER, type: 'COMPANY' as const, gstin: '33ABCDE1234F1Z5', company: 'KV Traders' };
    expect(buyerTaxIdErrors(form, true)).toEqual({});
    expect(buyerTaxIdErrors({ ...form, gstin: '33ABCDE1234F1Z' }, true)).toHaveProperty('gstin');
    expect(toBuyerPayload(form)).toEqual({ type: 'COMPANY', gstin: '33ABCDE1234F1Z5', company: 'KV Traders' });
  });
});
