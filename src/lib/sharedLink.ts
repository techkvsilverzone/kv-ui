/** A signed bill link's key: `<order id or passbook>_<20 hex token>` (kv-api utils/shareToken.ts). */
export const isSharedLink = (key: string) => /_[0-9a-f]{20}$/.test(key);
