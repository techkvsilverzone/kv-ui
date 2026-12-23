import type { BuyerTaxId } from '@/services/order';

/** Owner rule (2026-12-23), same as kv-api utils/buyerTaxId.ts: above this a bill needs PAN or GSTIN. */
export const BUYER_ID_THRESHOLD = 50000;

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export interface BuyerTaxIdForm {
  type: 'INDIVIDUAL' | 'COMPANY';
  pan: string;
  gstin: string;
  company: string;
}

export const EMPTY_BUYER: BuyerTaxIdForm = { type: 'INDIVIDUAL', pan: '', gstin: '', company: '' };

const clean = (v: string) => v.replace(/\s+/g, '').toUpperCase();

/** Field errors for the form; empty when it's fine (or nothing is needed and nothing was typed). */
export function buyerTaxIdErrors(f: BuyerTaxIdForm, required: boolean): Partial<Record<keyof BuyerTaxIdForm, string>> {
  const pan = clean(f.pan);
  const gstin = clean(f.gstin);
  if (f.type === 'COMPANY') {
    if (!gstin && !required) return {};
    const errors: Partial<Record<keyof BuyerTaxIdForm, string>> = {};
    if (!GSTIN.test(gstin)) errors.gstin = 'Enter the 15-character GSTIN, e.g. 33ABCDE1234F1Z5';
    if (required && !f.company.trim()) errors.company = 'Enter the company name';
    return errors;
  }
  if (!pan && !required) return {};
  return PAN.test(pan) ? {} : { pan: 'Enter the 10-character PAN, e.g. ABCDE1234F' };
}

/** What the API takes, or undefined when nothing was entered. */
export function toBuyerPayload(f: BuyerTaxIdForm): BuyerTaxId | undefined {
  if (f.type === 'COMPANY') {
    return clean(f.gstin) ? { type: 'COMPANY', gstin: clean(f.gstin), company: f.company.trim() } : undefined;
  }
  return clean(f.pan) ? { type: 'INDIVIDUAL', pan: clean(f.pan) } : undefined;
}
