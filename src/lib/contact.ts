/** The shop's phone numbers (owner, 2026-12-23: a secondary number was added) and WhatsApp chat. */
export const STORE_PHONES = [
  { label: '(+91) 88256 49680', tel: '+918825649680' },
  { label: '(+91) 90922 24666', tel: '+919092224666' },
] as const;

export const STORE_PHONES_TEXT = STORE_PHONES.map((p) => p.label).join(', ');

/** WhatsApp chat with the shop's main number. */
export const STORE_WHATSAPP_URL = 'https://wa.me/918825649680?text=' + encodeURIComponent('Hi KV Silver Zone, ');
