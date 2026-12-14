import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { FileSpreadsheet, Loader2, Mail, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BillActions, BillHeader } from '@/components/BillParts';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/utils';
import { reportsService, type ReportColumnType, type ReportData } from '@/services/reports';
import { DataGrid, shortDate, type GridColumn } from './DataGrid';

/** Dates as yyyy-mm-dd in the shop's local day. */
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const PRESETS: { label: string; range: () => [Date, Date] }[] = [
  { label: 'Today', range: () => [new Date(), new Date()] },
  { label: 'Yesterday', range: () => { const t = new Date(); const y = new Date(t.getFullYear(), t.getMonth(), t.getDate() - 1); return [y, y]; } },
  { label: 'Last 7 days', range: () => { const t = new Date(); return [new Date(t.getFullYear(), t.getMonth(), t.getDate() - 6), t]; } },
  { label: 'This month', range: () => { const t = new Date(); return [new Date(t.getFullYear(), t.getMonth(), 1), t]; } },
  { label: 'Last month', range: () => { const t = new Date(); return [new Date(t.getFullYear(), t.getMonth() - 1, 1), new Date(t.getFullYear(), t.getMonth(), 0)]; } },
  {
    label: 'This financial year',
    range: () => { const t = new Date(); const y = t.getMonth() >= 3 ? t.getFullYear() : t.getFullYear() - 1; return [new Date(y, 3, 1), t]; },
  },
];

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });

export const formatCell = (value: unknown, type: ReportColumnType): string => {
  if (value === null || value === undefined || value === '') return '—';
  const n = Number(value);
  switch (type) {
    case 'money': return Number.isFinite(n) ? money.format(n) : String(value);
    case 'grams': return Number.isFinite(n) ? `${n.toLocaleString('en-IN', { maximumFractionDigits: 3 })} g` : String(value);
    case 'percent': return Number.isFinite(n) ? `${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%` : String(value);
    case 'number': return Number.isFinite(n) ? n.toLocaleString('en-IN') : String(value);
    case 'date': return shortDate(value);
    default: return String(value);
  }
};

