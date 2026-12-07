import { api, API_URL } from '../lib/api';

export interface ReportInfo {
  key: string;
  name: string;
  description: string;
  group: string;
}

export type ReportColumnType = 'text' | 'number' | 'money' | 'grams' | 'date' | 'percent';

export interface ReportData {
  key: string;
  title: string;
  from: string;
  to: string;
  columns: { key: string; label: string; type: ReportColumnType }[];
  rows: Record<string, unknown>[];
  totals?: Record<string, unknown> | null;
  summary?: { label: string; value: string | number }[];
}

const range = (from: string, to: string) => `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;

/** Owner reports (admin only): view on screen, download as Excel, or send by email / WhatsApp. */
export const reportsService = {
  list: async (): Promise<ReportInfo[]> => (await api.get<{ data: ReportInfo[] }>('/admin/reports')).data ?? [],

  get: async (key: string, from: string, to: string): Promise<ReportData> =>
    (await api.get<{ data: ReportData }>(`/admin/reports/${encodeURIComponent(key)}?${range(from, to)}`)).data,

  /** Excel link; the session cookie authorises it. */
  downloadUrl: (key: string, from: string, to: string): string =>
    `${API_URL}/admin/reports/${encodeURIComponent(key)}/download?${range(from, to)}`,

  share: async (
    key: string,
    body: { from: string; to: string; channel: 'email' | 'whatsapp'; recipients?: string[] },
  ): Promise<{ sentTo: string[]; failed: string[] }> =>
    (await api.post<{ data: { sentTo: string[]; failed: string[] } }>(`/admin/reports/${encodeURIComponent(key)}/share`, body)).data,
};