/** Printable copy of a report on the store letterhead, used for Print and Download PDF. */
const PrintableReport = ({ report }: { report: ReportData }) => (
  <div className="bg-white p-8 text-black">
    <BillHeader title={report.title}>
      <p className="text-center text-xs text-gray-600">
        {shortDate(report.from)} to {shortDate(report.to)} · generated {new Date().toLocaleString('en-IN')}
      </p>
    </BillHeader>
    {!!report.summary?.length && (
      <div className="mb-4 grid grid-cols-3 gap-2 text-xs">
        {report.summary.map((s) => (
          <div key={s.label} className="rounded border border-gray-300 p-2">
            <p className="text-gray-500">{s.label}</p>
            <p className="font-semibold">{s.value}</p>
          </div>
        ))}
      </div>
    )}
    <table className="w-full border-collapse text-[11px]">
      <thead>
        <tr>
          {report.columns.map((c) => (
            <th key={c.key} className={cn('border border-gray-300 bg-gray-100 px-1.5 py-1 text-left', c.type !== 'text' && c.type !== 'date' && 'text-right')}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {report.rows.map((row, i) => (
          <tr key={i}>
            {report.columns.map((c) => (
              <td key={c.key} className={cn('border border-gray-300 px-1.5 py-1', c.type !== 'text' && c.type !== 'date' && 'text-right')}>
                {formatCell(row[c.key], c.type)}
              </td>
            ))}
          </tr>
        ))}
        {report.totals && (
          <tr className="font-semibold">
            {report.columns.map((c, i) => (
              <td key={c.key} className={cn('border border-gray-300 bg-gray-50 px-1.5 py-1', c.type !== 'text' && c.type !== 'date' && 'text-right')}>
                {i === 0 && report.totals![c.key] == null ? 'Total' : report.totals![c.key] == null ? '' : formatCell(report.totals![c.key], c.type)}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

/**
 * Reports for the owner: pick a report and a period, see it on screen, then download it
 * (Excel / PDF / print) or send it to admins by email or WhatsApp.
 */
export default function ReportsPanel() {
  const { toast } = useToast();
  const printRef = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [[from, to], setRange] = useState(() => PRESETS[3].range().map(ymd) as [string, string]);
  const [share, setShare] = useState<{ channel: 'email' | 'whatsapp'; recipients: string } | null>(null);

  const list = useQuery({ queryKey: ['admin-reports'], queryFn: reportsService.list, staleTime: 10 * 60_000 });
  const reportKey = selected ?? list.data?.[0]?.key ?? null;
  const report = useQuery({
    queryKey: ['admin-report', reportKey, from, to],
    queryFn: () => reportsService.get(reportKey!, from, to),
    enabled: !!reportKey && !!from && !!to && from <= to,
  });

  const groups = useMemo(() => {
    const out = new Map<string, NonNullable<typeof list.data>>();
    for (const r of list.data ?? []) out.set(r.group, [...(out.get(r.group) ?? []), r]);
    return [...out.entries()];
  }, [list.data]);

  // Report rows have no stable id of their own; their position is enough for a read-only grid.
  const rows = useMemo(() => (report.data?.rows ?? []).map((r, i) => ({ ...r, __row: i })), [report.data?.rows]);

  const columns = useMemo<GridColumn<Record<string, unknown>>[]>(
    () =>
      (report.data?.columns ?? []).map((c) => ({
        headerName: c.label,
        field: c.key,
        type: c.type === 'text' || c.type === 'date' ? undefined : 'numericColumn',
        valueFormatter: (p) => formatCell(p.value, c.type),
        // Sort and filter on the raw value, show the formatted one.
        filter: c.type === 'text' ? 'agTextColumnFilter' : c.type === 'date' ? 'agDateColumnFilter' : 'agNumberColumnFilter',
      })),
    [report.data?.columns],
  );

  const send = useMutation({
    mutationFn: () => {
      const recipients = share!.recipients.split(/[,\s]+/).map((r) => r.trim()).filter(Boolean);
      return reportsService.share(reportKey!, { from, to, channel: share!.channel, ...(recipients.length && { recipients }) });
    },
    onSuccess: (res) => {
      toast({
        title: res.sentTo.length ? 'Report sent' : 'Nothing was sent',
        description: [res.sentTo.length && `Sent to ${res.sentTo.join(', ')}`, res.failed.length && `Failed: ${res.failed.join(', ')}`]
          .filter(Boolean)
          .join(' · '),
        variant: res.sentTo.length ? undefined : 'destructive',
      });
      if (res.sentTo.length) setShare(null);
    },
    onError: (err) =>
      toast({ variant: 'destructive', title: "Couldn't send the report", description: err instanceof ApiError ? err.message : 'Please try again.' }),
  });

  const current = list.data?.find((r) => r.key === reportKey);
  const fileName = `${reportKey ?? 'report'}_${from}_to_${to}`;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
      {/* Report list */}
      <Card className="h-fit p-3">
        {list.isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : list.isError ? (
          <p className="p-3 text-sm text-destructive">Couldn't load the report list.</p>
        ) : (
          <nav aria-label="Reports" className="space-y-3">
            {groups.map(([group, items]) => (
              <div key={group}>
                <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{group}</p>
                <ul className="space-y-0.5">
                  {items.map((r) => (
                    <li key={r.key}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelected(r.key);
                          // Daily activity opens on today; pick another day from its Period card.
                          if (r.key === 'activity') setRange([ymd(new Date()), ymd(new Date())]);
                        }}
                        aria-current={r.key === reportKey ? 'page' : undefined}
                        className={cn(
                          'w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                          r.key === reportKey ? 'bg-primary text-primary-foreground' : 'hover:bg-muted',
                        )}
                      >
                        {r.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        )}
      </Card>

      <div className="min-w-0 space-y-4">
        <Card className="p-5">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
            <div className="min-w-0">
              <h2 className="font-serif text-xl font-semibold">{current?.name ?? 'Reports'}</h2>
              {current?.description && <p className="mt-1 text-sm text-muted-foreground">{current.description}</p>}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div>
                <Label htmlFor="report-from" className="text-xs">From</Label>
                <Input id="report-from" type="date" className="mt-1 h-9" value={from} max={to} onChange={(e) => setRange([e.target.value, to])} />
              </div>
              <div>
                <Label htmlFor="report-to" className="text-xs">To</Label>
                <Input id="report-to" type="date" className="mt-1 h-9" value={to} min={from} onChange={(e) => setRange([from, e.target.value])} />
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {PRESETS.map((p) => {
              const [f, t] = p.range().map(ymd);
              return (
                <Button key={p.label} size="sm" variant={f === from && t === to ? 'default' : 'outline'} className="h-7 rounded-full text-xs" onClick={() => setRange([f, t])}>
                  {p.label}
                </Button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
            <Button asChild size="sm" className="gap-1.5" disabled={!reportKey}>
              <a href={reportKey ? reportsService.downloadUrl(reportKey, from, to) : undefined} download>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Download Excel
              </a>
            </Button>
            {report.data && <BillActions contentRef={printRef} filename={fileName} />}
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!reportKey} onClick={() => setShare({ channel: 'email', recipients: '' })}>
              <Mail className="h-3.5 w-3.5" /> Email
            </Button>
            <Button size="sm" variant="outline" className="gap-1.5" disabled={!reportKey} onClick={() => setShare({ channel: 'whatsapp', recipients: '' })}>
              <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
            </Button>
          </div>
        </Card>

        {!!report.data?.summary?.length && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {report.data.summary.map((s) => (
              <Card key={s.label} className="p-4">
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-lg font-bold">{s.value}</p>
                {s.label === 'Period' && (
                  <div className="mt-2">
                    <Label htmlFor="report-day" className="text-xs text-muted-foreground">Pick a day</Label>
                    <Input
                      id="report-day"
                      type="date"
                      className="mt-1 h-9"
                      max={ymd(new Date())}
                      value={from === to ? from : ''}
                      onChange={(e) => e.target.value && setRange([e.target.value, e.target.value])}
                    />
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}

        <Card className="p-5">
          {from > to ? (
            <p className="py-8 text-center text-sm text-destructive">The start date is after the end date.</p>
          ) : report.isError ? (
            <p className="py-8 text-center text-sm text-destructive">
              {report.error instanceof ApiError ? report.error.message : "Couldn't load this report."}
            </p>
          ) : (
            <DataGrid<Record<string, unknown>>
              rows={rows}
              columns={columns}
              getRowId={(r) => String(r.__row)}
              loading={report.isLoading || list.isLoading}
              searchPlaceholder="Search this report…"
              emptyText="No records in this period."
            />
          )}
          {report.data?.totals && (
            <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 rounded-md bg-muted/50 px-3 py-2 text-sm">
              {report.data.columns
                .filter((c) => report.data!.totals![c.key] != null && c.type !== 'text' && c.type !== 'date')
                .map((c) => (
                  <span key={c.key}>
                    <span className="text-muted-foreground">{c.label}: </span>
                    <span className="font-semibold">{formatCell(report.data!.totals![c.key], c.type)}</span>
                  </span>
                ))}
            </div>
          )}
        </Card>
      </div>

      {/* Off-screen letterhead copy for Print / PDF. */}
      {report.data && (
        <div className="hidden">
          <div ref={printRef}>
            <PrintableReport report={report.data} />
          </div>
        </div>
      )}

      <Dialog open={share !== null} onOpenChange={(o) => !o && setShare(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{share?.channel === 'whatsapp' ? 'Send on WhatsApp' : 'Send by email'}</DialogTitle>
            <DialogDescription>
              {current?.name} · {shortDate(from)} to {shortDate(to)}, as an Excel file.
            </DialogDescription>
          </DialogHeader>
          {share && (
            <div className="space-y-4">
              <div>
                <Label htmlFor="share-to">{share.channel === 'whatsapp' ? 'WhatsApp numbers' : 'Email addresses'}</Label>
                <Input
                  id="share-to"
                  className="mt-1"
                  inputMode={share.channel === 'whatsapp' ? 'tel' : 'email'}
                  placeholder={share.channel === 'whatsapp' ? 'e.g. 98765 43210, 91234 56789' : 'e.g. owner@example.com'}
                  value={share.recipients}
                  onChange={(e) => setShare({ ...share, recipients: e.target.value })}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Leave empty to send to the admins{share.channel === 'whatsapp' ? "' WhatsApp number" : "' email addresses"}. Separate several with commas.
                </p>
              </div>
              <Button className="w-full" onClick={() => send.mutate()} disabled={send.isPending}>
                {send.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
